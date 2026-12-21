"""Kartendaten bauen: Quellen lesen -> public/data/.

Aufbau (Vertrag mit js/data/modell.js und js/ui/detail.js, geprüft in tests/unit/vertrag.test.js;
`VERSION` erhöhen, wenn sich Felder ändern):

- `manifest.json`: `version`, `erzeugt`, `klassen` (Untergrenzen in km/h), `dateien`, `quellen`
  (`familie`, Name, Träger, Fahrzeuggruppe, Lizenz oder `ohne_lizenz`, vorgeschriebene `nennung`,
  Hinweise, Umfang; bei Messstellen `herkunft` je Jahr, bei Fahrten über Abschnitte `datei`, `ort`,
  `zeitraum` und `osm_stand` = Stand von Straßennamen und Limits)
- `index.json`: die Messstellen, drei Tabellen (`felder` + `werte`), die über Zeilennummern
  aufeinander zeigen:
  - `stellen`: `quelle` = Zeile in `quellen`, `chunk` = Nummer der Datei in details/
  - `richtungen`: `stelle`; `winkel` = ungefähre Fahrtrichtung in Grad ab Norden
    (tempokarte.richtung), `zaehlkarte` = Kennung derselben Richtung in der Zählkarte
  - `messungen`: `richtung`; `limit` in km/h (null = kein Tempolimit) mit `art` und `zusatz`
    (modell.Limit); `bezug` = woran „über dem Limit“ gemessen wird (ohne Limit 130, null bei Limits,
    die nur zeitweise gelten); `ueber` = Anteil in %; `unvollstaendig` = 1, wenn in den Klassen
    Fahrzeuge fehlen – solche Messungen zählen in keinem Mittelwert mit
- `details/NN.json`: je Messung (Schlüssel = Zeile in `messungen`) die Klassen und alles, was nur
  die Detailansicht zeigt
- `strecke/<code>.json`: ein Netz aus Abschnitten mit Werten je Stunde (Aufbau: netzdatei.py)
"""

from __future__ import annotations

import json
import re
import shutil
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import date
from pathlib import Path
from statistics import fmean

from tempokarte import kennwerte, netzdatei
from tempokarte.adapters import bast_tempo, uber_movement
from tempokarte.config import Pfade, quellen
from tempokarte.lizenz import lizenz
from tempokarte.modell import Bestand, Messung, Netz, Stelle

VERSION = 2
STELLEN_JE_DATEI = 40
ADAPTER = {"bast_tempo": bast_tempo, "uber_movement": uber_movement}
STELLEN = ("id", "quelle", "kennung", "name", "strasse", "land", "lon", "lat", "chunk")
RICHTUNGEN = ("stelle", "ziel", "nahziel", "winkel", "zaehlkarte")
MESSUNGEN = ("richtung", "jahr", "limit", "art", "zusatz", "tempo", "v85", "ueber", "bezug",
             "fahrbahn", "neigung", "ballungsraum", "lkw_uev", "unvollstaendig")


@dataclass
class Bau:
    manifest: dict
    index: dict
    details: dict[int, dict]
    netze: dict[str, dict] = field(default_factory=dict)  # Code -> Inhalt von strecke/<code>.json
    protokoll: list[str] = field(default_factory=list)


def _rund(x: float | None, stellen: int = 1) -> float | None:
    return None if x is None else round(x, stellen)


def _zeile(m: Messung, richtung: int) -> list:
    return [richtung, m.jahr, m.limit.wert, m.limit.art, m.limit.zusatz, m.tempo, _rund(m.v85),
            _rund(m.ueber), m.limit.bezug, m.fahrbahn, m.neigung,
            None if m.ballungsraum is None else int(m.ballungsraum), m.lkw_ueberholverbot,
            int(m.unvollstaendig is not None)]


def _detail(m: Messung) -> dict:
    alles = {
        "klassen": m.klassen, "streuung": m.streuung, "ueber20": _rund(m.ueber20),
        "fahrzeuge_tag": m.fahrzeuge_tag, "zeitraum": m.zeitraum, "fahrstreifen": m.fahrstreifen,
        "limit_text": m.limit_text, "lkw_uev_text": m.lkw_ueberholverbot_text,
        "hinweise": m.hinweise,
    }
    return {k: v for k, v in alles.items() if v not in (None, [])}


