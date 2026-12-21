# Was die Karte zeigt

## Kennzahlen

| Kennzahl | Bedeutung | Woher |
|---|---|---|
| mittleres Tempo | Durchschnitt aller gemessenen Fahrzeuge einer Richtung | aus der Tabelle |
| über dem Limit | Anteil der Fahrzeuge, die schneller fahren als erlaubt; ohne Limit schneller als die Richtgeschwindigkeit 130 | aus den Klassen gerechnet |
| V85 | 85 % der Fahrzeuge fahren höchstens so schnell | aus den Klassen, in der Klasse linear interpoliert |

Geschwindigkeiten sind blau, Anteile orange, je dunkler, desto höher. Grau heißt: gemessen, aber diese
Kennzahl lässt sich dort nicht bestimmen.

Den **Anteil über dem Limit** gibt es, wo ein Limit rund um die Uhr gilt oder gar keins. Kann eine
Anlage niedriger schalten, zählt ihr höchstes Limit; der wahre Anteil ist dann eher größer. Gilt ein
Limit nur zu bestimmten Uhrzeiten oder bei Nässe, bleibt der Anteil leer, denn die Klassen umfassen
den ganzen Tag.

## Zeichen

Eine Stelle ist eine Scheibe, geteilt entlang der Autobahn. Jede Hälfte ist eine Fahrtrichtung und
liegt auf ihrer Straßenseite (rechts der Fahrtrichtung). Eine weiße Hälfte heißt: nicht gemessen oder
gerade gefiltert. Kleine Zeichen sind Messungen, die mehr als fünf Jahre älter sind als die jüngste in
der Karte.

Die Trennlinie folgt der nächsten Autobahn der Hintergrundkarte. Ist die nicht da (Luftbild, keine
Verbindung), zeigt sie zum Fernziel der Richtung und liegt dann nur ungefähr richtig.

## Welche Messung zu sehen ist

Je Richtung die jüngste im gewählten Zeitraum. Erst danach greifen die übrigen Filter: Wer nur „ohne
Limit“ zeigt, sieht keine alten Werte von Strecken, auf denen inzwischen ein Limit gilt.

## Auswertung je Tempolimit

Einfaches Mittel der Richtungen, die gerade in der Karte zu sehen sind, jede zählt gleich. So rechnet
auch die BASt: Für 2024 trifft die Karte die Werte aus Tabelle 7 ihrer
[Studie zum Tempolimit](https://www.bmv.de/SharedDocs/DE/Artikel/StV/bast-studie-co2-einsparmoeglichkeiten-tempolimit-autobahnen.html)
(März 2025) genau.

| Limit | Mittel 2024 | Richtungen |
|---|---|---|
| 80 | 85,0 km/h | 4 |
| 100 | 99,7 km/h | 16 |
| 120 | 112,0 km/h | 17 |
| 130 | 122,2 km/h | 6 (ohne Geisingen, siehe unten) |
| ohne | 124,1 km/h | 78 |

Die 117,3 km/h, die dort für Tempo 130 stehen, sind ein Szenario und kein Messwert.

Auch die Werte für 2010 aus dem
[Bericht der BASt zu 2010–2014](https://opus4.hbz-nrw.de/opus45-bast/files/2612/Geschwindigkeiten-BAB-2010-2014.pdf.pdf)
(September 2016) ergeben sich aus den Tabellen: 118,3 km/h bei Tempo 130, 124,7 km/h ohne Limit. Mit
diesen beiden Zahlen wird oft der Zeitverlust durch ein Tempolimit gerechnet. Die 118,3 stammen aus drei
Richtungen an zwei Stellen: Ammerich (A 3) mit 132,9 km/h und Ringen-Vettelhoven (A 61) mit 111,0 und
111,1 km/h.

Die Karte zeigt für 2010 ohne Limit 124,2 km/h und bei Tempo 120 115,2 statt 115,6 km/h, weil sie zwei
Fälle anders zuordnet. Anlagen ohne Höchstwert („VBA (max -)“, drei Richtungen) zählen hier als „ohne
Limit“, wie in der Studie von 2025; der Wert des Berichts ergibt sich nur ohne sie. Pleidelsheim, 50 m
hinter dem Ende von Tempo 120, zählt hier als „ohne Limit“, im Bericht offenbar zu Tempo 120.

## Was sich daraus nicht ablesen lässt

**Ein Unterschied zwischen zwei Limits ist kein Effekt des Limits.** Die Stellen sind nicht zufällig
verteilt. Bei Tempo 130 liegen drei von acht Richtungen in Kurven, bei Tempo 120 neun von 17, ohne Limit
nur acht von 78 (2024).

**Ein Vorher und Nachher an einer Stelle auch nicht.** Von 2014 auf 2024 ist es fast überall langsamer
geworden: An den 22 Richtungen, an denen in beiden Jahren dasselbe Limit galt, sank das Mittel im Schnitt
um 3,9 km/h, an 21 davon ging es zurück. An den 15 darunter ohne Limit waren es 4,7 km/h.

Ein Beispiel ist Hirschfeld (A 72). Richtung Plauen gilt inzwischen Tempo 130, Richtung Zwickau weiter
kein Limit:

| Hirschfeld | Mittel 2014 | Mittel 2024 | über 150 km/h 2014 | 2024 |
|---|---|---|---|---|
| Richtung Plauen, 2024 mit Tempo 130 | 126,7 km/h | 124,6 km/h | 14,6 % | 3,4 % |
| Richtung Zwickau, ohne Limit | 131,4 km/h | 123,1 km/h | 17,5 % | 9,4 % |

Das Mittel fiel ohne Limit sogar stärker als mit. Der Anteil über 150 km/h ging mit Limit deutlicher
zurück, aber ein einzelner Querschnitt belegt keinen Effekt. Dazu kommt, dass die BASt je Stelle und Jahr
verschiedene Monate ausgewertet hat.

## Eigenheiten der BASt-Tabellen

Einzelheiten im Kopf von
[`bast_tempo.py`](../pipeline/src/tempokarte/adapters/bast_tempo.py), jede mit einem Test.

- **Richtungsnummern wechseln:** In Kemnitz, Radefeld und Lörrach ist Richtung 1 von 2014 die
  Richtung 2 von 2024. Die Karte ordnet nach dem Fernziel.
- **Koordinaten:** Die Spalten heißen bis 2014 „GK3“, enthalten ab 2012 aber UTM-Werte.
- **„Anteil schneller als TL“** (2010–2014) bezieht sich auf 130 km/h, sobald beim Limit ein Zusatz
  steht, etwa „100 (200m nach TL 120)“. Die Karte rechnet den Anteil deshalb selbst. Wo der Bezug
  derselbe ist, weichen beide um höchstens 0,55 Prozentpunkte ab.
- **Geisingen 2024** (A 81, Tempo 130): Die Klassen reichen nur von 80 bis 150 km/h, rund 10 % der
  Fahrzeuge fehlen. Mittel und Streuung passen zu diesen beschnittenen Klassen. Die Stelle bekommt
  einen Hinweis und zählt in Mittelwerten nicht mit.
- **Kemnitz 2014:** gleiche Werte für beide Richtungen, wahrscheinlich ein Wert für den ganzen
  Querschnitt.
- **Ballungsraum** fehlt in den Tabellen 2012 bis 2014 und kommt aus dem nächstgelegenen Jahr derselben
  Stelle.
- **Ausgewertete Monate** unterscheiden sich je Stelle und Jahr. Die Detailansicht nennt sie.
