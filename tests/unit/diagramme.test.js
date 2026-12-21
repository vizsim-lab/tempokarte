import { test } from "node:test";
import assert from "node:assert/strict";
import { VT, achse, anteile, spannen, verteilung } from "../../js/ui/diagramme.js";
import { lies } from "../../js/map/symbole.js";

const GRENZEN = [0, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160, 170, 180];
const KLASSEN = [2, 3, 5, 10, 20, 60, 100, 200, 300, 200, 60, 20, 10, 5, 3, 2]; // zusammen 1.000

test("anteile: Prozent, alles unter 60 km/h in einer Klasse", () => {
  const a = anteile(KLASSEN, GRENZEN);
  assert.equal(a.length, 14);
  assert.deepEqual(a[0], { von: 0, bis: 60, anteil: 1 });
  assert.deepEqual(a.at(-1), { von: 180, bis: null, anteil: 0.2 });
  assert.equal(Math.round(a.reduce((s, k) => s + k.anteil, 0)), 100);
  assert.equal(anteile(GRENZEN.map(() => 0), GRENZEN)[5].anteil, 0); // keine Fahrzeuge, keine Division
});

test("achse: runde Obergrenze", () => {
  assert.deepEqual(achse(33), { max: 40, schritt: 10 });
  assert.deepEqual(achse(24), { max: 30, schritt: 10 });
  assert.deepEqual(achse(0), { max: 10, schritt: 5 });
});

test("Verteilung: das Limit liegt auf der Klassengrenze und teilt die Säulen", () => {
  const haupt = anteile(KLASSEN, GRENZEN);
  const { svg, klasse } = verteilung({ haupt, linie: { bei: 130, text: "Limit <130>" }, bezug: 130 });
  assert.equal(svg.match(/class="vt-saeule"/g).length, 8); // unter 60 bis 120–130
  assert.equal(svg.match(/is-ueber/g).length, 6); // 130–140 bis ab 180
  const x = Number(/class="vt-limit" x1="([\d.]+)"/.exec(svg)[1]);
  assert.ok(Math.abs(x - (VT.l + (8 * (VT.breite - VT.l - VT.r)) / 14)) < 0.1);
  assert.ok(svg.includes("Limit &lt;130&gt;"));
  assert.equal(klasse(x + 1), 8);
  assert.equal(klasse(0), 0);
  assert.equal(klasse(9999), 13);
});

test("Verteilung: ohne Bezug keine Einteilung, Vergleich als Treppenlinie", () => {
  const haupt = anteile(KLASSEN, GRENZEN);
  const { svg } = verteilung({ haupt, vergleich: haupt, linie: { bei: 120, text: "Tempo 120, 8–20 Uhr" } });
  assert.ok(!svg.includes("is-ueber"));
  assert.match(svg, /class="vt-vergleich" d="M34\.0,/);
});

test("Spannen: gemeinsame Achse, Werte außerhalb stoßen an", () => {
  const { zeilen, achse: skala } = spannen([
    { n: 2, min: 100, max: 140, mittel: 120 }, { n: 0, min: null, max: null, mittel: null }, { n: 1, min: 10, max: 10, mittel: 10 },
  ], { achse: [60, 180], raster: [100, 140] });
  assert.match(zeilen[0], /sp-mittel" cx="56\.0"/); // die Mitte der Achse
  assert.ok(!zeilen[1].includes("sp-mittel"));
  assert.match(zeilen[2], /sp-mittel" cx="6\.0"/);
  assert.ok(skala.includes(">100<") && skala.includes(">140<"));
});

test("Zeichen der Karte: Kennung -> Farben", () => {
  assert.deepEqual(lies("k:b-0-l"), { groesse: "k", farben: ["#b3d4ff", "#ffffff"] });
  assert.deepEqual(lies("g:o-x-4"), { groesse: "g", farben: ["#c9ced6", "#502104"] });
  assert.equal(lies("g:b-5-1"), null);
  assert.equal(lies("circle-11"), null); // Bild der Hintergrundkarte
});
