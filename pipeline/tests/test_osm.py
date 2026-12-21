"""Straßen aus OSM: Limit je Richtung und Stunde, Verlauf zwischen zwei Knoten, geteilte Wege."""

import osmium
import pytest

from tempokarte import osm
from tempokarte.osm import Limitregel, Strassen, Weg, limitregel


@pytest.mark.parametrize(("tags", "erwartet"), [
    ({"maxspeed": "50"}, Limitregel(50)),
    ({"maxspeed": "none"}, Limitregel(None)),
    ({}, osm.UNBEKANNT),
    ({"maxspeed": "signals"}, osm.UNBEKANNT),
    ({"maxspeed": "30 mph"}, osm.UNBEKANNT),
    ({"maxspeed": "DE:urban"}, Limitregel(50)),
    ({"source:maxspeed": "DE:zone:30"}, Limitregel(30)),
    ({"highway": "living_street"}, Limitregel(osm.SCHRITT)),
    ({"highway": "living_street", "maxspeed": "walk"}, Limitregel(osm.SCHRITT)),
    # nur nachts, über Mitternacht: gehört zur Stunde
    ({"maxspeed": "50", "maxspeed:conditional": "30 @ (22:00-06:00)"},
     Limitregel(50, stunden=(30, 22, 6))),
    ({"maxspeed": "none", "maxspeed:conditional": "120 @ 06:00-20:00"},
     Limitregel(None, stunden=(120, 6, 20))),
    ({"maxspeed": "50", "maxspeed:conditional": "30 @ (Mo-Su,PH 22:00-06:00)"},
     Limitregel(50, stunden=(30, 22, 6))),
    # gilt nicht für Pkw
    ({"maxspeed": "50", "maxspeed:conditional": "30 @ (hgv AND 22:00-06:00)"}, Limitregel(50)),
    ({"maxspeed": "80", "maxspeed:conditional": "60 @ (weight>7.5)"}, Limitregel(80)),
    # an Wochentagen, bei Nässe, mitten in der Stunde: kein Vergleich mit Werten über alle Tage
    ({"maxspeed": "50", "maxspeed:conditional": "30 @ (Mo-Fr 06:00-18:00)"},
     Limitregel(50, zeitweise="30 @ (Mo-Fr 06:00-18:00)")),
    ({"maxspeed": "80", "maxspeed:conditional": "60 @ wet"}, Limitregel(80, zeitweise="60 @ wet")),
    ({"maxspeed": "50", "maxspeed:conditional": "30 @ (22:30-06:00)"},
     Limitregel(50, zeitweise="30 @ (22:30-06:00)")),
    ({"maxspeed": "50", "maxspeed:conditional": "30 @ (22:00-06:00); 40 @ (06:00-22:00)"},
     Limitregel(50, zeitweise="30 @ (22:00-06:00); 40 @ (06:00-22:00)")),
])
def test_limitregel(tags, erwartet):
    assert limitregel({"highway": "secondary"} | tags, True) == erwartet


def test_limit_je_richtung():
    tags = {"maxspeed": "50", "maxspeed:backward": "30",
            "maxspeed:forward:conditional": "30 @ (22:00-06:00)"}
    assert limitregel(tags, True) == Limitregel(50, stunden=(30, 22, 6))
    assert limitregel(tags, False) == Limitregel(30)


def test_json_nennt_nur_was_bekannt_ist():
    assert osm.UNBEKANNT.json() == {}
    assert Limitregel(None).json() == {"limit": None}
    assert Limitregel(50, stunden=(30, 22, 6)).json() == {"limit": 50, "stunden": [30, 22, 6]}
    assert Limitregel(80, zeitweise="60 @ wet").json() == {"limit": 80, "zeitweise": "60 @ wet"}


def weg(nr, knoten, **tags):
    return Weg(nr, {"highway": "secondary"} | tags, knoten, [(13 + k / 1000, 52.5) for k in knoten])


def lagen(knoten):
    return [(13 + k / 1000, 52.5) for k in knoten]


