// main.js — Start der Tempokarte: Daten laden, Karte und Legende aufbauen, Zustand <-> Karte.
//
// Ablauf: manifest.json und index.json laden (parallel zur Karte), Zustand aus dem Permalink (#…)
// lesen, Ebenen anlegen, bei jeder Änderung `zeichne()`. Die Verteilung einer Stelle lädt
// js/ui/detail.js erst beim Klick. Test-Hook: window.__app (tests/web/).
import { Map as Karte } from "./js/lib/maplibre.js";
import { ladeStart } from "./js/data/laden.js";
import { ansicht, auswertung, entpacke, features, juengste, standardZustand, zaehleStufen } from "./js/data/modell.js";
import { addBasemapTerrain } from "./js/map/basemapTerrain.js";
import { bindeHover, erstelleAusrichtung, fuegeEbenenHinzu, setzeAuswahl, setzeStellen, treffer } from "./js/map/ebenen.js";
import { bindeSymbole } from "./js/map/symbole.js";
import { t } from "./js/sprache/texte.js";
import { bindeUmschalter, ersteSprache, wendeAn } from "./js/sprache/umschalter.js";
import { erstelleDetail } from "./js/ui/detail.js";
import { erstelleLegende } from "./js/ui/legende.js";
import { setupMobileLayout } from "./js/ui/mobileLayout.js";
import { erstellePlatz } from "./js/ui/platz.js";
import { addNavigationControl, beschrifteSteuerung, setupMapPanel } from "./js/ui/setupMapPanel.js";
import { setupTooltips } from "./js/ui/tooltip.js";
import { setupPhotonGeocoder } from "./js/utils/geocoder.js";
import { dekodiere, kodiere } from "./js/utils/permalinkFormat.js";

const START = { center: [10.45, 51.16], zoom: 5.3 }; // bis die Daten da sind

// Sprache sofort anwenden – vor dem Laden der Daten, damit die Legende nicht erst deutsch steht
ersteSprache();
wendeAn();

