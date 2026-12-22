CREATE TABLE IF NOT EXISTS masque_couronnes (
    job_id uuid PRIMARY KEY,
    parcel_id text NOT NULL REFERENCES parcelle (parcel_id),
    image_width integer NOT NULL CHECK (image_width > 0),
    image_height integer NOT NULL CHECK (image_height > 0),
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS masque_couronnes_parcelle_idx
    ON masque_couronnes (parcel_id, created_at DESC);
