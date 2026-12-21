# pipeline/config – die Konfiguration der Tempokarte

Die einzige Quellenliste. Die Karte bekommt alles über `public/data/manifest.json`, im Frontend wird
nichts nachgetragen. Gelesen werden die Dateien nur von `src/tempokarte/config.py`, geprüft von
`tests/test_konfiguration.py`.

| Pfad | Inhalt |
|---|---|
| `quellen/<familie>/<code>.yaml` | eine Quelle je Datei |
| `fernziele.csv` | ungefähre Lage der Fernziele, daraus die Fahrtrichtung (`src/tempokarte/richtung.py`) |
| `robots.yaml` | Ausnahmen von robots.txt (bisher keine) |

## Familien

Was verschieden gemessen wird, steht in verschiedenen Familien und wird nie zusammen gemittelt.

| Ordner | Was gemessen wird |
|---|---|
| `autobahn` | Kennwerte fester Zählstellen an Autobahnen |
| `dauer` | Dauermessung an Straßen mit Stundenwerten |
| `kurzzeit` | Kurzzeitmessung mit einzelnen Fahrzeugen (Seitenradar, Displays) |
| `strecke` | Reisetempo je Abschnitt aus Fahrzeugpositionen (FCD) – kein Tempo an einem Punkt |

## Felder

- **Der Dateiname ist der Code** (`a–z`, `0–9`, `_`), in allen Familien eindeutig und unveränderlich:
  Er steckt in den IDs der Stellen und damit in geteilten Links.
- **`nr`** legt die Reihenfolge fest. Eine neue Quelle bekommt die nächste freie Nummer, nie
  umnummerieren.
- **`status`:** `live` = in der Karte, `research` = vorgemerkt, `blocked` = nicht nutzbar.
- **Quellen in der Karte** brauchen `adapter`, `name`, `traeger`, `titel`, `herausgeber`, `art`,
  `fahrzeuge`, `weg`, `portal` und genau eine Lizenzangabe (unten). Schreibt die Lizenz einen Wortlaut
  für die Quellenangabe vor, steht er unter `nennung`. Weitere Felder bestimmt der Adapter, bei der
  BASt etwa `dateien`, `limits`, `lkw_ueberholverbot` und `kontrolle`.
- **Straßennetze** (`strecke`) brauchen dazu `ort`, `zeitraum` als Quartal („2019-Q2“) und unter `dateien`
  die `werte` und einen OSM-Abzug `osm` aus der Zeit der Fahrten mit seinem `stand`.
  `verlauf_mindestens` (0 bis 1): So viele Abschnitte müssen im Abzug einen Verlauf haben, sonst bricht
  der Bau ab.
- **Vorgemerkte Quellen** brauchen `name`, `traeger`, `was`, `umfang`, `lizenz_stand`, `links`,
  `notiz` (was als Nächstes zu tun ist) und `geprueft`.
- **Lizenz:** entweder `lizenz` und `lizenz_url` – oder, wenn eine öffentliche Stelle die Werte ohne
  Lizenz herausgegeben hat, der Block `ohne_lizenz`:

  ```yaml
  ohne_lizenz:
    herausgegeben: >-          # wie die Werte öffentlich wurden, steht so in der Karte
      auf Anfrage nach dem Informationsfreiheitsgesetz herausgegeben, ohne Lizenzangabe
    geprueft: 2026-12-21       # an dem Tag weder Lizenz noch Bedingungen gefunden
  ```

## Kontrollwerte

`kontrolle` ist eine Liste veröffentlichter Mittelwerte, die der Bau treffen muss: Jahr, je Limit
Mittel und Zahl der Richtungen (`null`, wenn sie nicht veröffentlicht ist). Ordnet der Bericht eine
Schreibweise des Limits anders zu als die Karte, steht sie unter `anders`. Weicht ein Wert ab, bricht
`tempokarte site` ab und schreibt nichts.
