"""BASt: „Gesamtergebnistabelle zur Geschwindigkeitsauswertung“ – je Zählstelle und Fahrtrichtung
mittlere Geschwindigkeit, Standardabweichung und 16 Geschwindigkeitsklassen des Leichtverkehrs ohne
Anhänger (LVo: Krafträder, Pkw, Lieferwagen bis 3,5 t), alle Tage, 0–24 Uhr.

Aufbau: Blatt „Ergebnisse“, die Einheiten stehen ÜBER den Spaltennamen, die Daten beginnen direkt
darunter – wer dort eine Zeile überspringt, verliert eine Richtung. 2010–2014 haben 260 Spalten
(dazu Güterverkehr, Busse, Tageszeiten), 2024 hat 39.

Fallen:
- **Lage:** Bis 2014 heißen die Spalten `Koor_GK3_*`, ab 2012 stehen darin aber UTM-Werte (Zone 32).
  Erkennbar am Rechtswert: Gauß-Krüger, Streifen 3, beginnt bei 3.000.000. Fehlt die Lage (0/0),
  gilt die eines anderen Jahres; es gilt immer die jüngste.
- **Richtungsnummer:** `Ri` 1 und 2 sind an drei Zählstellen (Kemnitz, Radefeld, Lörrach) zwischen
  2014 und 2024 vertauscht. Was zusammengehört, sagt das Fernziel, nie die Nummer.
- **Einheiten:** Die Klassen `q_…_uG<Untergrenze>` stehen in Fahrzeugen je Tag, `q_…_0-24` in
  Fahrzeugen je Stunde. In Geisingen 2024 stehen auch die Klassen je Stunde, und nur von 80 bis
  150 km/h: 10 % der Fahrzeuge fehlen, und Mittel und Streuung passen zu den beschnittenen Klassen.
  Solche Zeilen gelten als unvollständig (kein V85, kein Anteil, nicht in Mittelwerten).
- **`vm` 0:** keine Messung in dem Jahr (`ber_Mon` „------------“).
- **Limit:** Freitext; jede Schreibweise steht in der Quelldatei (`limits`).
- **`pTL`** (Anteil schneller als TL, nur 2010–2014) bezieht sich auf 130 km/h, sobald beim Limit
  ein Zusatz steht. Der Adapter rechnet den Anteil darum selbst aus den Klassen und nutzt `pTL` nur
  zur Kontrolle (Bericht).
- **Ballungsraum** fehlt 2012–2014 („- keine Angabe -“) und kommt dann aus dem nächstgelegenen Jahr
  derselben Zählstelle.
"""

from __future__ import annotations

import hashlib
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl

from tempokarte import kennwerte
from tempokarte.config import Pfade, fernziele
from tempokarte.modell import Bestand, Limit, Messung, Richtung, Stelle
from tempokarte.projektion import aus_epsg
from tempokarte.richtung import winkel

GRUPPE = "LVo_Mo-So"
KLASSEN_SPALTEN = [f"q_{GRUPPE}_uG{g}_Ri" for g in kennwerte.KLASSEN]
PFLICHT = ["DZ_Nr", "DZ_Name", "Land_Code", "Str_Kl", "Str_Nr", "Ri", "Fernziel_Ri", "TL_Ri",
           f"q_{GRUPPE}_0-24_Ri", f"vm_{GRUPPE}_0-24_Ri", f"svm_{GRUPPE}_0-24_Ri",
           *KLASSEN_SPALTEN]
LAGE = (("UTM32_E", "UTM32_N"), ("Koor_GK3_R", "Koor_GK3_H"))
OHNE_ANGABE = {"", "- keine Angabe -"}
FAHRBAHN = {"gerade": "gerade", "kurvig": "kurvig"}
NEIGUNG = {"eben (< 2%)": "eben", "2-4%": "steigung", "> 4%": "steigung", "Kuppe": "kuppe",
           "Kuppe/Wanne": "kuppe"}
BALLUNGSRAUM = {"innerhalb": True, "Ballungsraum": True, "außerhalb": False,
                "kein Ballungsraum": False}
# In der Zählkarte bringen zwei Quellen dieselben Zählstellen mit: das Land in Baden-Württemberg,
# sonst die BASt – beide mit der Nummer der BASt und der Richtungsnummer von 2023 bis 2025
ZAEHLKARTE = {"BW": "bw_land_kfz"}
KOPFZEILEN = 15  # so weit oben muss die Zeile mit den Spaltennamen stehen


