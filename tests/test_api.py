from datetime import UTC, datetime

import pytest
from conftest import real_track
from fastapi.testclient import TestClient

from haral import api, db
from haral.detect import analyse


@pytest.fixture
def client(pg_url, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", pg_url)
    api._cache.clear()
    with db.connect(pg_url) as conn:
        db.migrate(conn)
        now = int(datetime.now(UTC).timestamp())
        landed = {}
        for cs, shift in (("THY321", 3600), ("THY5EK", 7200), ("THY5UJ", 10800)):
            t = real_track(cs)
            base = t.points[0].t
            for p in t.points:
                p.t = now - shift + (p.t - base)
            f = analyse(t)
            landed[cs] = f.landed_at
            db.save_flight(conn, f)
        db.save_metar(
            conn,
            [
                {
                    "airport": "IST",
                    "obs_time": landed["THY321"],
                    "wind_dir": 180,
                    "wind_kt": 10,
                    "gust_kt": None,
                    "visibility_m": 800,
                    "crosswind_kt": 0,
                    "thunder": False,
                    "raw": "METAR LTFM ... 0800 FG",
                }
            ],
        )
    return TestClient(api.app)


def test_events_and_event_page(client):
    evs = client.get("/api/events?hours=12&with_tracks=true").json()
    assert sorted(e["kind"] for e in evs) == ["attente", "remise_des_gaz", "tour"]
    hold = next(e for e in evs if e["kind"] == "attente")
    assert hold["track"] and hold["callsign"] == "THY321"
    page = client.get(f"/api/events/{hold['id']}").json()
    assert page["runway"] == "17L" and page["loops"] == 2 and len(page["track"]) > 30
    assert client.get("/api/events/999999").status_code == 404


def test_stats(client):
    s = client.get("/api/stats?days=7").json()
    assert s["arrivals"] == 3
    assert s["events_by_kind"] == {"attente": 1, "tour": 1, "remise_des_gaz": 1}
    assert sum(s["by_hour"]["IST"]) == 2 and sum(s["by_hour"]["SAW"]) == 0
    assert s["longest"][0]["kind"] in ("attente", "tour")
    vis = next(c for c in s["correlations"] if c["key"] == "visibility")
    assert vis["hours_with"] == 1


def test_live_uses_cache(monkeypatch):
    api._cache.clear()
    calls = []

    def fake_states(bbox):
        calls.append(1)
        api._sky.raw = [["4bb281", "THY321 ", "Turkey", 1, 1, 28.8, 41.5, 1250.0, False, 95.0, 270.0, 0, None, 1300.0, None, False, 0]]
        return 1797021182, []

    monkeypatch.setattr(api._sky, "states", fake_states)
    c = TestClient(api.app)
    a = c.get("/api/live").json()
    c.get("/api/live")
    assert len(calls) == 1
    assert a["aircraft"] == [{"icao24": "4bb281", "callsign": "THY321", "lat": 41.5, "lon": 28.8, "alt": 1250, "heading": 270, "speed": 95}]


def test_health_without_database(monkeypatch):
    monkeypatch.delenv("DATABASE_URL", raising=False)
    assert TestClient(api.app).get("/api/health").json()["database"] is False
