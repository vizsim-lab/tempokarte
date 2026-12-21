// Die echten Kartendaten in public/data/: Aufbau wie in pipeline/src/tempokarte/site.py beschrieben,
// und die Auswertung der Karte trifft die veröffentlichten Werte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { ansicht, auswertung, entpacke, standardZustand } from "../../js/data/modell.js";
import { KLASSEN, STUNDEN, entpacke as entpackeNetz, zeitraumText } from "../../js/data/netz.js";

const lies = (pfad) => JSON.parse(readFileSync(new URL(`../../public/data/${pfad}`, import.meta.url)));
const manifest = lies("manifest.json");
const index = lies(manifest.dateien.index);
const daten = entpacke(index);
const messstellen = manifest.quellen.filter((q) => q.familie !== "strecke");
const netze = manifest.quellen.filter((q) => q.familie === "strecke");

const mittelJeLimit = (jahr) => {
  const zustand = { ...standardZustand(daten), jahre: [jahr, jahr] };
  return Object.fromEntries(auswertung(ansicht(daten, zustand), daten.limits).map((a) => [a.gruppe, [a.mittel?.toFixed(1), a.n]]));
};

test("Kontrolle: 2024 je Limit wie in Tabelle 7 der BASt-Studie zum Tempolimit (März 2025)", () => {
  const je = mittelJeLimit(2024);
  assert.deepEqual(je["80"], ["85.0", 4]);
  assert.deepEqual(je["100"], ["99.7", 16]);
  assert.deepEqual(je["120"], ["112.0", 17]);
  assert.deepEqual(je.ohne, ["124.1", 78]);
  // Tempo 130 steht dort nur als Szenario; gemessen sind acht Richtungen, zwei davon (Geisingen)
  // mit unvollständiger Verteilung
  assert.deepEqual(je["130"], ["122.2", 6]);
});

test("Kontrolle: 2010 je Limit wie in Tabelle 2 des BASt-Berichts (September 2016)", () => {
  const je = mittelJeLimit(2010);
  assert.deepEqual(je["80"], ["87.4", 4]);
  assert.deepEqual(je["100"], ["103.3", 7]);
  assert.deepEqual(je["130"], ["118.3", 3]);
  // Hier grenzt die Karte anders ab (docs/KARTE.md): Der Bericht nennt 115,6 und 124,7
  assert.deepEqual(je["120"], ["115.2", 12]);
  assert.deepEqual(je.ohne, ["124.2", 45]);
});

test("Manifest: Quellen mit Lizenz oder Herausgabe, Umfang wie in index.json", () => {
  assert.match(manifest.erzeugt, /^\d{4}-\d{2}-\d{2}$/);
  for (const q of manifest.quellen) {
    assert.ok(Boolean(q.lizenz) !== Boolean(q.ohne_lizenz), q.code);
    assert.match(q.portal, /^https:\/\//);
  }
  assert.deepEqual(messstellen.map((q) => q.code), index.quellen);
  for (const q of messstellen) {
    const stellen = daten.stellen.filter((s) => s.quelle === q.code);
    assert.equal(stellen.length, q.stellen);
    assert.equal(stellen.flatMap((s) => s.richtungen.flatMap((r) => r.messungen)).length, q.messungen);
  }
});

test("Stellen liegen in Deutschland, haben ein oder zwei gemessene Richtungen", () => {
  assert.equal(new Set(daten.stellen.map((s) => s.id)).size, daten.stellen.length);
  for (const s of daten.stellen) {
    assert.ok(s.lon > 5.8 && s.lon < 15.1 && s.lat > 47.2 && s.lat < 55.1, s.id);
    assert.ok([1, 2].includes(s.richtungen.length), s.id);
    for (const r of s.richtungen) assert.ok(r.messungen.length && r.ziel && r.winkel >= 0 && r.winkel < 360, `${s.id} ${r.ziel}`);
  }
});

test("Messungen: Werte in plausiblen Grenzen, Bezug passt zum Limit", () => {
  for (const m of daten.messungen) {
    const wo = `${m.richtung.stelle.id} ${m.jahr}`;
    assert.ok(m.tempo > 40 && m.tempo < 180, wo);
    assert.ok(["fest", "anlage", "zeitweise", "naesse"].includes(m.art), wo);
    assert.equal(m.bezug, ["zeitweise", "naesse"].includes(m.art) ? null : m.limit ?? 130, wo);
    assert.equal(m.ueber == null, m.bezug == null || m.unvollstaendig === 1, wo);
    assert.equal(m.v85 == null, m.unvollstaendig === 1, wo);
    if (m.v85 != null) assert.ok(m.v85 > m.tempo, wo);
  }
});

test("Details: zu jeder Messung die Klassen, in der Datei ihrer Stelle", () => {
  const dateien = new Map(daten.stellen.map((s) => [s.chunk, null]));
  for (const n of dateien.keys()) dateien.set(n, lies(manifest.dateien.details.replace("{n}", n)).messungen);
  for (const m of daten.messungen) {
    const d = dateien.get(m.richtung.stelle.chunk)[m.index];
    assert.equal(d.klassen.length, manifest.klassen.length);
    assert.ok(d.limit_text && d.fahrzeuge_tag > 0);
    assert.equal(Boolean(m.unvollstaendig), (d.hinweise ?? []).some((h) => h.includes("Fahrzeuge fehlen")));
  }
  const ordner = new URL("../../public/data/details/", import.meta.url);
  assert.ok(existsSync(ordner) && readdirSync(ordner).length === dateien.size); // keine alten Reste
});

test("Straßennetze: Umfang wie im Manifest, Verlauf und Werte plausibel", () => {
  for (const q of netze) {
    const netz = entpackeNetz(lies(q.datei));
    assert.equal(netz.n, q.abschnitte);
    assert.ok(Math.abs(netz.laenge.reduce((a, b) => a + b, 0) / 1000 - q.kilometer) < 2);
    assert.equal(new Set(netz.ids).size, netz.n); // stecken in geteilten Links
    assert.match(q.osm_stand, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(zeitraumText(q.zeitraum), /^\p{L}+ bis \p{L}+ \d{4}$/u);
    for (const [i, [lon, lat]] of netz.mitte.entries()) {
      assert.ok(lon > 5.8 && lon < 15.1 && lat > 47.2 && lat < 55.1, netz.ids[i]);
      assert.ok(netz.linien[i].length > 1 && KLASSEN.includes(netz.klasse[i]), netz.ids[i]);
      assert.ok(netz.mittel.subarray(i * STUNDEN, (i + 1) * STUNDEN).some((v) => v > 0), netz.ids[i]);
    }
    let v85Kleiner = 0; // bei wenigen, schiefen Fahrten möglich
    netz.mittel.forEach((m, k) => {
      assert.equal(m > 0, netz.v85[k] > 0); // beide oder keins
      assert.ok(m < 200 && netz.v85[k] < 200);
      v85Kleiner += netz.v85[k] < m;
    });
    assert.ok(v85Kleiner < 0.001 * netz.mittel.length);
    const ohneLimit = netz.regel.filter((r) => r.gruppen.includes("unbekannt")).length;
    assert.ok(ohneLimit < 0.5 * netz.n, "die meisten Abschnitte haben ein Limit");
  }
  const ordner = new URL("../../public/data/strecke/", import.meta.url);
  assert.deepEqual(existsSync(ordner) ? readdirSync(ordner).sort() : [], netze.map((q) => q.datei.split("/")[1]).sort());
});
