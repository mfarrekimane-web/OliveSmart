package org.olivesmart.detection;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.UUID;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

@Component
class InventoryImport {
    private final RestClient client;

    InventoryImport(@Value("${OLIVESMART_INVENTORY_ENDPOINT:}") String endpoint) {
        var http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();
        var requests = new JdkClientHttpRequestFactory(http);
        requests.setReadTimeout(Duration.ofSeconds(10));
        client = endpoint.isBlank() ? null : RestClient.builder().baseUrl(endpoint).requestFactory(requests).build();
    }

    boolean enabled() {
        return client != null;
    }

    void importJob(String parcelId, UUID jobId) {
        client.post().uri("/internal/inventory/counting-jobs/{jobId}", jobId)
                .contentType(MediaType.APPLICATION_JSON)
                .body(new ImportRequest(parcelId)).retrieve().toBodilessEntity();
    }

    private record ImportRequest(String parcelId) {}
}
