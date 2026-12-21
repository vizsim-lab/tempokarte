// symbole.js — die Zeichen der Karte: eine Scheibe je Zählstelle, geteilt entlang der Straße.
//
// Kennung (Eigenschaft `z` aus js/data/modell.js, features): „<Reihe>-<rechts>-<links>“, etwa „b-3-1“
// – Reihe b (Blau) oder o (Orange), Stufe 0..4, „x“ = Kennzahl gibt es hier nicht (grau), „l“ = für
// diese Richtung nichts da (weiß). Gezeichnet wird für Fahrtrichtung Norden, die Karte dreht das
// Bild. Beide Hälften stecken in EINEM Bild: So bleibt bei überlappenden Stellen jede Scheibe ganz.
//
// Zwei Fassungen (k klein, g groß), weil MapLibre Bilder beim Verkleinern nicht glättet. Beide gelten
// der Karte als gleich groß (NENNGROESSE, über pixelRatio): So springt beim Wechsel nichts, und
// `icon-size` bleibt eine stetige Funktion des Zooms – Sprünge darin glättet MapLibre weg.
import { BLAU, OHNE_WERT, ORANGE } from "../data/modell.js";

export const NENNGROESSE = 34; // Durchmesser samt Rand in CSS-Pixeln bei icon-size 1
const GROESSE = { k: 17, g: NENNGROESSE }; // Durchmesser, für den die Fassung gezeichnet ist
const REIHEN = { b: BLAU, o: ORANGE };
const FUGE = { k: 1.3, g: 2.2 }; // Spalt entlang der Straße
const LUFT = 1.06; // Bild etwas größer als die Scheibe, damit der Rand nicht anstößt

/** „g:b-3-1“ -> { groesse, farben: [rechts, links] } oder null, wenn die Kennung nicht passt. */
export function lies(id) {
  const m = /^([kg]):([bo])-([0-4xl])-([0-4xl])$/.exec(id);
  if (!m) return null;
  const farbe = (c) => (c === "x" ? OHNE_WERT : c === "l" ? "#ffffff" : REIHEN[m[2]][Number(c)]);
  return { groesse: m[1], farben: [farbe(m[3]), farbe(m[4])] };
}

/** Zeichnet das Bild zur Kennung; `dichte` = Gerätepixel je CSS-Pixel. */
export function zeichne(id, dichte) {
  const zeichen = lies(id);
  if (!zeichen) return null;
  const { groesse, farben } = zeichen;
  const seite = Math.round(GROESSE[groesse] * LUFT * dichte);
  const flaeche = new OffscreenCanvas(seite, seite);
  const c = flaeche.getContext("2d");
  c.scale(dichte, dichte);
  c.translate(seite / dichte / 2, seite / dichte / 2);
  const r = GROESSE[groesse] / 2;
  const rand = groesse === "k" ? 0.9 : 1.2;
  c.beginPath();
  c.arc(0, 0, r - rand / 2, 0, 2 * Math.PI);
  c.fillStyle = "#ffffff";
  c.fill();
  c.strokeStyle = "rgba(17, 24, 39, 0.62)";
  c.lineWidth = rand;
  c.stroke();
  const innen = r - rand - (groesse === "k" ? 0.6 : 1.4);
  farben.forEach((farbe, i) => {
    c.save();
    c.beginPath();
    c.rect(i === 0 ? FUGE[groesse] / 2 : -r, -r, r - FUGE[groesse] / 2, 2 * r);
    c.clip();
    c.beginPath();
    c.arc(0, 0, innen, 0, 2 * Math.PI);
    c.fillStyle = farbe;
    c.fill();
    c.restore();
  });
  return c.getImageData(0, 0, seite, seite);
}

/** Bilder erst zeichnen, wenn die Karte sie braucht (von 196 möglichen kommen wenige vor). */
export function bindeSymbole(map) {
  const dichte = Math.max(2, Math.ceil(window.devicePixelRatio || 1));
  map.setMissingStyleImageResolver((id) => {
    const bild = zeichne(id, dichte);
    if (bild) map.addImage(id, bild, { pixelRatio: bild.width / (NENNGROESSE * LUFT) });
  });
}
