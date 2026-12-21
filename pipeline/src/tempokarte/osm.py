"""Straßen aus einem OSM-Abzug: Verlauf zwischen zwei Knoten eines Weges, Name, Straßenklasse und
Tempolimit – so, wie sie zum Stand des Abzugs eingetragen waren.

FCD verweisen auf OSM-Knoten und gelten für eine vergangene Zeit. Limits von heute wären falsch: In
Berlin haben sich viele seit 2019 geändert. Darum gehört zu jeder solchen Quelle ein Abzug aus ihrer
Zeit (`dateien.osm` in der Quelldatei).

Tempolimit: `maxspeed:forward`/`:backward` vor `maxspeed`, dazu `maxspeed:conditional`. Gilt eine
Bedingung jeden Tag zu festen vollen Stunden („30 @ (22:00-06:00)“), gehört sie zum Limit der Stunde
(`stunden`). Jede andere (Wochentage, Nässe) bleibt als Text stehen (`zeitweise`) – Werte über alle
Tage lassen sich damit nicht vergleichen. Bedingungen nur für schwere Fahrzeuge zählen nicht: Die
Werte kommen von Pkw.
"""

from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

SCHRITT = 7  # verkehrsberuhigter Bereich: Schrittgeschwindigkeit
SCHRITT_TEXTE = {"walk", "DE:walk", "DE:living_street"}
TYPEN = {"DE:urban": 50, "DE:zone30": 30, "DE:zone:30": 30, "DE:zone20": 20, "DE:zone:20": 20}
KLASSEN = {
    "autobahn": {"motorway", "motorway_link"},
    "haupt": {f"{k}{e}" for k in ("trunk", "primary", "secondary", "tertiary")
              for e in ("", "_link")},
}
_BEDINGT = re.compile(r"\s*([A-Za-z:]+|\d+)\s*@\s*(\([^()]*\)|[^;]*)\s*(?:;|$)")
_TAEGLICH = re.compile(r"(?:Mo-Su\s*(?:,\s*PH\s*)?)?(\d\d):(\d\d)-(\d\d):(\d\d)")
_NICHT_PKW = re.compile(r"hgv|goods|weight|trailer|axle|bus|length", re.I)


@dataclass(frozen=True)
class Limitregel:
    """`limit` in km/h, None = kein Limit; `bekannt` False: in OSM steht nichts. `stunden` =
    (limit, von, bis): gilt täglich von `von` bis vor `bis` Uhr. `zeitweise`: Bedingung, die sich
    keiner Stunde des Tages zuordnen lässt, wie in OSM."""

    limit: int | None = None
    bekannt: bool = True
    stunden: tuple[int | None, int, int] | None = None
    zeitweise: str | None = None

    def json(self) -> dict:
        d = {"limit": self.limit} if self.bekannt else {}
        if self.stunden:
            d["stunden"] = list(self.stunden)
        if self.zeitweise:
            d["zeitweise"] = self.zeitweise
        return d


UNBEKANNT = Limitregel(bekannt=False)


def _wert(text: str | None) -> tuple[bool, int | None]:
    """(bekannt, km/h oder None für „kein Limit“)"""
    if text is None:
        return False, None
    if text.isdigit():
        return True, int(text)
    if text == "none":
        return True, None
    if text in SCHRITT_TEXTE:
        return True, SCHRITT
    return (True, TYPEN[text]) if text in TYPEN else (False, None)


def limitregel(tags: dict[str, str], vorwaerts: bool) -> Limitregel:
    """Das Limit eines Weges in einer Fahrtrichtung."""
    seite = "forward" if vorwaerts else "backward"
    bekannt, limit = _wert(tags.get(f"maxspeed:{seite}", tags.get("maxspeed")))
    if not bekannt:
        bekannt, limit = _wert(tags.get("maxspeed:type", tags.get("source:maxspeed")))
    if not bekannt and tags.get("highway") == "living_street":
        bekannt, limit = True, SCHRITT
    bedingt = tags.get(f"maxspeed:{seite}:conditional", tags.get("maxspeed:conditional"))
    if not bedingt:
        return Limitregel(limit, bekannt)
    teile = _BEDINGT.findall(bedingt)
    if teile and all(_NICHT_PKW.search(wann) for _, wann in teile):
        return Limitregel(limit, bekannt)
    if len(teile) == 1:
        gilt, bei = _wert(teile[0][0])
        zeit = _TAEGLICH.fullmatch(teile[0][1].strip("() "))
        if gilt and zeit and zeit[2] == zeit[4] == "00":
            von, bis = int(zeit[1]) % 24, int(zeit[3]) % 24
            if von != bis:
                return Limitregel(limit, bekannt, stunden=(bei, von, bis))
    return Limitregel(limit, bekannt, zeitweise=" ".join(bedingt.split()))


