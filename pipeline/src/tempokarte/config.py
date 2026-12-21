"""Pfade und Konfiguration der Pipeline.

- `pipeline/config/` – die Konfiguration, die einzige Quellenliste (Aufbau: config/README.md):
  eine Datei je Quelle unter `quellen/<familie>/`, dazu `fernziele.csv` und `robots.yaml`
- `pipeline/data/` – Rohdaten (gitignored, `tempokarte fetch` holt sie, soweit das geht)
- `public/data/` – die Kartendaten (im Git; Vite kopiert `public/` unverändert nach `dist/`)
"""

from __future__ import annotations

import csv
import re
from collections import Counter
from dataclasses import dataclass
from functools import cache
from pathlib import Path

import yaml

PIPELINE = Path(__file__).resolve().parents[2]
REPO = PIPELINE.parent
CODE = re.compile(r"[a-z][a-z0-9_]*")  # Code einer Quelle = ihr Dateiname, unveränderlich
# Familien: was gemessen wird, wird nie über Familien hinweg gemischt (CLAUDE.md, „Harte Regeln“)
FAMILIEN = {
    "autobahn": "Kennwerte fester Zählstellen an Autobahnen",
    "dauer": "Dauermessung an Straßen mit Stundenwerten",
    "kurzzeit": "Kurzzeitmessung mit einzelnen Fahrzeugen",
    "strecke": "Reisetempo je Abschnitt aus Fahrzeugpositionen (FCD)",
}
STATUS = ("live", "research", "blocked")


@dataclass(frozen=True)
class Pfade:
    pipeline: Path = PIPELINE
    repo: Path = REPO

    @property
    def config(self) -> Path:
        return self.pipeline / "config"

    @property
    def roh(self) -> Path:
        return self.pipeline / "data" / "raw"

    @property
    def karte(self) -> Path:
        return self.repo / "public" / "data"


@cache
def _yaml(pfad: Path):
    with pfad.open(encoding="utf-8") as f:
        return yaml.safe_load(f)


@cache
def _alle_quellen(ordner: Path) -> dict[str, dict]:
    eintraege = []
    for familie in FAMILIEN:
        for pfad in sorted((ordner / familie).glob("*.yaml")):
            if not CODE.fullmatch(pfad.stem):
                raise ValueError(f"{pfad}: Code {pfad.stem!r} – nur Kleinbuchstaben, Ziffern, _")
            q = dict(_yaml(pfad))
            nr = q.get("nr")
            if type(nr) is not int or nr < 1:
                raise ValueError(f"{pfad}: `nr` fehlt oder ist keine positive ganze Zahl")
            if q.get("status") not in STATUS:
                raise ValueError(f"{pfad}: `status` muss einer von {', '.join(STATUS)} sein")
            eintraege.append((nr, pfad.stem, q | {"code": pfad.stem, "familie": familie}))
    for i, was in ((0, "nr"), (1, "Code")):
        if doppelt := sorted(k for k, n in Counter(e[i] for e in eintraege).items() if n > 1):
            raise ValueError(f"{ordner}: {was} doppelt vergeben: {doppelt}")
    return {code: q for _, code, q in sorted(eintraege, key=lambda e: e[0])}


def quellen(pfade: Pfade | None = None, *, nur_live: bool = True) -> dict[str, dict]:
    """Code -> Eintrag, in der Reihenfolge von `nr`; standardmäßig nur `status: live`."""
    alle = _alle_quellen((pfade or Pfade()).config / "quellen")
    return {k: dict(v) for k, v in alle.items() if not nur_live or v["status"] == "live"}


@cache
def _fernziele(pfad: Path) -> dict[str, tuple[float, float]]:
    with pfad.open(encoding="utf-8", newline="") as f:
        zeilen = csv.DictReader((z for z in f if not z.startswith("#")), delimiter=";")
        return {z["name"]: (float(z["lon"]), float(z["lat"])) for z in zeilen}


def fernziele(pfade: Pfade | None = None) -> dict[str, tuple[float, float]]:
    """Fernziel der BASt -> (Länge, Breite), aus `config/fernziele.csv`."""
    return _fernziele((pfade or Pfade()).config / "fernziele.csv")


def konfiguration(pfade: Pfade | None = None) -> dict:
    """Übrige Konfiguration: `robots` (Ausnahmen von robots.txt, siehe tempokarte.abruf)."""
    pfad = (pfade or Pfade()).config / "robots.yaml"
    return {"robots": (_yaml(pfad) if pfad.is_file() else None) or []}
