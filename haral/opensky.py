"""Accès à l'API REST d'OpenSky Network : jeton OAuth2 (client credentials) et états des avions.

Sans identifiants, les requêtes sont anonymes, avec un quota quotidien bien plus bas.
"""

from __future__ import annotations

import os
import time

import httpx

from .detect import Point

TOKEN_URL = "https://auth.opensky-network.org/auth/realms/opensky-network/protocol/openid-connect/token"
STATES_URL = "https://opensky-network.org/api/states/all"


class RateLimited(Exception):
    def __init__(self, retry_after: int):
        super().__init__(f"quota OpenSky atteint, nouvel essai dans {retry_after} s")
        self.retry_after = retry_after


class OpenSky:
    def __init__(self, client: httpx.Client, client_id: str | None = None, client_secret: str | None = None):
        self.client = client
        self.client_id = client_id or os.environ.get("OPENSKY_CLIENT_ID")
        self.client_secret = client_secret or os.environ.get("OPENSKY_CLIENT_SECRET")
        self._token: str | None = None
        self._expires = 0.0
        self.remaining: int | None = None  # crédits restants pour la journée, d'après OpenSky
        self.raw: list[list] = []

    @property
    def authenticated(self) -> bool:
        return bool(self.client_id and self.client_secret)

    def token(self) -> str | None:
        if not self.authenticated:
            return None
        if self._token and time.time() < self._expires - 60:
            return self._token
        r = self.client.post(
            TOKEN_URL,
            data={"grant_type": "client_credentials", "client_id": self.client_id, "client_secret": self.client_secret},
            timeout=30,
        )
        r.raise_for_status()
        body = r.json()
        self._token = body["access_token"]
        self._expires = time.time() + int(body.get("expires_in", 1800))
        return self._token

    def states(self, bbox: dict) -> tuple[int, list[tuple[str, str, Point]]]:
        """(heure des données, [(icao24, indicatif, position)]) pour la zone."""
        headers = {}
        tok = self.token()
        if tok:
            headers["Authorization"] = f"Bearer {tok}"
        r = self.client.get(STATES_URL, params=bbox, headers=headers, timeout=30)
        if r.status_code == 401 and tok:
            self._token = None  # jeton expiré plus tôt que prévu : un nouvel essai au prochain tour
        if r.status_code == 429:
            raise RateLimited(int(r.headers.get("X-Rate-Limit-Retry-After-Seconds", "60")))
        r.raise_for_status()
        remaining = r.headers.get("X-Rate-Limit-Remaining")
        self.remaining = int(remaining) if remaining and remaining.isdigit() else None
        body = r.json()
        self.raw = body.get("states") or []
        return int(body.get("time") or time.time()), parse_states(self.raw)


def parse_states(states: list[list]) -> list[tuple[str, str, Point]]:
    """Vecteurs d'état OpenSky : 0 icao24, 1 indicatif, 3 heure de la position, 5 lon, 6 lat,
    7 altitude baro, 8 au sol, 9 vitesse (m/s)."""
    out = []
    for s in states:
        if s[5] is None or s[6] is None or s[3] is None:
            continue
        out.append((s[0], (s[1] or "").strip(), Point(int(s[3]), float(s[6]), float(s[5]), s[7], bool(s[8]), s[9])))
    return out


def live_aircraft(states: list[list]) -> list[dict]:
    """Avions en vol pour la carte en direct : indicatif, position, altitude, cap déclaré."""
    out = []
    for s in states:
        if s[5] is None or s[6] is None or s[8]:
            continue
        out.append(
            {
                "icao24": s[0],
                "callsign": (s[1] or "").strip(),
                "lat": round(s[6], 4),
                "lon": round(s[5], 4),
                "alt": None if s[7] is None else round(s[7]),
                "heading": None if s[10] is None else round(s[10]),
                "speed": None if s[9] is None else round(s[9]),
            }
        )
    return out
