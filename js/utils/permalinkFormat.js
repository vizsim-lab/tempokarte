// permalinkFormat.js — Zustand der Karte <-> URL-Hash. REIN (kein DOM, kein window), browserlos
// getestet (tests/unit/permalink.test.js); die Bindung an die Adresszeile steht in main.js.
//
// Kürzel sind ein Vertrag mit geteilten Links: nie umdeuten, nur ergänzen. Was dem Standard
// entspricht, steht nicht im Link.
//   a   Ansicht          autobahn (Standard) | stadt
//   m   Kartenausschnitt zoom/lat/lon
// Ansicht „autobahn“:
//   k   Kennzahl         tempo (Standard) | ueber | v85
//   j   Zeitraum         2010-2024
//   l   Tempolimits      ohne,130,120,100,80,zeitweise (Teilmenge; „-“ = keins)
//   br  Ballungsraum     ja | nein
//   fb  Fahrbahn         gerade | kurvig
//   ln  Längsneigung     eben | geneigt
//   ue  Lkw-Überholverbot ja | nein
//   s   Stelle           ihre id aus index.json
//   r   Richtung         Fernziel (nur mit s; fehlt: die erste)
//   y   Jahr             gewählte Messung (nur mit s; fehlt: die gezeigte)
// Ansicht „stadt“:
//   k   Kennzahl         tempo (Standard) | v85 | drueber
//   h   Stunde           0–23 (Standard 14)
//   l   Tempolimits      wie oben, mit den Limits des Straßennetzes und „unbekannt“
//   kl  Straßenklasse    a | h | n (Autobahn, Haupt-, Nebenstraßen)
//   s   Abschnitt        <Code der Quelle>:<Kennung>
import { KENNZAHLEN, STRECKE } from "../data/modell.js";
import { KENNZAHLEN as KENNZAHLEN_NETZ, KLASSEN, STUNDEN } from "../data/netz.js";

const KUERZEL = { ballungsraum: "br", fahrbahn: "fb", neigung: "ln", lkw_uev: "ue" };

const lies = (hash) => new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
const text = (p) => p.toString().replaceAll("%2C", ",").replaceAll("%2F", "/").replaceAll("%3A", ":");

const setzeLage = (p, karte) => { if (karte) p.set("m", `${karte.zoom.toFixed(2)}/${karte.lat.toFixed(5)}/${karte.lon.toFixed(5)}`); };
const setzeLimits = (p, gewaehlt, alle) => {
  if (gewaehlt.size !== alle.size) p.set("l", [...alle].filter((g) => gewaehlt.has(g)).join(",") || "-");
};
function liesLimits(p, alle) {
  if (!p.has("l")) return new Set(alle);
  const gewaehlt = p.get("l").split(",").filter((g) => alle.has(g));
  return new Set(gewaehlt.length || p.get("l") === "-" ? gewaehlt : alle);
}

/** Zu welcher Ansicht gehört der Link? */
export const ansichtAus = (hash) => (lies(hash).get("a") === "stadt" ? "stadt" : "autobahn");

/** Kartenausschnitt { zoom, lat, lon } oder null. */
export function lageAus(hash) {
  const m = /^(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/.exec(lies(hash).get("m") ?? "");
  if (!m) return null;
  const [zoom, lat, lon] = m.slice(1).map(Number);
  return zoom <= 22 && Math.abs(lat) <= 85 && Math.abs(lon) <= 180 ? { zoom, lat, lon } : null;
}

export function kodiere(zustand, standard, karte = null, auswahl = null) {
  const p = new URLSearchParams();
  if (zustand.kennzahl !== standard.kennzahl) p.set("k", zustand.kennzahl);
  if (zustand.jahre.join() !== standard.jahre.join()) p.set("j", zustand.jahre.join("-"));
  setzeLimits(p, zustand.limits, standard.limits);
  for (const [k, kurz] of Object.entries(KUERZEL)) {
    if (zustand.strecke[k] != null) p.set(kurz, zustand.strecke[k]);
  }
  setzeLage(p, karte);
  if (auswahl?.stelle) {
    p.set("s", auswahl.stelle);
    if (auswahl.ziel) p.set("r", auswahl.ziel);
    if (auswahl.jahr) p.set("y", String(auswahl.jahr));
  }
  return text(p);
}

/** Hash -> { zustand (vollständig, Standard ergänzt), auswahl }; Ungültiges wird ignoriert. */
export function dekodiere(hash, standard) {
  const p = lies(hash);
  const z = { ...standard, jahre: [...standard.jahre], limits: liesLimits(p, standard.limits), strecke: { ...standard.strecke } };
  if (Object.hasOwn(KENNZAHLEN, p.get("k") ?? "")) z.kennzahl = p.get("k");
  const j = /^(\d{4})-(\d{4})$/.exec(p.get("j") ?? "");
  if (j) {
    const von = Math.max(standard.jahre[0], Number(j[1]));
    const bis = Math.min(standard.jahre[1], Number(j[2]));
    if (von <= bis) z.jahre = [von, bis];
  }
  for (const [k, kurz] of Object.entries(KUERZEL)) {
    if (Object.hasOwn(STRECKE[k], p.get(kurz) ?? "")) z.strecke[k] = p.get(kurz);
  }
  const jahr = /^\d{4}$/.test(p.get("y") ?? "") ? Number(p.get("y")) : null;
  return { zustand: z, auswahl: p.get("s") ? { stelle: p.get("s"), ziel: p.get("r") || null, jahr } : null };
}

/** Wie kodiere(), für die Ansicht „stadt“; `auswahl` = „<Code der Quelle>:<Kennung>“ oder null. */
export function kodiereNetz(zustand, standard, karte = null, auswahl = null) {
  const p = new URLSearchParams({ a: "stadt" });
  if (zustand.kennzahl !== standard.kennzahl) p.set("k", zustand.kennzahl);
  if (zustand.stunde !== standard.stunde) p.set("h", String(zustand.stunde));
  setzeLimits(p, zustand.limits, standard.limits);
  if (zustand.klasse != null) p.set("kl", zustand.klasse);
  setzeLage(p, karte);
  if (auswahl) p.set("s", auswahl);
  return text(p);
}

export function dekodiereNetz(hash, standard) {
  const p = lies(hash);
  const z = { ...standard, limits: liesLimits(p, standard.limits) };
  if (Object.hasOwn(KENNZAHLEN_NETZ, p.get("k") ?? "")) z.kennzahl = p.get("k");
  if (/^\d{1,2}$/.test(p.get("h") ?? "") && Number(p.get("h")) < STUNDEN) z.stunde = Number(p.get("h"));
  if (KLASSEN.includes(p.get("kl"))) z.klasse = p.get("kl");
  return { zustand: z, auswahl: p.get("s") || null };
}
