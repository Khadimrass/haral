from conftest import T0, real_track

from haral.detect import Point, Track, analyse, smooth_altitudes
from haral.geo import AIRPORTS, landing_runway


def test_two_loops_are_a_holding():
    f = analyse(real_track("THY321"))
    assert (f.airport, f.runway) == ("IST", "17L")
    [e] = f.events
    assert (e.kind, e.loops, e.direction) == ("attente", 2, "gauche")
    assert 1100 <= e.alt_min and e.alt_max <= 1600  # l'altitude aberrante de 3 080 m est filtrée


def test_single_loop_is_an_extra_turn():
    [e] = analyse(real_track("THY5UJ")).events
    assert (e.kind, e.loops) == ("tour", 1)


def test_go_around_and_its_circuit_is_not_a_loop():
    f = analyse(real_track("THY5EK"))
    assert [e.kind for e in f.events] == ["remise_des_gaz"]
    assert f.events[0].end == f.landed_at
    assert f.runway in ("16L", "16R")


def straight(lat0, lon0, dlat, dlon, n, alt0, dalt, ground_at=None, t0=T0):
    """Trajectoire rectiligne construite à la main (test)."""
    t = Track("abc123", "TEST1")
    for i in range(n):
        t.add(Point(t0 + 20 * i, lat0 + dlat * i, lon0 + dlon * i, alt0 + dalt * i, ground_at is not None and i >= ground_at, 80))
    return t


def test_departure_is_ignored():
    # Décolle d'IST vers le nord : ce n'est pas une arrivée.
    assert analyse(straight(41.27, 28.73, 0.01, 0, 40, 200, 150)) is None


def test_straight_in_arrival_has_no_event():
    ist = AIRPORTS["IST"]
    t = straight(41.60, 28.727, -0.01, 0, 33, 3000, -90)
    t.add(Point(t.last_t + 20, 41.275, 28.727, None, True, 30))
    f = analyse(t)
    assert f.airport == "IST" and f.events == [] and f.lost_minutes == 0
    assert abs(f.landed_at - (T0 + 20 * 33)) <= 20
    assert ist.code == f.airport


def test_overflight_far_and_high_is_ignored():
    assert analyse(straight(42.1, 27.6, -0.02, 0.03, 60, 11000, 0)) is None


def test_altitude_spike_is_filtered():
    pts = [Point(i, 0, 0, a) for i, a in enumerate([1250, 1250, 3078, 1250, None, 1240])]
    assert smooth_altitudes(pts) == [1250, 1250, 1250, 1250, None, 1240]


def test_runway_side_from_heading():
    ist = AIRPORTS["IST"]
    assert landing_runway(ist, 41.322, 28.727, 179) == "17L"
    assert landing_runway(ist, 41.20, 28.725, 358) == "35L"
    assert landing_runway(AIRPORTS["SAW"], 40.88, 29.28, 60) in ("06L", "06R")


def test_arrival_lost_low_near_saw_counts():
    # Approche construite à la main : vers SAW par l'ouest, perdue de vue à 1 000 m, 12 km avant la piste.
    saw = AIRPORTS["SAW"]
    t = Track("abc123", "PGT42")
    for i in range(30):
        f = i / 29
        t.add(Point(T0 + 20 * i, 40.80 + 0.03 * f, 28.90 + 0.27 * f, 3000 - 1900 * f))
    f = analyse(t)
    assert f is not None and f.airport == "SAW"
    assert f.landed_at == t.last_t
    assert saw.code == "SAW"


def test_departure_climbing_out_of_saw_is_ignored():
    t = Track("abc124", "PGT43")
    for i in range(30):
        t.add(Point(T0 + 20 * i, 40.90 - 0.01 * i, 29.30 - 0.01 * i, 300 + 120 * i))
    assert analyse(t) is None


def test_low_and_descending_but_heading_away_is_ignored():
    # Descend, mais s'éloigne de SAW vers le sud-est (approche d'un autre terrain).
    t = Track("abc125", "TEST2")
    for i in range(30):
        t.add(Point(T0 + 20 * i, 40.85 - 0.004 * i, 29.35 + 0.006 * i, 2500 - 50 * i))
    assert analyse(t) is None
