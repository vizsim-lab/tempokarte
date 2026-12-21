"""Synthetische BASt-Tabellen: gleicher Aufbau wie die echten Dateien, kleine erfundene Werte."""

from __future__ import annotations

from pathlib import Path

import openpyxl
import pytest

from tempokarte.adapters.bast_tempo import GRUPPE, KLASSEN_SPALTEN
from tempokarte.config import Pfade, quellen

SPALTEN = ["ber_Mon", "DZ_Nr", "DZ_Name", "Land_Code", "Str_Kl", "Str_Nr", "X", "Y", "Längsn",
           "Fahrbahnf", "Ballungsr", "Ri", "Fernziel_Ri", "Nahziel_Ri", "Anz_FS_Ri", "TL_Ri",
           "Lkw_ÜV_Ri", f"q_{GRUPPE}_0-24_Ri", f"vm_{GRUPPE}_0-24_Ri", f"svm_{GRUPPE}_0-24_Ri",
           f"pTL_{GRUPPE}_0-24_Ri", *KLASSEN_SPALTEN]
# 2.400 Fahrzeuge am Tag, die meisten zwischen 110 und 130 km/h
KLASSEN = [0, 0, 0, 0, 0, 100, 200, 300, 500, 600, 400, 200, 100, 0, 0, 0]
STANDARD = {
    "ber_Mon": "JFMAMJJASOND", "DZ_Nr": 1000, "DZ_Name": "Teststelle", "Land_Code": "NI",
    "Str_Kl": "A", "Str_Nr": 7, "X": 560000, "Y": 5800000, "Längsn": "eben (< 2%)",
    "Fahrbahnf": "gerade", "Ballungsr": "außerhalb", "Ri": 1, "Fernziel_Ri": "Hannover",
    "Nahziel_Ri": "AS Nord", "Anz_FS_Ri": 2, "TL_Ri": "nein", "Lkw_ÜV_Ri": "nein",
    f"q_{GRUPPE}_0-24_Ri": 100, f"vm_{GRUPPE}_0-24_Ri": 118.5, f"svm_{GRUPPE}_0-24_Ri": 16.2,
    f"pTL_{GRUPPE}_0-24_Ri": 29,
}


def zeile(klassen: list[float] | None = None, **werte) -> dict:
    """Eine Datenzeile; `tl`, `vm`, `q`, `ri`, `ziel` sind Kurzformen."""
    kurz = {"tl": "TL_Ri", "vm": f"vm_{GRUPPE}_0-24_Ri", "q": f"q_{GRUPPE}_0-24_Ri", "ri": "Ri",
            "ziel": "Fernziel_Ri", "nr": "DZ_Nr", "ptl": f"pTL_{GRUPPE}_0-24_Ri"}
    z = STANDARD | dict(zip(KLASSEN_SPALTEN, klassen or KLASSEN, strict=True))
    return z | {kurz.get(k, k): v for k, v in werte.items()}


def schreibe_tabelle(pfad: Path, zeilen: list[dict], *, utm: bool = True) -> None:
    """Wie die BASt: Titel, Einheiten über den Spaltennamen, Daten direkt darunter."""
    buch = openpyxl.Workbook()
    blatt = buch.active
    blatt.title = "Ergebnisse"
    for _ in range(6):
        blatt.append(["Gesamtergebnistabelle"])
    blatt.append(["[ ]"] * len(SPALTEN))
    lage = {"X": "UTM32_E", "Y": "UTM32_N"} if utm else {"X": "Koor_GK3_R", "Y": "Koor_GK3_H"}
    blatt.append([lage.get(s, s) for s in SPALTEN])
    for z in zeilen:
        blatt.append([z[s] for s in SPALTEN])
    pfad.parent.mkdir(parents=True, exist_ok=True)
    buch.save(pfad)


@pytest.fixture
def tabellen(tmp_path):
    """tabellen({2014: [zeile(...)], 2024: [...]}, gk3={2014}) -> (Quelle, Pfade)"""

    def baue(jahre: dict[int, list[dict]], gk3: set[int] = frozenset()):
        echt = Pfade()
        (tmp_path / "config").mkdir(exist_ok=True)
        (tmp_path / "config" / "fernziele.csv").write_text(
            (echt.config / "fernziele.csv").read_text(encoding="utf-8"), encoding="utf-8")
        pfade = Pfade(pipeline=tmp_path, repo=tmp_path)
        q = quellen(echt)["bast_tempo"] | {"dateien": {}, "kontrolle": None}
        for jahr, zeilen in jahre.items():
            name = f"t{jahr}.xlsx"
            schreibe_tabelle(pfade.roh / "bast_tempo" / name, zeilen, utm=jahr not in gk3)
            q["dateien"][jahr] = {"name": name, "herkunft": f"https://example.org/{jahr}"}
        return q, pfade

    return baue
