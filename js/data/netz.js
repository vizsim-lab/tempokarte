// netz.js — das Straßennetz mit Werten je Stunde (Fahrten über Abschnitte, Familie „strecke“): Datei
// lesen, Limit der Stunde, Kennzahlen, Stufen für die Karte und die Auswertung je Tempolimit.
//
// REIN halten (kein DOM, kein window): tests/unit/netz.test.js prüft es browserlos. Aufbau der Datei:
// pipeline/src/tempokarte/netzdatei.py. Spalten statt Objekte – es sind über 30.000 Abschnitte, und
// ein Abschnitt ist überall nur seine Zeilennummer `i`.
//
// Gezeigt wird immer EINE Stunde: Die Quelle nennt nicht, wie viele Fahrten hinter einem Wert stehen.
// Darum lassen sich die Stunden nicht zu einem Wert für den Tag zusammenfassen.
import { zahl, t } from "../sprache/texte.js";
import { BLAU, ORANGE, VERSION, sortiereLimits, stufe, stufenText } from "./modell.js";

export const STUNDEN = 24;
export const KLASSEN = ["a", "h", "n"]; // Autobahn, Haupt-, Nebenstraße
const ID = 7; // Zeichen je Kennung

/**
 * Kennzahlen wie in modell.js; `feld` = Eigenschaft der Karte (features). „drueber“ ist das V85 minus
 * Limit: Blau heißt „nicht über dem Limit“, Orange darüber.
 */
export const KENNZAHLEN = {
  tempo: { feld: "t", stufen: [20, 30, 40, 50], farben: BLAU, achse: [0, 80], raster: [20, 40, 60] },
  v85: { feld: "v", stufen: [30, 40, 50, 60], farben: BLAU, achse: [0, 90], raster: [20, 40, 60, 80] },
  drueber: { feld: "d", stufen: [1, 5, 10, 20], farben: ["#8fbcf5", ...ORANGE.slice(0, 4)], achse: [-40, 40], raster: [-20, 0, 20] },
};

/** Text der Google Encoded Polyline (5 Stellen) -> [[Länge, Breite], …] */
export function linieAus(text) {
  const punkte = [];
  let i = 0;
  const naechste = () => {
    let wert = 0;
    let bits = 0;
    let b;
    do {
      b = text.charCodeAt(i) - 63;
      i += 1;
      wert |= (b & 31) << bits;
      bits += 5;
    } while (b >= 32);
    return wert & 1 ? ~(wert >> 1) : wert >> 1;
  };
  let lat = 0;
  let lon = 0;
  while (i < text.length) {
    lat += naechste();
    lon += naechste();
    punkte.push([lon / 1e5, lat / 1e5]);
  }
  return punkte;
}

/** Werte je Stunde aus ihren Zeichen; 0 = nicht gemessen. */
function werteAus(text) {
  const werte = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    werte[i] = c === 32 ? 0 : c < 127 ? c - 35 : c - 69;
  }
  return werte;
}

const GRAD = Math.PI / 180;
const abstand = ([x1, y1], [x2, y2]) =>
  Math.hypot((x2 - x1) * Math.cos(((y1 + y2) / 2) * GRAD), y2 - y1) * GRAD * 6_371_000;

/** Länge in Metern und der Punkt auf halber Strecke. */
export function vermesse(linie) {
  const teile = linie.slice(1).map((p, i) => abstand(linie[i], p));
  const laenge = teile.reduce((a, b) => a + b, 0);
  let rest = laenge / 2;
  for (let i = 0; i < teile.length; i += 1) {
    if (teile[i] >= rest) {
      const u = teile[i] ? rest / teile[i] : 0;
      return { laenge, mitte: [0, 1].map((k) => linie[i][k] + u * (linie[i + 1][k] - linie[i][k])) };
    }
    rest -= teile[i];
  }
  return { laenge, mitte: linie.at(-1) };
}

