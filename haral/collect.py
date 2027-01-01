"""Collecteur : relève les avions autour d'Istanbul toutes les 30 s et enregistre les vols analysés.

Il tourne dans GitHub Actions, par tranches de quelques heures (voir .github/workflows/collect.yml).
La base n'est écrite que toutes les 20 minutes : sur l'offre gratuite de Neon, la base se met en
veille après 5 minutes sans requête, et chaque minute de réveil compte dans le quota mensuel.

Usage : python -m haral.collect [--minutes 300] [--interval 30]
"""

from __future__ import annotations

import argparse
import os
import time
from collections.abc import Callable

import httpx

from . import db, metar, review
from .detect import Point, Track, analyse
from .geo import BBOX
from .opensky import OpenSky, RateLimited

GONE_SECONDS = 300  # plus vu depuis 5 minutes : vol terminé
GROUND_SECONDS = 60  # au sol depuis 1 minute : vol terminé
KEEP_SECONDS = 2 * 3600  # une trace ne garde que les 2 dernières heures
FLUSH_SECONDS = int(os.environ.get("FLUSH_SECONDS", "1200"))
METAR_SECONDS = 1800


def finished(track: Track, now: int) -> bool:
    if now - track.last_t > GONE_SECONDS:
        return True
    ground = [p for p in track.points if p.ground]
    return bool(ground) and track.points[-1].ground and now - ground[0].t >= GROUND_SECONDS


def tracks_to_json(tracks: dict[str, Track]) -> dict:
    return {k: {"cs": t.callsign, "p": [[p.t, p.lat, p.lon, p.alt, int(p.ground), p.speed] for p in t.points]} for k, t in tracks.items()}


def tracks_from_json(data: dict) -> dict[str, Track]:
    out = {}
    for k, v in (data or {}).items():
        out[k] = Track(k, v.get("cs", ""), [Point(int(a[0]), a[1], a[2], a[3], bool(a[4]), a[5]) for a in v.get("p", [])])
    return out


class Collector:
    def __init__(self, sky: OpenSky, http: httpx.Client, connect: Callable, clock=time.time, sleep=time.sleep):
        self.sky, self.http, self.connect = sky, http, connect
        self.clock, self.sleep = clock, sleep
        self.tracks: dict[str, Track] = {}
        self.pending: list = []  # vols analysés pas encore écrits
        self.metars: list[dict] = []
        self.status = {"polls": 0, "errors": 0, "flights": 0, "events": 0, "last_error": None, "authenticated": sky.authenticated}
        self.last_metar = 0.0

    def poll(self) -> None:
        now, states = self.sky.states(BBOX)
        for icao24, cs, p in states:
            self.tracks.setdefault(icao24, Track(icao24)).add(p, cs)
        for k in list(self.tracks):
            t = self.tracks[k]
            if finished(t, now):
                del self.tracks[k]
                f = analyse(t)
                if f:
                    self.pending.append(f)
            else:
                t.points = [p for p in t.points if now - p.t <= KEEP_SECONDS]
        self.status.update(polls=self.status["polls"] + 1, last_poll=now, aircraft=len(self.tracks), credits_left=self.sky.remaining)

    def fetch_metar(self) -> None:
        try:
            self.metars.extend(metar.fetch(self.http))
        except (httpx.HTTPError, ValueError) as e:
            self.status["last_error"] = f"METAR : {e}"
        self.last_metar = self.clock()

    def flush(self, final: bool = False) -> None:
        conn = self.connect()
        try:
            for f in self.pending:
                if db.save_flight(conn, f) is not None:
                    self.status["flights"] += 1
                    self.status["events"] += len(f.events)
            self.pending.clear()
            db.save_metar(conn, self.metars)
            self.metars.clear()
            db.save_state(conn, {**self.status, "final": final}, tracks_to_json(self.tracks))
        finally:
            conn.close()

    def resume(self) -> None:
        conn = self.connect()
        try:
            db.migrate(conn)
            review.review(conn, days=2)  # au cas où le passage précédent tournait avec d'anciennes règles
            row = db.load_state(conn)
        finally:
            conn.close()
        if row and self.clock() - row["saved_at"].timestamp() < GONE_SECONDS * 2:
            self.tracks = tracks_from_json(row["tracks"])
            print(f"reprise de {len(self.tracks)} traces", flush=True)

    def run(self, minutes: float, interval: float) -> None:
        self.resume()
        end = self.clock() + minutes * 60
        last_flush = self.clock()
        while self.clock() < end:
            tick = self.clock()
            try:
                self.poll()
            except RateLimited as e:
                self.status["last_error"] = str(e)
                print(e, flush=True)
                self.sleep(min(e.retry_after, max(0, end - self.clock())))
                continue
            except (httpx.HTTPError, ValueError) as e:
                self.status["errors"] += 1
                self.status["last_error"] = f"OpenSky : {e}"
                print(f"erreur OpenSky : {e}", flush=True)
            if self.status["polls"] == 1:
                print(
                    f"premier relevé : {len(self.tracks)} avions dans la zone, crédits OpenSky restants : {self.sky.remaining}", flush=True
                )
            if self.clock() - self.last_metar >= METAR_SECONDS:
                self.fetch_metar()
            if self.clock() - last_flush >= FLUSH_SECONDS:
                self.flush()
                last_flush = self.clock()
                print(
                    f"{self.status['polls']} relevés, {len(self.tracks)} avions suivis, {self.status['flights']} arrivées, {self.status['events']} événements",
                    flush=True,
                )
            self.sleep(max(0, interval - (self.clock() - tick)))
        self.flush(final=True)
        print(
            f"fin : {self.status['polls']} relevés, {self.status['errors']} erreurs, {self.status['flights']} arrivées, {self.status['events']} événements",
            flush=True,
        )


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--minutes", type=float, default=300)
    ap.add_argument("--interval", type=float, default=30)
    args = ap.parse_args()
    with httpx.Client(headers={"User-Agent": "haral (github.com/Khadimrass/haral)"}) as http:
        sky = OpenSky(http)
        print("OpenSky :", "client API" if sky.authenticated else "anonyme (quota réduit)", flush=True)
        Collector(sky, http, db.connect).run(args.minutes, args.interval)


if __name__ == "__main__":
    main()
