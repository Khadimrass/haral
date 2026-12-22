import json
import os
from pathlib import Path

import psycopg
import pytest

from haral.detect import Point, Track

FIX = Path(__file__).parent / "fixtures"
T0 = 1797021182  # 11/12/2026 23:33:02, heure de Turquie


def real_track(callsign: str, step: int = 20) -> Track:
    data = json.loads((FIX / "istanbul_2026-12-11.json").read_text())["flights"][callsign]
    t = Track("4b" + callsign[-4:].lower(), callsign)
    for i, (lat, lon, alt) in enumerate(data):
        t.add(Point(T0 + step * i, lat, lon, alt))
    return t


@pytest.fixture
def pg_url():
    """Base Postgres vide pour les tests (TEST_DATABASE_URL). Sans elle, les tests de base sont ignorés."""
    url = os.environ.get("TEST_DATABASE_URL")
    if not url:
        pytest.skip("TEST_DATABASE_URL non définie")
    with psycopg.connect(url, autocommit=True) as c:
        c.execute("DROP TABLE IF EXISTS events, flights, metar, collector_state CASCADE")
    return url
