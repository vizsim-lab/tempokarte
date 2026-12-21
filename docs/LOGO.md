# Logo

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../public/logo/tempokarte-logo-weiss.svg">
  <img src="../public/logo/tempokarte-logo.svg" width="480" alt="Logo der Tempokarte mit Schriftzug">
</picture>

Die Kartennadel ist zugleich die Nadel eines Tachos. Die Skala reicht von 0 bis 200 km/h, die Nadel steht
auf 124: So schnell fuhren Pkw, Krafträder und Lieferwagen 2024 im Mittel an den Messstellen der BASt ohne
Tempolimit. Ab 130, der Richtgeschwindigkeit, ist die Skala orange.

| | heller Grund | dunkler Grund |
|---|---|---|
| Skala, Nadel, „Tempo“ | `#111111` | `#ffffff` |
| Skala ab 130, „karte“ | `#e84e0e` | `#ff7433` |

| Datei | Wofür |
|---|---|
| `public/logo/tempokarte-logo.svg` | Logo mit Schriftzug |
| `public/logo/tempokarte-signet.svg` | Zeichen ohne Schrift, ab 32 px |
| `public/logo/tempokarte-zeichen.svg` | kräftigeres Zeichen, darunter (wie Favicon und Kopfzeile) |
| `…-weiss.svg` | dieselben für dunkle Flächen |
| `…-einfarbig.svg` | dieselben in einer Farbe: eingebettet die Textfarbe, als Bild schwarz |
| `public/favicon.svg`, `public/favicon.ico` | Favicon (16, 32, 48 px), das SVG folgt dem dunklen Modus |
| `public/apple-touch-icon.png`, `public/logo/icon-512.png` | App-Icon, Profilbild |

Schrift: Inter Display, „Tempo“ in Bold, „karte“ in Medium (SIL Open Font License 1.1), in Pfade
umgewandelt. In der Kopfzeile der Karte steht der Name als Text in der Schrift der Oberfläche.
