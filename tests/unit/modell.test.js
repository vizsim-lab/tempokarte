import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  KENNZAHLEN, ansicht, auswertung, bezugText, entpacke, features, formatiere, limitText, monate, standardZustand,
  stufe, stufenTexte, vergleichsJahr, zaehleStufen,
} from "../../js/data/modell.js";
import { setzeSprache } from "../../js/sprache/texte.js";
import { INDEX } from "./daten.js";

const daten = entpacke(INDEX);
const zustand = (aenderung = {}) => ({ ...standardZustand(daten), ...aenderung });
const ziele = (eintraege) => eintraege.map((e) => `${e.richtung.ziel} ${e.m.jahr}`);
afterEach(() => setzeSprache("de"));

test("entpacke: Stellen, Richtungen und Messungen kennen sich", () => {
  assert.deepEqual(daten.jahre, [2013, 2024]);
  assert.deepEqual(daten.limits, ["ohne", "130", "80", "zeitweise"]);
  assert.equal(daten.stellen[0].richtungen[1].ziel, "Kassel");
  assert.equal(daten.messungen[0].richtung.stelle.name, "Nord");
  assert.throws(() => entpacke({ ...INDEX, version: 99 }), /Version 99/);
});

test("je Richtung die jüngste Messung im Zeitraum", () => {
  assert.deepEqual(ziele(ansicht(daten, zustand())), ["Hamburg 2024", "Kassel 2024", "Ulm 2024", "Karlsruhe 2024", "Nürnberg 2013"]);
  assert.deepEqual(ziele(ansicht(daten, zustand({ jahre: [2013, 2014] }))), ["Hamburg 2014", "Nürnberg 2013"]);
});

test("der Filter nach Limit holt keinen alten Wert hervor", () => {
  // Hamburg hatte 2014 kein Limit, 2024 gilt 130: unter „ohne Limit“ steht es nicht mehr
  assert.deepEqual(ziele(ansicht(daten, zustand({ limits: new Set(["ohne"]) }))), ["Kassel 2024"]);
});

test("Filter nach Strecke", () => {
  const mit = (strecke) => ziele(ansicht(daten, zustand({ strecke: { ...standardZustand(daten).strecke, ...strecke } })));
  assert.deepEqual(mit({ ballungsraum: "ja" }), ["Ulm 2024", "Karlsruhe 2024"]);
  assert.deepEqual(mit({ neigung: "geneigt" }), ["Ulm 2024", "Karlsruhe 2024"]); // Steigung und Kuppe
  assert.deepEqual(mit({ lkw_uev: "ja" }), ["Hamburg 2024", "Ulm 2024"]); // auch zeitweise
  assert.deepEqual(mit({ fahrbahn: "gerade", lkw_uev: "nein" }), ["Kassel 2024", "Nürnberg 2013"]);
});

test("Auswertung: einfaches Mittel, unvollständige Verteilungen zählen nicht mit", () => {
  const alle = ansicht(daten, zustand({ limits: new Set() }), { ohneLimitfilter: true });
  const je = Object.fromEntries(auswertung(alle, daten.limits).map((a) => [a.gruppe, a]));
  assert.deepEqual([je["130"].n, je["130"].mittel, je["130"].ohne], [1, 122, 1]); // Karlsruhe unvollständig
  assert.deepEqual([je.ohne.n, je.ohne.min, je.ohne.max], [1, 126, 126]);
  assert.equal(je.zeitweise.mittel, 118);
  const ueber = auswertung(ansicht(daten, zustand({ kennzahl: "ueber" })), daten.limits);
  assert.deepEqual(ueber.find((a) => a.gruppe === "zeitweise"), { gruppe: "zeitweise", n: 0, stellen: 0, ohne: 1, mittel: null, min: null, max: null });
});

test("Stufen: die Grenze gehört zur oberen Stufe", () => {
  const { stufen } = KENNZAHLEN.tempo;
  assert.deepEqual([99.9, 100, 129.9, 130, null].map((v) => stufe(v, stufen)), [0, 1, 3, 4, null]);
  assert.deepEqual(stufenTexte("tempo"), ["unter 100 km/h", "100 bis unter 110 km/h", "110 bis unter 120 km/h", "120 bis unter 130 km/h", "ab 130 km/h"]);
  assert.deepEqual(zaehleStufen(ansicht(daten, zustand({ kennzahl: "ueber" }))), { 0: 0, 1: 0, 2: 1, 3: 1, 4: 1, ohne: 2 });
});

test("Punkte: ein Zeichen je Stelle, rechts die erste Richtung, links die Gegenrichtung", () => {
  const z = zustand();
  const f = features(daten, ansicht(daten, z), z).features.map((x) => x.properties);
  assert.deepEqual(f.map((p) => p.z), ["b-3-3", "b-2-2", "b-0-l"]);
  assert.deepEqual(f.map((p) => p.alt), [0, 0, 1]); // 2013: kleineres Zeichen
  assert.deepEqual([f[0].w, f[0].name, f[0].limit], [5, "A 7 Nord", "Tempo 130 / ohne Limit"]);
  assert.ok(f[0].o > f[2].o); // jüngere Messungen liegen oben
  const u = zustand({ kennzahl: "ueber", limits: new Set(["ohne", "zeitweise"]) });
  // Hamburg gefiltert (leer), Ulm ohne Aussage (grau), Karlsruhe gefiltert; gedreht nach der Straße
  const g = features(daten, ansicht(daten, u), u, () => 42).features.map((x) => x.properties);
  assert.deepEqual(g.map((p) => [p.z, p.w]), [["o-l-3", 42], ["o-x-l", 42]]);
});

test("Vergleich: das letzte Jahr mit einem anderen Limit", () => {
  assert.equal(vergleichsJahr(daten.messungen[1]), 2014);
  assert.equal(vergleichsJahr(daten.messungen[0]), null);
});

test("Texte zu Limit und Bezug", () => {
  const [ohne, anlage, , zeitweise] = daten.messungen;
  assert.equal(limitText(ohne), "ohne Limit");
  assert.equal(limitText(anlage), "Tempo 130, Anlage kann niedriger schalten");
  assert.equal(limitText(zeitweise), "Tempo 120, 8–20 Uhr");
  assert.equal(limitText({ limit: 130, art: "naesse" }), "Tempo 130 nur bei Nässe");
  assert.equal(limitText(daten.messungen[5]), "Tempo 80, wegen Straßenschäden");
  assert.equal(bezugText(ohne), "über 130 km/h (Richtgeschwindigkeit)");
  assert.equal(bezugText(anlage), "über 130 km/h");
});

test("Zahlen in der Sprache", () => {
  assert.deepEqual([formatiere(124.55, "tempo"), formatiere(33.4, "ueber"), formatiere(null, "v85")], ["124,6 km/h", "33 %", "–"]);
  setzeSprache("en");
  assert.deepEqual([formatiere(124.55, "tempo"), formatiere(33.4, "ueber")], ["124.6 km/h", "33%"]);
});

test("ausgewertete Monate", () => {
  assert.equal(monate("JFMAMJJASOND"), "alle Monate");
  assert.equal(monate("JFMAMJJAS---"), "Januar bis September");
  assert.equal(monate("JFMAMJ---ON-"), "Januar bis Juni, Oktober bis November");
  assert.equal(monate("-------A---D"), "August, Dezember");
  assert.equal(monate("------------"), null);
  assert.equal(monate(undefined), null);
});