def text(x) -> str:
    """Zelle als Text: 120.0 -> „120“, None -> leer, Leerraum vereinheitlicht."""
    if x is None:
        return ""
    if isinstance(x, float) and x.is_integer():
        x = int(x)
    return " ".join(str(x).split())


def zahl(x) -> float:
    try:
        return float(x)
    except (TypeError, ValueError):
        return 0.0


def lies_blatt(pfad: Path) -> list[dict]:
    """Die Datenzeilen als {Spalte: Zelle} – jede Zeile mit einer Zahl in DZ_Nr."""
    buch = openpyxl.load_workbook(pfad, read_only=True, data_only=True)
    try:
        zeilen = buch["Ergebnisse"].iter_rows(values_only=True)
        for _, zeile in zip(range(KOPFZEILEN), zeilen, strict=False):
            if "DZ_Nr" in zeile:
                kopf = [text(z) for z in zeile]
                break
        else:
            raise ValueError(f"{pfad.name}: keine Zeile mit Spaltennamen (DZ_Nr) gefunden")
        if fehlend := [s for s in PFLICHT if s not in kopf]:
            raise ValueError(f"{pfad.name}: Spalten fehlen: {', '.join(fehlend)}")
        nr = kopf.index("DZ_Nr")
        return [dict(zip(kopf, z, strict=False)) for z in zeilen if zahl(z[nr]) > 0]
    finally:
        buch.close()


def lage(zeile: dict) -> tuple[float, float] | None:
    """(Länge, Breite) oder None ohne Koordinaten."""
    for r, h in LAGE:
        if r in zeile:
            ost, nord = zahl(zeile[r]), zahl(zeile[h])
            if ost <= 0 or nord <= 0:
                return None
            lon, lat = aus_epsg(25832 if ost < 1_000_000 else 31467).zurueck(ost, nord)
            return round(float(lon), 5), round(float(lat), 5)
    raise ValueError("keine Spalten mit Koordinaten")


def zuordnung(q: dict, feld: str, wert: str, wo: str):
    """Freitext der Quelle über die gepflegte Tabelle in der Quelldatei; unbekannt = Abbruch."""
    if wert not in q[feld]:
        raise ValueError(f"{wo}: unbekannter Text {wert!r} – in `{feld}` der Quelldatei eintragen")
    return q[feld][wert]


def messung(q: dict, jahr: int, zeile: dict, wo: str) -> Messung | None:
    """Eine Zeile als Messung; None, wenn in dem Jahr nicht gemessen wurde (vm = 0)."""
    tempo = zahl(zeile[f"vm_{GRUPPE}_0-24_Ri"])
    if tempo <= 0:
        return None
    limit_text = text(zeile["TL_Ri"])
    limit = Limit(**zuordnung(q, "limits", limit_text, wo))
    klassen = [zahl(zeile[s]) for s in KLASSEN_SPALTEN]
    je_stunde = zahl(zeile[f"q_{GRUPPE}_0-24_Ri"])
    anteil = kennwerte.abdeckung(klassen, je_stunde)
    if anteil is None or anteil > kennwerte.HOECHSTENS:
        raise ValueError(f"{wo}: Klassen und Verkehrsmenge passen nicht zusammen ({anteil})")
    vollstaendig = anteil >= kennwerte.VOLLSTAENDIG_AB
    bezug = limit.bezug if vollstaendig else None
    uev = text(zeile.get("Lkw_ÜV_Ri"))
    hinweise = []
    if not vollstaendig:
        besetzt = [g for g, n in zip(kennwerte.KLASSEN, klassen, strict=True) if n > 0]
        hinweise.append(
            f"Die Geschwindigkeitsklassen reichen hier nur von {besetzt[0]} bis {besetzt[-1] + 10} "
            f"km/h, {round(100 * (1 - anteil))} % der Fahrzeuge fehlen. V85 und Anteil über dem "
            "Limit lassen sich daraus nicht bestimmen, und in Mittelwerten zählt die Stelle nicht "
            "mit.")
    return Messung(
        jahr=jahr, limit=limit, limit_text=limit_text, tempo=round(tempo, 1),
        streuung=round(zahl(zeile[f"svm_{GRUPPE}_0-24_Ri"]), 1) or None,
        v85=kennwerte.v85(klassen) if vollstaendig else None,
        ueber=kennwerte.anteil_ueber(klassen, bezug) if bezug else None,
        ueber20=kennwerte.anteil_ueber(klassen, bezug + 20) if bezug else None,
        klassen=[round(n) for n in klassen],
        fahrzeuge_tag=round(24 * je_stunde),
        unvollstaendig=None if vollstaendig else round(anteil, 3),
        zeitraum=text(zeile.get("ber_Mon")) or None,
        fahrstreifen=int(zahl(zeile.get("Anz_FS_Ri"))) or None,
        fahrbahn=FAHRBAHN.get(text(zeile.get("Fahrbahnf"))),
        neigung=NEIGUNG.get(text(zeile.get("Längsn"))),
        ballungsraum=BALLUNGSRAUM.get(text(zeile.get("Ballungsr"))),
        lkw_ueberholverbot=zuordnung(q, "lkw_ueberholverbot", uev, wo) if uev else None,
        lkw_ueberholverbot_text=None if uev in OHNE_ANGABE else uev,
        hinweise=hinweise)


