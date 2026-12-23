-- À examiner et approuver avant application. Ne modifie aucune table existante.
CREATE TABLE IF NOT EXISTS prediction_variete (
    parcel_id text NOT NULL,
    tree_id text NOT NULL,
    variety text NOT NULL CHECK (variety IN ('Haouzia', 'Languedoc', 'Menara')),
    confidence double precision NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    confidence_threshold double precision NOT NULL CHECK (confidence_threshold >= 0 AND confidence_threshold <= 1),
    status text NOT NULL CHECK (status IN ('sur', 'incertain')),
    predicted_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (parcel_id, tree_id)
);

CREATE TABLE IF NOT EXISTS verification_variete (
    parcel_id text NOT NULL,
    tree_id text NOT NULL,
    verified_variety text CHECK (verified_variety IS NULL OR verified_variety IN ('Haouzia', 'Languedoc', 'Menara')),
    verified_by text,
    verified_at timestamptz,
    queued_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (parcel_id, tree_id),
    FOREIGN KEY (parcel_id, tree_id) REFERENCES prediction_variete (parcel_id, tree_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS prediction_variete_parcelle_idx
    ON prediction_variete (parcel_id, variety);
CREATE INDEX IF NOT EXISTS verification_variete_file_idx
    ON verification_variete (queued_at);
