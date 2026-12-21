// main.js — Start der Tempokarte: Daten laden, Karte und Legende aufbauen, Ansicht wählen, Zustand <->
// Adresse.
//
// Zwei Ansichten teilen sich Karte und Legende und sind nie zugleich zu sehen: Was verschieden gemessen
// ist, gehört nicht nebeneinander (CLAUDE.md, Familien).
//   „autobahn“  Zählstellen, js/ansicht/stellen.js
//   „stadt“     Straßennetz mit Werten je Stunde, js/ansicht/netz.js – lädt erst beim ersten Wechsel
// Jede Ansicht kann: zeige(an), zeichne(), zaehle() (Zahlen des Ausschnitts), klick(punkt),
// uebersetze(), rahmen() für den ersten Blick, link(lage) und lies(hash).
// Test-Hook: window.__app (tests/web/).
import { Map as Karte } from "./js/lib/maplibre.js";
import { erstelleNetzAnsicht } from "./js/ansicht/netz.js";
import { erstelleStellenAnsicht } from "./js/ansicht/stellen.js";
import { ladeStart } from "./js/data/laden.js";
import { addBasemapTerrain } from "./js/map/basemapTerrain.js";
import { t } from "./js/sprache/texte.js";
import { bindeUmschalter, ersteSprache, wendeAn } from "./js/sprache/umschalter.js";
import { erstelleLegende } from "./js/ui/legende.js";
import { setupMobileLayout } from "./js/ui/mobileLayout.js";
import { erstellePlatz } from "./js/ui/platz.js";
import { addNavigationControl, beschrifteSteuerung, setupMapPanel } from "./js/ui/setupMapPanel.js";
import { setupTooltips } from "./js/ui/tooltip.js";
import { setupPhotonGeocoder } from "./js/utils/geocoder.js";
import { ansichtAus, lageAus } from "./js/utils/permalinkFormat.js";

const START = { center: [10.45, 51.16], zoom: 5.3 }; // bis die Daten da sind
const FLUG_MS = 1200; // Wechsel der Ansicht: die Karte fliegt, damit klar bleibt, wo man ist

// Sprache sofort anwenden – vor dem Laden der Daten, damit die Legende nicht erst deutsch steht
ersteSprache();
wendeAn();

let fehlerTimer = null;
/** Banner oben; `dauer` (ms): verschwindet von selbst, wenn die Karte trotzdem weiterläuft. */
function meldeFehler(text, dauer = null) {
  const el = document.getElementById("fehler");
  el.textContent = text;
  el.hidden = !text;
  clearTimeout(fehlerTimer);
  if (dauer) fehlerTimer = setTimeout(() => meldeFehler(""), dauer);
}

