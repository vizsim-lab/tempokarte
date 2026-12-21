"""Der Adapter an synthetischen Tabellen – je Falle aus dem Kopf von bast_tempo.py ein Test."""

import pytest
from conftest import KLASSEN, zeile

from tempokarte.adapters import bast_tempo
from tempokarte.adapters.bast_tempo import lese, text


def eine(bestand):
    (stelle,) = bestand.stellen
    return stelle


def test_erste_datenzeile_geht_nicht_verloren(tabellen):
    """Die Einheiten stehen über den Spaltennamen: direkt darunter beginnt schon die Messung."""
    s = eine(lese(*tabellen({2024: [zeile(ri=1, vm=120), zeile(ri=2, ziel="Hamburg", vm=125)]})))
    werte = {r.ziel: r.messungen[0].tempo for r in s.richtungen}
    assert werte == {"Hannover": 120, "Hamburg": 125}
    assert (s.id, s.kennung, s.strasse, s.land) == ("bast_tempo:1000", "1000", "A 7", "NI")


def test_lage_gk3_und_utm_ergeben_denselben_ort(tabellen):
    """Spalten heißen bis 2014 Koor_GK3, enthalten ab 2012 aber UTM."""
    gk3 = eine(lese(*tabellen({2010: [zeile(X=3560077, Y=5801842)]}, gk3={2010})))
    falsch_benannt = eine(lese(*tabellen({2012: [zeile(X=560000, Y=5800000)]}, gk3={2012})))
    utm = eine(lese(*tabellen({2024: [zeile(X=560000, Y=5800000)]})))
    assert (falsch_benannt.lon, falsch_benannt.lat) == (utm.lon, utm.lat)
    assert (utm.lon, utm.lat) == pytest.approx((9.879, 52.346), abs=0.002)
    assert (gk3.lon, gk3.lat) == pytest.approx((utm.lon, utm.lat), abs=0.001)


def test_juengste_lage_und_fehlende_lage(tabellen):
    q, p = tabellen({2011: [zeile(X=0, Y=0)], 2012: [zeile(X=560000, Y=5800000)]})
    assert eine(lese(q, p)).lat == pytest.approx(52.346, abs=0.002)
    q, p = tabellen({2011: [zeile(X=0, Y=0)]})
    bestand = lese(q, p)
    assert bestand.stellen == [] and "ohne Lage" in bestand.bericht[0]


def test_vertauschte_richtungsnummern(tabellen):
    """Radefeld, Lörrach, Kemnitz: Ri 1 ist 2024 die Gegenrichtung von Ri 1 in 2014."""
    q, p = tabellen({
        2014: [zeile(ri=1, ziel="Leipzig", vm=130), zeile(ri=2, ziel="Dresden", vm=134)],
        2024: [zeile(ri=1, ziel="Dresden", vm=126), zeile(ri=2, ziel="Leipzig", vm=125)]})
    bestand = lese(q, p)
    werte = {r.ziel: [m.tempo for m in r.messungen] for r in eine(bestand).richtungen}
    assert werte == {"Dresden": [134, 126], "Leipzig": [130, 125]}
    assert any("vertauscht" in z and "Teststelle" in z for z in bestand.bericht)


def test_jahr_ohne_messung(tabellen):
    q, p = tabellen({2013: [zeile(vm=0, q=0, klassen=[0] * 16)], 2014: [zeile(vm=119)]})
    (r,) = eine(lese(q, p)).richtungen
    assert [m.jahr for m in r.messungen] == [2014]
    q, p = tabellen({2013: [zeile(vm=0)]})
    assert lese(q, p).stellen == []  # nie gemessen: nicht in der Karte


@pytest.mark.parametrize(("roh", "wert", "art", "bezug"), [
    ("nein", None, "fest", 130), (120, 120, "fest", 120), ("80- VBA", 80, "anlage", 80),
    ("VBA (max -)", None, "anlage", 130), ("120 (8 - 20 Uhr)", 120, "zeitweise", None),
    ("nein (130 bei Nässe)", 130, "naesse", None), ("100 (200m nach TL 120)", 100, "fest", 100),
    ("120 (50m nach Aufhebung TL 120)", None, "fest", 130),
])
def test_limit(tabellen, roh, wert, art, bezug):
    (r,) = eine(lese(*tabellen({2024: [zeile(tl=roh)]}))).richtungen
    m = r.messungen[0]
    assert (m.limit.wert, m.limit.art, m.limit.bezug) == (wert, art, bezug)
    assert (m.ueber is None) == (bezug is None)  # nur zeitweise: kein Anteil über dem Limit


