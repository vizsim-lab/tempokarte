// diagramme.js — die Diagramme als SVG-Text. REIN (kein DOM): Die Geometrie wird hier gerechnet und
// browserlos getestet (tests/unit/diagramme.test.js); Einfügen und Tooltip übernimmt detail.js.
//
// Verteilung: Säulen je 10-km/h-Klasse, unter dem Bezug blau, darüber orange, das Limit als Linie
// genau auf der Klassengrenze. Ein Vergleichsjahr liegt als Treppenlinie darüber – so bleibt die
// Farbe der Säulen für die Frage frei, wer schneller fährt als erlaubt.
import { prozent, t } from "../sprache/texte.js";
import { esc } from "../utils/html.js";

export const VT = { breite: 346, hoehe: 176, l: 34, r: 8, o: 26, u: 32 };
export const AB = 60; // alles darunter steht in einer Klasse „unter 60“

const f1 = (v) => v.toFixed(1);

/** Runde Obergrenze und Schritt für 3–5 Rasterlinien. */
export function achse(max) {
  if (!(max > 0)) return { max: 10, schritt: 5 };
  const roh = max / 4;
  const p = 10 ** Math.floor(Math.log10(roh));
  const schritt = [1, 2, 2.5, 5, 10].map((f) => f * p).find((s) => s >= roh);
  return { max: Math.ceil(max / schritt) * schritt, schritt };
}

/** Fahrzeuge je Klasse -> Anteile in % ab `AB`: [{ von, bis (null = offen), anteil }] */
export function anteile(klassen, grenzen) {
  const summe = klassen.reduce((a, b) => a + b, 0);
  const i0 = grenzen.indexOf(AB);
  const teile = [{ von: 0, bis: AB, n: klassen.slice(0, i0).reduce((a, b) => a + b, 0) }];
  for (let i = i0; i < grenzen.length; i += 1) teile.push({ von: grenzen[i], bis: grenzen[i + 1] ?? null, n: klassen[i] });
  return teile.map(({ von, bis, n }) => ({ von, bis, anteil: summe ? (100 * n) / summe : 0 }));
}

/**
 * Verteilung der Geschwindigkeiten.
 * `haupt`, `vergleich`: Ergebnis von anteile(); `linie`: { bei, text } – das Limit oder die
 * Richtgeschwindigkeit; `bezug`: ab hier zählt eine Klasse als „darüber“ (null = ohne Einteilung).
 * -> { svg, klasse(x) } – klasse(x) nennt den Index der Säule unter einer x-Koordinate des SVG.
 */
