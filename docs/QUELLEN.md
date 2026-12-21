# Quellen

Stand 21.12.2026. Die maßgebliche Liste ist [`pipeline/config/quellen/`](../pipeline/config/quellen)
(eine Datei je Quelle, auch für alles Vorgemerkte); hier steht das Warum. Kontrollen und Verstöße
gehören in [geschwindigkeitskontrollen](https://github.com/vizsim-lab/geschwindigkeitskontrollen) –
die Tempokarte nimmt nur Messungen, die alle Fahrzeuge erfassen.

## In der Karte

**BASt, Gesamtergebnistabellen zur Geschwindigkeitsauswertung** (2010–2014 und 2024): 112 Zählstellen,
638 Messungen. Je Richtung mittlere Geschwindigkeit, Standardabweichung und 16 Klassen für den
Leichtverkehr ohne Anhänger. Herausgegeben auf zwei Anfragen über FragDenStaat
([2010–2014](https://fragdenstaat.de/anfrage/orte-und-ergebnisse-der-geschwindigkeitsmessstellen-auf-bab/),
[2024](https://fragdenstaat.de/anfrage/geschwindigkeitsmessungen-auf-bab-gesamtergebnistabellen-ab-2015/)),
ohne Lizenz. Für 2015 bis 2023 gibt es laut BASt keine solche Auswertung. Eigenheiten:
[KARTE.md](KARTE.md#eigenheiten-der-bast-tabellen).

Wie die BASt die Stellen für 2010–2014 ausgewählt und ihre Werte auf das Netz hochgerechnet hat, steht in
[ihrem Bericht von 2016](https://opus4.hbz-nrw.de/opus45-bast/files/2612/Geschwindigkeiten-BAB-2010-2014.pdf.pdf).

**Uber Movement, Berlin** (2. Quartal 2019, FCD): mittleres Tempo und V85 je Straßenabschnitt,
Fahrtrichtung und Stunde des Tages. Die Datei hat 550.333 Werte für 34.697 Abschnitte. Der Dienst ist
abgeschaltet, sie stammt aus dem Archiv der
[Unfallkarte](https://github.com/vizsim/unfallkarte/blob/main/pipeline/src/unfallkarte/uber.py). Lizenz ist
CC BY-NC 3.0 US, so steht es in Ubers eigenem Werkzeug für diese Daten, dem npm-Paket
[movement-data-toolkit](https://www.npmjs.com/package/movement-data-toolkit). Verlauf, Straßennamen und Limits
kommen aus OpenStreetMap mit dem Stand vom 1. Januar 2020
([Abzug von Geofabrik](https://download.geofabrik.de/europe/germany/berlin.html), ODbL). Was die Werte sagen
und was nicht: [KARTE.md](KARTE.md#straßen-in-berlin).

## Als Nächstes

| Quelle | Was gemessen wird | Umfang | Lizenz | Was fehlt |
|---|---|---|---|---|
| [Berlin](https://daten.berlin.de/datensaetze/verkehrsdetektion-berlin), Verkehrsdetektion | Stundenmittel für Kfz, Pkw, Lkw | rund 290 Querschnitte, 2015 bis Juni 2025 | dl-de/by-2-0 | Leser aus der Zählkarte um das Tempo ergänzen; keine Verteilung, also kein V85; Limit aus dem [Datensatz der Stadt](https://daten.berlin.de/datensaetze/tempolimits-wfs-08198ab7) (dl-de/zero-2-0) |
| [Berlin zählt Mobilität](https://berlin-zaehlt.de/csv/), Telraam | je Stunde V85 und Pkw je 10-km/h-Klasse | private Kamerazähler, seit 2021 | CC BY 4.0 | neuer Leser; nur als „geschätzt“ |
| [Moers](https://www.offenesdatenportal.de/dataset/verkehrszahlung-in-moers-2021), Seitenradar | jedes Fahrzeug, Limit im Dateinamen | rund 540 Tage an 140 Stellen, 2010–2022 | dl-de/zero-2-0 | Leser aus der Zählkarte um das Tempo ergänzen |
| [Olpe](https://opendata.olpe.de/dataset/?q=Verkehrsmessung), Radar | jedes Fahrzeug mit Klasse und Richtung | 13 Messungen, 2025–2026 | dl-de/by-2-0, eine CC BY 4.0 | ebenso; Limit aus OpenStreetMap |
| [Lkw-FCD 2019](https://zenodo.org/records/18978058) | Reisezeit von Lkw je Autobahnabschnitt | alle Autobahnen, 1,2 GB | CC BY 4.0 | neuer Leser; Werte alle 10 Minuten statt je Stunde |

**Berlin zuerst:** Dort haben drei Quellen unabhängig voneinander gemessen. Verkehrsdetektion und Uber
überschneiden sich im 2. Quartal 2019. So lässt sich prüfen, wie weit Reisetempo und Punktmessung an
derselben Stelle auseinanderliegen. Die Tempolimits der Stadt gelten für heute und passen damit zu den
neueren Werten der Detektoren, nicht zu den Fahrten von 2019.

**Telraam** ist die einzige offene Quelle mit einer Verteilung an gewöhnlichen Stadtstraßen. Das Tempo
ist aus der angenommenen Fahrzeuglänge geschätzt und liegt nach
[eigener Auswertung](https://telraam.net/scienceus/blog/precision-accuracy-and-validations-of-the-original-telraam-sensor)
rund 10 % zu niedrig, bei erst zwei Vergleichen mit Radar. Den Nachfolger S2 nennt eine
[Studie der FHNW](https://www.fhnw.ch/plattformen/verkehr-mobilitaet/validierung-von-telraam-sensoren-zur-verkehrszaehlung-und-geschwindigkeitsmessung/)
(September 2026) für Geschwindigkeiten verlässlich, Zahlen dazu fehlen noch. Außerhalb von „Berlin zählt
Mobilität“ gilt CC BY-NC 4.0, der Abruf braucht einen API-Schlüssel wie in der Unfallkarte.

**Hamburg** veröffentlicht keine Geschwindigkeiten: Die Wärmebildkameras
[zählen nur](https://www.hamburg.de/politik-und-verwaltung/behoerden/bvm/aktuelles/pressemeldungen/news-verkehrszaehlprojekt-192548),
die Verkehrslage kennt nur Stufen, und Uber Movement gab es in Deutschland
[nur für Berlin](https://www.nahverkehrspraxis.de/uber-movement-neue-plattform-fuer-verkehrsdaten/).

## Floating Car Data

FCD messen die Reisegeschwindigkeit über einen Abschnitt, Zählstellen das Tempo an einem Punkt. Beides
wird nie gemischt.

| Datensatz | Was er enthält | Darf er auf die Karte? |
|---|---|---|
| [Lkw-Reisezeiten 2019](https://zenodo.org/records/18978058), Uni Wuppertal mit Daten des ADAC ([Aufsatz](https://pmc.ncbi.nlm.nih.gov/articles/PMC13069021/)) | Reisezeit von Lkw über 7,5 t je Abschnitt, alle 10 Minuten, werktags 4–20 Uhr, mit Geometrie | **ja, CC BY 4.0** – sagt aber nichts über Pkw und Tempolimits |
| [enviroCar](https://opendata.stadt-muenster.de/dataset/envirocar-fahrzeug-sensordaten-und-fahrtstrecken) | einzelne Fahrten Freiwilliger mit Tempo aus dem Auto, seit 2013 | ja, ODbL – aber keine Stichprobe, je Abschnitt nur einzelne Personen |
| [Uber Movement Berlin](https://github.com/vizsim/unfallkarte/blob/main/pipeline/src/unfallkarte/uber.py) | Tempo je Straßenabschnitt und Stunde des Tages, 2. Quartal 2019 | **ja, CC BY-NC 3.0 US** – solange die Karte nicht kommerziell ist, und ohne Export; **in der Karte** |
| [MeTS-10](https://github.com/iarai/MeTS-10) (HERE), Berlin | Tempo je Straßenabschnitt alle 15 Minuten | nein: nur für akademische Zwecke, Weitergabe unter offenen Lizenzen verboten |
| [Verkehrslage Hamburg](https://suche.transparenz.hamburg.de/dataset/verkehrslage-auf-autobahnen-schleifen-hamburg25) (INRIX) | vier Stufen von „fließend“ bis „gestaut“ | offen, aber ohne km/h |
| [FCD des Landes Berlin](https://archiv.berliner-verkehr.de/2026/08/12/offene-verkehrsdatenplattform-berlin-datenbestand-nutzung-und-transparenz-aus-senat/) | Grundlage der Verkehrslage | nein: laut Senat (August 2026) aus Lizenzgründen nicht veröffentlicht |

Offene FCD für **Pkw** auf deutschen Autobahnen, aufgeteilt nach Tempolimit, hat die Suche nicht
gefunden. Ausgewertet hat Pkw-FCD die Uni Wuppertal
([Arbeitspapier, März 2020](https://www.gut.uni-wuppertal.de/fileadmin/bauing/leerkamp/Homepage_alt/Downloads/202003_Tempolimit/20200305-Evaluation_speed_FCD.pdf)):
629.252 Pkw aus Daten des ADAC, April 2017, nur Abschnitte ohne Limit. Über ihre Fahrt gemittelt waren dort
21 % der Pkw schneller als 130 und 9 % schneller als 140 km/h. Der Datensatz ist nicht veröffentlicht. Die
offenen Lkw-Reisezeiten kommen aber von derselben Universität und aus Daten desselben Anbieters, und deren
Rohdaten enthalten auch Pkw. Dort nach Mittelwerten je Abschnitt für Pkw zu fragen, ist der
aussichtsreichste Weg.

## Nur in Echtzeit

Die dichtesten Autobahndaten hat die **Autobahn GmbH**: Mittel je Minute und Fahrstreifen, Pkw und
Nutzfahrzeuge getrennt, allein in Nordrhein-Westfalen 979 Zählstellen an Abschnitten ohne Limit
([IW-Studie](https://www.iwkoeln.de/fileadmin/user_upload/Studien/IW-Trends/PDF/2024/IW-Trends_2024-04-06_Puls-Wendt.pdf)).
Zugang nur mit Freigabe über die Mobilithek, ein Archiv gibt es nicht. Für Bayern nennt
[BayernInfo](https://www.bayerninfo.de/en/about-bayerninfo-1/data-offer/private-transport-data) die
Daten ausdrücklich kostenlos. Die Karte müsste selbst mitschreiben.

## Kommunen: vorhanden oder auf Anfrage

| Kommune | Was es gibt | Stand |
|---|---|---|
| [Neuss](https://github.com/Khazuar/neuss-dialogdisplays) | 109 Auslesungen von Displays, fertig aufbereitet, Limit bekannt | CC0 laut Repo-Betreiber, mit der Stadt klären |
| [Konstanz](https://offenedaten-konstanz.de/blog/geschwindigkeitsanzeigedisplays-konstanz) | Werte von 16 wechselnden Displays, eine CSV je Straße, Zeitraum und Richtung | Felder und Lizenz noch zu prüfen, das Portal war nicht abrufbar |
| Osnabrück | 44 Dateien vom Seitenradar seit 2011, jedes Fahrzeug | auf Anfrage herausgegeben (2021), ohne Lizenz |
| [Brigachtal](https://fragdenstaat.de/anfrage/daten-aus-geschwindigkeitsdisplays/) | Displays an drei Straßen, 2020–2021, Textdateien | auf Anfrage herausgegeben (2021), ohne Lizenz |
| [München](https://fragdenstaat.de/anfrage/messdaten-der-geschwindigkeiten-dialog-display/) | Displays ohne Speicherung | Zugriff auf alte Daten war nicht Teil der Ausschreibung (Antwort 2025) |
| [Potsdam](https://fragdenstaat.de/anfrage/standorte-und-messdaten-von-geschwindigkeitstafeln/) | eine Anzeigetafel | Messwerte wurden nicht gespeichert (Antwort 2013) |

Ein sichtbares Display kann das Tempo selbst senken. Solche Werte bekommen in der Karte den Hinweis
„mit Anzeige“.

## Geprüft und verworfen

- **[UTD19](https://utd19.ethz.ch/)** (Schleifen in zwölf deutschen Städten): nur für akademische und
  nicht kommerzielle Zwecke.
- **[Modellierte Geschwindigkeiten für elf Städte](https://heigit.org/social-media-data-for-better-routing-of-open-source-navigational-services/)**
  (HeiGIT): aus Tweets und OpenStreetMap geschätzt, keine Messung.
- **Stundenwerte der BASt, Kameras in Hamburg, Dauerzählstellen von Straßen.NRW:** nur Mengen.
- **Spitzenwerte und Verstöße aus Kontrollen:** kein Bild aller Fahrzeuge.

## Quellen mit CC BY-NC

Die Tempokarte ist nicht kommerziell. Daten unter CC BY-NC dürfen deshalb hinein, mit Namensnennung und
Lizenz wie überall, aber ohne Export. Wer die Karte kommerziell nutzen will, muss diese Ebenen weglassen.

## Quellen ohne Lizenz

Wie in der [Zählkarte](https://github.com/vizsim-lab/zaehlkarte/blob/main/docs/QUELLEN.md#quellen-ohne-lizenz):
Hat eine öffentliche Stelle Werte veröffentlicht oder auf Anfrage herausgegeben, ohne eine Lizenz zu
nennen und ohne Bedingungen zu stellen, zeigt die Karte die Zahlen mit dem Hinweis „ohne Lizenz“, dem
Link zum Original und dem Link „Entfernen lassen“. Berichte, Grafiken und die Rohdateien selbst werden
nicht gespiegelt, und einen Export gibt es für solche Werte nicht. Auf Bitte der Rechteinhaber
verschwinden sie sofort. Besser wäre eine Lizenz: Die BASt stellt ihre Stundenwerte schon unter
CC BY 4.0 bereit.
