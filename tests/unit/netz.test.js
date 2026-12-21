// Straßennetz: Datei lesen, Limit und Wert je Stunde, Stufen für die Karte, Auswertung je Limit.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import {
  auswertung, entpacke, features, formatiere, gruppeUm, himmelsrichtung, limitUm, linieAus, rahmen, regelText,
  standardZustand, stufenTexte, stundeText, umfang, vermesse, wert, zeitraumText,
} from "../../js/data/netz.js";
import { setzeSprache } from "../../js/sprache/texte.js";
import { ABSCHNITTE, NETZ, packe } from "./netzdaten.js";

const netz = entpacke(NETZ);
const nr = (id) => netz.ids.indexOf(id);
const zustand = (aenderung = {}) => ({ ...standardZustand(netz), ...aenderung });
const rund = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === "number" ? Math.round(v) : v]));
afterEach(() => setzeSprache("de"));

test("Encoded Polyline: das Beispiel aus der Beschreibung des Formats", () => {
  assert.deepEqual(linieAus("_p~iF~ps|U_ulLnnqC_mqNvxq`@"), [[-120.2, 38.5], [-120.95, 40.7], [-126.453, 43.252]]);
});

test("entpacke: Verlauf, Namen, Klasse und Werte kommen heil an", () => {
  assert.equal(netz.n, 6);
  assert.deepEqual(netz.linien, ABSCHNITTE.map((a) => a.linie));
  assert.deepEqual(netz.name, ["Ringstraße", "Ringstraße", "Beispielweg", null, "Schulstraße", null]);
  assert.deepEqual(netz.einbahn, [false, false, true, true, false, false]);
  assert.equal(netz.klasse.join(""), "hhnann");
  // 92 km/h ist der erste Wert hinter der Lücke der Zeichen, 123 der höchste der Quelle
  assert.deepEqual([wert(netz, nr("autob00"), 3, "tempo"), wert(netz, nr("autob00"), 3, "v85")], [92, 123]);
  assert.equal(wert(netz, nr("autob00"), 4, "tempo"), undefined); // nicht gemessen
  assert.throws(() => entpacke({ ...NETZ, version: 1 }), /Version 1/);
});

test("Länge, Mitte und Himmelsrichtung", () => {
  const { laenge, mitte } = vermesse([[13.4, 52.5], [13.4, 52.501], [13.4, 52.504]]);
  assert.equal(Math.round(laenge), 445);
  assert.deepEqual(mitte.map((x) => Number(x.toFixed(4))), [13.4, 52.502]);
  const nach = (dx, dy) => himmelsrichtung([[13, 52], [13 + dx, 52 + dy]]);
  assert.deepEqual([nach(0, 1), nach(1, 0.6), nach(1, 0), nach(0, -1), nach(-1, 0), nach(-0.1, 1)], [0, 1, 2, 4, 6, 0]);
  assert.deepEqual(netz.himmel, [2, 6, 0, 2, 2, 0]);
});

test("Gegenrichtung: dieselbe Straße, umgekehrt", () => {
  assert.deepEqual([...netz.gegen], [1, 0, -1, -1, -1, -1]);
  // Gleiche Enden, aber ein anderer Weg dorthin: keine Gegenrichtung
  const umweg = ABSCHNITTE.with(1, { ...ABSCHNITTE[1], linie: [[13.41, 52.5], [13.405, 52.51], [13.4, 52.5]] });
  assert.equal(entpacke(packe(umweg)).gegen[0], -1);
});

test("das Limit hängt an der Stunde", () => {
  const nachts = { limit: 50, stunden: [30, 22, 6] };
  assert.deepEqual([21, 22, 23, 0, 5, 6].map((h) => gruppeUm(nachts, h)), ["50", "30", "30", "30", "30", "50"]);
  const tags = { limit: null, stunden: [120, 6, 20] };
  assert.deepEqual([5, 6, 19, 20].map((h) => gruppeUm(tags, h)), ["ohne", "120", "120", "ohne"]);
  assert.equal(gruppeUm({}, 3), "unbekannt");
  assert.deepEqual([3, 12].map((h) => gruppeUm({ stunden: [30, 22, 6] }, h)), ["30", "unbekannt"]);
  assert.equal(gruppeUm({ limit: 50, zeitweise: "30 @ wet" }, 3), "zeitweise");
  assert.deepEqual(netz.gruppen, ["80", "50", "30", "zeitweise", "unbekannt"]);
  assert.deepEqual([limitUm(netz, 0, 14), limitUm(netz, 0, 23), limitUm(netz, nr("schule0"), 14)], [50, 30, null]);
});

test("V85 über dem Limit: gegen das Limit derselben Stunde, ohne eindeutiges Limit kein Wert", () => {
  const um = (id, h) => wert(netz, nr(id), h, "drueber");
  assert.deepEqual([um("haupt00", 14), um("haupt00", 23), um("neben00", 14)], [-2, 18, 1]);
  assert.deepEqual([um("schule0", 14), um("leer000", 14), um("neben00", 3)], [null, null, undefined]);
});

