import json
from functools import partial

from conftest import FIX, T0

from haral import db
from haral.collect import Collector, tracks_from_json, tracks_to_json
from haral.detect import Point


class FakeSky:
    """Rejoue la trajectoire réelle de THY321, une position par relevé, puis l'avion au sol."""

    authenticated = True
    remaining = 3999

    def __init__(self):
        pts = json.loads((FIX / "istanbul_2026-12-11.json").read_text())["flights"]["THY321"]
        self.frames = [[("4bb281", "THY321", Point(T0 + 30 * i, la, lo, al))] for i, (la, lo, al) in enumerate(pts)]
        n = len(self.frames)
        self.frames += [[("4bb281", "THY321", Point(T0 + 30 * (n + k), 41.27, 28.727, None, True, 20))] for k in range(4)]
        self.i = 0

    def states(self, bbox):
        frame = self.frames[min(self.i, len(self.frames) - 1)]
        t = T0 + 30 * self.i
        self.i += 1
        return t, frame if self.i <= len(self.frames) else []


class Clock:
    def __init__(self):
        self.t = float(T0)

    def __call__(self):
        return self.t

    def sleep(self, s):
        self.t += s


def test_collector_saves_flight_and_event(pg_url, monkeypatch):
    monkeypatch.setattr("haral.collect.metar.fetch", lambda http: [])
    clock = Clock()
    sky = FakeSky()
    c = Collector(sky, None, partial(db.connect, pg_url), clock=clock, sleep=clock.sleep)
    c.run(minutes=30 * (len(sky.frames) + 12) / 60, interval=30)
    with db.connect(pg_url) as conn:
        flights = conn.execute("SELECT * FROM flights").fetchall()
        events = conn.execute("SELECT * FROM events").fetchall()
        state = db.load_state(conn)
    assert len(flights) == 1 and flights[0]["callsign"] == "THY321" and flights[0]["track"]
    assert [e["kind"] for e in events] == ["attente"]
    assert state["status"]["final"] and state["status"]["flights"] == 1


def test_tracks_round_trip():
    from haral.detect import Track

    t = Track("abc", "TEST", [Point(1, 41.0, 28.0, 1000.0, False, 90.0), Point(31, 41.1, 28.1, None, True, None)])
    back = tracks_from_json(json.loads(json.dumps(tracks_to_json({"abc": t}))))["abc"]
    assert back.callsign == "TEST" and back.points == t.points