def _abgleich_ptl(q: dict, zeile: dict, m: Messung) -> float | None:
    """Abweichung (Prozentpunkte) vom `pTL` der BASt, wo beide denselben Bezug haben."""
    if f"pTL_{GRUPPE}_0-24_Ri" not in zeile or m.ueber is None:
        return None
    gleicher_bezug = m.limit_text.isdigit() or m.limit.bezug == 130
    return abs(m.ueber - zahl(zeile[f"pTL_{GRUPPE}_0-24_Ri"])) if gleicher_bezug else None


def _ergaenze_ballungsraum(messungen: list[Messung]) -> int:
    """Fehlt die Angabe, gilt die des nächstgelegenen Jahres derselben Zählstelle."""
    bekannt = [m for m in messungen if m.ballungsraum is not None]
    offen = [m for m in messungen if m.ballungsraum is None]
    if bekannt:
        for m in offen:
            m.ballungsraum = min(bekannt, key=lambda b: abs(b.jahr - m.jahr)).ballungsraum
    return len(offen) if bekannt else 0


def _gleiche_richtungen(richtungen: list[Richtung]) -> int:
    """Gleiche Werte für beide Richtungen in einem Jahr: wohl ein Wert für den Querschnitt."""
    if len(richtungen) != 2:
        return 0
    a, b = ({m.jahr: m for m in r.messungen} for r in richtungen)
    n = 0
    for jahr in a.keys() & b.keys():
        if a[jahr].klassen == b[jahr].klassen and a[jahr].tempo == b[jahr].tempo:
            n += 1
            for m in (a[jahr], b[jahr]):
                m.hinweise.append(
                    "In der Tabelle stehen für beide Fahrtrichtungen dieselben Werte. "
                    "Wahrscheinlich gelten sie für den ganzen Querschnitt.")
    return n


def _pruefe_datei(pfad: Path, d: dict) -> None:
    if not pfad.is_file():
        raise FileNotFoundError(f"{pfad} fehlt – `tempokarte fetch` ausführen oder von "
                                f"{d['herkunft']} laden")
    if d.get("sha256") and hashlib.sha256(pfad.read_bytes()).hexdigest() != d["sha256"]:
        raise ValueError(f"{pfad.name}: Prüfsumme weicht ab – andere Fassung als in der Quelldatei")