def test_unbekanntes_limit_bricht_ab(tabellen):
    with pytest.raises(ValueError, match="unbekannter Text 'Tempo 7'.*limits"):
        lese(*tabellen({2024: [zeile(tl="Tempo 7")]}))


def test_anteil_aus_den_klassen_statt_ptl(tabellen):
    """Mit Zusatz am Limit rechnet die BASt gegen 130 – der Adapter gegen das Limit."""
    q, p = tabellen({2014: [zeile(tl="100 (200m nach TL 120)", ptl=29)]})
    m = eine(lese(q, p)).richtungen[0].messungen[0]
    assert (m.ueber, m.ueber20) == pytest.approx((100 * 2100 / 2400, 100 * 1300 / 2400))
    q, p = tabellen({2014: [zeile(tl="nein", ptl=29)]})
    bestand = lese(q, p)
    assert eine(bestand).richtungen[0].messungen[0].ueber == pytest.approx(100 * 700 / 2400)
    assert any("größte Abweichung 0.17" in z for z in bestand.bericht)


def test_unvollstaendige_klassen(tabellen):
    """Wie Geisingen 2024: Klassen je Stunde und nur 80–150 km/h, ein Zehntel fehlt."""
    k = [0, 0, 0, 0, 0, 12, 30, 69, 126, 155, 66, 14, 0, 0, 0, 0]
    bestand = lese(*tabellen({2024: [zeile(klassen=k, q=521, tl=130, vm=120.6)]}))
    m = eine(bestand).richtungen[0].messungen[0]
    assert m.tempo == 120.6 and m.v85 is None and m.ueber is None
    assert m.unvollstaendig == pytest.approx(0.906, abs=1e-3)
    assert "von 80 bis 150 km/h, 9 % der Fahrzeuge fehlen" in m.hinweise[0]


def test_mehr_fahrzeuge_in_den_klassen_als_gemessen(tabellen):
    with pytest.raises(ValueError, match="passen nicht zusammen"):
        lese(*tabellen({2024: [zeile(q=80)]}))


def test_gleiche_werte_in_beiden_richtungen(tabellen):
    q, p = tabellen({2014: [zeile(ri=1), zeile(ri=2, ziel="Hamburg")],
                     2024: [zeile(ri=1), zeile(ri=2, ziel="Hamburg", vm=121)]})
    for r in eine(lese(q, p)).richtungen:
        assert [bool(m.hinweise) for m in r.messungen] == [True, False]


def test_ballungsraum_aus_dem_naechsten_jahr(tabellen):
    q, p = tabellen({2010: [zeile(Ballungsr="innerhalb")],
                     2014: [zeile(Ballungsr="- keine Angabe -")]})
    (r,) = eine(lese(q, p)).richtungen
    assert [m.ballungsraum for m in r.messungen] == [True, True]


def test_kennung_in_der_zaehlkarte(tabellen):
    """Nur mit Messung 2024: davor kann die Nummer der Richtung eine andere sein."""
    s = eine(lese(*tabellen({2014: [zeile(nr=8003, Land_Code="BW", ri=2)],
                             2024: [zeile(nr=8003, Land_Code="BW", ri=1)]})))
    assert s.verweise == {"Hannover": "bw_land_kfz:8003-1"}
    assert eine(lese(*tabellen({2014: [zeile()]}))).verweise == {}
    assert eine(lese(*tabellen({2024: [zeile(ri=2)]}))).verweise == {"Hannover": "bast_kfz:1000-2"}


def test_pruefsumme(tabellen):
    q, p = tabellen({2024: [zeile()]})
    q["dateien"][2024]["sha256"] = "0" * 64
    with pytest.raises(ValueError, match="Prüfsumme"):
        lese(q, p)
    q["dateien"][2024]["name"] = "fehlt.xlsx"
    with pytest.raises(FileNotFoundError, match="example.org/2024"):
        lese(q, p)


def test_fetch_nennt_dateien_von_hand(tabellen):
    q, p = tabellen({2024: [zeile()]})
    assert bast_tempo.hole(q, p) == ["bast_tempo 2024: schon da"]
    q["dateien"][2024]["name"] = "andere.xlsx"
    assert "FEHLT" in bast_tempo.hole(q, p)[0]


def test_text():
    assert [text(x) for x in (120.0, 120, " nein  VBA ", None)] == ["120", "120", "nein VBA", ""]
    assert sum(KLASSEN) == 24 * 100  # die Standardzeile ist vollständig
