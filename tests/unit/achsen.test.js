import { test } from "node:test";
import assert from "node:assert/strict";
import { achse, fahrtrichtung, haelfte } from "../../js/map/achsen.js";

const P = [10, 51];
const NORDOST = [[9.99, 50.9937], [10.01, 51.0063]]; // rund 45°
const nahe = (a, b, um = 1) => assert.ok(Math.abs(a - b) <= um, `${a} statt ${b}`);

test("Achse der nächsten Linie, unabhängig von ihrer Zeichenrichtung", () => {
  nahe(achse(P, [NORDOST]), 45);
  nahe(achse(P, [NORDOST.toReversed()]), 45);
  nahe(achse(P, [[[9.9, 51.001], [10.1, 51.001]]]), 90);
  nahe(achse(P, [[[9.9, 51.01], [10.1, 51.01]], NORDOST]), 45); // die nähere zählt
});

test("Achse: zu weit weg oder keine Linie", () => {
  assert.equal(achse(P, []), null);
  assert.equal(achse(P, [[[9.9, 51.05], [10.1, 51.05]]]), null); // 5,5 km
  assert.equal(achse(P, [[[10, 51], [10, 51]]]), null); // Linie ohne Länge
});

test("Achse: ein kurzer Knick am Lotfuß verdreht sie nicht", () => {
  // Nord-Süd-Straße mit einem 20 m langen Querversatz genau an der Stelle
  const knick = [[10, 50.99], [10, 51], [10.0003, 51], [10.0003, 51.01]];
  nahe(achse(P, [knick], { spanne: 400 }), 2, 2);
});

test("Fahrtrichtung: von beiden Seiten der Achse die zum Fernziel", () => {
  assert.equal(fahrtrichtung(10, 40), 40);
  assert.equal(fahrtrichtung(200, 40), 220);
  assert.equal(fahrtrichtung(350, 170), 350);
  assert.equal(fahrtrichtung(123, null), 123); // ohne Achse gilt die Peilung
  assert.equal(fahrtrichtung(null, 40), 40);
  assert.equal(fahrtrichtung(null, null), 0);
});

test("Hälfte unter dem Zeiger: rechts der Fahrtrichtung liegt die erste Richtung", () => {
  assert.equal(haelfte(5, 0, 0), 0); // nach Norden: rechts ist Osten
  assert.equal(haelfte(-5, 0, 0), 1);
  assert.equal(haelfte(0, 5, 90), 0); // nach Osten: rechts ist Süden (Bildschirm: unten)
  assert.equal(haelfte(-4, -4, 225), 0); // nach Südwesten: rechts ist Nordwesten
});
