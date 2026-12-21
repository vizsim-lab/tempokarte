// ebenen.js — Quellen und Ebenen der Tempokarte: Zählstellen, ihre Namen, die gewählte Stelle, und
// das Kärtchen unter der Maus. Zeichen, Winkel und Reihenfolge jedes Punkts rechnet js/data/modell.js
// (features); der Stil liest sie nur aus.
import { Popup } from "../lib/maplibre.js";
import { formatiere, kennzahlName, limitText } from "../data/modell.js";
import { t } from "../sprache/texte.js";
import { esc } from "../utils/html.js";
import { achse, fahrtrichtung, haelfte } from "./achsen.js";
import { NENNGROESSE } from "./symbole.js";

const LEER = { type: "FeatureCollection", features: [] };
/** Durchmesser der Zeichen in Pixeln je Zoom; ältere Messungen kleiner (`alt`). */
const DURCHMESSER = [[5, 15], [9, 23], [14, 38]];
const ALT = 0.75;
const WECHSEL = 9; // ab diesem Zoom die große Fassung der Bilder (js/map/symbole.js)
const GROESSE = ["interpolate", ["linear"], ["zoom"], ...DURCHMESSER.flatMap(([z, d]) =>
  [z, ["*", ["case", ["==", ["get", "alt"], 1], ALT, 1], d / NENNGROESSE]])];

/** Halbmesser eines Zeichens in Pixeln beim Zoom (für Treffer mit der Maus). */
export function halbmesser(zoom, alt = false) {
  const [[z0, a], [z1, b], [z2, c]] = DURCHMESSER;
  const zwischen = (z, x0, y0, x1, y1) => y0 + ((z - x0) / (x1 - x0)) * (y1 - y0);
  const d = zoom <= z0 ? a : zoom <= z1 ? zwischen(zoom, z0, a, z1, b) : zwischen(Math.min(zoom, z2), z1, b, z2, c);
  return (d / 2) * (alt ? ALT : 1);
}

/** Quellen und Ebenen anlegen, noch unsichtbar (zeigeStellen). */
export function fuegeEbenenHinzu(map) {
  map.addSource("stellen", { type: "geojson", data: LEER });
  map.addSource("auswahl", { type: "geojson", data: LEER });
  map.addLayer({
    id: "auswahl-ring",
    type: "circle",
    source: "auswahl",
    layout: { visibility: "none" },
    paint: {
      "circle-color": "rgba(17, 24, 39, 0.14)",
      "circle-radius": ["interpolate", ["linear"], ["zoom"], ...DURCHMESSER.flatMap(([z, d]) => [z, d / 2 + 5])],
      "circle-stroke-color": "#111827",
      "circle-stroke-width": 2.5,
    },
  });
  map.addLayer({
    id: "stellen",
    type: "symbol",
    source: "stellen",
    layout: {
      visibility: "none",
      "icon-image": ["step", ["zoom"], ["concat", "k:", ["get", "z"]], WECHSEL, ["concat", "g:", ["get", "z"]]],
      "icon-size": GROESSE,
      "icon-rotate": ["get", "w"],
      "icon-rotation-alignment": "map",
      "icon-pitch-alignment": "map",
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "symbol-sort-key": ["get", "o"],
    },
  });
  map.addLayer({
    id: "stellen-name",
    type: "symbol",
    source: "stellen",
    minzoom: 8.5,
    layout: {
      visibility: "none",
      "text-field": ["format", ["get", "name"], {}, "\n", {}, ["get", "limit"], { "font-scale": 0.88, "text-color": "#6b7280" }],
      "text-font": ["Noto Sans Regular"],
      "text-size": 12,
      "text-anchor": "top",
      "text-offset": ["interpolate", ["linear"], ["zoom"], 9, ["literal", [0, 1.45]], 14, ["literal", [0, 2.1]]],
      "text-optional": true,
    },
    paint: { "text-color": "#1f2937", "text-halo-color": "#ffffff", "text-halo-width": 1.4 },
  });
}

export function zeigeStellen(map, an) {
  for (const id of ["auswahl-ring", "stellen", "stellen-name"]) map.setLayoutProperty(id, "visibility", an ? "visible" : "none");
}

export const setzeStellen = (map, sammlung) => map.getSource("stellen")?.setData(sammlung);

export function setzeAuswahl(map, stelle) {
  map.getSource("auswahl")?.setData(stelle
    ? { type: "Feature", geometry: { type: "Point", coordinates: [stelle.lon, stelle.lat] }, properties: {} }
    : LEER);
}

/**
 * Zeichen an der Autobahn der Hintergrundkarte ausrichten (js/map/achsen.js). Je Stelle und
 * Zoomstufe einmal: Die Linien werden beim Hineinzoomen genauer. Liefert `winkelVon(stelle)` für
 * features() und meldet über `geaendert`, wenn sich etwas gedreht hat. Ohne Hintergrundkarte (oder
 * mit Luftbild) bleibt es bei der Peilung zum Fernziel.
 */