def klasse(highway: str) -> str:
    return next((k for k, werte in KLASSEN.items() if highway in werte), "neben")


@dataclass
class Weg:
    id: int
    tags: dict[str, str]
    knoten: list[int]
    lagen: list[tuple[float, float]]  # (Länge, Breite) je Knoten

    @property
    def einbahn(self) -> int:
        """1 = nur in Richtung des Weges, -1 = nur gegen sie, 0 = beide Richtungen"""
        if (angabe := self.tags.get("oneway")) in ("-1", "reverse"):
            return -1
        return int(angabe in ("yes", "true", "1") or (angabe is None and (
            self.tags.get("junction") in ("roundabout", "circular")
            or self.tags.get("highway") in KLASSEN["autobahn"])))

    def zwischen(self, start: int, ende: int) -> tuple[list[tuple[float, float]], bool] | None:
        """(Verlauf von `start` nach `ende`, in Richtung des Weges?) – None, wenn der Weg nicht
        beide Knoten hat. Geschlossene Wege (Kreisel, Schleifen): der kürzere Weg herum, in
        Einbahnstraßen nur in Fahrtrichtung."""
        a = [i for i, k in enumerate(self.knoten) if k == start]
        b = [i for i, k in enumerate(self.knoten) if k == ende]
        n = len(self.knoten)
        geschlossen = n > 2 and self.knoten[0] == self.knoten[-1]
        moeglich = []
        for i in a:
            for j in b:
                if i < j:
                    moeglich.append((list(range(i, j + 1)), True))
                elif i > j:
                    moeglich.append((list(range(i, j - 1, -1)), False))
                if geschlossen and i > j:
                    moeglich.append((list(range(i, n)) + list(range(1, j + 1)), True))
                elif geschlossen and i < j:
                    moeglich.append((list(range(i, -1, -1)) + list(range(n - 2, j - 1, -1)), False))
        if self.einbahn:
            moeglich = [m for m in moeglich if m[1] == (self.einbahn > 0)] or moeglich
        moeglich = [m for m in moeglich if len(m[0]) > 1]
        if not moeglich:
            return None
        spur, vorwaerts = min(moeglich, key=lambda m: len(m[0]))
        return [self.lagen[i] for i in spur], vorwaerts


@dataclass
class Strassen:
    """Die Wege eines Abzugs, die zu Abschnitten (Weg, Startknoten, Endknoten) gehören können."""

    wege: dict[int, Weg]
    je_knoten: dict[int, list[int]] = field(default_factory=lambda: defaultdict(list))

    def __post_init__(self) -> None:
        for w in self.wege.values():
            for k in set(w.knoten):
                self.je_knoten[k].append(w.id)

    def finde(self, weg: int, start: int, ende: int
              ) -> tuple[Weg, list[tuple[float, float]], bool] | None:
        """Der Weg selbst – oder, wenn er im Abzug fehlt oder geteilt wurde, ein anderer Weg, der
        beide Knoten hat (bei mehreren der mit dem kürzesten Verlauf)."""
        w = self.wege.get(weg)
        if w and (z := w.zwischen(start, ende)):
            return w, *z
        andere = [self.wege[i] for i in sorted(set(self.je_knoten.get(start, ()))
                                               & set(self.je_knoten.get(ende, ())))]
        treffer = [(w, *z) for w in andere if (z := w.zwischen(start, ende))]
        return min(treffer, key=lambda x: len(x[1])) if treffer else None


def lies(pfad: Path, wege: set[int], knoten: set[int]) -> Strassen:
    """Alle Straßen aus `wege` und alle, die mindestens zwei der `knoten` haben."""
    import osmium

    gefunden = {}
    datei = osmium.FileProcessor(str(pfad), osmium.osm.NODE | osmium.osm.WAY).with_locations()
    for o in datei.with_filter(osmium.filter.KeyFilter("highway")):
        if not o.is_way():
            continue
        refs = [n.ref for n in o.nodes]
        if o.id not in wege and sum(r in knoten for r in refs) < 2:
            continue
        if len(refs) < 2 or not all(n.location.valid() for n in o.nodes):
            continue
        gefunden[o.id] = Weg(o.id, dict(o.tags), refs,
                             [(n.location.lon, n.location.lat) for n in o.nodes])
    return Strassen(gefunden)
