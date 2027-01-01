"""Rapport de contrôle : arrivées et événements des dernières heures, lus dans la base.

Usage : python scripts/report.py [heures]
"""

import json
import sys

from haral import db
from haral.geo import AIRPORTS, km

hours = int(sys.argv[1]) if len(sys.argv) > 1 else 24
with db.connect() as conn:
    state = db.load_state(conn)
    if state:
        print("collecteur :", state["saved_at"].isoformat(), json.dumps(state["status"]))
    for r in conn.execute(
        "SELECT airport, count(*) n, round(sum(lost_minutes)::numeric, 1) lost FROM flights WHERE landed_at > now() - make_interval(hours => %s) GROUP BY airport",
        (hours,),
    ):
        print(f"arrivées {r['airport']} : {r['n']}, minutes perdues : {r['lost']}")
    for r in conn.execute(
        "SELECT date_trunc('hour', landed_at) h, count(*) n FROM flights WHERE landed_at > now() - make_interval(hours => %s) GROUP BY 1 ORDER BY 1",
        (hours,),
    ):
        print("  ", r["h"].strftime("%d/%m %H:00 UTC"), "#" * r["n"], r["n"])
    rows = conn.execute(
        """SELECT e.*, f.runway, f.track, f.landed_at FROM events e JOIN flights f ON f.id = e.flight_id
           WHERE e.rejected_at IS NULL AND e.start_at > now() - make_interval(hours => %s) ORDER BY e.start_at""",
        (hours,),
    ).fetchall()
    print(f"\n{len(rows)} événements")
    for e in rows:
        ap = AIRPORTS[e["airport"]]
        t = e["track"] or []
        d = km(e["lat"], e["lon"], ap.lat, ap.lon) if e["lat"] is not None else None
        first = t[0] if t else None
        print(
            f"#{e['id']} {e['kind']:<15} {e['callsign']:<8} {e['airport']} {e['start_at']:%d/%m %H:%M}→{e['end_at']:%H:%M} "
            f"{e['minutes']:>5} min, {e['loops']} boucle(s) {e['direction'] or ''}, {e['alt_min']}–{e['alt_max']} m, "
            f"centre à {d and round(d)} km, piste {e['runway']}, {len(t)} points, entrée à {first and first[3]} m, posé {e['landed_at']:%H:%M}"
        )
