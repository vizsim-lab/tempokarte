"""Ein `Netz` als eine kompakte Datei für die Karte (Vertrag mit js/data/netz.js).

Spalten statt Datensätze, alle in derselben Reihenfolge der n Abschnitte. Bei 34.000 Abschnitten mit
48 Werten spart das gegenüber lesbarem JSON rund vier Fünftel:

- `id`: Kennungen hintereinander, je `ID` Zeichen
- `linien`: Verlauf in Fahrtrichtung, je Abschnitt ein Text (Google Encoded Polyline, 5 Stellen)
- `strasse`: Zeile in `strassen` (-1 = ohne Namen), `regel`: Zeile in `regeln` (osm.Limitregel)
- `klasse`: ein Zeichen je Abschnitt, a | h | n (Autobahn, Haupt-, Nebenstraße), groß = Einbahn
- `mittel`, `v85`: 24 Zeichen je Abschnitt, eins je Stunde: Leerzeichen = nicht gemessen, sonst
  km/h + 35 als Zeichen, ab 92 km/h + 69 (überspringt die Steuerzeichen 127–160)
"""

from __future__ import annotations

from math import asin, cos, radians, sin, sqrt

from tempokarte.modell import Abschnitt, Netz

ID = 7
KLASSE = {"autobahn": "a", "haupt": "h", "neben": "n"}


def zeichen(v: int) -> str:
    return " " if v <= 0 else chr(v + 35) if v < 92 else chr(v + 69)


def polylinie(linie: list[tuple[float, float]]) -> str:
    """(Länge, Breite)-Punkte als Encoded Polyline (Breite zuerst, 1e-5 Grad)."""
    teile, alt = [], (0, 0)
    for lon, lat in linie:
        neu = (round(lat * 1e5), round(lon * 1e5))
        for a, b in zip(alt, neu, strict=True):
            v = (b - a) << 1
            v = ~v if b < a else v
            while v >= 0x20:
                teile.append(chr((0x20 | (v & 0x1F)) + 63))
                v >>= 5
            teile.append(chr(v + 63))
        alt = neu
    return "".join(teile)


def meter(linie: list[tuple[float, float]]) -> float:
    summe = 0.0
    for (l1, b1), (l2, b2) in zip(linie, linie[1:], strict=False):
        p1, p2, dl = radians(b1), radians(b2), radians(l2 - l1)
        summe += asin(sqrt(sin((p2 - p1) / 2) ** 2 + cos(p1) * cos(p2) * sin(dl / 2) ** 2))
    return 2 * 6_371_000 * summe


def _ort(a: Abschnitt) -> tuple[int, int, str]:
    """Reihenfolge in Kacheln von rund einem Kilometer: Nachbarn stehen beieinander, das Packen
    lohnt sich, und ein Diff bleibt an seinem Ort."""
    lon, lat = a.linie[0]
    return int(lat * 100), int(lon * 70), a.id


def spalten(netz: Netz) -> dict:
    abschnitte = sorted(netz.abschnitte, key=_ort)
    strassen = sorted({a.strasse for a in abschnitte if a.strasse})
    nr = {s: i for i, s in enumerate(strassen)}
    regeln = sorted({a.regel for a in abschnitte}, key=repr)
    regel_nr = {r: i for i, r in enumerate(regeln)}
    if falsch := [a.id for a in abschnitte if len(a.id) != ID]:
        raise ValueError(f"Kennung nicht {ID} Zeichen lang: {falsch[:3]}")
    return {
        "n": len(abschnitte), "strassen": strassen, "regeln": [r.json() for r in regeln],
        "id": "".join(a.id for a in abschnitte),
        "linien": [polylinie(a.linie) for a in abschnitte],
        "strasse": [nr.get(a.strasse, -1) for a in abschnitte],
        "regel": [regel_nr[a.regel] for a in abschnitte],
        "klasse": "".join(KLASSE[a.klasse].upper() if a.einbahn else KLASSE[a.klasse]
                          for a in abschnitte),
        "mittel": "".join(zeichen(v) for a in abschnitte for v in a.mittel),
        "v85": "".join(zeichen(v) for a in abschnitte for v in a.v85),
    }