async function start() {
  setupTooltips();
  const karte = new Karte({
    container: "map", style: "./style.json", ...START, attributionControl: { compact: true }, dragRotate: false,
  });
  // Auf den STIL warten, nicht auf "load": "load" kommt erst, wenn auch die Hintergrund-Kacheln da
  // sind – ist OpenFreeMap nicht erreichbar, bliebe die Karte sonst ganz leer.
  const [{ manifest, index }] = await Promise.all([
    ladeStart(),
    new Promise((ok) => (karte.isStyleLoaded() ? ok() : karte.once("style.load", ok))),
  ]);

  const daten = entpacke(index);
  const standard = standardZustand(daten);
  const aufruf = dekodiere(location.hash, standard);
  const zustand = aufruf.zustand;
  if (aufruf.karte) karte.jumpTo({ center: [aufruf.karte.lon, aufruf.karte.lat], zoom: aufruf.karte.zoom });

  bindeSymbole(karte);
  addBasemapTerrain(karte);
  fuegeEbenenHinzu(karte);
  const ausrichtung = erstelleAusrichtung(karte, daten, () => zeichneKarte());

  let eintraege = [];
  let alleLimits = []; // Einträge ohne den Filter nach Limit, für die Auswertung
  let jeRichtung = new Map();

  const detail = erstelleDetail({
    manifest,
    beiSchliessen: () => { setzeAuswahl(karte, null); merkeLink(); },
    beiWechsel: () => merkeLink(),
  });
  const legende = erstelleLegende({ manifest, daten, zustand, geaendert: () => zeichne() });
  // Panels nehmen Rücksicht: Legende klappt bei Platzmangel zu, Auswahl bleibt sichtbar (js/ui/platz.js)
  const platz = erstellePlatz(karte);

  /** Zählt nur, was zu sehen ist: der Teil der Karte ohne die Fläche unter Legende und Panel. */
  function imAusschnitt() {
    const f = platz.freiOhnePanel();
    return (e) => {
      const p = karte.project([e.stelle.lon, e.stelle.lat]);
      return p.x >= f.links && p.x <= f.rechts && p.y >= f.oben && p.y <= f.unten;
    };
  }

  function zeichneZahlen() {
    const sichtbar = imAusschnitt();
    legende.zeichneZahlen({
      stufen: zaehleStufen(eintraege.filter(sichtbar)),
      auswertung: auswertung(alleLimits.filter(sichtbar), daten.limits),
      stellen: new Set(eintraege.map((e) => e.stelle)).size,
      richtungen: eintraege.length,
    });
  }

  const zeichneKarte = () => setzeStellen(karte, features(daten, eintraege, zustand, ausrichtung.winkelVon));

  let nr = 0;
  function zeichne() {
    alleLimits = ansicht(daten, zustand, { ohneLimitfilter: true });
    eintraege = alleLimits.filter((e) => zustand.limits.has(e.m.gruppe));
    jeRichtung = new Map(eintraege.map((e) => [e.richtung, e]));
    zeichneKarte();
    zeichneZahlen();
    merkeLink();
    document.documentElement.dataset.gezeichnet = String(++nr);
  }
  karte.on("moveend", zeichneZahlen);
  window.addEventListener("resize", zeichneZahlen);
  document.getElementById("legend").addEventListener("legende-klappt", zeichneZahlen);

  let linkTimer = null;
  function merkeLink() {
    clearTimeout(linkTimer);
    linkTimer = setTimeout(() => {
      const c = karte.getCenter();
      const m = detail.messung;
      const auswahl = m && {
        stelle: detail.stelle.id,
        ziel: m.richtung === detail.stelle.richtungen[0] ? null : m.richtung.ziel,
        jahr: m === juengste(m.richtung, zustand.jahre) ? null : m.jahr,
      };
      history.replaceState(null, "", `#${kodiere(zustand, standard, { zoom: karte.getZoom(), lat: c.lat, lon: c.lng }, auswahl)}`);
    }, 250);
  }
  karte.on("moveend", merkeLink);

  /** Seitenleiste öffnen: die gezeigte Messung der Richtung, sonst ihre jüngste (oder `jahr`). */
  function oeffne(richtung, { jahr = null, sofort = false } = {}) {
    const m = richtung.messungen.find((x) => x.jahr === jahr) ?? jeRichtung.get(richtung)?.m
      ?? juengste(richtung, zustand.jahre) ?? richtung.messungen.at(-1);
    detail.zeige(m);
    setzeAuswahl(karte, richtung.stelle);
    platz.waehle([richtung.stelle.lon, richtung.stelle.lat], { sofort });
    merkeLink();
  }

  const popup = bindeHover(karte, {
    daten,
    winkelVon: ausrichtung.winkelVon,
    gibEintrag: (r) => jeRichtung.get(r),
    gibKennzahl: () => zustand.kennzahl,
    gibRand: (punkt) => platz.popupRand(punkt),
  });
  karte.on("click", (e) => {
    popup.remove(); // was das Kärtchen zeigte, steht gleich in der Seitenleiste
    const ziel = treffer(karte, e.point, daten, ausrichtung.winkelVon);
    if (ziel) oeffne(ziel.richtung); else detail.schliesse();
  });

  setupPhotonGeocoder(karte, { versatz: () => platz.versatz() });
  setupMapPanel(karte);
  addNavigationControl(karte);
  beschrifteSteuerung();
  setupMobileLayout();
  legende.zeichne();
  // Ohne Ausschnitt im Link: alle Stellen, zwischen Suche, Legende und Rand
  if (!aufruf.karte && !aufruf.auswahl) {
    const [lon, lat] = ["lon", "lat"].map((k) => daten.stellen.map((s) => s[k]));
    karte.fitBounds([[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]],
      { padding: platz.rand(), animate: false });
  }
  zeichne();

  // Sprachwechsel: statische Texte setzt der Umschalter, hier alles Erzeugte neu zeichnen
  bindeUmschalter(() => {
    popup.remove();
    beschrifteSteuerung(); // Kompass entsteht erst kurz nach dem Einhängen
    legende.uebersetze();
    zeichne();
    detail.aktualisiere();
  });

  if (aufruf.auswahl) {
    const s = daten.stellen.find((x) => x.id === aufruf.auswahl.stelle);
    if (s) {
      if (!aufruf.karte) karte.jumpTo({ center: [s.lon, s.lat], zoom: 11 });
      const r = s.richtungen.find((x) => x.ziel === aufruf.auswahl.ziel) ?? s.richtungen[0];
      oeffne(r, { jahr: aufruf.auswahl.jahr, sofort: true });
    }
  }
  window.__app = { karte, daten, zustand, manifest, detail, platz, oeffne, zeichne, ausrichtung, eintraege: () => eintraege };
  document.documentElement.dataset.bereit = "1";
}

start().catch((err) => {
  console.error(err);
  const el = document.getElementById("fehler");
  el.textContent = t("fehler.laden", { fehler: err.message });
  el.hidden = false;
});
