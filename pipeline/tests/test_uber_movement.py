"""Uber Movement: Rohdatei lesen, Verlauf und Limit aus dem OSM-Abzug, die Datei für die Karte."""

import json
import zipfile

import pytest

from tempokarte import netzdatei, site
from tempokarte.adapters import uber_movement
from tempokarte.config import Pfade
from tempokarte.modell import Abschnitt, Netz
from tempokarte.osm import UNBEKANNT, Limitregel

KOPF = ("year,quarter,hour_of_day,osm_way_id,osm_start_node_id,osm_end_node_id,speed_kph_mean,"
        "speed_kph_stddev,speed_kph_p50,speed_kph_p85")
ABZUG = """<?xml version="1.0" encoding="UTF-8"?><osm version="0.6">
<node id="1" version="1" lat="52.5" lon="13.4"/><node id="2" version="1" lat="52.501" lon="13.4"/>
<node id="3" version="1" lat="52.502" lon="13.4"/><node id="4" version="1" lat="52.5" lon="13.41"/>
<way id="10" version="1"><nd ref="1"/><nd ref="2"/><nd ref="3"/><tag k="highway" v="primary"/>
<tag k="name" v="Müllerstraße"/><tag k="maxspeed" v="50"/>
<tag k="maxspeed:conditional" v="30 @ (22:00-06:00)"/></way>
<way id="20" version="1"><nd ref="1"/><nd ref="4"/><tag k="highway" v="residential"/>
<tag k="oneway" v="yes"/></way></osm>"""


def zeile(stunde, weg, start, ende, mittel, v85):
    return f"2019,2,{stunde},{weg},{start},{ende},{mittel},5.0,{mittel},{v85}"


@pytest.fixture
def quelle(tmp_path):
    def baue(zeilen, kopf=KOPF, **mehr):
        pfade = Pfade(pipeline=tmp_path, repo=tmp_path)
        ordner = pfade.roh / "test_netz"
        ordner.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(ordner / "werte.csv.zip", "w") as z:
            z.writestr("werte.csv", "\n".join([kopf, *zeilen]) + "\n")
            z.writestr("__MACOSX/._werte.csv", "Beifang vom Packen am Mac")
        (ordner / "abzug.osm").write_text(ABZUG, encoding="utf-8")
        q = {"code": "test_netz", "familie": "strecke", "adapter": "uber_movement", "name": "Test",
             "traeger": "-", "titel": "-", "herausgeber": "-", "art": "-", "fahrzeuge": "Pkw",
             "weg": "-", "portal": "https://example.org", "lizenz": "CC0", "ort": "Berlin",
             "lizenz_url": "https://example.org/cc0", "zeitraum": "2019-Q2",
             "nennung": "Daten: Test", "dateien": {
                 "werte": {"name": "werte.csv.zip", "herkunft": "-"},
                 "osm": {"name": "abzug.osm", "herkunft": "-", "stand": "2020-01-01"}}}
        return q | mehr, pfade
    return baue


ZEILEN = [zeile(14, 10, 1, 3, 31.4, 47.6), zeile(23, 10, 1, 3, 38.5, 52.4),
          zeile(14, 10, 3, 1, 28.0, 41.0), zeile(0, 20, 1, 4, 22.0, 29.0),
          zeile(5, 99, 7, 8, 30.0, 40.0)]


def test_lese(quelle):
    netz = uber_movement.lese(*quelle(ZEILEN))
    hin, zurueck, neben = netz.abschnitte
    assert (hin.strasse, hin.klasse, hin.einbahn) == ("Müllerstraße", "haupt", False)
    assert hin.regel == Limitregel(50, stunden=(30, 22, 6))
    assert (hin.mittel[14], hin.v85[14], hin.mittel[23], hin.mittel[0]) == (31, 48, 38, 0)
    assert hin.linie == [(13.4, 52.5), (13.4, 52.501), (13.4, 52.502)]
    assert zurueck.linie == hin.linie[::-1] and zurueck.id != hin.id
    assert (neben.strasse, neben.klasse, neben.einbahn, neben.regel) == (
        None, "neben", True, UNBEKANNT)
    assert "4 Abschnitte in der Datei, 3 mit Verlauf (75.0 %), 1 ohne Verlauf" in netz.bericht[0]


