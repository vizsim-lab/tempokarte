// modell.js — Kartendaten, Filter, Kennzahlen und Auswertung je Tempolimit.
//
// REIN halten (kein DOM, kein window): tests/unit/modell.test.js prüft es browserlos.
//
// Eine Stelle hat ein oder zwei Fahrtrichtungen, jede Richtung ihre Messungen (eine je Jahr). Die
// Karte zeigt je Richtung EINE Messung: die jüngste im gewählten Zeitraum. Erst danach greifen die
// übrigen Filter – sonst stünde unter „ohne Limit“ ein alter Wert, wo inzwischen ein Limit gilt.
import { prozent, t, zahl } from "../sprache/texte.js";

export const VERSION = 2; // Vertrag mit pipeline/src/tempokarte/site.py
export const RICHTGESCHWINDIGKEIT = 130;

// Hell -> dunkel, je fünf Stufen: ein Farbton, gleich große Schritte der Helligkeit (OKLCH). Die
// hellste Stufe hebt sich vom Hintergrund kaum ab – das übernimmt der dunkle Rand jedes Zeichens;
// dafür sind auch die dunklen Stufen auf 14 Pixeln noch zu unterscheiden. Blau für
// Geschwindigkeiten, Orange für Anteile: So verwechselt niemand 30 % über dem Limit mit Tempo.
export const BLAU = ["#b3d4ff", "#73abf7", "#337fe0", "#17549e", "#0c2d57"];
export const ORANGE = ["#fdc39b", "#f08f49", "#cb6100", "#8b3f05", "#502104"];
export const OHNE_WERT = "#c9ced6"; // gemessen, aber diese Kennzahl gibt es hier nicht

/** Kennzahlen: Feld der Messung, 4 Grenzen -> 5 Stufen, Achse der Auswertung [von, bis]. */
export const KENNZAHLEN = {
  tempo: { stufen: [100, 110, 120, 130], farben: BLAU, reihe: "b", achse: [60, 150], raster: [80, 100, 120, 140] },
  ueber: { stufen: [20, 30, 40, 50], farben: ORANGE, reihe: "o", achse: [0, 100], raster: [25, 50, 75] },
  v85: { stufen: [110, 125, 140, 155], farben: BLAU, reihe: "b", achse: [80, 170], raster: [100, 120, 140, 160] },
};

/** Merkmale der Strecke, nach denen sich filtern lässt: Wert im Zustand -> passt die Messung? */
export const STRECKE = {
  ballungsraum: { ja: (m) => m.ballungsraum === 1, nein: (m) => m.ballungsraum === 0 },
  fahrbahn: { gerade: (m) => m.fahrbahn === "gerade", kurvig: (m) => m.fahrbahn === "kurvig" },
  neigung: { eben: (m) => m.neigung === "eben", geneigt: (m) => m.neigung === "steigung" || m.neigung === "kuppe" },
  lkw_uev: { ja: (m) => m.lkw_uev === "ja" || m.lkw_uev === "zeitweise", nein: (m) => m.lkw_uev === "nein" },
};

/** Gruppe des Tempolimits: „ohne“, „130“ … – oder „zeitweise“ (nur zu Uhrzeiten oder bei Nässe). */
export function limitGruppe(m) {
  if (m.art === "zeitweise" || m.art === "naesse") return "zeitweise";
  return m.limit == null ? "ohne" : String(m.limit);
}

const RANG = { ohne: -1, zeitweise: 1000, unbekannt: 1001 }; // „unbekannt“ nur in js/data/netz.js
const rang = (g) => RANG[g] ?? 500 - Number(g);
/** Reihenfolge der Gruppen: ohne, dann vom höchsten zum niedrigsten Limit, zuletzt zeitweise. */
export const sortiereLimits = (gruppen) => [...gruppen].sort((a, b) => rang(a) - rang(b));

function tabelle({ felder, werte }) {
  return werte.map((w, index) => ({ ...Object.fromEntries(felder.map((f, i) => [f, w[i]])), index }));
}