/** Himmelsrichtung vom ersten zum letzten Punkt: 0 = Norden, 1 = Nordosten … 7 = Nordwesten. */
export function himmelsrichtung(linie) {
  const [[x1, y1], [x2, y2]] = [linie[0], linie.at(-1)];
  const winkel = Math.atan2((x2 - x1) * Math.cos(y1 * GRAD), y2 - y1) / GRAD;
  return Math.round((winkel + 360) / 45) % 8;
}

/** Gilt um `stunde` die Zeit von `von` bis vor `bis` Uhr (auch über Mitternacht)? */
const imFenster = (von, bis, stunde) => (von < bis ? stunde >= von && stunde < bis : stunde >= von || stunde < bis);

/**
 * Was in einer Stunde gilt, als Gruppe der Auswertung: „50“ …, „ohne“, „unbekannt“ (steht nicht in
 * OSM) – oder „zeitweise“, wenn eine Bedingung an keiner festen Stunde hängt (Wochentage, Nässe).
 */
export function gruppeUm(regel, stunde) {
  if (regel.zeitweise) return "zeitweise";
  const [limit, von, bis] = regel.stunden ?? [];
  const gilt = regel.stunden && imFenster(von, bis, stunde) ? limit : regel.limit;
  if (gilt === undefined) return "unbekannt";
  return gilt === null ? "ohne" : String(gilt);
}

/** Datei -> Netz; `gegen[i]` = derselbe Abschnitt in der Gegenrichtung (-1 = nicht gemessen). */
export function entpacke(roh) {
  if (roh.version !== VERSION) throw new Error(`Straßennetz Version ${roh.version}, erwartet ${VERSION}`);
  const { n } = roh;
  const linien = roh.linien.map(linieAus);
  const masse = linien.map(vermesse);
  const regeln = roh.regeln.map((r) => ({ ...r, gruppen: Array.from({ length: STUNDEN }, (_, h) => gruppeUm(r, h)) }));
  const netz = {
    n,
    ids: Array.from({ length: n }, (_, i) => roh.id.slice(i * ID, (i + 1) * ID)),
    linien,
    laenge: Float64Array.from(masse, (m) => m.laenge),
    mitte: masse.map((m) => m.mitte),
    himmel: linien.map(himmelsrichtung),
    name: roh.strasse.map((s) => roh.strassen[s] ?? null),
    klasse: [...roh.klasse.toLowerCase()],
    einbahn: [...roh.klasse].map((c) => c !== c.toLowerCase()),
    regel: roh.regel.map((r) => regeln[r]),
    regeln,
    gruppen: sortiereLimits(new Set(regeln.flatMap((r) => r.gruppen))),
    mittel: werteAus(roh.mittel),
    v85: werteAus(roh.v85),
  };
  netz.gegen = gegenrichtungen(netz);
  return netz;
}

/** Gleiche Enden, umgekehrte Reihenfolge und (fast) gleich lang; sonst ist es eine andere Straße. */
function gegenrichtungen({ n, linien, laenge }) {
  const jeEnden = new Map();
  const enden = (a, b) => `${a}>${b}`;
  linien.forEach((l, i) => {
    const k = enden(l[0], l.at(-1));
    if (jeEnden.has(k)) jeEnden.get(k).push(i); else jeEnden.set(k, [i]);
  });
  return Int32Array.from({ length: n }, (_, i) => {
    const l = linien[i];
    const unterschied = (j) => Math.abs(laenge[j] - laenge[i]);
    const j = (jeEnden.get(enden(l.at(-1), l[0])) ?? []).reduce((a, b) => (a < 0 || unterschied(b) < unterschied(a) ? b : a), -1);
    return j >= 0 && j !== i && unterschied(j) <= 1 + 0.02 * laenge[i] ? j : -1;
  });
}

export const standardZustand = (netz) =>
  ({ kennzahl: "tempo", stunde: 14, limits: new Set(netz.gruppen), klasse: null }); // null = alle

