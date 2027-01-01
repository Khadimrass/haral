"""API du site Haral : avions en direct, événements détectés, statistiques."""

from __future__ import annotations

import os
import statistics
import time
from collections import Counter, defaultdict
from datetime import UTC, datetime, timedelta, timezone
from pathlib import Path

import httpx
from fastapi import FastAPI, HTTPException, Query
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from . import db
from .geo import AIRPORTS, BBOX
from .opensky import OpenSky, RateLimited, live_aircraft

IST_TZ = timezone(timedelta(hours=3))  # heure de Turquie, sans changement d'heure
KINDS = ("attente", "tour", "remise_des_gaz")
LIVE_SECONDS = int(os.environ.get("LIVE_CACHE_SECONDS", "60"))
STATS_SECONDS = 300

app = FastAPI(title="Haral", docs_url="/api/docs", openapi_url="/api/openapi.json")
_http = httpx.Client(headers={"User-Agent": "haral (github.com/Khadimrass/haral)"})
_sky = OpenSky(_http)
_cache: dict[str, tuple[float, object]] = {}


def cached(key: str, seconds: int, fn):
    hit = _cache.get(key)
    if hit and time.time() - hit[0] < seconds:
        return hit[1]
    value = fn()
    _cache[key] = (time.time(), value)
    return value


def query(sql: str, params: tuple | dict = ()) -> list[dict]:
    if not os.environ.get("DATABASE_URL"):
        raise HTTPException(503, "Base de données non configurée (DATABASE_URL)")
    try:
        with db.connect() as conn:
            return conn.execute(sql, params).fetchall()
    except Exception as e:  # noqa: BLE001 - base en veille ou injoignable
        raise HTTPException(503, f"Base de données injoignable : {type(e).__name__}") from e


def iso(d: datetime | None) -> str | None:
    return d.astimezone(UTC).isoformat().replace("+00:00", "Z") if d else None


def event_json(r: dict) -> dict:
    return {
        "id": r["id"],
        "flight_id": r["flight_id"],
        "kind": r["kind"],
        "airport": r["airport"],
        "callsign": r["callsign"],
        "start": iso(r["start_at"]),
        "end": iso(r["end_at"]),
        "minutes": r["minutes"],
        "loops": r["loops"],
        "direction": r["direction"],
        "alt_min": r["alt_min"],
        "alt_max": r["alt_max"],
        "lat": r["lat"],
        "lon": r["lon"],
    }


@app.get("/api/health")
def health():
    out = {"ok": True, "opensky": "client API" if _sky.authenticated else "anonyme", "database": bool(os.environ.get("DATABASE_URL"))}
    if out["database"]:
        try:
            rows = query("SELECT saved_at, status FROM collector_state WHERE id = 1")
            if rows:
                out["collector"] = {"saved_at": iso(rows[0]["saved_at"]), **rows[0]["status"]}
        except HTTPException as e:
            out["database_error"] = e.detail
    return out


@app.get("/api/airports")
def airports():
    return [
        {
            "code": a.code,
            "icao": a.icao,
            "name": a.name,
            "lat": a.lat,
            "lon": a.lon,
            "runways": [{"name": r.name, "lat1": r.lat1, "lon1": r.lon1, "lat2": r.lat2, "lon2": r.lon2} for r in a.runways],
        }
        for a in AIRPORTS.values()
    ]


@app.get("/api/live")
def live():
    """Avions en vol dans la zone, mis en cache une minute pour ménager le quota OpenSky."""

    def fetch():
        try:
            t, _ = _sky.states(BBOX)
        except RateLimited as e:
            raise HTTPException(429, f"Quota OpenSky atteint, réessaie dans {e.retry_after} s") from e
        except httpx.HTTPError as e:
            raise HTTPException(502, f"OpenSky injoignable : {type(e).__name__}") from e
        return {"time": datetime.fromtimestamp(t, UTC).isoformat().replace("+00:00", "Z"), "aircraft": live_aircraft(_sky.raw)}

    hit = _cache.get("live-error")
    if hit and time.time() - hit[0] < 30:
        raise hit[1]  # une panne récente : on ne relance pas OpenSky à chaque visite
    try:
        return cached("live", LIVE_SECONDS, fetch)
    except HTTPException as e:
        _cache["live-error"] = (time.time(), e)
        raise