export function erstelleAusrichtung(map, daten, geaendert) {
  const stand = new Map(); // Stelle -> { zoom, winkel }
  const ziel = (s) => s.richtungen[0].winkel;
  const AB_ZOOM = 7;

  map.on("idle", () => {
    const zoom = Math.min(14, Math.floor(map.getZoom()));
    if (zoom < AB_ZOOM || !map.getSource("openmaptiles")) return;
    const rahmen = map.getBounds();
    const offen = daten.stellen.filter((s) => rahmen.contains([s.lon, s.lat]) && (stand.get(s)?.zoom ?? 0) < zoom);
    if (!offen.length) return;
    const linien = map.querySourceFeatures("openmaptiles", {
      sourceLayer: "transportation", filter: ["==", ["get", "class"], "motorway"],
    }).flatMap(({ geometry: g }) => (g.type === "MultiLineString" ? g.coordinates : g.type === "LineString" ? [g.coordinates] : []));
    if (!linien.length) return;
    // Sehne so lang wie das Zeichen auf dem Bildschirm (Meter je Pixel beim Zoom, Breite 51°)
    const spanne = (halbmesser(zoom) * 1.6 * 40_075_016 * Math.cos((51 * Math.PI) / 180)) / (512 * 2 ** zoom);
    let neu = false;
    for (const s of offen) {
      const a = achse([s.lon, s.lat], linien, { spanne, hoechstens: Math.max(400, spanne) });
      if (a == null) continue;
      const winkel = Math.round(fahrtrichtung(ziel(s), a));
      if (winkel !== (stand.get(s)?.winkel ?? ziel(s))) neu = true;
      stand.set(s, { zoom, winkel });
    }
    if (neu) geaendert();
  });
  return { winkelVon: (s) => stand.get(s)?.winkel ?? ziel(s) ?? 0 };
}

/** Stelle und Richtung unter einem Bildschirmpunkt (oder null). */
export function treffer(map, punkt, daten, winkelVon) {
  if (!map.getLayer("stellen")) return null;
  for (const f of map.queryRenderedFeatures(punkt, { layers: ["stellen"] })) {
    const stelle = daten.stellen[f.properties.i];
    const m = map.project([stelle.lon, stelle.lat]);
    const dx = punkt.x - m.x;
    const dy = punkt.y - m.y;
    // queryRenderedFeatures kennt nur das Rechteck des Bildes: auf die Scheibe eingrenzen
    if (Math.hypot(dx, dy) > halbmesser(map.getZoom(), f.properties.alt === 1) + 3) continue;
    const seite = haelfte(dx, dy, winkelVon(stelle) - map.getBearing());
    return { stelle, richtung: stelle.richtungen[seite] ?? stelle.richtungen[0] };
  }
  return null;
}

/** Kärtchen: beide Richtungen untereinander, die unter der Maus hervorgehoben. */
function kaertchen({ stelle, richtung }, gibEintrag, kennzahl) {
  const zeilen = stelle.richtungen.map((r) => {
    const e = gibEintrag(r);
    const wert = e ? formatiere(e.wert, kennzahl) : "–";
    const meta = e ? `${limitText(e.m)} · ${e.m.jahr}` : t("hover.gefiltert");
    return `<div class="hk-zeile${r === richtung ? " is-aktiv" : ""}">
      <span class="hk-ziel" lang="de">→ ${esc(r.ziel)}</span><strong>${esc(wert)}</strong>
      <span class="hk-meta">${esc(meta)}</span></div>`;
  }).join("");
  return `<div class="pop-eyebrow">${esc(kennzahlName(kennzahl))}</div>
    <div class="pop-title">${esc(`${stelle.strasse} ${stelle.name}`)}</div>${zeilen}
    <div class="pop-pinhint">${esc(t("hover.klick"))}</div>`;
}

/**
 * EIN Kärtchen unter der Maus – nur mit Maus: Auf Touch-Geräten (hover: none) käme es beim Antippen
 * und bliebe neben dem Sheet stehen, das dasselbe zeigt. `gibRand(punkt)`: verdeckte Ränder
 * (js/ui/platz.js), damit es sich zur freien Seite öffnet. `aktiv()`: Ist diese Ansicht offen?
 */
export function bindeHover(map, { daten, winkelVon, aktiv, gibEintrag, gibKennzahl, gibRand }) {
  const popup = new Popup({ closeButton: false, closeOnClick: false, maxWidth: "290px", offset: 14 });
  const ohneHover = window.matchMedia("(hover: none)");
  map.on("mousemove", (e) => {
    if (!aktiv() || ohneHover.matches) return;
    const ziel = treffer(map, e.point, daten, winkelVon);
    map.getCanvas().style.cursor = ziel ? "pointer" : "";
    if (!ziel) { popup.remove(); return; }
    popup.setPadding(gibRand(e.point));
    popup.setLngLat([ziel.stelle.lon, ziel.stelle.lat]).setHTML(kaertchen(ziel, gibEintrag, gibKennzahl())).addTo(map);
  });
  map.getCanvas().addEventListener("mouseleave", () => popup.remove());
  return popup;
}
