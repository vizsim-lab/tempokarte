"""Rohdateien einer Quelle holen und prüfen: je Eintrag unter `dateien` der Name, die Prüfsumme und,
wenn ein Werkzeug sie holen darf, die Adresse."""

from __future__ import annotations

import hashlib
from pathlib import Path

from tempokarte.config import Pfade


def pfad(q: dict, pfade: Pfade, schluessel) -> Path:
    return pfade.roh / q["code"] / q["dateien"][schluessel]["name"]


def pruefe(datei: Path, d: dict) -> Path:
    if not datei.is_file():
        raise FileNotFoundError(f"{datei} fehlt – `tempokarte fetch` ausführen oder von "
                                f"{d['herkunft']} laden")
    if d.get("sha256"):
        with datei.open("rb") as f:
            if hashlib.file_digest(f, "sha256").hexdigest() != d["sha256"]:
                raise ValueError(f"{datei.name}: Prüfsumme weicht ab – andere Fassung als in der "
                                 "Quelldatei")
    return datei


def hole(q: dict, pfade: Pfade) -> list[str]:
    """Rohdateien holen, soweit sie eine Adresse haben; den Rest nennt das Protokoll."""
    from tempokarte import abruf

    log = []
    for schluessel, d in sorted(q["dateien"].items()):
        ziel = pfad(q, pfade, schluessel)
        if ziel.is_file():
            log.append(f"{q['code']} {schluessel}: schon da")
        elif d.get("url"):
            abruf.lade(d["url"], ziel)
            log.append(f"{q['code']} {schluessel}: geladen")
        else:
            log.append(f"{q['code']} {schluessel}: FEHLT – {d['name']} von Hand laden "
                       f"({d['herkunft']}) und nach {ziel.parent} legen")
            continue
        pruefe(ziel, d)
    return log
