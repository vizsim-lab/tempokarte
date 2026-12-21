import { test } from "node:test";
import assert from "node:assert/strict";
import { entpacke, standardZustand } from "../../js/data/modell.js";
import { entpacke as entpackeNetz, standardZustand as standardNetz } from "../../js/data/netz.js";
import { ansichtAus, dekodiere, dekodiereNetz, kodiere, kodiereNetz, lageAus } from "../../js/utils/permalinkFormat.js";
import { INDEX } from "./daten.js";
import { NETZ } from "./netzdaten.js";

const standard = standardZustand(entpacke(INDEX));
const netz = standardNetz(entpackeNetz(NETZ));
const karte = { zoom: 9.5, lat: 50.6, lon: 12.4 };

test("Standard: nur der Ausschnitt steht im Link", () => {
  assert.equal(kodiere(standard, standard, karte), "m=9.50/50.60000/12.40000");
  assert.deepEqual(dekodiere("", standard), { zustand: { ...standard }, auswahl: null });
  assert.equal(ansichtAus(""), "autobahn");
  assert.equal(lageAus(""), null);
});

test("alles hin und zurück", () => {
  const zustand = {
    kennzahl: "ueber", jahre: [2014, 2024], limits: new Set(["ohne", "130"]),
    strecke: { ballungsraum: "nein", fahrbahn: "kurvig", neigung: "geneigt", lkw_uev: "ja" },
  };
  const auswahl = { stelle: "test:1", ziel: "Frankfurt a. Main", jahr: 2014 };
  const link = kodiere(zustand, standard, karte, auswahl);
  assert.equal(link, "k=ueber&j=2014-2024&l=ohne,130&br=nein&fb=kurvig&ln=geneigt&ue=ja&m=9.50/50.60000/12.40000&s=test:1&r=Frankfurt+a.+Main&y=2014");
  assert.deepEqual(dekodiere(`#${link}`, standard), { zustand, auswahl });
  assert.deepEqual(lageAus(`#${link}`), karte);
});

test("kein Limit gewählt", () => {
  const link = kodiere({ ...standard, limits: new Set() }, standard);
  assert.equal(link, "l=-");
  assert.equal(dekodiere(link, standard).zustand.limits.size, 0);
});

test("Ungültiges wird ignoriert", () => {
  const { zustand, auswahl } = dekodiere("#k=toString&j=2030-2040&l=99&br=constructor&m=40/1/2&r=Ulm", standard);
  assert.deepEqual(zustand, { ...standard });
  assert.equal(auswahl, null); // eine Richtung ohne Stelle
  assert.equal(lageAus("#m=40/1/2"), null);
  assert.equal(ansichtAus("#a=mond"), "autobahn");
  assert.deepEqual(dekodiere("j=1990-2014", standard).zustand.jahre, [2013, 2014]); // auf die Daten begrenzt
});

test("Straßennetz: der Standard nennt nur die Ansicht, alles hin und zurück", () => {
  assert.equal(kodiereNetz(netz, netz), "a=stadt");
  assert.deepEqual(dekodiereNetz("a=stadt", netz), { zustand: { ...netz }, auswahl: null });
  const zustand = { kennzahl: "drueber", stunde: 0, limits: new Set(["50", "30"]), klasse: "h" };
  const link = kodiereNetz(zustand, netz, karte, "uber_berlin:abc2345");
  assert.equal(link, "a=stadt&k=drueber&h=0&l=50,30&kl=h&m=9.50/50.60000/12.40000&s=uber_berlin:abc2345");
  assert.equal(ansichtAus(`#${link}`), "stadt");
  assert.deepEqual(dekodiereNetz(`#${link}`, netz), { zustand, auswahl: "uber_berlin:abc2345" });
});

test("Straßennetz: Ungültiges wird ignoriert", () => {
  // „ueber“ gibt es nur bei den Zählstellen, 24 Uhr gar nicht
  assert.deepEqual(dekodiereNetz("a=stadt&k=ueber&h=24&l=17&kl=x", netz), { zustand: { ...netz }, auswahl: null });
  assert.equal(dekodiereNetz("a=stadt&h=-1", netz).zustand.stunde, 14);
});