def test_kennung_ist_fest():
    """Sie steckt in geteilten Links."""
    assert uber_movement.kennung(10, 1, 3) == "7iljgos"
    assert len(uber_movement.kennung(10, 1, 3)) == netzdatei.ID


@pytest.mark.parametrize(("zeilen", "meldung"), [
    ([ZEILEN[0], ZEILEN[0]], "14 Uhr steht doppelt"),
    ([zeile(14, 10, 1, 3, 0.2, 47)], "km/h"),  # gerundet 0: hieße „nicht gemessen“
    ([zeile(14, 10, 1, 3, 31, 470)], "km/h"),
])
def test_kaputte_werte(quelle, zeilen, meldung):
    with pytest.raises(ValueError, match=meldung):
        uber_movement.lese(*quelle(zeilen))


def test_andere_spalten(quelle):
    with pytest.raises(ValueError, match="Spalten fehlen: speed_kph_p85"):
        uber_movement.lese(*quelle([], kopf=KOPF.replace("_p85", "_p90")))


def test_zu_wenige_mit_verlauf(quelle):
    with pytest.raises(ValueError, match="nur 75.0 % der Abschnitte"):
        uber_movement.lese(*quelle(ZEILEN, verlauf_mindestens=0.95))


def test_polylinie_und_zeichen():
    # Beispiel aus der Beschreibung des Formats
    assert netzdatei.polylinie([(-120.2, 38.5), (-120.95, 40.7), (-126.453, 43.252)]) == (
        "_p~iF~ps|U_ulLnnqC_mqNvxq`@")
    assert [netzdatei.zeichen(v) for v in (0, 1, 91, 92, 123)] == [" ", "$", "~", "¡", "À"]
    assert netzdatei.meter([(13.4, 52.5), (13.4, 52.501)]) == pytest.approx(111.2, abs=0.1)


def test_datei_fuer_die_karte(quelle, tmp_path, monkeypatch):
    q, pfade = quelle(ZEILEN)
    monkeypatch.setattr(site, "quellen", lambda _: {"test_netz": q})
    bau = site.baue(pfade, datum="2026-12-21")
    (m,) = bau.manifest["quellen"]
    assert (m["familie"], m["datei"], m["abschnitte"]) == ("strecke", "strecke/test_netz.json", 3)
    assert (m["osm_stand"], m["nennung"]) == ("2020-01-01", "Daten: Test")
    assert bau.index["quellen"] == [] and bau.index["stellen"]["werte"] == []  # keine Messstellen
    site.schreibe(bau, tmp_path / "data")
    netz = json.loads((tmp_path / "data" / m["datei"]).read_text(encoding="utf-8"))
    assert netz == bau.netze["test_netz"] and netz["version"] == site.VERSION
    n = netz["n"]
    assert n == len(netz["linien"]) == len(netz["strasse"]) == len(netz["regel"]) == 3
    assert len(netz["mittel"]) == len(netz["v85"]) == 24 * n and len(netz["id"]) == 7 * n
    i = netz["id"].index(uber_movement.kennung(10, 1, 3)) // 7
    assert netz["strassen"][netz["strasse"][i]] == "Müllerstraße"
    assert netz["regeln"][netz["regel"][i]] == {"limit": 50, "stunden": [30, 22, 6]}
    assert netz["klasse"][i] == "h" and sorted(netz["klasse"]) == ["N", "h", "h"]
    assert ord(netz["v85"][24 * i + 14]) - 35 == 48 and netz["v85"][24 * i] == " "


def test_zeitraum_ist_ein_quartal(quelle, monkeypatch):
    q, pfade = quelle(ZEILEN, zeitraum="2. Quartal 2019")
    monkeypatch.setattr(site, "quellen", lambda _: {"test_netz": q})
    with pytest.raises(ValueError, match="muss ein Quartal sein"):
        site.baue(pfade)


def test_kennung_mit_falscher_laenge():
    a = Abschnitt("kurz", [(13, 52), (13, 53)], None, "neben", False, UNBEKANNT, [0] * 24, [0] * 24)
    with pytest.raises(ValueError, match="Kennung nicht 7 Zeichen"):
        netzdatei.spalten(Netz([a], []))
