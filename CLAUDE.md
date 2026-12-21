# CLAUDE.md — tempokarte

Karte der gemessenen Geschwindigkeiten in Deutschland: wie schnell gefahren wird, was dort erlaubt ist, wie
viele schneller fahren. Zwei Ansichten: Autobahn-Zählstellen der BASt (2010–2014, 2024) und das Straßennetz
von Berlin je Stunde aus Uber-Fahrten (2. Quartal 2019).
Aufbau und Stil wie `vizsim-lab/zaehlkarte`; von dort stammen auch Karten-, Such- und Panel-Bausteine.
Überblick: `README.md`. Einzelheiten: `docs/` (QUELLEN, KARTE, ENTWICKLUNG, LOGO).
Diese Datei = die Regeln, die in jeder Session gelten.

## Harte Regeln

- **Nur Messwerte.** Keine Szenarien, keine Modellwerte (die 117,3 km/h für Tempo 130 aus Tabelle 7 der
  BASt-Studie sind ein Szenario). Nichts auffüllen: Was die Quelle nicht hergibt, bleibt leer („–“, grau).
- **Verschieden gemessen = verschiedene Familie.** `autobahn`, `dauer`, `kurzzeit`, `strecke`
  (`config.FAMILIEN`). Tempo an einem Punkt und Reisetempo über einen Abschnitt (FCD) nie mischen,
  mitteln oder umrechnen. Geschätzte Werte (Telraam) heißen „geschätzt“, Werte sichtbarer Displays „mit
  Anzeige“. Die Fahrzeuggruppe steht immer dabei.
- **Anteil über dem Limit** immer selbst aus den Klassen und nur an Klassengrenzen. Bezug: das Limit,
  ohne Limit 130 (Richtgeschwindigkeit, so beschriftet), bei Anlagen ihr höchstes Limit. Gilt das Limit
  nur zeitweise oder bei Nässe, gibt es keinen Anteil. `pTL` der BASt nur zur Kontrolle (Bezug wechselt
  auf 130, sobald beim Limit ein Zusatz steht).
- **Mittelwerte** nur mit der Zahl der Richtungen, jede Richtung zählt gleich, unvollständige
  Verteilungen nicht. Stundenmittel nur mit der Verkehrsmenge als Gewicht zusammenfassen; ein V85 lässt
  sich aus Mittelwerten nicht ableiten.
- **Straßennetz (`strecke`):** immer eine Stunde, nie ein Tageswert (die Quelle nennt keine Fahrtenzahl).
  Limits und Straßennamen nur aus einem OSM-Abzug aus der Zeit der Fahrten, nie von heute; was dort fehlt,
  ist „unbekannt“, nicht „innerorts 50“. Ein Limit mit Uhrzeit gilt für genau seine Stunden, eins nach
  Wochentag oder Nässe bekommt keinen Vergleich. Auswertung nach Straßenlänge gewichtet.
- **Fahrtrichtungen über das Fernziel zuordnen, nie über die Nummer** (`Ri` ist zwischen den Jahren an drei
  Stellen vertauscht).
- **`pipeline/config/quellen/` ist die einzige Quellenliste** (Aufbau: `pipeline/config/README.md`), auch
  für Vorgemerktes. Der Dateiname ist der Code und steckt in geteilten Links: nie umbenennen. `nr` nie
  umnummerieren. Freitext der Quelle (Limits, Überholverbot) über die gepflegten Tabellen dort; eine
  unbekannte Schreibweise bricht den Bau ab.
- **Kontrollwerte:** `kontrolle` in der Quelldatei und `tests/unit/vertrag.test.js` prüfen dieselben
  veröffentlichten Mittelwerte. Weicht der Bau ab, ist der Bau falsch, nicht die Kontrolle.
- **Erzeugte Dateien nicht von Hand ändern:** `public/data/*` kommt aus `uv run tempokarte site`.
- **Vertrag Pipeline–Karte:** Aufbau von `index.json`, `manifest.json` und `details/N.json` im Kopf von
  `pipeline/src/tempokarte/site.py`, der von `strecke/<Quelle>.json` in `netzdatei.py`. Ändert er sich:
  `VERSION` dort und in `js/data/modell.js` erhöhen, `js/ui/detail.js`, `js/data/netz.js`,
  `tests/unit/daten.js`, `tests/unit/netzdaten.js` und `tests/unit/vertrag.test.js` mitziehen.
