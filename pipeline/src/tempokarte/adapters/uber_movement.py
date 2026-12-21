"""Uber Movement: mittleres Tempo der Uber-Fahrten je Straßenabschnitt, Fahrtrichtung und Stunde
des Tages, über alle Tage eines Quartals („quarterly speeds by hour of day“). Der Dienst ist
abgeschaltet, die Datei für Berlin ist aus vizsim/unfallkarte erhalten.

Aufbau: eine Zeile je Abschnitt und Stunde. Der Abschnitt ist ein Stück eines OSM-Weges von
`osm_start_node_id` nach `osm_end_node_id`, in Fahrtrichtung; die Gegenrichtung hat eigene Zeilen.
Übernommen werden Mittel und V85 (`speed_kph_mean`, `speed_kph_p85`), auf ganze km/h gerundet.
Die Stunde ist Ortszeit: Für die freie Fahrt nimmt Ubers eigenes Werkzeug (movement-data-toolkit)
zuerst die Stunden 2, 3 und 4, und so verlaufen auch die Werte für Berlin.

Fallen:
- **Keine Fahrtenzahl:** Die Datei nennt nicht, wie viele Fahrten hinter einem Wert stehen. Stunden
  lassen sich deshalb nicht zu einem Tageswert zusammenfassen.
- **Lücken:** Eine Stunde ohne Zeile ist nicht gemessen (zu wenige Fahrten), nicht null.
- **Verlauf:** steht nicht in der Datei. Er kommt aus einem OSM-Abzug aus der Zeit der Fahrten.
  Start und Ende sind oft keine Nachbarn auf dem Weg, und Wege wurden seither geteilt oder neu
  angelegt: Dann gilt ein anderer Weg mit beiden Knoten. Was keiner hat, fehlt in der Karte.
"""

from __future__ import annotations

import base64
import csv
import hashlib
import io
import zipfile
from collections import Counter
from pathlib import Path

from tempokarte import osm, rohdaten
from tempokarte.config import Pfade
from tempokarte.modell import Abschnitt, Netz

STUNDEN = 24
SCHLUESSEL = ("osm_way_id", "osm_start_node_id", "osm_end_node_id")
WERTE = ("speed_kph_mean", "speed_kph_p85")
HOECHSTENS = 200  # km/h: darüber ist es ein Fehler in der Datei


def kennung(weg: int, start: int, ende: int) -> str:
    """Kurze, feste Kennung eines Abschnitts (35 Bit; doppelte fallen in `lese` auf)."""
    h = hashlib.sha1(f"{weg}-{start}-{ende}".encode()).digest()
    return base64.b32encode(h)[:7].decode().lower()


def lies_werte(pfad: Path) -> dict[tuple[int, int, int], tuple[list[int], list[int]]]:
    """(Weg, Start, Ende) -> (Mittel, V85) je Stunde, 0 = nicht gemessen."""
    abschnitte: dict[tuple[int, int, int], tuple[list[int], list[int]]] = {}
    with zipfile.ZipFile(pfad) as z:
        (name,) = [n for n in z.namelist() if n.endswith(".csv") and not n.startswith("__")]
        with z.open(name) as roh:
            zeilen = csv.DictReader(io.TextIOWrapper(roh, encoding="utf-8", newline=""))
            if fehlt := {*SCHLUESSEL, *WERTE, "hour_of_day"} - set(zeilen.fieldnames or ()):
                raise ValueError(f"{name}: Spalten fehlen: {', '.join(sorted(fehlt))}")
            for zeile in zeilen:
                k = tuple(int(zeile[s]) for s in SCHLUESSEL)
                stunde = int(zeile["hour_of_day"])
                neu = [round(float(zeile[w])) for w in WERTE]
                if not all(0 < v <= HOECHSTENS for v in neu):
                    raise ValueError(f"{name}: {k} {stunde} Uhr: {neu} km/h")
                reihen = abschnitte.setdefault(k, ([0] * STUNDEN, [0] * STUNDEN))
                if reihen[0][stunde]:
                    raise ValueError(f"{name}: {k} {stunde} Uhr steht doppelt")
                for reihe, v in zip(reihen, neu, strict=True):
                    reihe[stunde] = v
    return abschnitte


def lese(q: dict, pfade: Pfade) -> Netz:
    dateien = {k: rohdaten.pruefe(rohdaten.pfad(q, pfade, k), q["dateien"][k])
               for k in ("werte", "osm")}
    werte = lies_werte(dateien["werte"])
    strassen = osm.lies(dateien["osm"], {k[0] for k in werte}, {n for k in werte for n in k[1:]})
    abschnitte, zaehler = [], Counter()
    for (weg, start, ende), (mittel, v85) in werte.items():
        treffer = strassen.finde(weg, start, ende)
        if treffer is None:
            zaehler["ohne Verlauf"] += 1
            continue
        w, linie, vorwaerts = treffer
        zaehler["auf einem anderen Weg gefunden"] += w.id != weg
        abschnitte.append(Abschnitt(
            id=kennung(weg, start, ende), linie=linie,
            strasse=w.tags.get("name") or w.tags.get("ref"), klasse=osm.klasse(w.tags["highway"]),
            einbahn=w.einbahn != 0, regel=osm.limitregel(w.tags, vorwaerts),
            mittel=mittel, v85=v85))
    if len({a.id for a in abschnitte}) != len(abschnitte):
        raise ValueError(f"{q['code']}: zwei Abschnitte mit derselben Kennung – Kennung verlängern")
    anteil = len(abschnitte) / len(werte)
    if anteil < (mindestens := q.get("verlauf_mindestens", 0)):
        raise ValueError(f"{q['code']}: nur {100 * anteil:.1f} % der Abschnitte haben im OSM-Abzug "
                         f"einen Verlauf, erwartet {100 * mindestens:.0f} %")
    stunden = Counter(sum(v > 0 for v in a.mittel) for a in abschnitte)
    bericht = [
        f"{len(werte)} Abschnitte in der Datei, {len(abschnitte)} mit Verlauf "
        f"({100 * anteil:.1f} %)" + "".join(f", {n} {k}" for k, n in zaehler.items() if n),
        f"{sum(k * n for k, n in stunden.items())} Werte, alle 24 Stunden bei {stunden[24]}",
        f"ohne Limit in OSM: {sum(not a.regel.bekannt for a in abschnitte)}, Limit mit Uhrzeit: "
        f"{sum(a.regel.stunden is not None for a in abschnitte)}, anders bedingt: "
        f"{sum(a.regel.zeitweise is not None for a in abschnitte)}",
    ]
    return Netz(abschnitte, bericht)
