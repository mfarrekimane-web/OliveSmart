package org.olivesmart.inventory;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.UUID;

@RestController
class InventoryController {
    private final JdbcClient db;
    private final ObjectMapper json;
    private final CountingResults counting;

    InventoryController(JdbcClient db, ObjectMapper json, CountingResults counting) {
        this.db = db;
        this.json = json;
        this.counting = counting;
    }

    record ParcelInput(String name, JsonNode geometry) {}
    record TreeInput(Double longitude, Double latitude) {}
    record Tree(String treeId, String parcelId, Double longitude, Double latitude) {}
    record ImportResult(int total, int inserted) {}

    @PutMapping("/api/inventory/parcels/{parcelId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void saveParcel(@PathVariable String parcelId, @RequestBody ParcelInput parcel) {
        requireValue(parcelId);
        requireValue(parcel.name());
        var geometry = parcel.geometry();
        if (geometry != null && !geometry.isNull()
                && !List.of("Polygon", "MultiPolygon").contains(geometry.path("type").asText())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contour Polygon ou MultiPolygon attendu");
        }
        try {
            db.sql("""
                    INSERT INTO parcelle (parcel_id, nom, geometrie)
                    VALUES (?, ?, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON(cast(? as text)), 4326)))
                    ON CONFLICT (parcel_id) DO UPDATE SET nom=EXCLUDED.nom, geometrie=EXCLUDED.geometrie
                    """).param(parcelId).param(parcel.name()).param(geometry == null || geometry.isNull() ? null : geometry.toString())
                    .update();
        } catch (DataIntegrityViolationException error) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Contour de parcelle invalide", error);
        }
    }

    @PutMapping("/api/inventory/parcels/{parcelId}/trees/{treeId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void saveTree(@PathVariable String parcelId, @PathVariable String treeId, @RequestBody TreeInput tree) {
        requireParcel(parcelId);
        requireValue(treeId);
        Double longitude = tree.longitude();
        Double latitude = tree.latitude();
        if ((longitude == null) != (latitude == null)
                || (longitude != null && (!inRange(longitude, 180) || !inRange(latitude, 90)))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Coordonnées longitude et latitude invalides");
        }
        int changed = db.sql("""
                INSERT INTO arbre (tree_id, parcel_id, position)
                VALUES (?, ?, ST_SetSRID(ST_MakePoint(cast(? as double precision), cast(? as double precision)),4326))
                ON CONFLICT (tree_id) DO UPDATE SET position=EXCLUDED.position WHERE arbre.parcel_id=EXCLUDED.parcel_id
                """).param(treeId).param(parcelId).param(longitude).param(latitude).update();
        if (changed == 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "L’arbre appartient à une autre parcelle");
        }
    }

    @GetMapping("/api/inventory/parcels/{parcelId}/trees")
    List<Tree> trees(@PathVariable String parcelId) {
        requireParcel(parcelId);
        return db.sql("""
                SELECT tree_id, ST_X(position) AS longitude, ST_Y(position) AS latitude
                FROM arbre WHERE parcel_id=? ORDER BY tree_id
                """).param(parcelId).query((row, number) -> new Tree(row.getString("tree_id"), parcelId,
                row.getObject("longitude", Double.class), row.getObject("latitude", Double.class))).list();
    }

    @GetMapping("/api/inventory/parcels/{parcelId}/geojson")
    JsonNode geojson(@PathVariable String parcelId) throws Exception {
        requireParcel(parcelId);
        String value = db.sql("""
                SELECT jsonb_build_object('type','FeatureCollection',
                  'features', coalesce(jsonb_agg(feature ORDER BY ordering, feature->>'id'), '[]'::jsonb))::text
                FROM (
                  SELECT 0 AS ordering, jsonb_build_object('type','Feature','id',parcel_id,
                    'geometry',ST_AsGeoJSON(geometrie)::jsonb,
                    'properties',jsonb_build_object('kind','parcel','parcelId',parcel_id,'name',nom)) AS feature
                  FROM parcelle WHERE parcel_id=? AND geometrie IS NOT NULL
                  UNION ALL
                  SELECT 1, jsonb_build_object('type','Feature','id',tree_id,
                    'geometry',ST_AsGeoJSON(position)::jsonb,
                    'properties',jsonb_build_object('kind','tree','parcelId',parcel_id,'treeId',tree_id))
                  FROM arbre WHERE parcel_id=? AND position IS NOT NULL
                ) AS features
                """).param(parcelId).param(parcelId).query(String.class).single();
        return json.readTree(value);
    }

    @PostMapping("/api/inventory/parcels/{parcelId}/counting-jobs/{jobId}")
    @Transactional
    ImportResult importCountingJob(@PathVariable String parcelId, @PathVariable UUID jobId) {
        requireParcel(parcelId);
        int count = counting.countCompletedJob(parcelId, jobId);
        return new ImportResult(count, insertCountingTrees(db, parcelId, jobId, count));
    }

    record CountingImport(String parcelId) {}

    @PostMapping("/internal/inventory/counting-jobs/{jobId}")
    @Transactional
    ImportResult importFromDetection(@RequestBody CountingImport request, @PathVariable UUID jobId) {
        requireValue(request.parcelId());
        return registerCountingJob(request.parcelId(), jobId, counting.countJobReadyForImport(request.parcelId(), jobId));
    }

    private ImportResult registerCountingJob(String parcelId, UUID jobId, int count) {
        db.sql("""
                INSERT INTO parcelle (parcel_id, nom) VALUES (?, ?)
                ON CONFLICT (parcel_id) DO NOTHING
                """).param(parcelId).param(parcelId).update();
        return new ImportResult(count, insertCountingTrees(db, parcelId, jobId, count));
    }

    static int insertCountingTrees(JdbcClient db, String parcelId, UUID jobId, int count) {
        return db.sql("""
                INSERT INTO arbre (tree_id, parcel_id)
                SELECT cast(? as text) || ':' || number, ? FROM generate_series(1, cast(? as integer)) AS number
                ON CONFLICT (tree_id) DO NOTHING
                """).param(jobId.toString()).param(parcelId).param(count).update();
    }

    private void requireParcel(String parcelId) {
        if (db.sql("SELECT 1 FROM parcelle WHERE parcel_id=?").param(parcelId).query(Integer.class).optional().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Parcelle introuvable");
        }
    }

    private static void requireValue(String value) {
        if (value == null || value.isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Valeur obligatoire");
        }
    }

    private static boolean inRange(double value, double limit) {
        return Double.isFinite(value) && Math.abs(value) <= limit;
    }
}
