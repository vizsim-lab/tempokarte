# Entwicklung

Regeln für jede Änderung: [CLAUDE.md](../CLAUDE.md).

## Aufbau

```
pipeline/                uv-Paket `tempokarte`: Rohdaten -> ein Schema -> Kartendaten
  config/                  die einzige Quellenliste (Aufbau: config/README.md)
  src/tempokarte/          config, modell (Stelle, Richtung, Messung, Limit), kennwerte (V85, Anteile),
                           richtung (Peilung zum Fernziel), projektion (Gauß-Krüger, UTM), abruf
                           (robots.txt), site (Bau und Kontrolle), cli
  src/tempokarte/adapters/ ein Leser je Format
  tests/                   mit synthetischen Tabellen, ohne Rohdaten
public/data/             die Kartendaten (erzeugt, im Git): manifest, index, details/N
index.html, main.js      die Karte (Vite, MapLibre, Positron von OpenFreeMap)
  js/data/                 Modell, Laden – ohne DOM
  js/map/                  Ebenen, Zeichen, Achse der Autobahn, Hintergrundkarten
  js/ui/                   Legende, Detailansicht, Diagramme, Platz der Panels
  js/sprache/              Texte Deutsch/Englisch
tests/                   unit/ (node --test), web/ (Playwright gegen den Build)
```

## Karte

```bash
pnpm install
pnpm dev                 # http://localhost:5173
pnpm test:unit
pnpm test:web            # baut dist/ und testet es im Browser
```

Einmal vorher: `pnpm exec playwright install chromium`. Läuft noch ein `pnpm preview`, startet
`pnpm test:web` nicht.

## Pipeline

```bash
cd pipeline
uv sync
uv run tempokarte fetch       # Rohdaten nach pipeline/data/raw/
uv run tempokarte site        # Kartendaten nach public/data/
uv run tempokarte quellen     # alle Quellen mit Stand und Lizenz
uv run pytest && uv run ruff check
```

`fetch` holt die Tabellen 2010–2014 aus
[vizsim/autobahn_speeds](https://github.com/vizsim/autobahn_speeds). Die Tabelle für 2024 liegt nur auf
FragDenStaat, dessen robots.txt Werkzeuge ausschließt: von der
[Anfrage](https://fragdenstaat.de/anfrage/geschwindigkeitsmessungen-auf-bab-gesamtergebnistabellen-ab-2015/)
laden und als `geschw-gesamtergebnistabelle-de-24-lvo.xlsx` nach `pipeline/data/raw/bast_tempo/` legen.
Alle Dateien sind über ihre Prüfsumme festgelegt.

`site` vergleicht die Mittelwerte je Limit mit den Kontrollwerten der Quelldatei und schreibt nichts,
wenn einer abweicht.

## Eine neue Quelle

1. Die vorgemerkte Datei unter `pipeline/config/quellen/<familie>/` ausfüllen und auf `status: live`
   setzen (Felder: [config/README.md](../pipeline/config/README.md)).
2. Einen Leser in `src/tempokarte/adapters/` schreiben: `lese(quelle, pfade) -> Bestand` und
   `hole(quelle, pfade)`, in `site.ADAPTER` eintragen.
3. Einen Test mit einer kleinen synthetischen Datei, für jede Falle des Formats einen.
4. `uv run tempokarte site`, `pnpm test:unit` (prüft den Vertrag an den echten Daten), `pnpm test:web`.

Bisher kennt die Karte eine Familie. Mit der zweiten braucht die Legende einen Umschalter und jede
Familie eigene Stufen: Stadttempo passt nicht auf die Skala der Autobahn, und Mittelwerte über
Familien hinweg gibt es nicht.

## Auslieferung

Die CI prüft Pipeline und Karte bei jedem Push. Auf `main` liefert sie das getestete `dist/` nach GitHub
Pages aus. Dafür muss Pages einmal eingeschaltet sein: Settings, Pages, Source „GitHub Actions“.
Solange es aus ist, überspringt der Lauf die Auslieferung mit einem Hinweis.