@app.get("/api/events")
def events(hours: int = Query(24, ge=1, le=24 * 31), kind: str | None = None, airport: str | None = None, with_tracks: bool = False):
    """Événements récents, du plus récent au plus ancien, avec la trace du vol si demandé."""

    def run():
        rows = query(
            f"""SELECT e.*, {"f.track" if with_tracks else "NULL AS track"}, f.runway, f.landed_at
                FROM events e JOIN flights f ON f.id = e.flight_id
                WHERE e.start_at >= now() - make_interval(hours => %(h)s) AND e.rejected_at IS NULL
                  AND (%(k)s::text IS NULL OR e.kind = %(k)s) AND (%(a)s::text IS NULL OR e.airport = %(a)s)
                ORDER BY e.start_at DESC LIMIT 200""",
            {"h": hours, "k": kind, "a": airport},
        )
        return [{**event_json(r), "runway": r["runway"], "landed_at": iso(r["landed_at"]), "track": r["track"]} for r in rows]

    return cached(f"events:{hours}:{kind}:{airport}:{with_tracks}", 60, run)


@app.get("/api/events/{event_id}")
def event(event_id: int):
    rows = query(
        """SELECT e.*, f.track, f.runway, f.landed_at, f.icao24, f.lost_minutes FROM events e JOIN flights f ON f.id = e.flight_id
           WHERE e.id = %s AND e.rejected_at IS NULL""",
        (event_id,),
    )
    if not rows:
        raise HTTPException(404, "Événement inconnu")
    r = rows[0]
    others = query(
        "SELECT * FROM events WHERE flight_id = %s AND id <> %s AND rejected_at IS NULL ORDER BY start_at", (r["flight_id"], event_id)
    )
    weather = query(
        """SELECT * FROM metar WHERE airport = %s AND obs_time BETWEEN %s - interval '45 minutes' AND %s + interval '15 minutes'
           ORDER BY obs_time DESC LIMIT 1""",
        (r["airport"], r["start_at"], r["start_at"]),
    )
    w = weather[0] if weather else None
    return {
        **event_json(r),
        "icao24": r["icao24"],
        "runway": r["runway"],
        "landed_at": iso(r["landed_at"]),
        "track": r["track"],
        "other_events": [event_json(o) for o in others],
        "metar": {
            **{k: w[k] for k in ("wind_dir", "wind_kt", "gust_kt", "visibility_m", "crosswind_kt", "thunder", "raw")},
            "obs_time": iso(w["obs_time"]),
        }
        if w
        else None,
    }


def correlations(hours: list[dict]) -> list[dict]:
    """Événements par heure selon la météo et le trafic, comparés aux autres heures."""
    if not hours:
        return []
    busy = statistics.quantiles([h["arrivals"] for h in hours], n=4)[2] if len(hours) >= 4 else None
    rules = [
        ("visibility", "Visibilité sous 1 500 m", lambda h: h["visibility_m"] is not None and h["visibility_m"] < 1500),
        ("crosswind", "Vent de travers de plus de 15 kt", lambda h: h["crosswind_kt"] is not None and h["crosswind_kt"] > 15),
        (
            "busy",
            f"Plus de {busy:g} arrivées dans l'heure" if busy is not None else "Heures les plus chargées",
            lambda h: busy is not None and h["arrivals"] > busy,
        ),
        ("thunder", "Orage signalé", lambda h: bool(h["thunder"])),
    ]
    out = []
    for key, label, test in rules:
        yes = [h["events"] for h in hours if test(h)]
        no = [h["events"] for h in hours if not test(h)]
        out.append(
            {
                "key": key,
                "label": label,
                "hours_with": len(yes),
                "rate_with": round(sum(yes) / len(yes), 2) if yes else None,
                "rate_without": round(sum(no) / len(no), 2) if no else None,
            }
        )
    return out


def peak(evs: list[dict]) -> dict | None:
    """L'heure avec le plus d'attentes, et les jours d'où elles viennent à l'aéroport le plus touché.

    None si aucune heure ne se détache : rien sur la période, ou plusieurs heures à égalité.
    """
    held = [(e["airport"], e["start_at"].astimezone(IST_TZ)) for e in evs if e["kind"] in ("attente", "tour")]
    ranking = Counter(t.hour for _, t in held).most_common(2)
    if not ranking or (len(ranking) > 1 and ranking[0][1] == ranking[1][1]):
        return None
    hour, total = ranking[0]
    airport, count = Counter(ap for ap, t in held if t.hour == hour).most_common(1)[0]
    days = Counter(t.date().isoformat() for ap, t in held if t.hour == hour and ap == airport)
    return {
        "hour": hour,
        "total": total,
        "airport": airport,
        "count": count,
        "days": [{"date": d, "count": n} for d, n in sorted(days.items(), key=lambda x: (-x[1], x[0]))],
    }


