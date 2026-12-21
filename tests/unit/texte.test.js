import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { TEXTE, datum, prozent, t, zahl } from "../../js/sprache/texte.js";

const platzhalter = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const lies = (pfad) => readFileSync(new URL(`../../${pfad}`, import.meta.url), "utf8");

test("beide Sprachen: gleiche Schlüssel, gleiche Platzhalter, kein leerer Text", () => {
  assert.deepEqual(Object.keys(TEXTE.en).sort(), Object.keys(TEXTE.de).sort());
  for (const [k, v] of Object.entries(TEXTE.de)) {
    assert.deepEqual(platzhalter(TEXTE.en[k]), platzhalter(v), k);
    if (k !== "quellen.deutsch") assert.ok(v && TEXTE.en[k], k); // nur Englisch weist darauf hin
  }
});

test("index.html: jeder Schlüssel ist da, und der deutsche Text steht schon im HTML", () => {
  const html = lies("index.html");
  const schluessel = [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1]);
  const attribute = [...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) => m[1].split(";").map((x) => x.split(":")[1]));
  for (const k of [...schluessel, ...attribute]) assert.ok(k in TEXTE.de, k);
  const roh = (s) => s.replaceAll("&amp;", "&");
  for (const [, k, text] of html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]*)</g)) assert.equal(roh(text), TEXTE.de[k], k);
});

test("jeder Schlüssel wird benutzt", () => {
  const code = ["main.js", "index.html", ...["ansicht", "data", "map", "sprache", "ui", "utils"].flatMap((o) =>
    readdirSync(new URL(`../../js/${o}/`, import.meta.url)).filter((f) => f !== "texte.js").map((f) => `js/${o}/${f}`))].map(lies).join("\n");
  // zusammengesetzte Schlüssel: t(`strecke.${k}.${w}`) und ähnliche
  const vorsilben = [...code.matchAll(/[t(,"]\(?`([a-z_.]+)\$\{/g)].map((m) => m[1]);
  const unbenutzt = Object.keys(TEXTE.de).filter((k) => !code.includes(k) && !vorsilben.some((v) => k.startsWith(v)));
  assert.deepEqual(unbenutzt, []);
});

test("Zahlen und Daten je Sprache", () => {
  assert.deepEqual([zahl(1234.5, 1, "de"), zahl(1234.5, 1, "en")], ["1.234,5", "1,234.5"]);
  assert.deepEqual([prozent(33.4, 0, "de"), prozent(33.4, 1, "en")], ["33 %", "33.4%"]);
  assert.deepEqual([datum("2026-12-21", "de"), datum("2026-12-01", "en")], ["21.12.2026", "1 Dec 2026"]);
  assert.equal(t("limit.tempo", { limit: 130 }, "de"), "Tempo 130");
  assert.equal(t("gibt.es.nicht"), "gibt.es.nicht");
});
