"""Die harten Regeln aus CLAUDE.md, geprüft an der echten Konfiguration."""

import re

import pytest

from tempokarte.config import FAMILIEN, Pfade, fernziele, quellen
from tempokarte.lizenz import lizenz
from tempokarte.modell import LIMIT_ARTEN, Limit
from tempokarte.site import ADAPTER

ALLE = quellen(nur_live=False)
LIVE = quellen()


def test_dateien_nur_an_bekannten_orten():
    ordner = Pfade().config / "quellen"
    assert {p.name for p in ordner.iterdir()} <= set(FAMILIEN)
    assert len(list(ordner.rglob("*.yaml"))) == len(ALLE)


@pytest.mark.parametrize("code", LIVE)
def test_quellen_in_der_karte(code):
    """Alles, was die Karte zeigt, und genau eine Lizenzangabe."""
    q = LIVE[code]
    for feld in ("name", "traeger", "titel", "herausgeber", "art", "fahrzeuge", "weg", "portal"):
        assert q.get(feld), feld
    assert q["adapter"] in ADAPTER
    angabe = lizenz(q)
    if "lizenz" in angabe:
        assert angabe["lizenz_url"].startswith("https://")
    else:
        assert re.fullmatch(r"\d{4}-\d{2}-\d{2}", angabe["ohne_lizenz"]["geprueft"])


@pytest.mark.parametrize("code", [c for c, q in ALLE.items() if q["status"] != "live"])
def test_quellen_in_recherche(code):
    """Vorgemerkte Quellen: was, von wem, unter welcher Lizenz und was als Nächstes kommt."""
    q = ALLE[code]
    for feld in ("name", "traeger", "was", "umfang", "lizenz_stand", "notiz", "geprueft"):
        assert q.get(feld), feld
    assert all(link.startswith("https://") for link in q["links"]) and q["links"]


def test_lizenz_eindeutig():
    for falsch in ({}, {"lizenz": "CC0", "ohne_lizenz": {"herausgegeben": "x", "geprueft": "y"}}):
        with pytest.raises(ValueError, match="entweder"):
            lizenz({"code": "x"} | falsch)


def test_limits_und_fernziele():
    q = LIVE["bast_tempo"]
    for text, wert in q["limits"].items():
        limit = Limit(**wert)
        assert limit.art in LIMIT_ARTEN
        ziffern = re.match(r"\D*(\d+)", text)
        if limit.wert is not None:  # der Wert steht auch im Text der Quelle
            assert int(ziffern[1]) == limit.wert, text
    assert set(q["lkw_ueberholverbot"].values()) == {"ja", "nein", "zeitweise", None}
    for k in q["kontrolle"]:
        assert k["jahr"] in q["dateien"] and set(k.get("anders", {})) <= set(q["limits"])
    for name, (lon, lat) in fernziele().items():
        assert 5 < lon < 16 and 47 < lat < 56, name


def test_nur_abruf_geht_ins_netz():
    """Kein Modul ruft `requests` an `tempokarte.abruf` vorbei."""
    quelle = Pfade().pipeline / "src" / "tempokarte"
    treffer = [p.name for p in quelle.rglob("*.py") if re.search(r"^\s*(import|from) requests",
                                                                 p.read_text("utf-8"), re.M)]
    assert treffer == ["abruf.py"]
