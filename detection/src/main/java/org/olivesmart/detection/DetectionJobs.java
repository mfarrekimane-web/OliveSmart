package org.olivesmart.detection;

import com.google.protobuf.ByteString;
import io.grpc.Status;
import io.grpc.StatusRuntimeException;
import org.olivesmart.counting.v1.CountTreesRequest;
import org.olivesmart.counting.v1.CountTreesResponse;
import org.olivesmart.counting.v1.CountingServiceGrpc.CountingServiceBlockingStub;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.client.RestClientException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;

import static org.olivesmart.detection.DetectionApplication.JOB_QUEUE;
import static org.olivesmart.detection.DetectionJob.Status.*;

@RestController
@RequestMapping("/api/detections/jobs")
class DetectionJobs {
    private static final Logger LOG = LoggerFactory.getLogger(DetectionJobs.class);
    private static final Set<String> IMAGE_TYPES = Set.of(MediaType.IMAGE_JPEG_VALUE, MediaType.IMAGE_PNG_VALUE);
    private final JobStorage storage;
    private final RabbitTemplate queue;
    private final CountingServiceBlockingStub worker;
    private final InventoryImport inventory;

    DetectionJobs(JobStorage storage, RabbitTemplate queue, CountingServiceBlockingStub worker, InventoryImport inventory) {
        this.storage = storage;
        this.queue = queue;
        this.worker = worker;
        this.inventory = inventory;
    }

    record JobCreated(UUID id) {}

    @PostMapping(consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.ACCEPTED)
    JobCreated create(@RequestParam("image") MultipartFile image, @RequestParam("parcelId") String parcelId) {
        String parcel = parcelId.strip();
        if (parcel.isEmpty() || parcel.length() > 100) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identifiant de parcelle invalide.");
        }
        String contentType = image.getContentType();
        if (image.isEmpty() || contentType == null || !IMAGE_TYPES.contains(contentType)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Ajoutez une image JPEG ou PNG.");
        }

        UUID id = UUID.randomUUID();
        try (var stream = image.getInputStream()) {
            storage.saveImage(id, stream, image.getSize(), contentType);
            storage.saveJob(id, new DetectionJob(parcel, PENDING, null, null));
            queue.invoke(channel -> {
                channel.convertAndSend("", JOB_QUEUE, id.toString());
                channel.waitForConfirmsOrDie(5_000);
                return null;
            });
        } catch (Exception error) {
            LOG.error("Impossible d'enregistrer ou de lancer le job {}", id, error);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Création du comptage indisponible.");
        }
        return new JobCreated(id);
    }

    @GetMapping("/{id}")
    DetectionJob get(@PathVariable UUID id) {
        Optional<DetectionJob> job;
        try {
            job = storage.findJob(id);
        } catch (Exception error) {
            LOG.error("Impossible de lire le job {}", id, error);
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Lecture du comptage indisponible.");
        }
        DetectionJob current = job.orElseThrow(
                () -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Comptage introuvable."));
        if (current.status() == SAVING) {
            return new DetectionJob(current.parcelId(), RUNNING, null, null);
        }
        return current;
    }

    @RabbitListener(queues = JOB_QUEUE)
    void count(String message) throws Exception {
        UUID id = UUID.fromString(message);
        DetectionJob job = storage.findJob(id).orElseThrow();
        if (job.isFinished()) {
            return;
        }

        if (job.status() == SAVING) {
            saveInInventory(id, job);
            return;
        }

        storage.saveJob(id, new DetectionJob(job.parcelId(), RUNNING, null, null));
        var request = CountTreesRequest.newBuilder().setImage(ByteString.copyFrom(storage.readImage(id))).build();
        DetectionJob finished;
        try {
            var response = countWhenWorkerAvailable(request);
            var status = inventory.enabled() ? SAVING : COMPLETED;
            finished = new DetectionJob(job.parcelId(), status, DetectionJob.Result.from(response), null);
        } catch (StatusRuntimeException error) {
            LOG.warn("Échec du comptage {} ({})", id, error.getStatus());
            String explanation = switch (error.getStatus().getCode()) {
                case INVALID_ARGUMENT -> "L’image est illisible ou ses dimensions sont incompatibles.";
                case DEADLINE_EXCEEDED, UNAVAILABLE -> "Le moteur de comptage ne répond pas à temps.";
                default -> "Le moteur de comptage n’a pas pu analyser l’image.";
            };
            finished = new DetectionJob(job.parcelId(), FAILED, null, explanation);
        }
        storage.saveJob(id, finished);
        if (finished.status() == SAVING) {
            saveInInventory(id, finished);
        }
    }

    private void saveInInventory(UUID id, DetectionJob job) throws Exception {
        try {
            inventory.importJob(job.parcelId(), id);
        } catch (RestClientException error) {
            LOG.warn("Inventaire indisponible pour le comptage {}. RabbitMQ va relivrer le job.", id, error);
            TimeUnit.SECONDS.sleep(5);
            throw error;
        }
        storage.saveJob(id, new DetectionJob(job.parcelId(), COMPLETED, job.result(), null));
    }

    private CountTreesResponse countWhenWorkerAvailable(CountTreesRequest request) throws InterruptedException {
        var client = worker.withWaitForReady().withDeadlineAfter(120, TimeUnit.SECONDS);
        while (true) {
            try {
                return io.micrometer.core.instrument.Metrics.timer("olivesmart.worker", "worker", "yolo")
                    .record(() -> client.countTrees(request));
            } catch (StatusRuntimeException error) {
                if (error.getStatus().getCode() != Status.Code.RESOURCE_EXHAUSTED) {
                    throw error;
                }
                // RabbitMQ peut relivrer un job pendant que le worker termine le précédent appel.
                // Le même délai gRPC borne toutes les tentatives.
                TimeUnit.MILLISECONDS.sleep(500);
            }
        }
    }
}
