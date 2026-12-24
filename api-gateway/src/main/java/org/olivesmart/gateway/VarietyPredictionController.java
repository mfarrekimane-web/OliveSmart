package org.olivesmart.gateway;

import com.google.protobuf.ByteString;
import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.grpc.StatusRuntimeException;
import jakarta.annotation.PreDestroy;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.olivesmart.varieties.v1.ClassifyTreeRequest;
import org.olivesmart.varieties.v1.ClassifyTreeResponse;
import org.olivesmart.varieties.v1.VarietyClassificationServiceGrpc;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.buffer.DataBufferUtils;
import org.springframework.http.codec.multipart.FilePart;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

@RestController
public class VarietyPredictionController {
    private final JdbcClient jdbc;
    private final ManagedChannel channel;

    public VarietyPredictionController(JdbcClient jdbc, @Value("${varieties.grpc-address}") String address) {
        this.jdbc = jdbc;
        this.channel = ManagedChannelBuilder.forTarget(address).usePlaintext().build();
    }

    @PreDestroy void closeChannel() { channel.shutdown(); }

    public record Prediction(String parcelId, String treeId, String variety, double confidence,
                             double confidenceThreshold, String status) {}
    public record VarietyCount(String variety, int count) {}
    public record Distribution(String parcelId, int trees, List<VarietyCount> varieties) {}

    @PostMapping(path = "/api/varieties/predict", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Mono<Prediction> predict(@RequestPart String parcelId, @RequestPart String treeId,
                                    @RequestPart("photos") Flux<FilePart> photos) {
        return photos.collectList().flatMap(parts -> {
            if (parcelId.isBlank() || treeId.isBlank() || parts.size() < 2 || parts.size() > 8 ||
                    parts.stream().anyMatch(photo -> photo.headers().getContentType() == null ||
                            !List.of(MediaType.IMAGE_JPEG, MediaType.IMAGE_PNG).contains(photo.headers().getContentType())))
                return Mono.error(new ResponseStatusException(HttpStatus.BAD_REQUEST, "Identifiants ou photos invalides"));
            return Flux.fromIterable(parts)
                    .concatMap(photo -> DataBufferUtils.join(photo.content()).map(buffer -> {
                        try {
                            byte[] bytes = new byte[buffer.readableByteCount()];
                            buffer.read(bytes);
                            return bytes;
                        } finally {
                            DataBufferUtils.release(buffer);
                        }
                    }))
                    .collectList()
                    .flatMap(photoBytes -> Mono.fromCallable(() -> {
            ClassifyTreeRequest.Builder req = ClassifyTreeRequest.newBuilder().setParcelId(parcelId).setTreeId(treeId);
            for (byte[] photo : photoBytes) req.addPhotos(ByteString.copyFrom(photo));
            ClassifyTreeResponse result = classify(req.build());
            String variety = switch (result.getVariety()) { case HAOUZIA -> "Haouzia"; case LANGUEDOC -> "Languedoc"; case MENARA -> "Menara"; default -> throw new IllegalStateException("Variété gRPC inconnue"); };
            String status = result.getStatus() == org.olivesmart.varieties.v1.PredictionStatus.CERTAIN ? "sur" : "incertain";
            Prediction prediction = new Prediction(parcelId, treeId, variety, result.getConfidence(), result.getConfidenceThreshold(), status);
            jdbc.sql("INSERT INTO prediction_variete (parcel_id, tree_id, variety, confidence, confidence_threshold, status) VALUES (:p,:t,:v,:c,:th,:s) ON CONFLICT (parcel_id, tree_id) DO UPDATE SET variety=EXCLUDED.variety, confidence=EXCLUDED.confidence, confidence_threshold=EXCLUDED.confidence_threshold, status=EXCLUDED.status, predicted_at=now()")
                    .param("p", parcelId).param("t", treeId).param("v", variety).param("c", prediction.confidence()).param("th", prediction.confidenceThreshold()).param("s", status).update();
            if (status.equals("incertain")) {
                jdbc.sql("INSERT INTO verification_variete (parcel_id, tree_id) VALUES (:p,:t) ON CONFLICT (parcel_id, tree_id) DO NOTHING").param("p", parcelId).param("t", treeId).update();
            } else {
                jdbc.sql("DELETE FROM verification_variete WHERE parcel_id=:p AND tree_id=:t").param("p", parcelId).param("t", treeId).update();
            }
            return prediction;
                    }).subscribeOn(Schedulers.boundedElastic()));
        });
    }

    private ClassifyTreeResponse classify(ClassifyTreeRequest request) {
        try {
            return VarietyClassificationServiceGrpc.newBlockingStub(channel)
                    .withDeadlineAfter(120, TimeUnit.SECONDS)
                    .classifyTree(request);
        } catch (StatusRuntimeException error) {
            throw switch (error.getStatus().getCode()) {
                case INVALID_ARGUMENT -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Photos invalides");
                case UNAVAILABLE, DEADLINE_EXCEEDED -> new ResponseStatusException(
                        HttpStatus.SERVICE_UNAVAILABLE, "Le service de classification est indisponible", error);
                default -> new ResponseStatusException(HttpStatus.BAD_GATEWAY, "La classification a échoué", error);
            };
        }
    }

    @GetMapping("/api/orchards/{id}/variety-distribution")
    public Mono<Distribution> distribution(@PathVariable String id) {
        return Mono.fromCallable(() -> {
            List<VarietyCount> counts = jdbc.sql("SELECT variety, count(*) AS amount FROM prediction_variete WHERE parcel_id=:p GROUP BY variety ORDER BY variety")
                    .param("p", id).query((rs, row) -> new VarietyCount(rs.getString("variety"), rs.getInt("amount"))).list();
            int trees = counts.stream().mapToInt(VarietyCount::count).sum();
            if (trees == 0) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcelle inconnue");
            return new Distribution(id, trees, counts);
        }).subscribeOn(Schedulers.boundedElastic());
    }
}
