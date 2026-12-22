"""Aéroports, pistes et calculs de distance.

Coordonnées, altitudes et pistes : OurAirports (domaine public),
https://github.com/davidmegginson/ourairports-data.
"""

from __future__ import annotations

import math
from dataclasses import dataclass

# Zone surveillée : environ 2,2° × 3° autour d'Istanbul. Moins de 25 degrés carrés,
# soit 1 crédit OpenSky par requête.
BBOX = {"lamin": 40.0, "lamax": 42.2, "lomin": 27.5, "lomax": 30.5}


@dataclass(frozen=True)
class Runway:
    name: str  # « 17L/35R »
    lat1: float
    lon1: float
    lat2: float
    lon2: float


@dataclass(frozen=True)
class Airport:
    code: str  # IATA
    icao: str
    name: str
    lat: float
    lon: float
    elevation_m: float
    runways: tuple[Runway, ...]


AIRPORTS: dict[str, Airport] = {
    "IST": Airport(
        "IST",
        "LTFM",
        "Istanbul",
        41.274874,
        28.732136,
        99.1,
        (
            Runway("17L/35R", 41.298828, 28.727039, 41.261921, 28.727760),
            Runway("17R/35L", 41.298801, 28.724500, 41.261902, 28.725299),
            Runway("16L/34R", 41.298599, 28.709200, 41.264900, 28.709900),
            Runway("16R/34L", 41.298599, 28.706751, 41.264839, 28.707411),
            Runway("18/36", 41.289799, 28.756201, 41.262199, 28.756701),
            Runway("09/27", 41.253693, 28.766272, 41.254063, 28.800018),
        ),
    ),
    "SAW": Airport(
        "SAW",
        "LTFJ",
        "Istanbul Sabiha Gökçen",
        40.898602,
        29.309200,
        95.1,
        (
            Runway("06L/24R", 40.892700, 29.293400, 40.904400, 29.325001),
            Runway("06R/24L", 40.884846, 29.302591, 40.898762, 29.340384),
        ),
    ),
}


def km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Distance orthodromique en kilomètres."""
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp, dl = p2 - p1, math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


def bearing(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Cap vrai de 1 vers 2, en degrés (0 = nord)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    x = math.sin(dl) * math.cos(p2)
    y = math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl)
    return (math.degrees(math.atan2(x, y)) + 360) % 360


def turn(h1: float, h2: float) -> float:
    """Virage signé de h1 vers h2, entre -180 et 180 (positif : vers la droite)."""
    return (h2 - h1 + 180) % 360 - 180


def nearest_airport(lat: float, lon: float) -> tuple[Airport, float]:
    best = min(AIRPORTS.values(), key=lambda a: km(lat, lon, a.lat, a.lon))
    return best, km(lat, lon, best.lat, best.lon)


def runway_headings(rw: Runway) -> tuple[float, float]:
    """Les deux caps vrais d'une piste."""
    h = bearing(rw.lat1, rw.lon1, rw.lat2, rw.lon2)
    return h, (h + 180) % 360


def landing_runway(ap: Airport, lat: float, lon: float, heading: float) -> str | None:
    """Piste la plus probable d'un atterrissage, d'après la dernière position et le cap.

    Le sens donne le numéro : un avion qui se pose cap 177° utilise le côté « 17 ».
    """
    best, best_score = None, None
    for rw in ap.runways:
        mid_lat, mid_lon = (rw.lat1 + rw.lat2) / 2, (rw.lon1 + rw.lon2) / 2
        for side, h in zip(rw.name.split("/"), runway_headings(rw), strict=True):
            off = abs(turn(h, heading))
            if off > 30:
                continue
            # Écart latéral à l'axe : distance au milieu × sinus de l'angle entre l'axe et la direction du point.
            d = km(lat, lon, mid_lat, mid_lon)
            lateral = d * abs(math.sin(math.radians(turn(h, bearing(lat, lon, mid_lat, mid_lon)))))
            score = lateral + off / 30
            if best_score is None or score < best_score:
                best, best_score = side, score
    return best
