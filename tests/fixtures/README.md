# Données de test

- `istanbul_2026-12-11.json` : positions réelles de trois arrivées à Istanbul (IST), relevées sur
  OpenSky Network la nuit du 11 au 12 décembre 2026 (états ADS-B, cadre 40,0–42,2 N / 27,5–30,5 E).
  Les positions répétées ont été retirées ; les heures sont reconstituées à 20 s d'écart, pour les tests seulement.
  - THY321 : deux boucles au nord de l'aéroport (attente).
  - THY5UJ : un tour complet avant la finale (tour supplémentaire).
  - THY5EK : remise des gaz, puis circuit par l'ouest.
- `metar_2026-12-22.json` : réponse réelle de l'API METAR d'aviationweather.gov pour LTFM et LTFJ.

Les autres trajectoires des tests sont construites à la main dans le code des tests, et nommées comme telles.