/** index.json -> { stellen, richtungen, messungen, jahre, limits }; alles kennt sich gegenseitig. */
export function entpacke(index) {
  if (index.version !== VERSION) throw new Error(`Kartendaten Version ${index.version}, erwartet ${VERSION}`);
  const stellen = tabelle(index.stellen).map((s) => ({ ...s, quelle: index.quellen[s.quelle], richtungen: [] }));
  const richtungen = tabelle(index.richtungen).map((r) => ({ ...r, stelle: stellen[r.stelle], messungen: [] }));
  for (const r of richtungen) r.stelle.richtungen.push(r);
  const messungen = tabelle(index.messungen).map((m) => ({ ...m, richtung: richtungen[m.richtung] }));
  for (const m of messungen) {
    m.gruppe = limitGruppe(m);
    m.richtung.messungen.push(m);
  }
  for (const r of richtungen) r.messungen.sort((a, b) => a.jahr - b.jahr);
  const jahre = messungen.map((m) => m.jahr);
  return {
    stellen, richtungen, messungen,
    jahre: [Math.min(...jahre), Math.max(...jahre)],
    limits: sortiereLimits(new Set(messungen.map((m) => m.gruppe))),
  };
}

export function standardZustand(daten) {
  return {
    kennzahl: "tempo",
    jahre: [...daten.jahre],
    limits: new Set(daten.limits),
    strecke: Object.fromEntries(Object.keys(STRECKE).map((k) => [k, null])), // null = alle
  };
}

/** Stufe 0..4 eines Werts zu 4 Grenzen (die Grenze gehört zur oberen Stufe); null ohne Wert. */
export function stufe(v, grenzen) {
  if (v == null) return null;
  let k = 0;
  while (k < grenzen.length && v >= grenzen[k]) k += 1;
  return k;
}

/** Jüngste Messung einer Richtung im Zeitraum (oder null). */
export const juengste = (richtung, [von, bis]) =>
  richtung.messungen.findLast((m) => m.jahr >= von && m.jahr <= bis) ?? null;

/**
 * Was die Karte zeigt: je Richtung ein Eintrag { richtung, stelle, m, wert, stufe }.
 * `ohneLimitfilter`: Die Auswertung je Limit zählt auch die abgewählten Limits.
 */
export function ansicht(daten, zustand, { ohneLimitfilter = false } = {}) {
  const { stufen } = KENNZAHLEN[zustand.kennzahl];
  const eintraege = [];
  for (const richtung of daten.richtungen) {
    const m = juengste(richtung, zustand.jahre);
    if (!m || (!ohneLimitfilter && !zustand.limits.has(m.gruppe))) continue;
    const passt = Object.entries(zustand.strecke).every(([k, v]) => v == null || STRECKE[k][v](m));
    if (!passt) continue;
    const wert = m[zustand.kennzahl];
    eintraege.push({ richtung, stelle: richtung.stelle, m, wert, stufe: stufe(wert, stufen) });
  }
  return eintraege;
}

/**
 * Auswertung je Limit: Zahl der Richtungen und Stellen, einfaches Mittel, kleinster und größter
 * Wert. Jede Richtung zählt gleich (so rechnet auch die BASt). Messungen mit unvollständiger
 * Verteilung und Richtungen ohne diese Kennzahl zählen nicht mit – wie viele, sagt `ohne`.
 */
export function auswertung(eintraege, limits) {
  const je = new Map(limits.map((g) => [g, { gruppe: g, werte: [], stellen: new Set(), ohne: 0 }]));
  for (const e of eintraege) {
    const z = je.get(e.m.gruppe);
    if (!z) continue;
    if (e.m.unvollstaendig || e.wert == null) { z.ohne += 1; continue; }
    z.werte.push(e.wert);
    z.stellen.add(e.stelle.index);
  }
  return [...je.values()].map(({ gruppe, werte, stellen, ohne }) => ({
    gruppe,
    n: werte.length,
    stellen: stellen.size,
    ohne,
    mittel: werte.length ? werte.reduce((a, b) => a + b, 0) / werte.length : null,
    min: werte.length ? Math.min(...werte) : null,
    max: werte.length ? Math.max(...werte) : null,
  }));
}

/** Zahl der Richtungen je Stufe (Schlüssel 0..4, „ohne“ = Kennzahl gibt es hier nicht). */
export function zaehleStufen(eintraege) {
  const n = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, ohne: 0 };
  for (const e of eintraege) n[e.stufe ?? "ohne"] += 1;
  return n;
}

/** Gilt die Messung als alt? Mehr als fünf Jahre vor der jüngsten der Karte: kleinere Zeichen. */
export const istAlt = (jahr, daten) => jahr < daten.jahre[1] - 5;

/**
 * Punkte für die Karte: je Stelle einer, geteilt entlang der Straße. Das Zeichen `z` nennt Farbreihe
 * und Stufe beider Hälften (js/map/symbole.js): rechts die erste Richtung, links die Gegenrichtung –
 * so liegt jede Hälfte auf der Straßenseite, auf der sie fährt. „l“ = nicht gemessen oder gefiltert.
 */
