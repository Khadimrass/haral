"""Observations météo des aéroports (METAR), via l'API d'aviationweather.gov (NOAA)."""

from __future__ import annotations

import math
import re

import httpx

from .geo import AIRPORTS, runway_headings, turn

URL = "https://aviationweather.gov/api/data/metar"
STATIONS = {ap.icao: ap.code for ap in AIRPORTS.values()}


def visibility_m(raw: str) -> int | None:
    """Visibilité en mètres lue dans le METAR brut (groupe de 4 chiffres, 9999 = 10 km ou plus)."""
    if " CAVOK" in raw:
        return 10000
    m = re.search(r"(?:KT|MPS) (?:\d{3}V\d{3} )?(\d{4})(?:NDV)?\b", raw)
    if not m:
        return None
    v = int(m.group(1))
    return 10000 if v == 9999 else v


def crosswind(wdir: int | None, wspd: int | None, airport: str) -> int | None:
    """Vent de travers en nœuds sur la piste la mieux orientée (le plus petit des vents de travers)."""
    if wdir is None or wspd is None:
        return None
    best = None
    for rw in AIRPORTS[airport].runways:
        for h in runway_headings(rw):
            x = abs(wspd * math.sin(math.radians(turn(h, wdir))))
            best = x if best is None else min(best, x)
    return round(best) if best is not None else None


def parse(item: dict) -> dict | None:
    code = STATIONS.get(item.get("icaoId", ""))
    if not code or not item.get("obsTime"):
        return None
    raw = item.get("rawOb") or ""
    wdir = item.get("wdir")
    wdir = wdir if isinstance(wdir, int) else None  # « VRB » : direction variable
    wspd = item.get("wspd") if isinstance(item.get("wspd"), int) else None
    return {
        "airport": code,
        "obs_time": int(item["obsTime"]),
        "wind_dir": wdir,
        "wind_kt": wspd,
        "gust_kt": item.get("wgst") if isinstance(item.get("wgst"), int) else None,
        "visibility_m": visibility_m(raw),
        "crosswind_kt": crosswind(wdir, wspd, code),
        "thunder": bool(re.search(r"\b(?:\+|-|VC)?TS", raw)),
        "raw": raw,
    }


def fetch(client: httpx.Client) -> list[dict]:
    r = client.get(URL, params={"ids": ",".join(STATIONS), "format": "json"}, timeout=30)
    r.raise_for_status()
    return [m for m in (parse(i) for i in r.json()) if m]
