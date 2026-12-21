// netzebenen.js — das Straßennetz auf der Karte: eine Linie je Abschnitt und Fahrtrichtung, auf ihrer
// Straßenseite, gefärbt nach der Stufe der gewählten Stunde. Stufen und Gruppen rechnet
// js/data/netz.js (features) für alle 24 Stunden voraus; hier schneidet der Stil nur die Stunde aus.
import { Popup } from "../lib/maplibre.js";
import { KENNZAHLEN, KLASSEN, formatiere, limitUm, stundeText, wert } from "../data/netz.js";
import { OHNE_WERT, gruppenName } from "../data/modell.js";
import { t } from "../sprache/texte.js";
import { esc } from "../utils/html.js";

const LEER = { type: "FeatureCollection", features: [] };
const ZOOM = [10, 12, 14, 17];
/** Breite in Pixeln je Straßenklasse zu den Zoomstufen darüber. */
const BREITE = { a: [1.8, 3, 5, 12], h: [1.3, 2.4, 4.4, 11], n: [0.8, 1.6, 3.2, 9] };
const FUGE = [0.4, 0.5, 0.8, 2]; // Abstand jeder Linie von der Straßenmitte
const EBENEN = ["netz-ohne", "netz-auswahl", "netz-rand", "netz"];

/** Ausdruck über den Zoom, mit je einem Wert für die Straßenklassen; `f(Klasse, Stelle in ZOOM)`. */
const jeZoom = (f) => ["interpolate", ["exponential", 1.5], ["zoom"], ...ZOOM.flatMap((z, j) =>
  [z, ["match", ["get", "k"], ...KLASSEN.slice(0, -1).flatMap((k) => [k, f(k, j)]), f(KLASSEN.at(-1), j)]])];
const breite = (mehr = 0) => jeZoom((k, j) => BREITE[k][j] + mehr);
/** Rechts der Straßenmitte, wie gefahren wird; Einbahnstraßen liegen auf der Mitte. */
const versatz = ["interpolate", ["exponential", 1.5], ["zoom"], ...ZOOM.flatMap((z, j) =>
  [z, ["case", ["==", ["get", "e"], 1], 0, ["match", ["get", "k"], ...KLASSEN.slice(0, -1).flatMap((k) =>
    [k, BREITE[k][j] / 2 + FUGE[j]]), BREITE.n[j] / 2 + FUGE[j]]]])];

/** Ebene der Hintergrundkarte, vor der das Netz liegt: über den Straßen, unter den Namen. */
function ersterName(map) {
  const { layers } = map.getStyle();
  const letzteStrasse = layers.findLastIndex((e) => e["source-layer"] === "transportation");
  return layers.slice(letzteStrasse + 1).find((e) => e.type === "symbol")?.id;
}

/** Zeichen der Stunde aus einer Eigenschaft mit 24 Zeichen. */
const umStunde = (feld, stunde) => ["slice", ["get", feld], stunde, stunde + 1];

/** Quelle und Ebenen anlegen, noch unsichtbar (zeigeNetz). `nennung`: Quellenangabe der Karte. */
export function fuegeNetzHinzu(map, { sammlung, nennung }) {
  const vor = ersterName(map);
  // maxzoom 14: Eine Kachel löst dort unter 40 cm auf; feinere Kacheln brächten nichts
  map.addSource("netz", { type: "geojson", data: sammlung, maxzoom: 14, attribution: nennung });
  map.addSource("netz-auswahl", { type: "geojson", data: LEER });
  const linie = (id, source, paint, mehr = {}) => map.addLayer({
    id, type: "line", source, ...mehr, paint: { "line-offset": versatz, ...paint },
    layout: { visibility: "none", "line-sort-key": ["match", ["get", "k"], "a", 2, "h", 1, 0], ...mehr.layout },
  }, vor);
  linie("netz-ohne", "netz", { "line-color": "#aab2bf", "line-width": ["interpolate", ["linear"], ["zoom"], 11, 0.5, 14, 1.2] }, { minzoom: 11 });
  linie("netz-auswahl", "netz-auswahl", { "line-color": "#111827", "line-width": breite(6) }, { layout: { "line-cap": "round" } });
  linie("netz-rand", "netz", { "line-color": "rgba(17, 24, 39, 0.55)", "line-width": breite(1.2) }, { minzoom: 12 });
  linie("netz", "netz", { "line-width": breite() });
}

export function zeigeNetz(map, an) {
  for (const id of EBENEN) map.setLayoutProperty(id, "visibility", an ? "visible" : "none");
}

/** Stunde, Kennzahl und Filter in den Stil übersetzen. */
export function stelleNetzEin(map, netz, zustand) {
  const { feld, farben } = KENNZAHLEN[zustand.kennzahl];
  const stufe = umStunde(feld, zustand.stunde);
  const gruppen = netz.gruppen.map((g, i) => (zustand.limits.has(g) ? i.toString(36) : "")).join("");
  const passt = ["all", ["in", umStunde("g", zustand.stunde), ["literal", gruppen]],
    ...(zustand.klasse ? [["==", ["get", "k"], zustand.klasse]] : [])];
  const gemessen = ["all", passt, ["!=", stufe, "-"]];
  map.setFilter("netz-ohne", ["all", passt, ["==", stufe, "-"]]);
  map.setFilter("netz-rand", gemessen);
  map.setFilter("netz", gemessen);
  map.setPaintProperty("netz", "line-color", ["match", stufe, ...farben.flatMap((f, i) => [String(i), f]), OHNE_WERT]);
}