def lese(q: dict, pfade: Pfade) -> Bestand:
    ziele = fernziele(pfade)
    je_stelle: dict[str, list[tuple[int, dict]]] = defaultdict(list)
    for jahr, d in sorted(q["dateien"].items()):
        pfad = pfade.roh / q["code"] / d["name"]
        _pruefe_datei(pfad, d)
        for zeile in lies_blatt(pfad):
            je_stelle[f"{int(zahl(zeile['DZ_Nr'])):04d}"].append((jahr, zeile))

    stellen, bericht = [], []
    ptl: list[float] = []
    zaehler: Counter[str] = Counter()
    getauscht, unvollstaendig, unbekannt = [], [], set()
    for nummer, zeilen in sorted(je_stelle.items()):
        lagen = [(jahr, p) for jahr, z in zeilen if (p := lage(z))]
        if not lagen:
            bericht.append(f"{nummer}: ohne Lage, fehlt in der Karte")
            continue
        punkt = max(lagen, key=lambda x: x[0])[1]
        neu = max(zeilen, key=lambda x: x[0])
        name = text(neu[1]["DZ_Name"])

        # Richtungen nach Fernziel, Reihenfolge wie im jüngsten Jahr
        richtungen: dict[str, Richtung] = {}
        nummern: dict[str, set[int]] = defaultdict(set)
        for jahr, z in sorted(zeilen, key=lambda x: (-x[0], zahl(x[1]["Ri"]))):
            ziel = text(z["Fernziel_Ri"])
            r = richtungen.setdefault(ziel, Richtung(ziel, text(z.get("Nahziel_Ri")) or None))
            nummern[ziel].add(int(zahl(z["Ri"])))
            m = messung(q, jahr, z, f"{nummer} {name} {jahr}")
            if m is None:
                zaehler["ohne Messung"] += 1
                continue
            r.messungen.append(m)
            zaehler["Messungen"] += 1
            if (a := _abgleich_ptl(q, z, m)) is not None:
                ptl.append(a)
            if m.unvollstaendig is not None:
                unvollstaendig.append(f"{name} {jahr} Ri. {ziel}")
        if len(richtungen) > 2:
            raise ValueError(f"{nummer} {name}: mehr als zwei Fernziele {list(richtungen)}")
        if any(len(n) > 1 for n in nummern.values()):
            getauscht.append(name)

        liste = list(richtungen.values())
        orte = [ziele.get(r.ziel) for r in liste]
        unbekannt |= {r.ziel for r, o in zip(liste, orte, strict=True) if o is None}
        for i, r in enumerate(liste):
            gegen = orte[1 - i] if len(liste) == 2 else None
            r.winkel = winkel(punkt, orte[i], gegen)
            r.messungen.sort(key=lambda m: m.jahr)
        zaehler["gleiche Werte in beiden Richtungen"] += _gleiche_richtungen(liste)
        zaehler["Ballungsraum aus anderem Jahr"] += _ergaenze_ballungsraum(
            [m for r in liste for m in r.messungen])
        liste = [r for r in liste if r.messungen]
        if not liste:
            bericht.append(f"{nummer} {name}: nie gemessen, fehlt in der Karte")
            continue
        land = text(neu[1]["Land_Code"])
        stellen.append(Stelle(
            id=f"{q['code']}:{nummer}", quelle=q["code"], kennung=nummer, name=name,
            strasse=f"{text(neu[1]['Str_Kl'])} {text(neu[1]['Str_Nr'])}", land=land,
            lon=punkt[0], lat=punkt[1], richtungen=liste,
            verweise=_zaehlkarte(land, nummer, zeilen, liste)))

    if unbekannt:
        raise ValueError(f"Fernziele ohne Lage in config/fernziele.csv: {sorted(unbekannt)}")
    bericht += [
        f"{len(stellen)} Zählstellen, " + ", ".join(f"{n} {k}" for k, n in zaehler.items() if n),
        "Richtungsnummern zwischen den Jahren vertauscht (nach Fernziel zugeordnet): "
        + (", ".join(getauscht) or "–"),
        "Klassen unvollständig: " + (", ".join(unvollstaendig) or "–"),
    ]
    if ptl:
        bericht.append(f"Anteil über dem Limit gegen pTL der BASt ({len(ptl)} Zeilen mit gleichem "
                       f"Bezug): größte Abweichung {max(ptl):.2f} Prozentpunkte")
    return Bestand(stellen, bericht)


def _zaehlkarte(land: str, nummer: str, zeilen: list[tuple[int, dict]],
                richtungen: list[Richtung]) -> dict[str, str]:
    """Fernziel -> Kennung derselben Richtung in der Zählkarte. Nur für Zählstellen aus der Tabelle
    für 2024: davor kann die Nummer der Richtung eine andere sein."""
    code = ZAEHLKARTE.get(land, "bast_kfz")
    ri = {text(z["Fernziel_Ri"]): int(zahl(z["Ri"])) for jahr, z in zeilen if jahr >= 2023}
    return {r.ziel: f"{code}:{nummer}-{ri[r.ziel]}" for r in richtungen if r.ziel in ri}


def hole(q: dict, pfade: Pfade) -> list[str]:
    """Rohdateien holen, soweit sie eine Adresse haben; den Rest nennt das Protokoll."""
    from tempokarte import abruf

    log = []
    ordner = pfade.roh / q["code"]
    for jahr, d in sorted(q["dateien"].items()):
        ziel = ordner / d["name"]
        if ziel.is_file():
            log.append(f"{q['code']} {jahr}: schon da")
        elif d.get("url"):
            abruf.lade(d["url"], ziel)
            log.append(f"{q['code']} {jahr}: geladen")
        else:
            log.append(f"{q['code']} {jahr}: FEHLT – {d['name']} von Hand laden "
                       f"({d['herkunft']}) und nach {ordner} legen")
            continue
        _pruefe_datei(ziel, d)
    return log
