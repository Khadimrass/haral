# Haral: who is circling over Istanbul

[Français](README.md) | English

Before landing, an aircraft sometimes has to wait its turn by flying loops, known as a holding pattern. Haral automatically spots these holds, extra orbits and go-arounds at Istanbul Airport (IST) and Sabiha Gökçen (SAW), from real aircraft positions, then sets them against weather and traffic.

**Live, in English and French: https://haral.onrender.com/?lang=en** (Render free plan: the first load can take a minute.)

![The map: aircraft in the air and events of the last 24 hours](docs/carte.png)

| Event page | Statistics | On a phone |
|---|---|---|
| ![Flight path, altitude and weather of an extra orbit](docs/fiche.png) | ![Holds by hour, minutes lost, longest holds](docs/statistiques.png) | ![Mobile version](docs/mobile.png) |

Screenshots of the live site on 23 December 2026, after the first night of data collection.

## What the project does

- **Continuous collection.** Every 30 seconds, the position of each aircraft in a 2.2° × 3° box around Istanbul, through the [OpenSky Network](https://opensky-network.org) API (ADS-B). Collection runs in GitHub Actions, in 5-hour slices restarted every hour.
- **Detection.** Once a flight has landed, its path is analysed: loops, go-around, landing runway. The rules are written in plain code in `haral/detect.py` and tested on real flight paths.
- **Weather.** METARs for LTFM and LTFJ ([aviationweather.gov](https://aviationweather.gov/data/api/)): visibility, crosswind on the best aligned runway, thunderstorms.
- **Site.** The map of aircraft in the air and events of the last 24 hours, a page for each event (the flight replayed in 3D, the map, the altitude profile, the weather), statistics by hour and by day, and a comparison of hours with bad weather or heavy traffic against the others.

## Detection rules

| Event | Rule |
|---|---|
| Loop | The heading, computed from positions, turns by 330° or more in the same direction within 15 min, below 7,000 m, within 120 km of the arrival airport |
| Hold | Two loops or more |
| Extra orbit | A single loop |
| Go-around | Within 20 km of the airport, a descent below 800 m above the runway, then a climb of at least 400 m before landing. The circuit that follows does not count as a loop |

OpenSky sometimes returns wrong altitudes. Those an aircraft cannot reach (more than 30 m/s up or down) are dropped, then a three-point median filter smooths the rest. A go-around must be confirmed by two high positions, taken in flight. Only flights landing at IST or SAW are kept.

After a rule change, the `Relecture` workflow (`haral/review.py`) goes back over the recorded go-arounds and sets aside those that no longer hold, without deleting anything.

The tests also replay six real landings whose received altitude "climbed" by mistake, and three real arrivals recorded on the night of 11 to 12 December 2026: THY321 (two loops, a hold), THY5UJ (one orbit), THY5EK (a go-around).

## Architecture

```mermaid
flowchart LR
    OS[OpenSky<br/>ADS-B positions] -->|every 30 s| C[Collector<br/>GitHub Actions]
    AW[aviationweather.gov<br/>METAR] -->|every 30 min| C
    C -->|detection| D[(Neon Postgres<br/>flights, events, METARs)]
    D --> API[FastAPI<br/>Render]
    OS -->|live, 1 min cache| API
    API --> UI["React, TypeScript<br/>SVG map, 3D flight (three.js)"]
```

Two free quotas drive the design:

- **OpenSky**: 4,000 credits a day per account. One request on this area costs 1 credit; collection uses 2,880 a day, and the site keeps the rest for the live map (one request a minute at most, cached).
- **Neon**: 100 compute hours a month, and the database goes to sleep after 5 minutes without a query. The collector therefore keeps everything in memory and only writes every 20 minutes.

| Route | Purpose |
|---|---|
| `GET /api/live` | aircraft in the air in the area |
| `GET /api/events?hours=24&with_tracks=true` | recent events, with their flight paths |
| `GET /api/events/{id}` | one event: flight path, other events of the flight, METAR at the time |
| `GET /api/stats?days=7` | by hour, by day, longest holds, weather and traffic comparisons |
| `GET /api/health` | state of the database and the collector |

## Running it locally

```bash
# API (Python 3.12) and a local Postgres database
pip install -e ".[dev]"
export DATABASE_URL=postgresql://...      # Neon or local Postgres
export OPENSKY_CLIENT_ID=... OPENSKY_CLIENT_SECRET=...   # optional: without an API client, limited anonymous access
uvicorn haral.api:app --reload

# Collection (10 minutes)
python -m haral.collect --minutes 10

# Site (Node 22)
cd frontend && npm install && npm run dev
```

## Tests

```bash
TEST_DATABASE_URL=postgresql://... pytest -q && ruff check .   # detection, METAR, collector, API
cd frontend && npm run lint && npm run typecheck && npm test
```

## Deployment

- **Collection**: the `Collecte` workflow uses the repository secrets `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET` and `DATABASE_URL`. GitHub pauses scheduled jobs in a public repository after 60 days without activity: restart the workflow by hand if that happens.
- **Site**: the `Dockerfile` builds the React site, then serves it with the API (Render, free plan), with the same three environment variables.

## Limits

Coverage depends on OpenSky's volunteer receivers: an aircraft can disappear for a few minutes. A loop can also come from radar vectoring or a training flight. Haral is an observation tool, not an operational source.

## Credits

Positions: The OpenSky Network. Weather: aviationweather.gov (NOAA). Airports and runways: OurAirports. Coastlines: Natural Earth.
