"""Accès à la base Postgres (Neon). L'adresse vient de la variable d'environnement DATABASE_URL."""

from __future__ import annotations

import os
from datetime import UTC, datetime
from importlib import resources

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .detect import Flight


def ts(t: int) -> datetime:
    return datetime.fromtimestamp(t, UTC)


def connect(url: str | None = None) -> psycopg.Connection:
    return psycopg.connect(url or os.environ["DATABASE_URL"], row_factory=dict_row, autocommit=True)


def migrate(conn: psycopg.Connection) -> None:
    conn.execute(resources.files("haral").joinpath("schema.sql").read_text())


def save_flight(conn: psycopg.Connection, f: Flight) -> int | None:
    """Enregistre un vol et ses événements. Renvoie l'id, ou None s'il était déjà là."""
    with conn.transaction():
        row = conn.execute(
            """INSERT INTO flights (icao24, callsign, airport, landed_at, runway, lost_minutes, track)
               VALUES (%s, %s, %s, %s, %s, %s, %s)
               ON CONFLICT (icao24, landed_at) DO NOTHING RETURNING id""",
            (f.icao24, f.callsign, f.airport, ts(f.landed_at), f.runway, f.lost_minutes, Jsonb(f.track) if f.events else None),
        ).fetchone()
        if row is None:
            return None
        for e in f.events:
            conn.execute(
                """INSERT INTO events (flight_id, kind, airport, callsign, start_at, end_at, minutes, loops, direction, alt_min, alt_max, lat, lon)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                (
                    row["id"],
                    e.kind,
                    f.airport,
                    f.callsign,
                    ts(e.start),
                    ts(e.end),
                    e.minutes,
                    e.loops,
                    e.direction,
                    e.alt_min,
                    e.alt_max,
                    e.lat,
                    e.lon,
                ),
            )
        return row["id"]


def save_metar(conn: psycopg.Connection, items: list[dict]) -> int:
    n = 0
    for m in items:
        cur = conn.execute(
            """INSERT INTO metar (airport, obs_time, wind_dir, wind_kt, gust_kt, visibility_m, crosswind_kt, thunder, raw)
               VALUES (%(airport)s, %(obs)s, %(wind_dir)s, %(wind_kt)s, %(gust_kt)s, %(visibility_m)s, %(crosswind_kt)s, %(thunder)s, %(raw)s)
               ON CONFLICT DO NOTHING""",
            {**m, "obs": ts(m["obs_time"])},
        )
        n += cur.rowcount
    return n


def save_state(conn: psycopg.Connection, status: dict, tracks: dict) -> None:
    conn.execute(
        """INSERT INTO collector_state (id, saved_at, status, tracks) VALUES (1, now(), %s, %s)
           ON CONFLICT (id) DO UPDATE SET saved_at = excluded.saved_at, status = excluded.status, tracks = excluded.tracks""",
        (Jsonb(status), Jsonb(tracks)),
    )


def load_state(conn: psycopg.Connection) -> dict | None:
    return conn.execute("SELECT saved_at, status, tracks FROM collector_state WHERE id = 1").fetchone()
