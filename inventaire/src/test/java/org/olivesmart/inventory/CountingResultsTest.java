package org.olivesmart.inventory;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.minio.GetObjectArgs;
import io.minio.GetObjectResponse;
import io.minio.MinioClient;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;
import java.io.IOException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class CountingResultsTest {
    private static final UUID JOB_ID = UUID.fromString("e7829e89-93e7-4143-b964-1dfd2e455422");
    private final MinioClient minio = mock(MinioClient.class);
    private final ObjectMapper json = mock(ObjectMapper.class);
    private final CountingResults results = new CountingResults(minio, json, "detections");

    @Test
    void acceptsCompletedJobForItsParcel() throws Exception {
        storeJob("COMPLETED", 1);
        assertEquals(1, results.countCompletedJob("parcelle-a", JOB_ID));
    }

    @Test
    void rejectsJobFromAnotherParcel() throws Exception {
        storeJob("COMPLETED", 1);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-b", JOB_ID)).getStatusCode());
    }

    @Test
    void allowsSavingOnlyForImport() throws Exception {
        storeJob("SAVING", 1);
        assertEquals(1, results.countJobReadyForImport("parcelle-a", JOB_ID));
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-a", JOB_ID)).getStatusCode());
    }

    @Test
    void rejectsInconsistentDetectionCount() throws Exception {
        storeJob("COMPLETED", 2);
        assertEquals(HttpStatus.BAD_GATEWAY, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-a", JOB_ID)).getStatusCode());
    }

    @Test
    void rejectsFailedJob() throws Exception {
        storeJob("FAILED", 1);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-a", JOB_ID)).getStatusCode());
    }

    @Test
    void rejectsSavingJobWhenItIsNotBeingImported() throws Exception {
        storeJob("SAVING", 1);
        assertEquals(HttpStatus.CONFLICT, assertThrows(ResponseStatusException.class,
                () -> results.countJobReadyForImport("parcelle-b", JOB_ID)).getStatusCode());
    }

    @Test
    void reportsUnavailableWhenObjectStorageFails() throws Exception {
        when(minio.getObject(any(GetObjectArgs.class))).thenThrow(new IOException("storage offline"));
        assertEquals(HttpStatus.BAD_GATEWAY, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-a", JOB_ID)).getStatusCode());
    }

    @Test
    void reportsUnavailableWhenStoredJsonIsNotAnObject() throws Exception {
        var stream = mock(GetObjectResponse.class);
        when(minio.getObject(any(GetObjectArgs.class))).thenReturn(stream);
        when(json.readTree(stream)).thenReturn(null);
        assertEquals(HttpStatus.BAD_GATEWAY, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-a", JOB_ID)).getStatusCode());
    }

    @Test
    void rejectsNonIntegralCountsAndNonArrayDetections() throws Exception {
        storeJson("""
                {"parcelId":"parcelle-a","status":"COMPLETED","result":{"count":1.5,"detections":[]}}
                """);
        assertEquals(HttpStatus.BAD_GATEWAY, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-a", JOB_ID)).getStatusCode());

        storeJson("""
                {"parcelId":"parcelle-a","status":"COMPLETED","result":{"count":0,"detections":{}}}
                """);
        assertEquals(HttpStatus.BAD_GATEWAY, assertThrows(ResponseStatusException.class,
                () -> results.countCompletedJob("parcelle-a", JOB_ID)).getStatusCode());
    }

    private void storeJob(String status, int count) throws Exception {
        storeJson("""
                {"parcelId":"parcelle-a","status":"%s","result":{"count":%d,"detections":[{}]}}
                """.formatted(status, count));
    }

    private void storeJson(String content) throws Exception {
        var stream = mock(GetObjectResponse.class);
        when(minio.getObject(any(GetObjectArgs.class))).thenReturn(stream);
        when(json.readTree(stream)).thenReturn(new ObjectMapper().readTree(content));
    }
}
