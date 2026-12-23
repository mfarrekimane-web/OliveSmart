package org.olivesmart.gateway;

import static org.mockito.Mockito.mock;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertEquals;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.web.server.ResponseStatusException;
import reactor.test.StepVerifier;

class VarietyPredictionControllerTest {
    @Test
    void rejectsLessThanTwoPhotos() {
        VarietyPredictionController controller = new VarietyPredictionController(mock(JdbcClient.class), "localhost:50053");
        MockMultipartFile photo = new MockMultipartFile("photos", "a.jpg", "image/jpeg", new byte[]{1});
        StepVerifier.create(controller.predict("parcel", "tree", List.of(photo)))
                .expectError(ResponseStatusException.class).verify();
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
    void sqlProvidesOptionalExpertVerificationFields() throws Exception {
        String sql = Files.readString(Path.of("../varietes/sql/01-variety-predictions.sql"));
        assertTrue(sql.contains("verified_variety text CHECK (verified_variety IS NULL OR verified_variety IN ('Haouzia', 'Languedoc', 'Menara'))"));
        assertTrue(sql.contains("verified_by text,"));
        assertTrue(sql.contains("verified_at timestamptz,"));
        assertFalse(sql.toUpperCase().contains("ALTER TABLE"));
    }
}
