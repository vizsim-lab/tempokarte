"""Kommandozeile: `uv run tempokarte fetch | site | quellen` (aus pipeline/)."""

from __future__ import annotations

from typing import Annotated

import typer

from tempokarte import site as site_
from tempokarte.config import Pfade, quellen

app = typer.Typer(add_completion=False, no_args_is_help=True)
Quellen = Annotated[list[str] | None, typer.Option(help="nur diese Quellen (Code)")]


@app.command()
def fetch(quelle: Quellen = None) -> None:
    """Rohdaten nach pipeline/data/raw/ holen (nur was robots.txt erlaubt). Was von Hand geladen
    werden muss, nennt das Protokoll; dann Exit-Code 1."""
    from tempokarte import abruf

    fehlt = False
    for code, q in quellen().items():
        if quelle and code not in quelle:
            continue
        for zeile in site_.ADAPTER[q["adapter"]].hole(q, Pfade()):
            typer.echo(zeile)
            fehlt |= "FEHLT" in zeile
    for zeile in abruf.bericht():
        typer.echo(zeile)
    raise typer.Exit(int(fehlt))


@app.command()
def site(datum: Annotated[str | None, typer.Option(help="Erzeugungsdatum (JJJJ-MM-TT)")] = None,
         nur_pruefen: Annotated[bool, typer.Option(help="bauen, aber nichts schreiben")] = False,
         ) -> None:
    """Kartendaten nach public/data/ schreiben. Bricht ab, wenn die Kontrollwerte nicht stimmen."""
    bau = site_.baue(datum=datum)
    for zeile in bau.protokoll:
        typer.echo(zeile)
    if not nur_pruefen:
        for pfad in site_.schreibe(bau, Pfade().karte):
            typer.echo(f"{pfad.relative_to(Pfade().repo)}: {pfad.stat().st_size / 1000:.0f} kB")


@app.command("quellen")
def quellen_() -> None:
    """Alle Quellen der Konfiguration mit Familie, Stand und Lizenz auflisten."""
    for code, q in quellen(nur_live=False).items():
        lizenz = q.get("lizenz") or ("ohne Lizenz" if "ohne_lizenz" in q else "Lizenz offen")
        typer.echo(f"{q['nr']:>3} {q['status']:<9} {q['familie']:<9} {code:<20} {q['name']} "
                   f"({lizenz})")
