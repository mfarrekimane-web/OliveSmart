package org.olivesmart.detection;

import com.fasterxml.jackson.databind.ObjectMapper;
import io.minio.BucketExistsArgs;
import io.minio.GetObjectArgs;
import io.minio.MakeBucketArgs;
import io.minio.MinioClient;
import io.minio.PutObjectArgs;
import io.minio.errors.ErrorResponseException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.util.Optional;
import java.util.UUID;

@Component
class JobStorage {
    private final MinioClient minio;
    private final ObjectMapper json;
    private final String bucket;

    JobStorage(MinioClient minio, ObjectMapper json, @Value("${olivesmart.minio.bucket}") String bucket)
            throws Exception {
        this.minio = minio;
        this.json = json;
        this.bucket = bucket;
        if (!minio.bucketExists(BucketExistsArgs.builder().bucket(bucket).build())) {
            minio.makeBucket(MakeBucketArgs.builder().bucket(bucket).build());
        }
    }

    void saveImage(UUID id, InputStream image, long size, String contentType) throws Exception {
        put(id + "/image", image, size, contentType);
    }

    byte[] readImage(UUID id) throws Exception {
        try (var image = get(id + "/image")) {
            return image.readAllBytes();
        }
    }

    void saveJob(UUID id, DetectionJob job) throws Exception {
        byte[] payload = json.writeValueAsBytes(job);
        put(id + "/job.json", new ByteArrayInputStream(payload), payload.length, "application/json");
    }

    Optional<DetectionJob> findJob(UUID id) throws Exception {
        try (var payload = get(id + "/job.json")) {
            return Optional.of(json.readValue(payload, DetectionJob.class));
        } catch (ErrorResponseException error) {
            if ("NoSuchKey".equals(error.errorResponse().code())) {
                return Optional.empty();
            }
            throw error;
        }
    }

    private InputStream get(String object) throws Exception {
        return minio.getObject(GetObjectArgs.builder().bucket(bucket).object(object).build());
    }

    private void put(String object, InputStream input, long size, String contentType) throws Exception {
        minio.putObject(PutObjectArgs.builder().bucket(bucket).object(object)
                .stream(input, size, -1).contentType(contentType).build());
    }
}