def mittel_je_limit(stellen: list[Stelle], jahr: int,
                    anders: dict[str, str | None] | None = None) -> dict[str, tuple[float, int]]:
    """Einfaches Mittel der Richtungen je Limit in einem Jahr: „ohne“ oder km/h -> (Mittel, Zahl).
    Ohne Limits, die nur zeitweise gelten, und ohne unvollständige Verteilungen. `anders`:
    Schreibweise des Limits -> andere Gruppe (None = zählt nicht mit), für `pruefe_kontrolle`."""
    werte = defaultdict(list)
    for s in stellen:
        for r in s.richtungen:
            for m in r.messungen:
                if m.jahr != jahr or m.limit.bezug is None or m.unvollstaendig is not None:
                    continue
                gruppe = "ohne" if m.limit.wert is None else str(m.limit.wert)
                werte[(anders or {}).get(m.limit_text, gruppe)].append(m.tempo)
    werte.pop(None, None)
    return {k: (fmean(v), len(v)) for k, v in werte.items()}


def pruefe_kontrolle(q: dict, bestand: Bestand) -> list[str]:
    """Mittelwerte je Limit gegen veröffentlichte Werte (`kontrolle` in der Quelldatei). Die Zahl
    der Richtungen zählt nur, wenn sie veröffentlicht ist. `anders` nennt Schreibweisen, die der
    Bericht einer anderen Gruppe zuordnet als die Karte."""
    log, falsch = [], []
    for k in q.get("kontrolle") or []:
        ist = mittel_je_limit(bestand.stellen, k["jahr"], k.get("anders"))
        for limit, (mittel, n) in k["mittel"].items():
            v, anzahl = ist.get(limit, (float("nan"), 0))
            zeile = (f"{k['jahr']}, {limit}: {v:.1f} km/h aus {anzahl} Richtungen, erwartet "
                     f"{mittel:.1f}" + (f" aus {n}" if n else ""))
            log.append(f"Kontrolle {zeile}")
            if f"{v:.1f}" != f"{mittel:.1f}" or (n and anzahl != n):
                falsch.append(zeile)
    if falsch:
        raise ValueError(f"{q['code']}: Kontrolle fehlgeschlagen – " + "; ".join(falsch))
    return log


def _quelle(q: dict) -> dict:
    """Was die Karte über jede Quelle weiß, gleich welcher Familie."""
    return {
        "code": q["code"], "familie": q["familie"], "name": q["name"], "traeger": q["traeger"],
        "titel": q["titel"], "herausgeber": q["herausgeber"],
        "art": " ".join(q["art"].split()), "fahrzeuge": q["fahrzeuge"],
        "weg": " ".join(q["weg"].split()), "portal": q["portal"], **lizenz(q),
        **({"nennung": q["nennung"]} if "nennung" in q else {}),
        "hinweise": [" ".join(h.split()) for h in q.get("hinweise", [])],
    }


def _umfang_stellen(q: dict, bestand: Bestand) -> dict:
    messungen = [m for s in bestand.stellen for r in s.richtungen for m in r.messungen]
    return {
        "herkunft": {str(j): d["herkunft"] for j, d in q["dateien"].items()},
        "stellen": len(bestand.stellen), "messungen": len(messungen),
        "jahre": sorted({m.jahr for m in messungen}),
    }


def _umfang_netz(q: dict, netz: Netz) -> dict:
    if not re.fullmatch(r"\d{4}-Q[1-4]", q["zeitraum"]):
        raise ValueError(f"{q['code']}: `zeitraum` muss ein Quartal sein, etwa 2019-Q2")
    return {
        "datei": f"strecke/{q['code']}.json", "ort": q["ort"], "zeitraum": q["zeitraum"],
        "osm_stand": str(q["dateien"]["osm"]["stand"]),
        "abschnitte": len(netz.abschnitte),
        "kilometer": round(sum(netzdatei.meter(a.linie) for a in netz.abschnitte) / 1000),
    }