@app.get("/api/stats")
def stats(days: int = Query(7, ge=1, le=90)):
    def run():
        since = datetime.now(UTC) - timedelta(days=days)
        flights = query("SELECT airport, landed_at, lost_minutes FROM flights WHERE landed_at >= %s", (since,))
        evs = query("SELECT * FROM events WHERE start_at >= %s AND rejected_at IS NULL ORDER BY minutes DESC", (since,))
        metars = query("SELECT * FROM metar WHERE obs_time >= %s ORDER BY obs_time", (since,))

        by_hour = {ap: [0] * 24 for ap in AIRPORTS}
        by_kind = {k: 0 for k in KINDS}
        for e in evs:
            by_kind[e["kind"]] = by_kind.get(e["kind"], 0) + 1
            if e["kind"] in ("attente", "tour"):
                by_hour[e["airport"]][e["start_at"].astimezone(IST_TZ).hour] += 1

        lost_by_day: dict[str, dict[str, float]] = defaultdict(lambda: {ap: 0.0 for ap in AIRPORTS})
        arrivals_by_day: dict[str, dict[str, int]] = defaultdict(lambda: {ap: 0 for ap in AIRPORTS})
        for f in flights:
            d = f["landed_at"].astimezone(IST_TZ).date().isoformat()
            lost_by_day[d][f["airport"]] += f["lost_minutes"]
            arrivals_by_day[d][f["airport"]] += 1

        # Heures (aéroport, heure UTC) : arrivées, événements d'attente, dernière observation METAR.
        buckets: dict[tuple, dict] = {}

        def bucket(ap: str, t: datetime) -> dict:
            k = (ap, t.replace(minute=0, second=0, microsecond=0))
            return buckets.setdefault(k, {"arrivals": 0, "events": 0, "visibility_m": None, "crosswind_kt": None, "thunder": False})

        for f in flights:
            bucket(f["airport"], f["landed_at"])["arrivals"] += 1
        for e in evs:
            if e["kind"] in ("attente", "tour"):
                bucket(e["airport"], e["start_at"])["events"] += 1
        for m in metars:
            b = bucket(m["airport"], m["obs_time"])
            b.update(visibility_m=m["visibility_m"], crosswind_kt=m["crosswind_kt"], thunder=b["thunder"] or m["thunder"])
        observed = [b for b in buckets.values() if b["arrivals"] > 0]

        today = datetime.now(IST_TZ).date().isoformat()
        today_hours = [0] * 24
        for e in evs:
            st = e["start_at"].astimezone(IST_TZ)
            if st.date().isoformat() == today and e["kind"] in ("attente", "tour"):
                today_hours[st.hour] += 1
        today_events = [e for e in evs if e["start_at"].astimezone(IST_TZ).date().isoformat() == today]
        return {
            "days": days,
            "since": iso(since),
            "arrivals": len(flights),
            "events_by_kind": by_kind,
            "by_hour": by_hour,
            "peak": peak(evs),
            "days_list": [
                {"date": d, "lost_minutes": {k: round(v, 1) for k, v in lost_by_day[d].items()}, "arrivals": arrivals_by_day[d]}
                for d in sorted(lost_by_day)
            ],
            "correlations": correlations(observed),
            "hours_observed": len(observed),
            "longest": [event_json(e) for e in evs if e["kind"] in ("attente", "tour")][:10],
            "today": {
                "date": today,
                "events": {ap: sum(1 for e in today_events if e["airport"] == ap and e["kind"] in ("attente", "tour")) for ap in AIRPORTS},
                "go_arounds": sum(1 for e in today_events if e["kind"] == "remise_des_gaz"),
                "lost_minutes": round(sum(e["minutes"] for e in today_events), 1),
                "busiest_hour": max(range(24), key=lambda h: today_hours[h]) if any(today_hours) else None,
            },
        }

    return cached(f"stats:{days}", STATS_SECONDS, run)


# Site React construit (frontend/dist), servi par la même application.
WEB_DIR = Path(os.environ.get("WEB_DIR", Path(__file__).resolve().parent.parent / "frontend" / "dist"))
if (WEB_DIR / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=WEB_DIR / "assets"), name="assets")


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str):
    if path.startswith("api/"):
        raise HTTPException(404)
    f = WEB_DIR / path
    if path and f.is_file() and WEB_DIR in f.resolve().parents:
        return FileResponse(f)
    index = WEB_DIR / "index.html"
    if index.is_file():
        # La page est revérifiée à chaque visite : une nouvelle version se voit tout de suite.
        return FileResponse(index, headers={"Cache-Control": "no-cache"})
    raise HTTPException(404, "Site non construit")
