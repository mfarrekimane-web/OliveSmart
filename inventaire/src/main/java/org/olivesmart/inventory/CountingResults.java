package org.olivesmart.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import io.minio.GetObjectArgs;
import io.minio.MinioClient;
import io.minio.errors.ErrorResponseException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.UUID;

@Component
class CountingResults {
    private final MinioClient minio;
    private final ObjectMapper json;
    private final String bucket;

    CountingResults(MinioClient minio, ObjectMapper json,
                    @Value("${OLIVESMART_MINIO_BUCKET:olivesmart-detections}") String bucket) {
        this.minio = minio;
        this.json = json;
        this.bucket = bucket;
    }

    int countCompletedJob(String parcelId, UUID jobId) {
        return readCount(parcelId, jobId, false);
    }

    int countJobReadyForImport(String parcelId, UUID jobId) {
        return readCount(parcelId, jobId, true);
    }

    private int readCount(String parcelId, UUID jobId, boolean allowSaving) {
        JsonNode job;
        try (var stream = minio.getObject(GetObjectArgs.builder().bucket(bucket).object(jobId + "/job.json").build())) {
            job = json.readTree(stream);
        } catch (ErrorResponseException error) {
            if ("NoSuchKey".equals(error.errorResponse().code())) {
                throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Job de comptage introuvable");
            }
            throw unavailable(error);
        } catch (Exception error) {
            throw unavailable(error);
        }

        if (job == null || !job.isObject()) {
            throw unavailable(null);
        }
        if (!parcelId.equals(job.path("parcelId").asText())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le job appartient à une autre parcelle");
        }
        String status = job.path("status").asText();
        if (!"COMPLETED".equals(status) && !(allowSaving && "SAVING".equals(status))) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Le comptage doit être terminé");
        }
        JsonNode result = job.path("result");
        JsonNode count = result.path("count");
        JsonNode detections = result.path("detections");
        if (!count.isIntegralNumber() || !count.canConvertToInt() || !detections.isArray()
                || count.intValue() != detections.size()) {
            throw unavailable(null);
        }
        return count.intValue();
    }

    private static ResponseStatusException unavailable(Exception cause) {
        return new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Résultat de comptage indisponible", cause);
    }
}
