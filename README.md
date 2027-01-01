# Haral : qui tourne en rond au-dessus d'Istanbul

Français | [English](README.en.md)

Avant d'atterrir, un avion doit parfois attendre son tour en décrivant des boucles, le circuit d'attente en « hippodrome ». Haral repère automatiquement ces attentes, les tours supplémentaires et les remises des gaz à l'aéroport d'Istanbul (IST) et à Sabiha Gökçen (SAW), à partir des positions réelles des avions, puis les croise avec la météo et le trafic.

**En ligne, en français et en anglais : https://haral.onrender.com** (offre gratuite de Render : le premier chargement peut prendre une minute.)

![La carte : avions en vol et événements des dernières 24 heures](docs/carte.png)

| Fiche d'un événement | Statistiques | Sur téléphone |
|---|---|---|
| ![Trajectoire, altitude et météo d'un tour supplémentaire](docs/fiche.png) | ![Attentes par heure, minutes perdues, plus longues attentes](docs/statistiques.png) | ![Version mobile](docs/mobile.png) |

Captures du site en ligne le 23 décembre 2026, après la première nuit de collecte.

## Ce que fait le projet

- **Collecte continue.** Toutes les 30 secondes, la position de chaque avion dans un cadre de 2,2° × 3° autour d'Istanbul, via l'API d'[OpenSky Network](https://opensky-network.org) (ADS-B). La collecte tourne dans GitHub Actions, par tranches de 5 heures relancées chaque heure.
- **Détection.** Quand un vol s'est posé, sa trajectoire est analysée : boucles, remise des gaz, piste d'atterrissage. Les règles sont écrites en clair dans `haral/detect.py` et testées sur de vraies trajectoires.
- **Météo.** Les METAR de LTFM et LTFJ ([aviationweather.gov](https://aviationweather.gov/data/api/)) : visibilité, vent de travers sur la piste la mieux orientée, orages.
- **Site.** La carte des avions en vol et des événements des dernières 24 heures, la fiche de chaque événement (le vol rejoué en 3D, la carte, le profil d'altitude, la météo), des statistiques par heure et par jour, et la comparaison entre les heures de mauvais temps ou de fort trafic et les autres.

## Les règles de détection

| Événement | Règle |
|---|---|
| Boucle | Le cap, calculé à partir des positions, tourne de 330° ou plus dans le même sens en 15 min au plus, sous 7 000 m, à moins de 120 km de l'aéroport d'arrivée |
| Attente | Deux boucles ou plus |
| Tour supplémentaire | Une seule boucle |
| Remise des gaz | À moins de 20 km de l'aéroport, descente sous 800 m au-dessus de la piste, puis remontée d'au moins 400 m avant l'atterrissage. Le circuit qui suit ne compte pas comme une boucle |

OpenSky renvoie parfois des altitudes fausses. Celles qu'un avion ne peut pas atteindre (plus de 30 m/s en montée ou en descente) sont écartées, puis un filtre médian sur trois points lisse le reste. Une remise des gaz doit être confirmée par deux positions hautes, prises en vol. Seuls les vols qui se posent à IST ou SAW sont gardés.

Après un changement des règles, le workflow `Relecture` (`haral/review.py`) relit les remises des gaz déjà enregistrées et écarte celles qui ne tiennent plus, sans rien supprimer.

Les tests rejouent aussi six atterrissages réels dont l'altitude reçue « remontait » par erreur, et trois arrivées réelles relevées la nuit du 11 au 12 décembre 2026 : THY321 (deux boucles, attente), THY5UJ (un tour), THY5EK (remise des gaz).

## Architecture

```mermaid
flowchart LR
    OS[OpenSky<br/>positions ADS-B] -->|toutes les 30 s| C[Collecteur<br/>GitHub Actions]
    AW[aviationweather.gov<br/>METAR] -->|toutes les 30 min| C
    C -->|détection| D[(Neon Postgres<br/>vols, événements, METAR)]
    D --> API[FastAPI<br/>Render]
    OS -->|en direct, cache 1 min| API
    API --> UI[React · TypeScript<br/>carte SVG, vol en 3D (three.js)]
```

Deux quotas gratuits guident les choix :

- **OpenSky** : 4 000 crédits par jour pour un compte. Une requête sur la zone coûte 1 crédit ; la collecte en utilise 2 880 par jour, le site garde le reste pour la carte en direct (une requête par minute au plus, mise en cache).
- **Neon** : 100 heures de calcul par mois, et la base se met en veille après 5 minutes sans requête. Le collecteur garde donc tout en mémoire et n'écrit que toutes les 20 minutes.

| Route | Rôle |
|---|---|
| `GET /api/live` | avions en vol dans la zone |
| `GET /api/events?hours=24&with_tracks=true` | événements récents, avec les trajectoires |
| `GET /api/events/{id}` | un événement : trajectoire, autres événements du vol, METAR du moment |
| `GET /api/stats?days=7` | par heure, par jour, plus longues attentes, comparaisons météo et trafic |
| `GET /api/health` | état de la base et du collecteur |

## Lancer en local

```bash
# API (Python 3.12) et base Postgres locale
pip install -e ".[dev]"
export DATABASE_URL=postgresql://...      # Neon ou Postgres local
export OPENSKY_CLIENT_ID=... OPENSKY_CLIENT_SECRET=...   # facultatif : sans client API, accès anonyme limité
uvicorn haral.api:app --reload

# Collecte (10 minutes)
python -m haral.collect --minutes 10

# Site (Node 22)
cd frontend && npm install && npm run dev
```

## Tests

```bash
TEST_DATABASE_URL=postgresql://... pytest -q && ruff check .   # détection, METAR, collecteur, API
cd frontend && npm run lint && npm run typecheck && npm test
```

## Déploiement

- **Collecte** : le workflow `Collecte` utilise les secrets du dépôt `OPENSKY_CLIENT_ID`, `OPENSKY_CLIENT_SECRET` et `DATABASE_URL`. GitHub suspend les tâches planifiées d'un dépôt public sans activité depuis 60 jours : il suffit alors de relancer le workflow à la main.
- **Site** : le `Dockerfile` construit le site React puis le sert avec l'API (Render, offre gratuite), avec les mêmes trois variables d'environnement.

## Limites

La couverture dépend des récepteurs bénévoles d'OpenSky : un avion peut disparaître quelques minutes. Une boucle peut aussi venir d'un guidage radar ou d'un vol d'entraînement. Haral est un outil d'observation, pas une source opérationnelle.

## Crédits

Positions : The OpenSky Network. Météo : aviationweather.gov (NOAA). Aéroports et pistes : OurAirports. Côtes : Natural Earth.