async function start() {
  setupTooltips();
  const aufruf = location.hash;
  const karte = new Karte({
    container: "map", style: "./style.json", ...START, attributionControl: { compact: true }, dragRotate: false,
  });
  // Auf den STIL warten, nicht auf "load": "load" kommt erst, wenn auch die Hintergrund-Kacheln da
  // sind – ist OpenFreeMap nicht erreichbar, bliebe die Karte sonst ganz leer.
  const [{ manifest, index }] = await Promise.all([
    ladeStart(),
    new Promise((ok) => (karte.isStyleLoaded() ? ok() : karte.once("style.load", ok))),
  ]);

  addBasemapTerrain(karte);
  // Panels nehmen Rücksicht: Legende klappt bei Platzmangel zu, Auswahl bleibt sichtbar (js/ui/platz.js)
  const platz = erstellePlatz(karte);
  const quelle = manifest.quellen.find((q) => q.familie === "strecke") ?? null;
  const legende = erstelleLegende({ manifest, netz: quelle, beiWechsel: (name) => wechsle(name) });
  const stellen = erstelleStellenAnsicht({ karte, manifest, index, platz, merkeLink });
  const ansichten = { autobahn: stellen };
  const verlassen = {}; // Ausschnitt je Ansicht beim Verlassen
  let aktiv = null; // Name der Ansicht

  let linkTimer = null;
  function merkeLink() {
    clearTimeout(linkTimer);
    linkTimer = setTimeout(() => {
      if (!aktiv) return;
      const { lat, lng: lon } = karte.getCenter();
      history.replaceState(null, "", `#${ansichten[aktiv].link({ zoom: karte.getZoom(), lat, lon })}`);
    }, 250);
  }

  let wechselNr = 0;
  let laedt = null;
  /** Ansicht wechseln. `hash`: Zustand, Ausschnitt und Auswahl aus einem Link; ohne ihn geht es
   *  dorthin zurück, wo man die Ansicht verlassen hat, beim ersten Mal auf ihre Daten. */
  async function wechsle(name, hash = null) {
    const nr = ++wechselNr;
    if (!ansichten[name]) {
      legende.zeigeAnsicht(name, { laedt: true });
      try {
        laedt ??= erstelleNetzAnsicht({ karte, quelle, platz, merkeLink });
        ansichten[name] = await laedt;
      } catch (err) {
        console.error(err);
        laedt = null;
        meldeFehler(t("ansicht.fehler", { fehler: err.message }), 12_000);
        if (nr === wechselNr) await wechsle("autobahn");
        return;
      }
      if (nr !== wechselNr) return; // inzwischen hat jemand anders gewählt
      meldeFehler("");
    }
    if (aktiv && aktiv !== name) {
      verlassen[aktiv] = { center: karte.getCenter(), zoom: karte.getZoom() };
      ansichten[aktiv].zeige(false);
    }
    const neu = ansichten[name];
    const auswahl = hash == null ? null : neu.lies(hash);
    legende.zeigeAnsicht(name);
    if (aktiv === name) return;
    aktiv = name;
    neu.zeige(true);
    const lage = hash == null ? null : lageAus(hash);
    if (lage) karte.jumpTo({ center: [lage.lon, lage.lat], zoom: lage.zoom });
    else if (auswahl) karte.jumpTo({ center: auswahl.ort, zoom: auswahl.zoom });
    else if (verlassen[name]) karte.flyTo({ ...verlassen[name], duration: FLUG_MS });
    else karte.fitBounds(neu.rahmen(), { padding: platz.rand(), ...(hash == null ? { duration: FLUG_MS } : { animate: false }) });
    neu.zeichne();
    auswahl?.oeffne();
  }

  const zaehle = () => ansichten[aktiv]?.zaehle();
  karte.on("moveend", () => { zaehle(); merkeLink(); });
  window.addEventListener("resize", zaehle);
  document.getElementById("legend").addEventListener("legende-klappt", zaehle);
  const ohneMaus = window.matchMedia("(hover: none)");
  karte.on("click", (e) => ansichten[aktiv]?.klick(e.point, { finger: ohneMaus.matches }));

  setupPhotonGeocoder(karte, { versatz: () => platz.versatz() });
  setupMapPanel(karte);
  addNavigationControl(karte);
  beschrifteSteuerung();
  setupMobileLayout();

  // Sprachwechsel: statische Texte setzt der Umschalter, hier alles Erzeugte neu zeichnen
  bindeUmschalter(() => {
    beschrifteSteuerung(); // Kompass entsteht erst kurz nach dem Einhängen
    legende.uebersetze();
    for (const a of Object.values(ansichten)) a.uebersetze();
  });

  await wechsle(quelle ? ansichtAus(aufruf) : "autobahn", aufruf);
  window.__app = {
    ...stellen, karte, manifest, platz, wechsle, ansicht: () => aktiv, netz: () => ansichten.stadt,
  };
  document.documentElement.dataset.bereit = "1";
}

start().catch((err) => {
  console.error(err);
  meldeFehler(t("fehler.laden", { fehler: err.message }));
});
