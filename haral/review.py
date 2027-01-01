"""Relecture des remises des gaz déjà enregistrées, avec les règles de détection actuelles.

Une remise des gaz qui n'est plus confirmée est écartée : elle garde sa ligne dans la base, avec la
date dans events.rejected_at, mais le site ne la montre plus et ne la compte plus. Rien n'est supprimé :
remettre rejected_at à NULL la fait revenir.

Usage : python -m haral.review [--days 45] [--dry-run]
"""

from __future__ import annotations

import argparse

import psycopg

from . import db
from .detect import Point, drop_impossible, go_around
from .geo import AIRPORTS

REVIEW_DAYS = 45


def still_a_go_around(track: list[list[float]], airport: str) -> bool:
    """La trace enregistrée est déjà passée par le filtre médian : on ne l'applique pas une seconde fois."""
    points = [Point(int(t), lat, lon, alt) for t, lat, lon, alt in track]
    return go_around(points, drop_impossible(points), AIRPORTS[airport]) is not None


def review(conn: psycopg.Connection, days: int = REVIEW_DAYS, dry_run: bool = False) -> list[dict]:
    """Écarte les remises des gaz qui ne tiennent plus. Renvoie les événements concernés."""
    rows = conn.execute(
        """SELECT e.id, e.flight_id, e.airport, e.callsign, e.start_at, e.minutes, e.alt_min, f.track
           FROM events e JOIN flights f ON f.id = e.flight_id
           WHERE e.kind = 'remise_des_gaz' AND e.rejected_at IS NULL AND f.track IS NOT NULL
             AND e.start_at >= now() - make_interval(days => %s) ORDER BY e.start_at""",
        (days,),
    ).fetchall()
    wrong = [r for r in rows if not still_a_go_around(r["track"], r["airport"])]
    if not dry_run:
        for r in wrong:
            with conn.transaction():
                conn.execute("UPDATE events SET rejected_at = now() WHERE id = %s", (r["id"],))
                conn.execute(
                    """UPDATE flights SET lost_minutes =
                         (SELECT coalesce(sum(minutes), 0) FROM events WHERE flight_id = %(f)s AND rejected_at IS NULL)
                       WHERE id = %(f)s""",
                    {"f": r["flight_id"]},
                )
    print(f"{len(rows)} remises des gaz relues, {len(wrong)} écartées{' (essai, rien n’est écrit)' if dry_run else ''}", flush=True)
    for r in wrong:
        print(
            f"  #{r['id']} {r['callsign']} {r['airport']} {r['start_at']:%d/%m %H:%M} UTC, {r['minutes']} min, {r['alt_min']} m", flush=True
        )
    return wrong


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--days", type=int, default=REVIEW_DAYS)
    ap.add_argument("--dry-run", action="store_true")
    args = ap.parse_args()
    with db.connect() as conn:
        db.migrate(conn)
        review(conn, args.days, args.dry_run)


if __name__ == "__main__":
    main()
