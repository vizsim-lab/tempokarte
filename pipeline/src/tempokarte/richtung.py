"""Ungefähre Fahrtrichtung einer Zählstelle aus ihren Fernzielen.

Die Tabellen der BASt nennen je Richtung das Fernziel („Hannover“), aber keine Himmelsrichtung. Die
Peilung dorthin zeigt, wohin die Richtung führt; die Achse der Straße trifft sie nur grob (gegen die
Autobahnen in Natural Earth im Median 18° daneben, einzeln bis 70°). Darum richtet die Karte die
Halbkreise an der Autobahn der Hintergrundkarte aus und nimmt diesen Winkel nur für die Frage,
welche der beiden Seiten gemeint ist (js/map/achsen.js)."""

from __future__ import annotations

import math

VOLLES_GEWICHT_KM = 25  # ein nahes Ziel sagt wenig über die Richtung: bis hier zählt es weniger


def peilung(von: tuple[float, float], nach: tuple[float, float]) -> tuple[float, float]:
    """(Winkel in Grad ab Norden im Uhrzeigersinn, Entfernung in km); Punkte: (Länge, Breite)"""
    l1, b1, l2, b2 = map(math.radians, (*von, *nach))
    x = math.sin(l2 - l1) * math.cos(b2)
    y = math.cos(b1) * math.sin(b2) - math.sin(b1) * math.cos(b2) * math.cos(l2 - l1)
    h = math.sin((b2 - b1) / 2) ** 2 + math.cos(b1) * math.cos(b2) * math.sin((l2 - l1) / 2) ** 2
    return math.degrees(math.atan2(x, y)) % 360, 2 * 6371 * math.asin(math.sqrt(h))


def winkel(stelle: tuple[float, float], ziel: tuple[float, float] | None,
           gegenziel: tuple[float, float] | None) -> int | None:
    """Fahrtrichtung zum `ziel` in Grad. Das Ziel der Gegenrichtung zählt umgekehrt mit, beide nach
    Entfernung gewichtet; heben sie sich auf, gilt das fernere. None ohne jedes Ziel."""
    pfeile = []  # (Gewicht, Entfernung, Winkel in Fahrtrichtung)
    for punkt, dreh in ((ziel, 0), (gegenziel, 180)):
        if punkt is not None:
            grad, km = peilung(stelle, punkt)
            pfeile.append((min(1.0, km / VOLLES_GEWICHT_KM), km, grad + dreh))
    if not pfeile:
        return None
    x = sum(g * math.sin(math.radians(w)) for g, _, w in pfeile)
    y = sum(g * math.cos(math.radians(w)) for g, _, w in pfeile)
    if len(pfeile) == 1 or math.hypot(x, y) < 0.15:
        return round(max(pfeile, key=lambda p: p[1])[2]) % 360
    return round(math.degrees(math.atan2(x, y))) % 360