- **Rohdaten** bleiben unverändert und kommen nicht ins Repo; die Quelldatei legt sie über die Prüfsumme
  fest. Abrufe nur über `tempokarte.abruf` (robots.txt nach RFC 9309). FragDenStaat schließt Werkzeuge
  aus: solche Dateien von Hand laden.
- **Quellen ohne Lizenz** (docs/QUELLEN.md) nur von öffentlichen Stellen und nur ohne Bedingungen: Block
  `ohne_lizenz`, in der Karte „ohne Lizenz“ mit Link zum Original und „Entfernen lassen“, kein Export.
  Jede andere Quelle braucht eine Lizenz, die eine öffentliche Karte erlaubt. CC BY-NC reicht, solange die
  Karte nicht kommerziell ist; auch dann kein Export.
- **Keine Namen einzelner Beschäftigter** in Daten, Doku oder Issues, nur Behörden und Funktionsadressen.
- **Ohne API-Schlüssel:** Hintergrund OpenFreeMap (lokale `public/style.json`), Relief Mapterhorn, Suche
  Photon. Die Karte wartet auf `style.load`, nicht auf `load`, und muss ohne Hintergrundkarte laufen.
- **MapLibre** nur über `js/lib/maplibre.js`, wird nicht gebündelt (`vite.config.js`); `appType: "mpa"`
  bleibt. Fehlende Bilder liefert `setMissingStyleImageResolver`. `icon-size` ohne Sprünge: MapLibre
  glättet sie weg (js/map/symbole.js).
- **Permalink-Kürzel** (`js/utils/permalinkFormat.js`) sind ein Vertrag mit geteilten Links: nie umdeuten,
  nur ergänzen.
- **`data-tip` nur an ⓘ,** nie an Knöpfen oder Links: Der Tooltip fängt Klicks ab. Bedienelemente bekommen
  `title` und `aria-label`.
- **Fremde Texte** (Namen, Ziele, Hinweise) nur über `esc()` aus `js/utils/html.js` ins HTML, mit
  `lang="de"`.
- **Ansichten** (Kopf von `main.js`) teilen sich Karte und Legende und sind nie zugleich zu sehen. Was zu
  einer gehört, trägt im HTML der Legende `data-nur`; Ebenen legt jede Ansicht unsichtbar an.
- **Ohne DOM halten:** `js/data/modell.js`, `js/data/netz.js`, `js/map/achsen.js`, `js/ui/diagramme.js`,
  `js/utils/html.js`, `js/utils/permalinkFormat.js`, `js/utils/platzRechnung.js`, `js/sprache/texte.js`.

## Konventionen

- **pnpm**, nie npm (`packageManager` in `package.json`, CI mit `--frozen-lockfile`). **uv**, nie `pip`.
- **Sprache:** Deutsch in Doku, Kommentaren und Bezeichnern. Oberfläche Deutsch und Englisch: jeder neue
  Text in beiden Sprachen in `js/sprache/texte.js`, der deutsche auch im HTML (Tests prüfen beides).
- **Farben:** Blau für Geschwindigkeiten, Orange für Anteile und für alles über dem Limit. Neue Stufen mit
  gleichen Helligkeitsschritten, nie nur Farbe als Träger einer Aussage. Das Orange des Logos (`--marke`)
  nur für Zeichen und Schriftzug.
- **Tests:** Jede Falle eines Formats bekommt einen Test mit synthetischer Datei, neues Verhalten der Karte
  einen in `tests/web/`. Vor jedem Push `pnpm test:unit`, `pnpm test:web`, in `pipeline/`
  `uv run pytest` und `uv run ruff check`.
- Die Grenze des Handy-Layouts (760 px, `MOBIL_BIS`) steht auch in `index.html` und `style.css`.
- Push auf `main` liefert aus (nach grünen Tests). Größere Umbauten auf einem Branch mit PR.
