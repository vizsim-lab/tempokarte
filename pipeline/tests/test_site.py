import json

import pytest
from conftest import zeile

from tempokarte import site
from tempokarte.adapters.bast_tempo import lese


@pytest.fixture
def bau(tabellen, monkeypatch):
    def baue(jahre, **aenderung):
        q, pfade = tabellen(jahre)
        monkeypatch.setattr(site, "quellen", lambda _: {"bast_tempo": q | aenderung})
        return site.baue(pfade, datum="2026-12-21")
    return baue


def objekte(tabelle):
    return [dict(zip(tabelle["felder"], w, strict=True)) for w in tabelle["werte"]]


def test_aufbau(bau, tmp_path):
    b = bau({2014: [zeile(tl=120), zeile(ri=2, ziel="Hamburg", vm=0)],
             2024: [zeile(tl="nein (130 bei Nässe)"), zeile(ri=2, ziel="Hamburg", tl=100)]})
    (s,), richtungen = objekte(b.index["stellen"]), objekte(b.index["richtungen"])
    messungen = objekte(b.index["messungen"])
    assert (s["id"], s["quelle"], s["chunk"]) == ("bast_tempo:1000", 0, 0)
    assert [(r["stelle"], r["ziel"]) for r in richtungen] == [(0, "Hannover"), (0, "Hamburg")]
    assert [(m["richtung"], m["jahr"], m["limit"], m["bezug"]) for m in messungen] == [
        (0, 2014, 120, 120), (0, 2024, 130, None), (1, 2024, 100, 100)]
    assert messungen[1]["ueber"] is None and messungen[1]["art"] == "naesse"
    q = b.manifest["quellen"][0]
    assert (q["stellen"], q["messungen"], q["jahre"]) == (1, 3, [2014, 2024])
    assert "ohne_lizenz" in q and "lizenz" not in q

    dateien = site.schreibe(b, tmp_path / "data")
    assert [d.name for d in dateien] == ["manifest.json", "index.json", "0.json"]
    gelesen = json.loads((tmp_path / "data" / "index.json").read_text(encoding="utf-8"))
    assert gelesen == b.index
    details = json.loads((tmp_path / "data" / "details" / "0.json").read_text(encoding="utf-8"))
    assert details["messungen"].keys() == {"0", "1", "2"}
    assert len(details["messungen"]["0"]["klassen"]) == len(b.manifest["klassen"])


def test_mittel_je_limit(tabellen):
    """Nur ganztägig geltende Limits und vollständige Verteilungen, jede Richtung zählt gleich."""
    halb = [0] * 8 + [600, 600] + [0] * 6  # 1.200 von 2.400 Fahrzeugen am Tag
    zeilen = [zeile(nr=1000 + i, **w) for i, w in enumerate((
        {"tl": "nein", "vm": 120}, {"tl": "nein - VBA", "vm": 130}, {"tl": 100, "vm": 99},
        {"tl": "120 (6 - 20 Uhr)", "vm": 90}, {"tl": 130, "vm": 80, "klassen": halb}))]
    bestand = lese(*tabellen({2024: zeilen}))
    assert site.mittel_je_limit(bestand.stellen, 2024) == {"ohne": (125, 2), "100": (99, 1)}


def test_kontrolle(bau):
    jahre = {2024: [zeile(vm=120), zeile(ri=2, ziel="Hamburg", vm=130)]}
    for zahl in (2, None):  # None: der Bericht nennt die Zahl der Richtungen nicht
        gut = [{"jahr": 2024, "mittel": {"ohne": [125.0, zahl]}}]
        assert any("Kontrolle 2024, ohne: 125.0" in z for z in bau(jahre, kontrolle=gut).protokoll)
    for mittel in ([125.1, 2], [125.0, 3], [125.1, None]):
        with pytest.raises(ValueError, match="Kontrolle fehlgeschlagen – 2024, ohne: 125.0"):
            bau(jahre, kontrolle=[{"jahr": 2024, "mittel": {"ohne": mittel}}])


def test_kontrolle_mit_anderer_zuordnung(bau):
    """Der Bericht zu 2010 grenzt „ohne Limit“ enger ab als die Karte."""
    jahre = {2010: [zeile(nr=1, vm=126), zeile(nr=2, vm=118, tl="VBA (max -)"),
                    zeile(nr=3, vm=116, tl=120),
                    zeile(nr=4, vm=119, tl="120 (50m nach Aufhebung TL 120)")]}
    anders = {"VBA (max -)": None, "120 (50m nach Aufhebung TL 120)": "120"}
    bau(jahre, kontrolle=[
        {"jahr": 2010, "mittel": {"ohne": [121.0, 3], "120": [116.0, 1]}},
        {"jahr": 2010, "anders": anders, "mittel": {"ohne": [126.0, 1], "120": [117.5, 2]}}])