/** Limit in km/h in einer Stunde; null, wenn keins gilt oder es sich nicht einer Stunde zuordnen lässt. */
export function limitUm(netz, i, stunde) {
  const limit = Number(netz.regel[i].gruppen[stunde]);
  return Number.isNaN(limit) ? null : limit;
}

/** Wert einer Kennzahl in einer Stunde: undefined = nicht gemessen, null = hier nicht bestimmbar. */
export function wert(netz, i, stunde, kennzahl) {
  const v = netz[kennzahl === "tempo" ? "mittel" : "v85"][i * STUNDEN + stunde];
  if (!v) return undefined;
  if (kennzahl !== "drueber") return v;
  const limit = limitUm(netz, i, stunde);
  return limit == null ? null : v - limit;
}

/**
 * Linien für die Karte. Damit der Regler für die Stunde nur den Stil ändert und nicht die Daten, trägt
 * jede Linie alle 24 Stunden als Zeichenketten: `t`, `v`, `d` = Stufe je Kennzahl („x“ = nicht
 * bestimmbar, „-“ = nicht gemessen), `g` = Gruppe des Limits (Stelle in netz.gruppen, zur Basis 36).
 */
export function features(netz) {
  const gruppen = new Map(netz.regeln.map((r) => [r, r.gruppen.map((g) => netz.gruppen.indexOf(g).toString(36)).join("")]));
  const reihe = (i, kennzahl) => {
    let s = "";
    for (let h = 0; h < STUNDEN; h += 1) {
      const v = wert(netz, i, h, kennzahl);
      s += v === undefined ? "-" : v === null ? "x" : stufe(v, KENNZAHLEN[kennzahl].stufen);
    }
    return s;
  };
  return {
    type: "FeatureCollection",
    features: netz.linien.map((coordinates, i) => ({
      type: "Feature",
      geometry: { type: "LineString", coordinates },
      properties: {
        i, k: netz.klasse[i], e: netz.einbahn[i] ? 1 : 0, g: gruppen.get(netz.regel[i]),
        ...Object.fromEntries(Object.entries(KENNZAHLEN).map(([k, { feld }]) => [feld, reihe(i, k)])),
      },
    })),
  };
}

/** Gewichtetes Quantil: der Wert, bis zu dem der Anteil `q` der Länge reicht. `paare` = [[Wert, Länge], …] */
function quantil(paare, summe, q) {
  let bisher = 0;
  for (const [v, laenge] of paare) {
    bisher += laenge;
    if (bisher >= q * summe) return v;
  }
  return paare.at(-1)[0];
}

/**
 * Zahlen der Legende für die Abschnitte, die `sichtbar(i)` nennt:
 * `limits`  je Gruppe Länge, Mittel und die mittleren 80 %, gewichtet nach der Länge – ohne den Filter
 *           nach Limit, damit abgewählte Zeilen stehen bleiben; `ohne` = Länge ohne diese Kennzahl
 * `stufen`  Länge je Stufe (0..4, „ohne“), mit allen Filtern
 */
export function auswertung(netz, zustand, sichtbar = () => true) {
  const { stufen: grenzen } = KENNZAHLEN[zustand.kennzahl];
  const je = new Map(netz.gruppen.map((g) => [g, { gruppe: g, paare: [], laenge: 0, ohne: 0 }]));
  const stufen = { 0: 0, 1: 0, 2: 0, 3: 0, 4: 0, ohne: 0 };
  for (let i = 0; i < netz.n; i += 1) {
    if (zustand.klasse && netz.klasse[i] !== zustand.klasse) continue;
    const v = wert(netz, i, zustand.stunde, zustand.kennzahl);
    if (v === undefined || !sichtbar(i)) continue;
    const gruppe = netz.regel[i].gruppen[zustand.stunde];
    const z = je.get(gruppe);
    const l = netz.laenge[i];
    if (zustand.limits.has(gruppe)) stufen[v === null ? "ohne" : stufe(v, grenzen)] += l;
    if (v === null) { z.ohne += l; continue; }
    z.laenge += l;
    z.paare.push([v, l]);
  }
  const limits = [...je.values()].map(({ gruppe, paare, laenge, ohne }) => {
    paare.sort((a, b) => a[0] - b[0]);
    return {
      gruppe, n: paare.length, laenge, ohne,
      mittel: laenge ? paare.reduce((s, [v, l]) => s + v * l, 0) / laenge : null,
      min: laenge ? quantil(paare, laenge, 0.1) : null,
      max: laenge ? quantil(paare, laenge, 0.9) : null,
    };
  });
  return { limits, stufen };
}