def test_klasse_und_einbahn():
    assert [osm.klasse(h) for h in ("motorway_link", "trunk", "tertiary_link", "residential")] == [
        "autobahn", "haupt", "haupt", "neben"]
    assert weg(1, [1, 2]).einbahn == 0
    assert weg(1, [1, 2], oneway="yes").einbahn == 1
    assert weg(1, [1, 2], oneway="-1").einbahn == -1
    assert weg(1, [1, 2], highway="motorway").einbahn == 1
    assert weg(1, [1, 2], highway="motorway_link", oneway="no").einbahn == 0


def test_verlauf_zwischen_zwei_knoten():
    w = weg(1, [1, 2, 3, 4])
    assert w.zwischen(2, 4) == (lagen([2, 3, 4]), True)
    assert w.zwischen(3, 1) == (lagen([3, 2, 1]), False)
    assert w.zwischen(2, 2) is None and w.zwischen(2, 9) is None


def test_verlauf_im_kreis():
    kreis = [1, 2, 3, 4, 5, 1]
    assert weg(1, kreis).zwischen(5, 2) == (lagen([5, 1, 2]), True)  # der kürzere Weg herum
    assert weg(1, kreis).zwischen(2, 5) == (lagen([2, 1, 5]), False)
    einbahn = weg(1, kreis, junction="roundabout")
    assert einbahn.zwischen(2, 5) == (lagen([2, 3, 4, 5]), True)  # nur in Fahrtrichtung
    assert weg(1, kreis, oneway="-1").zwischen(5, 2) == (lagen([5, 4, 3, 2]), False)


def test_geteilter_weg_wird_ueber_die_knoten_gefunden():
    lang, kurz = weg(7, [1, 5, 6, 3]), weg(8, [1, 2, 3])
    s = Strassen({w.id: w for w in (weg(1, [1, 2]), lang, kurz)})
    assert s.finde(1, 1, 2)[0].id == 1
    assert s.finde(1, 1, 3) == (kurz, lagen([1, 2, 3]), True)  # Weg 1 hat Knoten 3 nicht mehr
    assert s.finde(99, 3, 1) == (kurz, lagen([3, 2, 1]), False)
    assert s.finde(1, 2, 6) is None


@pytest.mark.parametrize("endung", ["osm", "osm.pbf"])
def test_lies_abzug(tmp_path, endung):
    knoten = "".join(f'<node id="{i}" version="1" lat="52.5" lon="{13 + i / 1000}"/>'
                     for i in range(1, 7))

    def w(nr, refs, **tags):
        inhalt = "".join(f'<nd ref="{r}"/>' for r in refs)
        inhalt += "".join(f'<tag k="{k}" v="{v}"/>' for k, v in tags.items())
        return f'<way id="{nr}" version="1">{inhalt}</way>'

    pfad = tmp_path / "abzug.osm"
    pfad.write_text(
        '<?xml version="1.0" encoding="UTF-8"?><osm version="0.6">' + knoten
        + w(10, [1, 2, 3], highway="primary", name="Hauptstraße", maxspeed="50")
        + w(11, [3, 4, 5], highway="residential")  # anderer Weg, hat aber zwei gesuchte Knoten
        + w(12, [5, 6], highway="footway")  # nur ein gesuchter Knoten
        + w(13, [1, 2, 3], building="yes")  # keine Straße
        + w(14, [1, 99], highway="service")  # Knoten außerhalb des Abzugs
        + "</osm>", encoding="utf-8")
    if endung == "osm.pbf":  # so liefert Geofabrik
        with osmium.SimpleWriter(tmp_path / "abzug.osm.pbf") as ausgabe:
            for o in osmium.FileProcessor(pfad):
                ausgabe.add(o)
        pfad = tmp_path / "abzug.osm.pbf"
    s = osm.lies(pfad, {10, 14}, {3, 4, 5})
    assert sorted(s.wege) == [10, 11]
    assert s.wege[10].tags["name"] == "Hauptstraße"
    assert s.wege[10].lagen[0] == pytest.approx((13.001, 52.5))
