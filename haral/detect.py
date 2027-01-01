"""Détection des attentes, des tours supplémentaires et des remises des gaz.

Une trajectoire est analysée quand le vol est terminé : l'avion s'est posé, ou n'a plus été vu
depuis plusieurs minutes. Seuls les vols qui se posent à IST ou à SAW sont gardés.

Les règles, volontairement simples et lisibles :

- Boucle : le cap (calculé à partir des positions, pas celui que l'avion déclare) tourne de
  330° ou plus, dans le même sens, en 15 minutes au plus, sous 7 000 m et à moins de 120 km
  de l'aéroport d'arrivée. Les boucles comptées ne se chevauchent pas.
- Attente : deux boucles ou plus. Tour supplémentaire : une seule boucle.
- Remise des gaz : à moins de 20 km de l'aéroport, l'avion descend sous 800 m au-dessus
  de la piste, puis remonte d'au moins 400 m avant de se poser. Les virages qui suivent
  (le circuit pour revenir) ne comptent pas comme des boucles.

OpenSky renvoie parfois des altitudes fausses, isolées (1 250 m, 3 080 m, 1 250 m) ou répétées
sur plusieurs relevés (838 m, 10 973 m, 10 973 m, 373 m). Elles sont écartées en deux temps :

1. Seule la plus longue suite d'altitudes qu'un avion peut vraiment enchaîner est gardée
   (30 m/s au plus en montée ou en descente) ; les autres sont interpolées.
2. Un filtre médian sur trois points lisse ce qui reste.

Une remise des gaz doit aussi être confirmée par deux positions hautes, prises en vol : un avion
qui roule sur la piste avec une altitude périmée n'en est pas une.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .geo import AIRPORTS, Airport, bearing, km, landing_runway, nearest_airport, turn

LOOP_DEGREES = 330
LOOP_SECONDS = 15 * 60
LOOP_MAX_ALT_M = 7000
ZONE_KM = 120
MIN_STEP_KM = 0.4  # pas minimal entre deux positions pour calculer un cap
GO_AROUND_KM = 20
GO_AROUND_LOW_AGL_M = 800
GO_AROUND_CLIMB_M = 400
GO_AROUND_CONFIRM = 2  # positions hautes nécessaires pour confirmer la remontée
FLYING_MS = 40  # en dessous, entre deux positions, l'avion roule : aucun avion de ligne ne vole si lentement
CLIMB_MAX_MS = 30  # vitesse verticale maximale crédible, environ 5 900 pieds par minute
ALT_SLACK_M = 100  # marge pour l'arrondi des altitudes et des heures
LANDED_KM = 6  # posé à moins de 6 km du point de référence de l'aéroport
# Perdu de vue en descente, bas, près de l'aéroport et en se dirigeant vers lui : compté comme posé.
# Les récepteurs d'OpenSky voient mal les derniers centaines de mètres, surtout autour de SAW.
LOST_LOW_KM = 25
LOST_LOW_AGL_M = 1200
LOST_LOW_HEADING = 60  # écart maximal entre la route de l'avion et la direction de l'aéroport


@dataclass
class Point:
    t: int  # secondes Unix
    lat: float
    lon: float
    alt: float | None  # altitude barométrique, mètres
    ground: bool = False
    speed: float | None = None  # m/s


@dataclass
class Track:
    icao24: str
    callsign: str = ""
    points: list[Point] = field(default_factory=list)

    def add(self, p: Point, callsign: str = "") -> bool:
        """Ajoute une position si elle est nouvelle. Renvoie False pour une position répétée."""
        if callsign:
            self.callsign = callsign
        if self.points:
            last = self.points[-1]
            if p.t <= last.t or (p.lat == last.lat and p.lon == last.lon and p.ground == last.ground):
                return False
        self.points.append(p)
        return True

    @property
    def last_t(self) -> int:
        return self.points[-1].t if self.points else 0


@dataclass
class Event:
    kind: str  # attente | tour | remise_des_gaz
    start: int
    end: int
    loops: int = 0
    direction: str | None = None  # gauche | droite
    alt_min: int | None = None
    alt_max: int | None = None
    lat: float | None = None
    lon: float | None = None

    @property
    def minutes(self) -> float:
        return round((self.end - self.start) / 60, 1)


@dataclass
class Flight:
    icao24: str
    callsign: str
    airport: str
    landed_at: int
    runway: str | None
    events: list[Event]
    track: list[list[float]]  # [t, lat, lon, alt] de la phase d'arrivée, un point toutes les 20 s au plus

    @property
    def lost_minutes(self) -> float:
        return round(sum(e.minutes for e in self.events), 1)


def drop_impossible(points: list[Point]) -> list[float | None]:
    """Remplace les altitudes qu'un avion ne peut pas atteindre ; garde None quand l'altitude manque.

    On garde la plus longue suite d'altitudes compatibles entre elles, puis on interpole les autres
    (ou on prolonge la dernière altitude crédible, au début et à la fin de la trace).
    """
    known = [i for i, p in enumerate(points) if p.alt is not None]
    length: dict[int, int] = {}
    before: dict[int, int | None] = {}
    for n, i in enumerate(known):
        length[i], before[i] = 1, None
        for j in known[:n]:
            reach = CLIMB_MAX_MS * (points[i].t - points[j].t) + ALT_SLACK_M
            if length[j] + 1 > length[i] and abs(points[i].alt - points[j].alt) <= reach:
                length[i], before[i] = length[j] + 1, j
    kept: list[int] = []
    i = max(known, key=lambda k: length[k], default=None)
    while i is not None:
        kept.append(i)
        i = before[i]
    kept.reverse()

    out: list[float | None] = [None] * len(points)
    for i in known:
        left = next((k for k in reversed(kept) if k <= i), None)
        right = next((k for k in kept if k >= i), None)
        if left is None or right is None or left == right:
            out[i] = points[left if left is not None else right].alt
        else:
            share = (points[i].t - points[left].t) / (points[right].t - points[left].t)
            out[i] = points[left].alt + share * (points[right].alt - points[left].alt)
    return out


def smooth_altitudes(points: list[Point]) -> list[float | None]:
    """Altitudes crédibles, puis filtre médian sur trois points ; garde None quand l'altitude manque."""
    alts = drop_impossible(points)
    out: list[float | None] = []
    for i, a in enumerate(alts):
        if a is None:
            out.append(None)
            continue
        window = [x for x in alts[max(0, i - 1) : i + 2] if x is not None]
        out.append(sorted(window)[(len(window) - 1) // 2])
    return out


def arrival(points: list[Point]) -> tuple[Airport, int] | None:
    """Aéroport et heure d'arrivée, ou None si le vol ne se pose ni à IST ni à SAW."""
    for p in points:
        if p.ground:
            ap, d = nearest_airport(p.lat, p.lon)
            if d <= LANDED_KM:
                return ap, p.t
    airborne = [p for p in points if not p.ground]
    if not airborne:
        return None
    last = airborne[-1]
    ap, d = nearest_airport(last.lat, last.lon)
    if d > LOST_LOW_KM or last.alt is None or last.alt - ap.elevation_m > LOST_LOW_AGL_M:
        return None
    before = [p for p in airborne if last.t - 180 <= p.t < last.t and p.alt is not None]
    if not before or before[0].alt <= last.alt:
        return None  # ne descend pas : décollage ou palier
    ref = next((p for p in reversed(airborne[:-1]) if km(p.lat, p.lon, last.lat, last.lon) >= MIN_STEP_KM), None)
    if d > 3 and ref is not None:
        route = bearing(ref.lat, ref.lon, last.lat, last.lon)
        if abs(turn(route, bearing(last.lat, last.lon, ap.lat, ap.lon))) > LOST_LOW_HEADING:
            return None  # s'éloigne de l'aéroport
    return ap, last.t


def flying(a: Point, b: Point) -> bool:
    """Vrai si l'avion s'est déplacé de a à b à une vitesse de vol."""
    return b.t > a.t and km(a.lat, a.lon, b.lat, b.lon) * 1000 / (b.t - a.t) >= FLYING_MS


def go_around(points: list[Point], alts: list[float | None], ap: Airport) -> Event | None:
    low_i = None
    high = 0  # positions hautes vues depuis le point le plus bas
    for i, (p, a) in enumerate(zip(points, alts, strict=True)):
        if p.ground or a is None:
            continue
        near = km(p.lat, p.lon, ap.lat, ap.lon) <= GO_AROUND_KM
        if near and a - ap.elevation_m <= GO_AROUND_LOW_AGL_M and (low_i is None or a < alts[low_i]):
            low_i, high = i, 0
        if low_i is not None and a - alts[low_i] >= GO_AROUND_CLIMB_M and flying(points[i - 1], p):
            high += 1
        if high >= GO_AROUND_CONFIRM:
            low = points[low_i]
            return Event(
                "remise_des_gaz", start=low.t, end=points[-1].t, alt_min=round(alts[low_i]), alt_max=None, lat=low.lat, lon=low.lon
            )
    return None


def headings(points: list[Point]) -> list[tuple[int, float, int]]:
    """(temps, cap, indice du point) entre positions distantes d'au moins MIN_STEP_KM."""
    out = []
    anchor = None
    for i, p in enumerate(points):
        if anchor is None:
            anchor = i
            continue
        a = points[anchor]
        if km(a.lat, a.lon, p.lat, p.lon) >= MIN_STEP_KM:
            out.append((p.t, bearing(a.lat, a.lon, p.lat, p.lon), i))
            anchor = i
    return out


def loops(points: list[Point], alts: list[float | None], ap: Airport) -> list[Event]:
    """Boucles qui ne se chevauchent pas, dans la phase d'arrivée."""
    hs = headings(points)
    found: list[Event] = []
    i = 0
    while i < len(hs) - 1:
        total = 0.0
        j = i + 1
        hit = None
        while j < len(hs) and hs[j][0] - hs[i][0] <= LOOP_SECONDS:
            step = turn(hs[j - 1][1], hs[j][1])
            # Un virage dans l'autre sens remet le compte à zéro : une boucle tourne toujours du même côté.
            if total and step * total < 0 and abs(step) > 15:
                break
            total += step
            if abs(total) >= LOOP_DEGREES:
                hit = j
                break
            j += 1
        if hit is None:
            i += 1
            continue
        idx = range(hs[i][2], hs[hit][2] + 1)
        seg = [points[k] for k in idx]
        seg_alts = [alts[k] for k in idx if alts[k] is not None]
        inside = all(km(p.lat, p.lon, ap.lat, ap.lon) <= ZONE_KM for p in seg)
        if inside and seg_alts and max(seg_alts) <= LOOP_MAX_ALT_M:
            found.append(
                Event(
                    "boucle",
                    start=hs[i][0],
                    end=hs[hit][0],
                    loops=1,
                    direction="droite" if total > 0 else "gauche",
                    alt_min=round(min(seg_alts)),
                    alt_max=round(max(seg_alts)),
                    lat=round(sum(p.lat for p in seg) / len(seg), 4),
                    lon=round(sum(p.lon for p in seg) / len(seg), 4),
                )
            )
        i = hit
    return found


def merge_loops(found: list[Event]) -> Event | None:
    if not found:
        return None
    n = len(found)
    dirs = {e.direction for e in found}
    return Event(
        "attente" if n >= 2 else "tour",
        start=found[0].start,
        end=found[-1].end,
        loops=n,
        direction=dirs.pop() if len(dirs) == 1 else None,
        alt_min=min(e.alt_min for e in found),
        alt_max=max(e.alt_max for e in found),
        lat=round(sum(e.lat for e in found) / n, 4),
        lon=round(sum(e.lon for e in found) / n, 4),
    )


def thin(points: list[Point], alts: list[float | None], every: int = 20) -> list[list[float]]:
    out, last = [], None
    for p, a in zip(points, alts, strict=True):
        if last is None or p.t - last >= every:
            out.append([p.t, round(p.lat, 4), round(p.lon, 4), None if a is None else round(a)])
            last = p.t
    return out


def analyse(track: Track) -> Flight | None:
    """Analyse un vol terminé. None si ce n'est pas une arrivée à IST ou SAW."""
    pts = sorted(track.points, key=lambda p: p.t)
    found = arrival(pts)
    if found is None:
        return None
    ap, landed_at = found
    phase = [p for p in pts if p.t <= landed_at and not p.ground and km(p.lat, p.lon, ap.lat, ap.lon) <= ZONE_KM + 30]
    if len(phase) < 5:
        return None
    alts = smooth_altitudes(phase)
    events: list[Event] = []
    ga = go_around(phase, alts, ap)
    if ga:
        ga.end = landed_at
        events.append(ga)
    before = [i for i, p in enumerate(phase) if ga is None or p.t < ga.start]
    held = merge_loops(loops([phase[i] for i in before], [alts[i] for i in before], ap))
    if held:
        events.insert(0, held)
    last = phase[-1]
    prev = next((p for p in reversed(phase[:-1]) if km(p.lat, p.lon, last.lat, last.lon) >= MIN_STEP_KM), None)
    runway = landing_runway(ap, last.lat, last.lon, bearing(prev.lat, prev.lon, last.lat, last.lon)) if prev else None
    return Flight(track.icao24, track.callsign.strip(), ap.code, landed_at, runway, events, thin(phase, alts))


__all__ = ["AIRPORTS", "Event", "Flight", "Point", "Track", "analyse"]
