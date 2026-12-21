import pytest

from tempokarte.kennwerte import KLASSEN, abdeckung, anteil_ueber, v85


def klassen(**anzahl) -> list[int]:
    """klassen(k100=50, k110=50) – Fahrzeuge je Untergrenze, sonst 0"""
    return [anzahl.get(f"k{g}", 0) for g in KLASSEN]


def test_v85_interpoliert_in_der_klasse():
    # 80 von 100 unter 120: die fehlenden 5 sind ein Viertel der 20 in der Klasse 120–130
    assert v85(klassen(k100=40, k110=40, k120=20)) == pytest.approx(122.5)
    assert v85(klassen(k100=85, k110=15)) == pytest.approx(110)


def test_v85_ohne_aussage():
    assert v85(klassen()) is None
    assert v85(klassen(k100=80, k180=20)) is None  # liegt in der offenen Klasse ab 180


def test_anteil_nur_an_klassengrenzen():
    k = klassen(k110=30, k120=50, k130=15, k150=5)
    assert anteil_ueber(k, 130) == pytest.approx(20)
    assert anteil_ueber(k, 150) == pytest.approx(5)
    assert anteil_ueber(klassen(), 130) is None
    with pytest.raises(ValueError, match="keine Klassengrenze"):
        anteil_ueber(k, 125)


def test_abdeckung_erkennt_die_einheit():
    # Klassen je Tag, Menge je Stunde: 2.400 / 100 / 24 = alle Fahrzeuge
    assert abdeckung(klassen(k110=2400), 100) == pytest.approx(1)
    # Geisingen 2024: auch die Klassen je Stunde, und 49 von 521 Fahrzeugen fehlen
    assert abdeckung(klassen(k100=200, k110=272), 521) == pytest.approx(0.906, abs=1e-3)
    assert abdeckung(klassen(), 0) is None
