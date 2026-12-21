"""Lizenzangaben der Quellen für die Kartendaten."""

from __future__ import annotations


def lizenz(q: dict) -> dict:
    """`lizenz` und `lizenz_url` – oder `ohne_lizenz`: der Weg, auf dem eine öffentliche Stelle die
    Werte herausgegeben hat, und der Tag der Prüfung (CLAUDE.md, „Quellen ohne Lizenz“). Beides
    zugleich oder keins von beiden ist ein Fehler in der Quelldatei."""
    o = q.get("ohne_lizenz")
    if bool(o) == bool(q.get("lizenz")):
        raise ValueError(f"{q['code']}: entweder `lizenz` oder `ohne_lizenz` angeben")
    if not o:
        return {"lizenz": q["lizenz"], "lizenz_url": q["lizenz_url"]}
    geprueft = o["geprueft"]
    return {"ohne_lizenz": {
        "herausgegeben": " ".join(str(o["herausgegeben"]).split()),
        "geprueft": geprueft.isoformat() if hasattr(geprueft, "isoformat") else str(geprueft),
    }}