export function features(daten, eintraege, zustand, winkelVon = (s) => s.richtungen[0].winkel ?? 0) {
  const { reihe } = KENNZAHLEN[zustand.kennzahl];
  const je = new Map();
  for (const e of eintraege) {
    if (!je.has(e.stelle)) je.set(e.stelle, new Map());
    je.get(e.stelle).set(e.richtung, e);
  }
  const code = (e) => (e ? e.stufe ?? "x" : "l");
  return {
    type: "FeatureCollection",
    features: [...je].map(([s, e]) => {
      const [a, b] = s.richtungen.map((r) => e.get(r));
      const jahre = [...e.values()].map((x) => x.m.jahr);
      return {
        type: "Feature",
        geometry: { type: "Point", coordinates: [s.lon, s.lat] },
        properties: {
          i: s.index,
          z: `${reihe}-${code(a)}-${code(b)}`,
          w: winkelVon(s),
          alt: istAlt(Math.max(...jahre), daten) ? 1 : 0,
          o: Math.max(...jahre) * 10 + Math.max(a?.stufe ?? 0, b?.stufe ?? 0), // jüngere, dunklere oben
          name: `${s.strasse} ${s.name}`,
          limit: [...new Set([a, b].filter(Boolean).map((x) => gruppenName(x.m.gruppe)))].join(" / "),
        },
      };
    }),
  };
}

/** Früheres Jahr, mit dem sich der Vergleich lohnt: das letzte, in dem ein anderes Limit galt. */
export const vergleichsJahr = (m) =>
  m.richtung.messungen.findLast((x) => x.jahr < m.jahr && x.gruppe !== m.gruppe)?.jahr ?? null;

// ---- Beschriftungen (folgen der Sprache) ----

export const kennzahlName = (k) => t(`kennzahl.${k}`);

/** „124,6 km/h“ bzw. „33 %“; Geschwindigkeiten mit einer Nachkommastelle, Anteile ganz. */
export function formatiere(v, kennzahl) {
  if (v == null) return "–";
  return kennzahl === "ueber" ? prozent(v) : `${zahl(v, 1)} km/h`;
}

/** Stufen zu Grenzen in Worten: „unter 100 km/h“, „100 bis unter 110 km/h“ …, „ab 130 km/h“. */
export function stufenText(stufen, mit) {
  return Array.from({ length: stufen.length + 1 }, (_, i) => {
    if (i === 0) return t("stufe.unter", { wert: mit(stufen[0]) });
    if (i === stufen.length) return t("stufe.ab", { wert: mit(stufen.at(-1)) });
    return t("stufe.bis", { von: stufen[i - 1], bis: mit(stufen[i]) });
  });
}

/** Legende der Stufen einer Kennzahl. */
export const stufenTexte = (kennzahl) =>
  stufenText(KENNZAHLEN[kennzahl].stufen, (v) => (kennzahl === "ueber" ? prozent(v) : `${v} km/h`));

export const gruppenName = (g) => (g in RANG ? t(`limit.${g}`) : t("limit.tempo", { limit: g }));

/** Das Limit einer Messung in Worten: „Tempo 130, Anlage“, „Tempo 120, 8–20 Uhr“, „ohne Limit“. */
export function limitText(m) {
  if (m.art === "naesse") return t("limit.naesse", { limit: m.limit });
  const kern = m.limit == null ? t("limit.ohne") : t("limit.tempo", { limit: m.limit });
  const zusatz = m.art === "anlage" ? t("limit.anlage") : m.zusatz;
  return zusatz ? `${kern}, ${zusatz}` : kern;
}

/** Woran „über dem Limit“ gemessen wird: „über 100 km/h“ bzw. „über 130 km/h (Richtgeschwindigkeit)“. */
export function bezugText(m) {
  if (m.bezug == null) return t("bezug.zeitweise");
  return t(m.limit == null ? "bezug.richt" : "bezug.limit", { bezug: m.bezug });
}

/** „JFMAMJJAS---“ -> „Januar bis September“; mit Lücken „Januar bis März, Mai bis Juli“. */
export function monate(text) {
  if (!text || text.length !== 12 || !/[^-]/.test(text)) return null;
  const teile = [];
  [...text].forEach((c, i) => {
    if (c === "-") return;
    if (teile.length && teile.at(-1)[1] === i - 1) teile.at(-1)[1] = i; else teile.push([i, i]);
  });
  if (teile[0][0] === 0 && teile[0][1] === 11) return t("monate.alle");
  return teile.map(([a, b]) => (a === b ? t(`monat.${a}`) : t("monate.bis", { von: t(`monat.${a}`), bis: t(`monat.${b}`) }))).join(", ");
}
