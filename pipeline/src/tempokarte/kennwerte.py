"""Kennwerte aus Geschwindigkeitsklassen: V85, Anteil über einer Geschwindigkeit und die Prüfung,
ob die Klassen überhaupt alle gemessenen Fahrzeuge enthalten. Reine Rechnung, ohne Dateien."""

from __future__ import annotations

from collections.abc import Sequence

# Untergrenzen der 16 Klassen der BASt in km/h; die letzte Klasse (ab 180) ist nach oben offen
KLASSEN = (0, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180)

# Welcher Anteil der gemessenen Fahrzeuge in den Klassen steckt: Vollständige Zeilen der BASt liegen
# zwischen 98 und 102 % (Rundung), Geisingen 2024 bei 90 %. Darunter gelten die Klassen als
# unvollständig, darüber passt die Zeile nicht zusammen.
VOLLSTAENDIG_AB = 0.95
HOECHSTENS = 1.05


def v85(anzahl: Sequence[float], grenzen: Sequence[int] = KLASSEN) -> float | None:
    """Die Geschwindigkeit, die 85 % der Fahrzeuge nicht überschreiten – innerhalb der Klasse
    linear interpoliert. None ohne Fahrzeuge oder wenn sie in der offenen obersten Klasse liegt."""
    gesamt = sum(anzahl)
    if gesamt <= 0:
        return None
    ziel, bisher = 0.85 * gesamt, 0.0
    for i, n in enumerate(anzahl):
        if bisher + n >= ziel:
            if i + 1 == len(grenzen):
                return None
            return grenzen[i] + (grenzen[i + 1] - grenzen[i]) * (ziel - bisher) / n
        bisher += n
    return None


def anteil_ueber(anzahl: Sequence[float], tempo: int,
                 grenzen: Sequence[int] = KLASSEN) -> float | None:
    """Anteil der Fahrzeuge (in %), die `tempo` oder schneller fahren. `tempo` muss eine
    Klassengrenze sein – dazwischen wird nicht geschätzt."""
    if tempo not in grenzen:
        raise ValueError(f"{tempo} km/h ist keine Klassengrenze")
    gesamt = sum(anzahl)
    if gesamt <= 0:
        return None
    return 100 * sum(n for g, n in zip(grenzen, anzahl, strict=True) if g >= tempo) / gesamt


def abdeckung(anzahl: Sequence[float], je_stunde: float) -> float | None:
    """Welcher Anteil der gemessenen Fahrzeuge steckt in den Klassen (1 = alle)?

    Die Klassen stehen in Fahrzeugen je Tag, `je_stunde` ist das Stundenmittel derselben Gruppe.
    In einer Zeile (Geisingen 2024) stehen auch die Klassen je Stunde – das ist an der
    Größenordnung zu erkennen."""
    if je_stunde <= 0:
        return None
    verhaeltnis = sum(anzahl) / je_stunde
    return verhaeltnis / (24 if verhaeltnis > 5 else 1)