export function verteilung({ haupt, vergleich = null, linie = null, bezug = null }) {
  const { breite, hoehe, l, r, o, u } = VT;
  const w = breite - l - r;
  const h = hoehe - o - u;
  const b = w / haupt.length;
  const { max, schritt } = achse(Math.max(...haupt.map((k) => k.anteil), ...(vergleich ?? []).map((k) => k.anteil)));
  const x = (i) => l + i * b;
  const y = (v) => o + h - (v / max) * h;
  const teile = [];
  for (let v = 0; v <= max + 1e-9; v += schritt) {
    teile.push(`<line class="vt-raster" x1="${l}" x2="${l + w}" y1="${f1(y(v))}" y2="${f1(y(v))}"/>`);
    teile.push(`<text class="vt-tick" x="${l - 5}" y="${f1(y(v) + 3.5)}" text-anchor="end">${prozent(v, Number.isInteger(v) ? 0 : 1)}</text>`);
  }
  haupt.forEach((k, i) => {
    const ho = (k.anteil / max) * h;
    if (ho <= 0) return;
    const rund = Math.min(3, ho); // oben gerundet, unten auf der Grundlinie
    const [x0, x1, oben] = [x(i) + 1, x(i + 1) - 1, y(k.anteil)];
    teile.push(`<path class="vt-saeule${bezug != null && k.von >= bezug ? " is-ueber" : ""}" d="M${f1(x0)},${f1(o + h)}V${f1(oben + rund)}q0,${f1(-rund)} ${f1(rund)},${f1(-rund)}H${f1(x1 - rund)}q${f1(rund)},0 ${f1(rund)},${f1(rund)}V${f1(o + h)}z"/>`);
  });
  if (vergleich) {
    const pfad = vergleich.map((k, i) => `${i ? "L" : "M"}${f1(x(i))},${f1(y(k.anteil))}H${f1(x(i + 1))}`).join("");
    teile.push(`<path class="vt-vergleich" d="${pfad}"/>`);
  }
  teile.push(`<line class="vt-basis" x1="${l}" x2="${l + w}" y1="${o + h}" y2="${o + h}"/>`);
  // Beschriftet sind die Grenzen, nicht die Säulen: So steht das Limit genau dort, wo es gilt
  haupt.forEach((k, i) => {
    if (i && k.von % 20 === 0) teile.push(`<text class="vt-tick" x="${f1(x(i))}" y="${o + h + 14}" text-anchor="middle">${k.von}</text>`);
  });
  teile.push(`<text class="vt-tick" x="${f1(l + w / 2)}" y="${hoehe - 4}" text-anchor="middle">${esc(t("verteilung.achse"))}</text>`);
  const i = linie ? haupt.findIndex((k) => k.von === linie.bei) : -1;
  if (i > 0) {
    const links = x(i) > l + w / 2; // Beschriftung dorthin, wo Platz ist
    teile.push(`<line class="vt-limit" x1="${f1(x(i))}" x2="${f1(x(i))}" y1="${o - 14}" y2="${o + h}"/>`);
    teile.push(`<text class="vt-limit-text" x="${f1(x(i) + (links ? -5 : 5))}" y="${o - 7}" text-anchor="${links ? "end" : "start"}">${esc(linie.text)}</text>`);
  }
  teile.push(`<rect class="vt-treffer" x="${l}" y="${o}" width="${w}" height="${h}"/>`);
  const svg = `<svg class="vt" viewBox="0 0 ${breite} ${hoehe}" width="100%" role="img" aria-label="${esc(t("verteilung.titel"))}">${teile.join("")}</svg>`;
  const klasse = (px) => Math.max(0, Math.min(haupt.length - 1, Math.floor((px - l) / b)));
  return { svg, klasse };
}

const SP = { breite: 112, hoehe: 20, rand: 6 };

/**
 * Auswertung je Limit als Zeilen einer Tabelle: Strich vom kleinsten zum größten Wert, Punkt = Mittel,
 * alle Zeilen auf derselben Achse. -> { zeilen: [svg], achse: svg }
 */
export function spannen(auswertung, { achse: [von, bis], raster }) {
  const { breite, hoehe, rand } = SP;
  const x = (v) => rand + ((Math.max(von, Math.min(bis, v)) - von) / (bis - von)) * (breite - 2 * rand);
  const gitter = raster.map((v) => `<line class="sp-raster" x1="${f1(x(v))}" x2="${f1(x(v))}" y1="0" y2="${hoehe}"/>`).join("");
  const svg = (inhalt, h = hoehe) => `<svg class="sp" viewBox="0 0 ${breite} ${h}" width="${breite}" height="${h}" aria-hidden="true">${inhalt}</svg>`;
  return {
    zeilen: auswertung.map((a) => svg(gitter + (a.n ? `<line class="sp-spanne" x1="${f1(x(a.min))}" x2="${f1(x(a.max))}" y1="${hoehe / 2}" y2="${hoehe / 2}"/><circle class="sp-mittel" cx="${f1(x(a.mittel))}" cy="${hoehe / 2}" r="4"/>` : ""))),
    achse: svg(raster.map((v) => `<text class="vt-tick" x="${f1(x(v))}" y="9" text-anchor="middle">${v}</text>`).join(""), 12),
  };
}

export const TG = { breite: 346, hoehe: 168, l: 28, r: 6, o: 8, u: 32 };