export function setzeNetzAuswahl(map, netz, i) {
  map.getSource("netz-auswahl")?.setData(i == null ? LEER : {
    type: "Feature",
    geometry: { type: "LineString", coordinates: netz.linien[i] },
    properties: { k: netz.klasse[i], e: netz.einbahn[i] ? 1 : 0 },
  });
}

/** Abstand eines Bildschirmpunkts von einer Linie; positiv rechts der Fahrtrichtung. */
function seitlich(map, linie, { x, y }) {
  let best = Infinity;
  const punkte = linie.map((p) => map.project(p));
  for (let i = 0; i + 1 < punkte.length; i += 1) {
    const [a, b] = [punkte[i], punkte[i + 1]];
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const n = dx * dx + dy * dy;
    const u = n ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / n)) : 0;
    const [px, py] = [x - a.x - u * dx, y - a.y - u * dy];
    const d = Math.hypot(px, py);
    if (d < Math.abs(best)) best = dx * py - dy * px >= 0 ? d : -d; // Bildschirm: y nach unten
  }
  return best;
}

/** Abschnitt unter einem Bildschirmpunkt (oder null); von mehreren der, dessen Linie am nächsten liegt. */
export function netzTreffer(map, netz, punkt, rand = 4) {
  if (!map.getLayer("netz")) return null;
  const flaeche = [[punkt.x - rand, punkt.y - rand], [punkt.x + rand, punkt.y + rand]];
  const zoom = map.getZoom();
  const j = Math.max(0, Math.min(ZOOM.length - 2, ZOOM.findLastIndex((z) => z <= zoom)));
  const u = Math.max(0, Math.min(1, (zoom - ZOOM[j]) / (ZOOM[j + 1] - ZOOM[j])));
  let best = null;
  for (const f of map.queryRenderedFeatures(flaeche, { layers: ["netz"] })) {
    const { i, k, e } = f.properties;
    const soll = e ? 0 : [j, j + 1].map((z) => BREITE[k][z] / 2 + FUGE[z]).reduce((a, b) => a + u * (b - a));
    const d = Math.abs(seitlich(map, netz.linien[i], punkt) - soll);
    if (!best || d < best.d) best = { i, d };
  }
  return best?.i ?? null;
}

/** Kärtchen: beide Fahrtrichtungen untereinander, die unter der Maus hervorgehoben. */
function kaertchen(netz, i, { stunde }) {
  const richtungen = [i, netz.gegen[i]].filter((x) => x >= 0).sort((a, b) => a - b);
  const zeilen = richtungen.map((x) => {
    const [tempo, v85] = ["tempo", "v85"].map((k) => wert(netz, x, stunde, k));
    const limit = gruppenName(netz.regel[x].gruppen[stunde]);
    return `<div class="hk-zeile${x === i && richtungen.length > 1 ? " is-aktiv" : ""}">
      <span class="hk-ziel">→ ${esc(t(`himmel.${netz.himmel[x]}`))}</span><strong>${esc(formatiere(tempo, "tempo"))}</strong>
      <span class="hk-meta">V85 ${esc(formatiere(v85, "v85"))} · ${esc(limit)}</span></div>`;
  }).join("");
  return `<div class="pop-eyebrow">${esc(t("kennzahl.tempo"))}, ${esc(stundeText(stunde))}</div>
    <div class="pop-title"${netz.name[i] ? ' lang="de"' : ""}>${esc(netz.name[i] ?? t("abschnitt.ohne_namen"))}</div>${zeilen}
    <div class="pop-pinhint">${esc(t("hover.klick_netz"))}</div>`;
}

/** EIN Kärtchen unter der Maus, nur mit Maus (wie bindeHover in ebenen.js). `gibZustand()`: null,
 *  solange eine andere Ansicht offen ist. */
export function bindeNetzHover(map, { netz, gibZustand, gibRand }) {
  const popup = new Popup({ closeButton: false, closeOnClick: false, maxWidth: "290px", offset: 12 });
  const ohneHover = window.matchMedia("(hover: none)");
  map.on("mousemove", (e) => {
    const zustand = gibZustand();
    if (!zustand || ohneHover.matches) return;
    const i = netzTreffer(map, netz, e.point);
    map.getCanvas().style.cursor = i == null ? "" : "pointer";
    if (i == null) { popup.remove(); return; }
    popup.setPadding(gibRand(e.point));
    popup.setLngLat(e.lngLat).setHTML(kaertchen(netz, i, zustand)).addTo(map);
  });
  map.getCanvas().addEventListener("mouseleave", () => popup.remove());
  return popup;
}
