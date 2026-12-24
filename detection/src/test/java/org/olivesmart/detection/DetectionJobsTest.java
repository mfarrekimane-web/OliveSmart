package org.olivesmart.detection;

import com.google.protobuf.ByteString;
import io.grpc.Status;
import org.junit.jupiter.api.Test;
import org.olivesmart.counting.v1.CountTreesRequest;
import org.olivesmart.counting.v1.CountTreesResponse;
import org.olivesmart.counting.v1.CountingServiceGrpc.CountingServiceBlockingStub;
import org.olivesmart.counting.v1.Detection;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.RETURNS_SELF;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;
import static org.olivesmart.detection.DetectionJob.Status.*;

class DetectionJobsTest {
    private static final String PARCEL = "parcelle-demo";
    private final UUID id = UUID.randomUUID();
    private final JobStorage storage = mock(JobStorage.class);
    private final RabbitTemplate queue = mock(RabbitTemplate.class);
    private final CountingServiceBlockingStub worker = mock(CountingServiceBlockingStub.class, RETURNS_SELF);
    private final InventoryImport inventory = mock(InventoryImport.class);
    private final DetectionJobs jobs = new DetectionJobs(storage, queue, worker, inventory);

    @Test
    void refusesMissingParcelAndUnsupportedPhotoBeforeStorage() {
        var jpeg = new MockMultipartFile("image", "photo.jpg", "image/jpeg", new byte[]{1});
        var text = new MockMultipartFile("image", "fichier.txt", "text/plain", new byte[]{1});

        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> jobs.create(jpeg, " ")).getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ResponseStatusException.class, () -> jobs.create(text, PARCEL)).getStatusCode());
        verifyNoInteractions(storage, queue, worker);
    }

    @Test
    void returnsNotFoundWhenJobIsMissing() throws Exception {
        when(storage.findJob(id)).thenReturn(Optional.empty());

        assertEquals(HttpStatus.NOT_FOUND,
                assertThrows(ResponseStatusException.class, () -> jobs.get(id)).getStatusCode());
    }

    @Test
    void savesRunningThenCompletedWithTheWorkerBoxes() throws Exception {
        byte[] image = arrangePendingJob();
        var response = CountTreesResponse.newBuilder().setCount(1).setImageWidth(100).setImageHeight(80)
                .setTileCount(9).addDetections(Detection.newBuilder()
                        .setXMin(0).setYMin(1).setXMax(20).setYMax(30).setConfidence(0.9f)).build();
        when(worker.countTrees(any())).thenReturn(response);

        jobs.count(id.toString());

        var result = new DetectionJob.Result(1, 100, 80, 9, List.of(new DetectionJob.Box(0, 1, 20, 30, 0.9f)));
        var order = inOrder(storage, worker);
        order.verify(storage).saveJob(id, new DetectionJob(PARCEL, RUNNING, null, null));
        order.verify(worker).withDeadlineAfter(120, TimeUnit.SECONDS);
        order.verify(worker).countTrees(CountTreesRequest.newBuilder().setImage(ByteString.copyFrom(image)).build());
        order.verify(storage).saveJob(id, new DetectionJob(PARCEL, COMPLETED, result, null));
    }

    @Test
    void recordsUserFacingFailureWhenWorkerRejectsImage() throws Exception {
        arrangePendingJob();
        when(worker.countTrees(any())).thenThrow(Status.INVALID_ARGUMENT.asRuntimeException());

        jobs.count(id.toString());

        var order = inOrder(storage);
        order.verify(storage).saveJob(id, new DetectionJob(PARCEL, RUNNING, null, null));
        order.verify(storage).saveJob(id, new DetectionJob(PARCEL, FAILED, null,
                "L’image est illisible ou ses dimensions sont incompatibles."));
    }

    @Test
    void doesNotRecountACompletedJobDeliveredAgain() throws Exception {
        when(storage.findJob(id)).thenReturn(Optional.of(new DetectionJob(PARCEL, COMPLETED, null, null)));

        jobs.count(id.toString());

        verifyNoInteractions(worker, queue);
    }

    @Test
    void retriesWhenTheWorkerIsStillBusyAfterRedelivery() throws Exception {
        byte[] image = arrangePendingJob();
        var request = CountTreesRequest.newBuilder().setImage(ByteString.copyFrom(image)).build();
        var response = CountTreesResponse.newBuilder().setImageWidth(100).setImageHeight(80).setTileCount(9).build();
        when(worker.countTrees(request)).thenThrow(Status.RESOURCE_EXHAUSTED.asRuntimeException()).thenReturn(response);

        jobs.count(id.toString());

        verify(worker, times(2)).countTrees(request);
        verify(worker).withDeadlineAfter(120, TimeUnit.SECONDS);
        verify(storage).saveJob(id, new DetectionJob(PARCEL, COMPLETED, DetectionJob.Result.from(response), null));
    }

    @Test
    void storesTheResultBeforeImportAndPublishesCompletionAfterImport() throws Exception {
        arrangePendingJob();
        when(inventory.enabled()).thenReturn(true);
        var response = CountTreesResponse.newBuilder().setImageWidth(100).setImageHeight(80).build();
        when(worker.countTrees(any())).thenReturn(response);
        var result = DetectionJob.Result.from(response);

        jobs.count(id.toString());

        var order = inOrder(storage, inventory);
        order.verify(storage).saveJob(id, new DetectionJob(PARCEL, SAVING, result, null));
        order.verify(inventory).importJob(PARCEL, id);
        order.verify(storage).saveJob(id, new DetectionJob(PARCEL, COMPLETED, result, null));
    }

    @Test
    void resumesAnUnfinishedImportWithoutRecounting() throws Exception {
        var result = new DetectionJob.Result(0, 100, 80, 9, List.of());
        when(storage.findJob(id)).thenReturn(Optional.of(new DetectionJob(PARCEL, SAVING, result, null)));

        assertEquals(RUNNING, jobs.get(id).status());
        jobs.count(id.toString());

        verifyNoInteractions(worker);
        verify(inventory).importJob(PARCEL, id);
        verify(storage).saveJob(id, new DetectionJob(PARCEL, COMPLETED, result, null));
    }

    private byte[] arrangePendingJob() throws Exception {
        byte[] image = {1, 2};
        when(storage.findJob(id)).thenReturn(Optional.of(new DetectionJob(PARCEL, PENDING, null, null)));
        when(storage.readImage(id)).thenReturn(image);
        return image;
    }
}