/**
 * Tagesverlauf eines Straßenabschnitts: Mittel und V85 je Stunde als Linien mit Punkten, das Limit der
 * Stunde als gestrichelte Stufe, die gewählte Stunde hinterlegt. Ein V85 über dem Limit bekommt einen
 * orangen Punkt. Stunden ohne Messung unterbrechen die Linie.
 * `mittel`, `v85`, `limits`: 24 Werte in km/h oder null. -> { svg, stundeBei(x), mitte(stunde) }
 */
export function tagesgang({ mittel, v85, limits, stunde }) {
  const { breite, hoehe, l, r, o, u } = TG;
  const w = breite - l - r;
  const h = hoehe - o - u;
  const b = w / mittel.length;
  const { max, schritt } = achse(Math.max(...[mittel, v85, limits].flat().map((v) => v ?? 0)));
  const x = (i) => l + i * b;
  const y = (v) => o + h - (v / max) * h;
  const teile = [`<rect class="tg-wahl" x="${f1(x(stunde))}" y="${o}" width="${f1(b)}" height="${h}"/>`];
  for (let v = 0; v <= max + 1e-9; v += schritt) {
    teile.push(`<line class="vt-raster" x1="${l}" x2="${l + w}" y1="${f1(y(v))}" y2="${f1(y(v))}"/>`);
    teile.push(`<text class="vt-tick" x="${l - 5}" y="${f1(y(v) + 3.5)}" text-anchor="end">${v}</text>`);
  }
  /** Zusammenhängende Stunden mit Wert: [[Stunde, Wert], …] */
  const laeufe = (reihe) => reihe.reduce((alle, v, i) => {
    if (v == null) return alle;
    if (alle.at(-1)?.at(-1)[0] === i - 1) alle.at(-1).push([i, v]); else alle.push([[i, v]]);
    return alle;
  }, []);
  for (const lauf of laeufe(limits)) {
    const pfad = lauf.map(([i, v], n) => `${n ? "V" : `M${f1(x(i))},`}${f1(y(v))}H${f1(x(i + 1))}`).join("");
    teile.push(`<path class="vt-limit" d="${pfad}"/>`);
  }
  for (const [reihe, art] of [[mittel, ""], [v85, " is-v85"]]) {
    for (const lauf of laeufe(reihe)) {
      if (lauf.length > 1) teile.push(`<polyline class="tg-linie${art}" points="${lauf.map(([i, v]) => `${f1(x(i + 0.5))},${f1(y(v))}`).join(" ")}"/>`);
      for (const [i, v] of lauf) {
        const drueber = art && limits[i] != null && v > limits[i];
        teile.push(`<circle class="tg-punkt${art}${drueber ? " is-ueber" : ""}" cx="${f1(x(i + 0.5))}" cy="${f1(y(v))}" r="${drueber ? 3 : 2}"/>`);
      }
    }
  }
  teile.push(`<line class="vt-basis" x1="${l}" x2="${l + w}" y1="${o + h}" y2="${o + h}"/>`);
  for (const i of [0, 6, 12, 18, 24]) teile.push(`<text class="vt-tick" x="${f1(x(i))}" y="${o + h + 14}" text-anchor="middle">${i}</text>`);
  teile.push(`<text class="vt-tick" x="${f1(l + w / 2)}" y="${hoehe - 4}" text-anchor="middle">${esc(t("tagesgang.achse"))}</text>`);
  teile.push(`<rect class="vt-treffer" x="${l}" y="${o}" width="${w}" height="${h}"/>`);
  const svg = `<svg class="vt" viewBox="0 0 ${breite} ${hoehe}" width="100%" role="img" aria-label="${esc(t("abschnitt.tagesgang"))}">${teile.join("")}</svg>`;
  return { svg, stundeBei: (px) => Math.max(0, Math.min(mittel.length - 1, Math.floor((px - l) / b))), mitte: (i) => x(i + 0.5) };
}
