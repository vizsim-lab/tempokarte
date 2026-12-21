<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/logo/tempokarte-logo-weiss.svg">
  <img src="public/logo/tempokarte-logo.svg" width="420" alt="Logo der Tempokarte: eine Kartennadel als Zeiger eines Tachos">
</picture>

# Tempokarte – wie schnell in Deutschland wirklich gefahren wird

Wie schnell fahren die Leute auf der Autobahn, wo kein Tempolimit gilt? Wie viele halten sich an 120? Und
wie schnell kommt man nachts durch Berlin? Gemessen wird das an vielen Stellen, veröffentlicht fast nie.
Die Tempokarte sammelt gemessene Geschwindigkeiten und zeigt, wie schnell gefahren wird, was dort
erlaubt ist und wie viele schneller fahren.

**[Zur Karte →](https://vizsim-lab.github.io/tempokarte/)**

## Was die Karte zeigt

### Autobahnen

- **112 Zählstellen**, je Fahrtrichtung: mittleres Tempo, Anteil über dem Limit und
  V85 (das Tempo, das 85 % der Fahrzeuge nicht überschreiten) für Pkw, Krafträder und Lieferwagen
  bis 3,5 t. Grundlage sind Tabellen der BASt für 2010 bis 2014 und 2024.
- **Jede Fahrtrichtung für sich:** Das Zeichen einer Stelle ist entlang der Straße geteilt, jede
  Hälfte liegt auf der Straßenseite, auf der sie fährt.
- **Auswertung je Tempolimit** für den Kartenausschnitt: Zahl der Richtungen, Mittel, kleinster und
  größter Wert. Filter nach Limit, Zeitraum, Ballungsraum, Kurve, Neigung und Lkw-Überholverbot.
- **Verteilung je Stelle** (Klick): Anteil der Fahrzeuge je 10-km/h-Klasse mit der Limitlinie. Hat sich
  das Limit geändert, liegt das Jahr davor gleich als Vergleich darüber.

### Straßen in Berlin

- **Das Straßennetz nach Uhrzeit:** mittleres Tempo und V85 von Uber-Fahrten je Abschnitt, Fahrtrichtung
  und Stunde des Tages, 2. Quartal 2019. Ein Regler wählt die Stunde.
- **V85 über dem Limit:** wo mindestens 15 % der Fahrten im Schnitt über den ganzen Abschnitt schneller
  waren als erlaubt. Nachtlimits zählen nur nachts.
- **Auswertung je Tempolimit** in Straßenkilometern, Filter nach Limit und Straßenklasse.
- **Tagesverlauf je Abschnitt** (Klick) mit dem Limit jeder Stunde.

Beides ist verschieden gemessen, das Tempo an einem Punkt und das Reisetempo über einen Abschnitt samt
Ampelhalten. Die Karte zeigt darum immer nur eins davon und vergleicht nichts über die Ansichten hinweg.

Nur Messwerte, keine Modelle. Die Mittelwerte beschreiben die gezeigten Stellen, nicht das ganze
Autobahnnetz: 59 der 65 Zählstellen von 2024 liegen in Niedersachsen, Baden-Württemberg und Sachsen.

## Mehr dazu

- [Quellen](docs/QUELLEN.md): was in der Karte ist, was als Nächstes kommt, was geprüft und verworfen
  wurde – auch zu Floating Car Data
- [Was die Karte zeigt](docs/KARTE.md): Kennzahlen, Limits und die Eigenheiten der Daten
- [Entwicklung](docs/ENTWICKLUNG.md): Aufbau, Pipeline, Tests, Auslieferung

## Mitmachen

Du kennst Geschwindigkeitsmessungen, die hier fehlen? Gern über das Formular
[„Messdaten melden“](https://github.com/vizsim-lab/tempokarte/issues/new?template=quelle-melden.yml).

## Lizenz

- **Code:** AGPL-3.0-or-later. Oberfläche und Teile der Pipeline stammen aus der
  [Zählkarte](https://github.com/vizsim-lab/zaehlkarte).
- **Daten:** die Lizenz der jeweiligen Quelle. Die BASt hat ihre Tabellen auf Anfrage herausgegeben,
  aber keine Lizenz genannt. Die Karte zeigt nur die Zahlen, kennzeichnet sie als „ohne Lizenz“ und
  verlinkt das Original. Wer Rechte daran hält, kann sie
  [entfernen lassen](https://github.com/vizsim-lab/tempokarte/issues/new?template=daten-entfernen.yml).
  Die Uber-Daten stehen unter
  [CC BY-NC 3.0 US](https://creativecommons.org/licenses/by-nc/3.0/us/): Wer die Karte kommerziell nutzen
  will, muss sie weglassen. Data retrieved from Uber Movement, (c) 2020 Uber Technologies, Inc.,
  https://movement.uber.com. Verlauf, Namen und Limits der Berliner Straßen © OpenStreetMap-Mitwirkende
  (ODbL).
- Hintergrundkarte © OpenStreetMap-Mitwirkende, OpenFreeMap; Relief: Mapterhorn; Lage der Fernziele:
  GeoNames (CC BY 4.0).
