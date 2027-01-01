-- Haral : schéma de la base (Postgres, Neon). Idempotent : peut être rejoué à chaque démarrage.

CREATE TABLE IF NOT EXISTS flights (
    id            bigserial PRIMARY KEY,
    icao24        text        NOT NULL,
    callsign      text        NOT NULL DEFAULT '',
    airport       text        NOT NULL,              -- IST ou SAW
    landed_at     timestamptz NOT NULL,
    runway        text,
    lost_minutes  real        NOT NULL DEFAULT 0,
    track         jsonb,                              -- gardée seulement pour les vols avec un événement
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (icao24, landed_at)
);
CREATE INDEX IF NOT EXISTS flights_landed ON flights (landed_at);

CREATE TABLE IF NOT EXISTS events (
    id         bigserial PRIMARY KEY,
    flight_id  bigint      NOT NULL REFERENCES flights (id) ON DELETE CASCADE,
    kind       text        NOT NULL,                  -- attente | tour | remise_des_gaz
    airport    text        NOT NULL,
    callsign   text        NOT NULL DEFAULT '',
    start_at   timestamptz NOT NULL,
    end_at     timestamptz NOT NULL,
    minutes    real        NOT NULL,
    loops      int         NOT NULL DEFAULT 0,
    direction  text,
    alt_min    int,
    alt_max    int,
    lat        double precision,
    lon        double precision
);
-- Événement écarté par une relecture (haral/review.py) : gardé en base, plus montré ni compté.
ALTER TABLE events ADD COLUMN IF NOT EXISTS rejected_at timestamptz;
CREATE INDEX IF NOT EXISTS events_start ON events (start_at);

CREATE TABLE IF NOT EXISTS metar (
    airport       text        NOT NULL,
    obs_time      timestamptz NOT NULL,
    wind_dir      int,
    wind_kt       int,
    gust_kt       int,
    visibility_m  int,
    crosswind_kt  int,
    thunder       boolean     NOT NULL DEFAULT false,
    raw           text        NOT NULL,
    PRIMARY KEY (airport, obs_time)
);

-- Une seule ligne : l'état du collecteur (traces en cours, pour reprendre après un redémarrage).
CREATE TABLE IF NOT EXISTS collector_state (
    id        int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    saved_at  timestamptz NOT NULL,
    status    jsonb       NOT NULL,
    tracks    jsonb       NOT NULL
);