/** Gezeigte Abschnitte im ganzen Netz (alle Filter, unabhängig vom Ausschnitt): Zahl und Länge. */
export function umfang(netz, zustand) {
  let abschnitte = 0;
  let laenge = 0;
  for (let i = 0; i < netz.n; i += 1) {
    if (zustand.klasse && netz.klasse[i] !== zustand.klasse) continue;
    if (!netz.mittel[i * STUNDEN + zustand.stunde] || !zustand.limits.has(netz.regel[i].gruppen[zustand.stunde])) continue;
    abschnitte += 1;
    laenge += netz.laenge[i];
  }
  return { abschnitte, laenge };
}

/** Rahmen [[W, S], [O, N]] um die mittleren 80 % der Abschnitte: der erste Blick auf die Stadt. */
export function rahmen(netz) {
  const grenzen = [0, 1].map((k) => {
    const werte = netz.mitte.map((m) => m[k]).sort((a, b) => a - b);
    return [werte[Math.floor(0.1 * (netz.n - 1))], werte[Math.ceil(0.9 * (netz.n - 1))]];
  });
  return [0, 1].map((seite) => grenzen.map((g) => g[seite]));
}

// ---- Beschriftungen (folgen der Sprache) ----

/** „14–15 Uhr“ bzw. „14:00–15:00“ */
export const stundeText = (h) => t("stunde.bis", { von: h, bis: h + 1 });

/** „2019-Q2“ -> „April bis Juni 2019“ */
export function zeitraumText(quartal) {
  const [jahr, q] = quartal.split("-Q").map(Number);
  const monat = (m) => t(`monat.${3 * (q - 1) + m}`);
  return `${t("monate.bis", { von: monat(0), bis: monat(2) })} ${jahr}`;
}

/** Geschwindigkeiten ganz (so genau ist die Quelle), „drueber“ mit Vorzeichen: „+6 km/h“. */
export function formatiere(v, kennzahl, stellen = 0) {
  if (v == null) return "–";
  const text = zahl(Math.abs(v), stellen);
  const null_ = Number(Math.abs(v).toFixed(stellen)) === 0;
  return `${kennzahl === "drueber" && !null_ ? (v > 0 ? "+" : "−") : ""}${text} km/h`;
}

/** Legende der Stufen; bei „drueber“ in ganzen km/h über dem Limit. */
export function stufenTexte(kennzahl) {
  const { stufen } = KENNZAHLEN[kennzahl];
  if (kennzahl !== "drueber") return stufenText(stufen, (v) => `${v} km/h`);
  return [t("drueber.nicht"), ...stufen.map((von, i) => (i + 1 < stufen.length
    ? t("drueber.bis", { von, bis: stufen[i + 1] - 1 }) : t("drueber.ab", { von })))];
}

const limitName = (limit) => (limit === undefined ? t("limit.unbekannt") : limit === null ? t("limit.ohne") : t("limit.tempo", { limit }));

/** Das Limit eines Abschnitts in Worten: „Tempo 50, von 22 bis 6 Uhr Tempo 30“. */
export function regelText(regel) {
  const kern = limitName(regel.limit);
  if (!regel.stunden) return kern;
  const [limit, von, bis] = regel.stunden;
  return `${kern}, ${t("limit.stunden", { von, bis, limit: limitName(limit) })}`;
}