def baue(pfade: Pfade | None = None, *, datum: str | None = None,
         nur: list[str] | None = None) -> Bau:
    pfade = pfade or Pfade()
    alle = {k: q for k, q in quellen(pfade).items() if not nur or k in nur}
    protokoll, liste = [], []
    stellen, richtungen, messungen = [], [], []
    details: dict[int, dict] = defaultdict(dict)
    netze: dict[str, dict] = {}
    codes: list[str] = []  # Quellen mit Messstellen, in der Reihenfolge von `stellen.quelle`
    for code, q in alle.items():
        inhalt = ADAPTER[q["adapter"]].lese(q, pfade)
        protokoll += [f"{code}: {z}" for z in inhalt.bericht]
        if isinstance(inhalt, Netz):
            liste.append(_quelle(q) | _umfang_netz(q, inhalt))
            netze[code] = {"version": VERSION, **netzdatei.spalten(inhalt)}
            continue
        protokoll += [f"{code}: {z}" for z in pruefe_kontrolle(q, inhalt)]
        liste.append(_quelle(q) | _umfang_stellen(q, inhalt))
        codes.append(code)
        for s in inhalt.stellen:
            chunk = len(stellen) // STELLEN_JE_DATEI
            stellen.append([s.id, len(codes) - 1, s.kennung, s.name, s.strasse, s.land, s.lon,
                            s.lat, chunk])
            for r in s.richtungen:
                richtungen.append([len(stellen) - 1, r.ziel, r.nahziel, r.winkel,
                                   s.verweise.get(r.ziel)])
                for m in r.messungen:
                    details[chunk][str(len(messungen))] = _detail(m)
                    messungen.append(_zeile(m, len(richtungen) - 1))
    manifest = {
        "version": VERSION, "erzeugt": datum or date.today().isoformat(),
        "klassen": list(kennwerte.KLASSEN),
        "dateien": {"index": "index.json", "details": "details/{n}.json"}, "quellen": liste,
    }
    index = {
        "version": VERSION, "quellen": codes,
        "stellen": {"felder": list(STELLEN), "werte": stellen},
        "richtungen": {"felder": list(RICHTUNGEN), "werte": richtungen},
        "messungen": {"felder": list(MESSUNGEN), "werte": messungen},
    }
    return Bau(manifest, index, dict(details), netze, protokoll)


def _json(x) -> str:
    return json.dumps(x, ensure_ascii=False, separators=(",", ":"))


def index_text(index: dict) -> str:
    """index.json mit einer Zeile je Datensatz – so zeigt ein Diff, welche Stelle sich ändert."""
    teile = []
    for k, v in index.items():
        if isinstance(v, dict):
            werte = ",\n".join(_json(z) for z in v["werte"])
            v = f'{{"felder":{_json(v["felder"])},"werte":[\n{werte}\n]}}'
        else:
            v = _json(v)
        teile.append(f'"{k}":{v}')
    return "{\n" + ",\n".join(teile) + "\n}\n"


def netz_text(netz: dict) -> str:
    """Eine Zeile je Spalte, die Verläufe je Abschnitt."""
    teile = [f'"{k}":' + ("[\n" + ",\n".join(_json(x) for x in v) + "\n]" if k == "linien"
                          else _json(v)) for k, v in netz.items()]
    return "{\n" + ",\n".join(teile) + "\n}\n"


def schreibe(bau: Bau, ziel: Path) -> list[Path]:
    details, strecke = ziel / "details", ziel / "strecke"
    for ordner, inhalt in ((details, bau.details), (strecke, bau.netze)):
        shutil.rmtree(ordner, ignore_errors=True)
        if inhalt:
            ordner.mkdir(parents=True)
    dateien = {
        ziel / "manifest.json": json.dumps(bau.manifest, ensure_ascii=False, indent=1) + "\n",
        ziel / "index.json": index_text(bau.index),
    }
    for n, d in sorted(bau.details.items()):
        zeilen = ",\n".join(f'"{k}":{_json(v)}' for k, v in d.items())
        dateien[details / f"{n}.json"] = '{"messungen":{\n' + zeilen + "\n}}\n"
    for code, netz in bau.netze.items():
        dateien[strecke / f"{code}.json"] = netz_text(netz)
    for pfad, inhalt in dateien.items():
        pfad.write_text(inhalt, encoding="utf-8")
    return list(dateien)
