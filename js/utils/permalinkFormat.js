// permalinkFormat.js — Zustand der Karte <-> URL-Hash. REIN (kein DOM, kein window), browserlos
// getestet (tests/unit/permalink.test.js); die Bindung an die Adresszeile steht in main.js.
//
// Kürzel sind ein Vertrag mit geteilten Links: nie umdeuten, nur ergänzen. Was dem Standard
// entspricht, steht nicht im Link.
//   k   Kennzahl         tempo (Standard) | ueber | v85
//   j   Zeitraum         2010-2024
//   l   Tempolimits      ohne,130,120,100,80,zeitweise (Teilmenge; „-“ = keins)
//   br  Ballungsraum     ja | nein
//   fb  Fahrbahn         gerade | kurvig
//   ln  Längsneigung     eben | geneigt
//   ue  Lkw-Überholverbot ja | nein
//   m   Kartenausschnitt zoom/lat/lon
//   s   Stelle           ihre id aus index.json
//   r   Richtung         Fernziel (nur mit s; fehlt: die erste)
//   y   Jahr             gewählte Messung (nur mit s; fehlt: die gezeigte)
import { KENNZAHLEN, STRECKE } from "../data/modell.js";

const KUERZEL = { ballungsraum: "br", fahrbahn: "fb", neigung: "ln", lkw_uev: "ue" };

export function kodiere(zustand, standard, karte = null, auswahl = null) {
  const p = new URLSearchParams();
  if (zustand.kennzahl !== standard.kennzahl) p.set("k", zustand.kennzahl);
  if (zustand.jahre.join() !== standard.jahre.join()) p.set("j", zustand.jahre.join("-"));
  if (zustand.limits.size !== standard.limits.size) {
    p.set("l", [...standard.limits].filter((g) => zustand.limits.has(g)).join(",") || "-");
  }
  for (const [k, kurz] of Object.entries(KUERZEL)) {
    if (zustand.strecke[k] != null) p.set(kurz, zustand.strecke[k]);
  }
  if (karte) p.set("m", `${karte.zoom.toFixed(2)}/${karte.lat.toFixed(5)}/${karte.lon.toFixed(5)}`);
  if (auswahl?.stelle) {
    p.set("s", auswahl.stelle);
    if (auswahl.ziel) p.set("r", auswahl.ziel);
    if (auswahl.jahr) p.set("y", String(auswahl.jahr));
  }
  return p.toString().replaceAll("%2C", ",").replaceAll("%2F", "/").replaceAll("%3A", ":");
}

/** Hash -> { zustand (vollständig, Standard ergänzt), karte, auswahl }; Ungültiges wird ignoriert. */
export function dekodiere(hash, standard) {
  const p = new URLSearchParams(String(hash ?? "").replace(/^#/, ""));
  const z = {
    ...standard, jahre: [...standard.jahre], limits: new Set(standard.limits), strecke: { ...standard.strecke },
  };
  if (Object.hasOwn(KENNZAHLEN, p.get("k") ?? "")) z.kennzahl = p.get("k");
  const j = /^(\d{4})-(\d{4})$/.exec(p.get("j") ?? "");
  if (j) {
    const von = Math.max(standard.jahre[0], Number(j[1]));
    const bis = Math.min(standard.jahre[1], Number(j[2]));
    if (von <= bis) z.jahre = [von, bis];
  }
  if (p.has("l")) {
    const gewaehlt = p.get("l").split(",").filter((g) => standard.limits.has(g));
    if (gewaehlt.length || p.get("l") === "-") z.limits = new Set(gewaehlt);
  }
  for (const [k, kurz] of Object.entries(KUERZEL)) {
    if (Object.hasOwn(STRECKE[k], p.get(kurz) ?? "")) z.strecke[k] = p.get(kurz);
  }
  let karte = null;
  const m = /^(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/.exec(p.get("m") ?? "");
  if (m) {
    const [zoom, lat, lon] = m.slice(1).map(Number);
    if (zoom <= 22 && Math.abs(lat) <= 85 && Math.abs(lon) <= 180) karte = { zoom, lat, lon };
  }
  const jahr = /^\d{4}$/.test(p.get("y") ?? "") ? Number(p.get("y")) : null;
  const auswahl = p.get("s") ? { stelle: p.get("s"), ziel: p.get("r") || null, jahr } : null;
  return { zustand: z, karte, auswahl };
}
