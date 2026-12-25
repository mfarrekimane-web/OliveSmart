package org.olivesmart.inventory;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.StatusRuntimeException;
import io.minio.GetObjectArgs;
import io.minio.MinioClient;
import jakarta.annotation.PreDestroy;
import org.olivesmart.segmentation.v1.SegmentCrownsRequest;
import org.olivesmart.segmentation.v1.SegmentationServiceGrpc;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

@RestController
@RequestMapping("/api/inventory/parcels/{parcelId}")
class CrownSegmentation {
    private final JdbcClient db;
    private final TransactionTemplate transaction;
    private final CountingResults counting;
    private final MinioClient minio;
    private final String bucket;
    private final ManagedChannel channel;

    CrownSegmentation(JdbcClient db, TransactionTemplate transaction, CountingResults counting, MinioClient minio,
                      @Value("${OLIVESMART_MINIO_BUCKET:olivesmart-detections}") String bucket,
                      @Value("${OLIVESMART_SEGMENTATION_WORKER:segmentation-worker:50052}") String worker) {
        this.db = db;
        this.transaction = transaction;
        this.counting = counting;
        this.minio = minio;
        this.bucket = bucket;
        this.channel = ManagedChannelBuilder.forTarget(worker).usePlaintext().build();
    }

    record Mask(UUID jobId, int imageWidth, int imageHeight) {}

    @PostMapping("/counting-jobs/{jobId}/segmentation")
    Mask segment(@PathVariable String parcelId, @PathVariable UUID jobId) {
        if (db.sql("SELECT 1 FROM parcelle WHERE parcel_id=?").param(parcelId).query(Integer.class).optional().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcelle introuvable");
        }
        Optional<Mask> existing = findMask(parcelId, jobId);
        if (existing.isPresent()) {
            return existing.get();
        }
        int count = counting.countCompletedJob(parcelId, jobId);
        var request = SegmentCrownsRequest.newBuilder()
                .setParcelId(parcelId).setJobId(jobId.toString()).setImageObjectKey(jobId + "/image").build();
        var response = callWorker(request);
        if (!parcelId.equals(response.getParcelId()) || !jobId.toString().equals(response.getJobId())
                || !response.getMaskObjectKey().equals(jobId + "/crown-mask.png")
                || response.getImageWidth() <= 0 || response.getImageHeight() <= 0) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Réponse de segmentation invalide");
        }
        return transaction.execute(status -> {
            db.sql("""
                    INSERT INTO masque_couronnes (job_id, parcel_id, image_width, image_height)
                    VALUES (?, ?, ?, ?) ON CONFLICT (job_id) DO NOTHING
                    """).param(jobId).param(parcelId).param(response.getImageWidth()).param(response.getImageHeight()).update();
            InventoryController.insertCountingTrees(db, parcelId, jobId, count);
            return findMask(parcelId, jobId).orElseThrow();
        });
    }

    @GetMapping("/segmentation")
    ResponseEntity<Mask> latest(@PathVariable String parcelId) {
        return db.sql("""
                SELECT job_id, image_width, image_height FROM masque_couronnes
                WHERE parcel_id=? ORDER BY created_at DESC, job_id LIMIT 1
                """).param(parcelId).query(CrownSegmentation::readMask).optional()
                .map(ResponseEntity::ok).orElseGet(() -> ResponseEntity.noContent().build());
    }

    @GetMapping("/counting-jobs/{jobId}/segmentation/photo")
    ResponseEntity<InputStreamResource> photo(@PathVariable String parcelId, @PathVariable UUID jobId) {
        return image(parcelId, jobId, "/image");
    }

    @GetMapping("/counting-jobs/{jobId}/segmentation/mask")
    ResponseEntity<InputStreamResource> mask(@PathVariable String parcelId, @PathVariable UUID jobId) {
        return image(parcelId, jobId, "/crown-mask.png");
    }

    private ResponseEntity<InputStreamResource> image(String parcelId, UUID jobId, String suffix) {
        findMask(parcelId, jobId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Segmentation introuvable"));
        try {
            var input = minio.getObject(GetObjectArgs.builder().bucket(bucket).object(jobId + suffix).build());
            String type = input.headers().get("Content-Type");
            var mediaType = suffix.endsWith(".png") || "image/png".equals(type)
                    ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG;
            return ResponseEntity.ok().contentType(mediaType).body(new InputStreamResource(input));
        } catch (Exception error) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "Image de segmentation indisponible", error);
        }
    }

    private org.olivesmart.segmentation.v1.SegmentCrownsResponse callWorker(SegmentCrownsRequest request) {
        try {
            return SegmentationServiceGrpc.newBlockingStub(channel)
                    .withDeadlineAfter(120, TimeUnit.SECONDS).segmentCrowns(request);
        } catch (StatusRuntimeException error) {
            var status = switch (error.getStatus().getCode()) {
                case INVALID_ARGUMENT, RESOURCE_EXHAUSTED -> HttpStatus.UNPROCESSABLE_ENTITY;
                case NOT_FOUND -> HttpStatus.NOT_FOUND;
                case DEADLINE_EXCEEDED -> HttpStatus.GATEWAY_TIMEOUT;
                default -> HttpStatus.BAD_GATEWAY;
            };
            throw new ResponseStatusException(status, "Le worker U-Net n’a pas produit le masque", error);
        }
    }

    private Optional<Mask> findMask(String parcelId, UUID jobId) {
        return db.sql("""
                SELECT job_id, image_width, image_height FROM masque_couronnes WHERE parcel_id=? AND job_id=?
                """).param(parcelId).param(jobId).query(CrownSegmentation::readMask).optional();
    }

    private static Mask readMask(ResultSet row, int number) throws SQLException {
        return new Mask(row.getObject("job_id", UUID.class), row.getInt("image_width"), row.getInt("image_height"));
    }

    @PreDestroy
    void close() {
        channel.shutdownNow();
    }
}
