BEGIN;

CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS parcelle (
    parcel_id text PRIMARY KEY CHECK (btrim(parcel_id) <> ''),
    nom text NOT NULL CHECK (btrim(nom) <> ''),
    geometrie geometry(MultiPolygon, 4326),
    CHECK (geometrie IS NULL OR (NOT ST_IsEmpty(geometrie) AND ST_IsValid(geometrie)))
);

CREATE TABLE IF NOT EXISTS arbre (
    tree_id text PRIMARY KEY CHECK (btrim(tree_id) <> ''),
    parcel_id text NOT NULL REFERENCES parcelle (parcel_id),
    position geometry(Point, 4326),
    CHECK (position IS NULL OR (
        NOT ST_IsEmpty(position)
        AND ST_X(position) BETWEEN -180 AND 180
        AND ST_Y(position) BETWEEN -90 AND 90
    ))
);

CREATE INDEX IF NOT EXISTS parcelle_geometrie_idx ON parcelle USING gist (geometrie);
CREATE INDEX IF NOT EXISTS arbre_position_idx ON arbre USING gist (position);
CREATE INDEX IF NOT EXISTS arbre_parcelle_idx ON arbre (parcel_id);

COMMIT;
