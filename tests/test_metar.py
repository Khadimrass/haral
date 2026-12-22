import json

from conftest import FIX

from haral.metar import crosswind, parse, visibility_m


def test_parse_real_metar():
    items = [parse(i) for i in json.loads((FIX / "metar_2026-12-22.json").read_text())]
    ist = next(m for m in items if m["airport"] == "IST")
    assert ist["wind_dir"] == 180 and ist["wind_kt"] == 10 and ist["visibility_m"] == 10000
    assert ist["crosswind_kt"] == 0  # pistes nord-sud, vent du sud
    assert not ist["thunder"]


def test_visibility_and_weather_groups():
    assert visibility_m("METAR LTFM 010050Z 04005KT 0800 R35L/1200N FG VV002 08/08 Q1020") == 800
    assert visibility_m("METAR LTFJ 010050Z 22015G25KT 180V250 4000 TSRA") == 4000
    assert visibility_m("METAR LTFM 010050Z VRB02KT CAVOK 10/05 Q1020") == 10000
    assert parse({"icaoId": "LTFM", "obsTime": 1, "wdir": "VRB", "wspd": 2, "rawOb": "METAR LTFM VRB02KT +TSRA"})["thunder"]


def test_crosswind_uses_best_runway():
    # Vent d'ouest de 20 kt : à IST la piste 09/27 l'encaisse de face.
    assert crosswind(270, 20, "IST") == 0
    assert crosswind(180, 20, "SAW") > 10  # pistes 06/24 seulement
    assert crosswind(None, 10, "IST") is None