test("Linien für die Karte: Stufe und Gruppe jeder Stunde als Zeichen", () => {
  const [haupt, , neben, , schule] = features(netz).features.map((f) => f.properties);
  assert.equal(haupt.t, `${"3".repeat(6)}${"2".repeat(18)}`); // 44 und 32 km/h
  assert.equal(haupt.g[14], String(netz.gruppen.indexOf("50")));
  assert.equal(haupt.g[23], String(netz.gruppen.indexOf("30")));
  assert.equal(haupt.d[14] + haupt.d[23], "03"); // tags darunter, nachts 18 km/h darüber
  assert.equal(neben.t, `${"-".repeat(14)}0${"-".repeat(9)}`);
  assert.deepEqual([neben.k, neben.e, haupt.e], ["n", 1, 0]);
  assert.equal(schule.d[14], "x"); // gemessen, aber ohne Vergleich
});

test("Auswertung je Limit: nach der Länge gewichtet, mittlere 80 %", () => {
  const je = (z, sichtbar) => Object.fromEntries(auswertung(netz, z, sichtbar).limits.map((a) => [a.gruppe, rund(a)]));
  const tags = je(zustand());
  assert.deepEqual(tags["50"], { gruppe: "50", n: 2, laenge: 1354, ohne: 0, mittel: 30, min: 28, max: 32 });
  assert.equal(je(zustand({ stunde: 23 }))["30"].mittel, 36); // nachts gehört die Ringstraße zu Tempo 30
  assert.deepEqual([tags["80"].mittel, tags["30"].mittel, tags.unbekannt.mittel], [78, 18, 24]);
  const drueber = je(zustand({ kennzahl: "drueber" }));
  assert.deepEqual([drueber.zeitweise.n, drueber.zeitweise.ohne, drueber.zeitweise.mittel], [0, 677, null]);
  assert.equal(je(zustand(), (i) => i === 1)["50"].mittel, 28); // nur der sichtbare Abschnitt
  assert.equal(je(zustand({ klasse: "a" }))["50"].n, 0);
  assert.equal(je(zustand({ limits: new Set(["30"]) }))["50"].n, 2); // abgewählt, die Zeile bleibt
});

test("Stufen und Umfang folgen allen Filtern", () => {
  const nur30 = zustand({ limits: new Set(["30"]) });
  assert.deepEqual(rund(auswertung(netz, nur30).stufen), { 0: 445, 1: 0, 2: 0, 3: 0, 4: 0, ohne: 0 });
  assert.deepEqual(rund(umfang(netz, nur30)), { abschnitte: 1, laenge: 445 });
  assert.equal(umfang(netz, zustand()).abschnitte, 6);
  assert.equal(umfang(netz, zustand({ stunde: 3 })).abschnitte, 2);
  assert.equal(umfang(netz, zustand({ klasse: "n" })).abschnitte, 3);
  assert.equal(Math.round(auswertung(netz, zustand({ kennzahl: "drueber" })).stufen.ohne), 1789); // Schule und unbekannt
});

test("Rahmen: die mittleren 80 % der Abschnitte", () => {
  const [[w, s], [o, n]] = rahmen(netz);
  assert.ok(w >= 13.38 && w < o && o <= 13.42 && s >= 52.49 && s < n && n <= 52.505);
});

test("Texte", () => {
  assert.deepEqual([stundeText(14), stundeText(23), zeitraumText("2019-Q2")], ["14–15 Uhr", "23–24 Uhr", "April bis Juni 2019"]);
  assert.deepEqual([formatiere(6, "drueber"), formatiere(-2.5, "drueber", 1), formatiere(0, "drueber"), formatiere(31, "tempo"), formatiere(undefined, "v85")],
    ["+6 km/h", "−2,5 km/h", "0 km/h", "31 km/h", "–"]);
  assert.equal(formatiere(-0.04, "drueber", 1), "0,0 km/h"); // kein „−0,0“
  assert.equal(regelText({ limit: 50, stunden: [30, 22, 6] }), "Tempo 50, von 22 bis 6 Uhr Tempo 30");
  assert.deepEqual([regelText({}), regelText({ limit: null }), regelText({ stunden: [30, 22, 6] })],
    ["Limit unbekannt", "ohne Limit", "Limit unbekannt, von 22 bis 6 Uhr Tempo 30"]);
  assert.deepEqual(stufenTexte("tempo").slice(0, 2), ["unter 20 km/h", "20 bis unter 30 km/h"]);
  assert.deepEqual(stufenTexte("drueber"), ["nicht über dem Limit", "1 bis 4 km/h darüber", "5 bis 9 km/h darüber", "10 bis 19 km/h darüber", "ab 20 km/h darüber"]);
  setzeSprache("en");
  assert.deepEqual([stundeText(14), zeitraumText("2019-Q2")], ["14:00–15:00", "April to June 2019"]);
});
