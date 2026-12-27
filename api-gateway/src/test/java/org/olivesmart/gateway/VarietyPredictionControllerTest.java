package org.olivesmart.gateway;

import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.reactive.server.SecurityMockServerConfigurers.mockJwt;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.http.client.MultipartBodyBuilder;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.simple.JdbcClient.StatementSpec;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.reactive.server.WebTestClient;
import org.springframework.web.reactive.function.BodyInserters;
import org.springframework.boot.test.autoconfigure.web.reactive.WebFluxTest;
import org.springframework.context.annotation.Import;

@WebFluxTest(VarietyPredictionController.class)
@Import(SecurityConfiguration.class)
@TestPropertySource(properties = "varieties.grpc-address=localhost:50053")
class VarietyPredictionControllerTest {
    @Autowired WebTestClient client;
    @MockitoBean JdbcClient jdbc;
    @MockitoBean StatementSpec statement;
    @MockitoBean ReactiveJwtDecoder jwtDecoder;

    @Test
    void multipartPhotosAreDecodedAndValidatedByWebFlux() {
        MultipartBodyBuilder multipart = new MultipartBodyBuilder();
        multipart.part("parcelId", "parcel");
        multipart.part("treeId", "tree");
        multipart.part("photos", new byte[]{1, 2, 3})
                .filename("a.jpg")
                .contentType(MediaType.IMAGE_JPEG);

        client.mutateWith(mockJwt())
                .post().uri("/api/varieties/predict")
                .body(BodyInserters.fromMultipartData(multipart.build()))
                .exchange()
                .expectStatus().isBadRequest();
    }

    @Test
    void predictionUpsertReplacesValuesAndCertainPredictionRemovesVerification() throws Exception {
        String source = Files.readString(Path.of("src/main/java/org/olivesmart/gateway/VarietyPredictionController.java"));
        assertTrue(source.contains("ON CONFLICT (parcel_id, tree_id) DO UPDATE SET variety=EXCLUDED.variety"));
        assertTrue(source.contains("status=EXCLUDED.status, predicted_at=now()"));
        assertTrue(source.contains("DELETE FROM verification_variete WHERE parcel_id=:p AND tree_id=:t"));
        assertEquals(2, source.split("ON CONFLICT", -1).length - 1);
    }

    @Test
    void correctionRequiresAdminRole() {
        client.mutateWith(mockJwt())
                .put().uri("/api/varieties/verification/parcelle/tree")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(Map.of("variety", "Menara"))
                .exchange().expectStatus().isForbidden();
    }

    @Test
    void adminCanSaveAnExpertCorrection() {
        when(jdbc.sql(contains("UPDATE verification_variete"))).thenReturn(statement);
        when(statement.param(anyString(), any())).thenReturn(statement);
        when(statement.update()).thenReturn(1);

        client.mutateWith(mockJwt().jwt(jwt -> jwt
                        .claim("realm_access", Map.of("roles", List.of("admin")))
                        .claim("preferred_username", "admin-demo")))
                .put().uri("/api/varieties/verification/parcelle/tree")
                .contentType(MediaType.APPLICATION_JSON)
                .bodyValue(Map.of("variety", "Menara"))
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.verifiedVariety").isEqualTo("Menara")
                .jsonPath("$.verifiedBy").isEqualTo("admin-demo");
    }

    @Test
    void sqlProvidesOptionalExpertVerificationFields() throws Exception {
        String sql = Files.readString(Path.of("../varietes/sql/01-variety-predictions.sql"));
        assertTrue(sql.contains("verified_variety text CHECK (verified_variety IS NULL OR verified_variety IN ('Haouzia', 'Languedoc', 'Menara'))"));
        assertTrue(sql.contains("verified_by text,"));
        assertTrue(sql.contains("verified_at timestamptz,"));
        assertFalse(sql.toUpperCase().contains("ALTER TABLE"));
    }
}
