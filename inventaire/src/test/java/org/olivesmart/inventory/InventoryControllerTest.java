package org.olivesmart.inventory;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.server.ResponseStatusException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class InventoryControllerTest {
    private final JdbcClient db = mock(JdbcClient.class);
    private final JdbcClient.StatementSpec statement = mock(JdbcClient.StatementSpec.class);
    private final CountingResults counting = mock(CountingResults.class);
    private final InventoryController controller = new InventoryController(db, new ObjectMapper(), counting);

    @Test
    void rejectsParcelWithoutAnIdentifierOrName() {
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> controller.saveParcel(" ", new InventoryController.ParcelInput("Parcelle", null)))
                .getStatusCode());
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> controller.saveParcel("parcelle-a", new InventoryController.ParcelInput(" ", null)))
                .getStatusCode());
    }

    @Test
    void rejectsUnsupportedParcelGeometryBeforeWriting() throws Exception {
        var point = new ObjectMapper().readTree("{\"type\":\"Point\",\"coordinates\":[-5,34]}");
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ResponseStatusException.class,
                () -> controller.saveParcel("parcelle-a", new InventoryController.ParcelInput("Parcelle A", point)))
                .getStatusCode());
    }

    @Test
    void savesParcelWithoutGeometry() {
        when(db.sql(anyString())).thenReturn(statement);
        when(statement.param(org.mockito.ArgumentMatchers.nullable(Object.class))).thenReturn(statement);
        when(statement.update()).thenReturn(1);

        controller.saveParcel("parcelle-a", new InventoryController.ParcelInput("Parcelle A", null));

        verify(statement).update();
    }
}
