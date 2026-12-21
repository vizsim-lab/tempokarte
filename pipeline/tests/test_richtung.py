import pytest

from tempokarte.richtung import peilung, winkel

HANNOVER, HAMBURG, KASSEL, BERLIN = (9.73, 52.37), (9.99, 53.55), (9.50, 51.32), (13.41, 52.52)


def test_peilung():
    grad, km = peilung(HANNOVER, BERLIN)
    assert grad == pytest.approx(85, abs=2) and km == pytest.approx(249, abs=5)
    assert peilung((10, 50), (10, 51))[0] == pytest.approx(0)
    assert peilung((10, 51), (10, 50))[0] == pytest.approx(180)


def test_gegenrichtungen_liegen_sich_gegenueber():
    hin, zurueck = winkel(HANNOVER, HAMBURG, KASSEL), winkel(HANNOVER, KASSEL, HAMBURG)
    assert abs(hin - zurueck) == pytest.approx(180, abs=1)
    assert hin < 20 or hin > 340  # nach Norden


def test_nahes_ziel_zaehlt_weniger():
    # 3 km östlich ein Knoten, 100 km südlich die Stadt der Gegenrichtung: es geht nach Norden
    knoten, stadt = (10.044, 52.0), (10.0, 51.1)
    assert winkel((10.0, 52.0), knoten, stadt) < 15
    assert winkel((10.0, 52.0), knoten, None) == pytest.approx(90, abs=2)  # nur dieses Ziel


def test_ziele_heben_sich_auf():
    # beide Ziele liegen im Osten: es gilt das fernere (als Gegenrichtung also nach Westen)
    assert winkel((10.0, 52.0), (11.0, 52.0), (12.0, 52.0)) == pytest.approx(270, abs=2)


def test_ohne_ziel():
    assert winkel(HANNOVER, None, None) is None
    assert winkel(HANNOVER, None, HAMBURG) == pytest.approx(187, abs=3)  # weg von Hamburg
