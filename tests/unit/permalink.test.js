import { test } from "node:test";
import assert from "node:assert/strict";
import { entpacke, standardZustand } from "../../js/data/modell.js";
import { dekodiere, kodiere } from "../../js/utils/permalinkFormat.js";
import { INDEX } from "./daten.js";

const standard = standardZustand(entpacke(INDEX));
const karte = { zoom: 9.5, lat: 50.6, lon: 12.4 };

test("Standard: nur der Ausschnitt steht im Link", () => {
  assert.equal(kodiere(standard, standard, karte), "m=9.50/50.60000/12.40000");
  assert.deepEqual(dekodiere("", standard), { zustand: { ...standard }, karte: null, auswahl: null });
});

test("alles hin und zurück", () => {
  const zustand = {
    kennzahl: "ueber", jahre: [2014, 2024], limits: new Set(["ohne", "130"]),
    strecke: { ballungsraum: "nein", fahrbahn: "kurvig", neigung: "geneigt", lkw_uev: "ja" },
  };
  const auswahl = { stelle: "test:1", ziel: "Frankfurt a. Main", jahr: 2014 };
  const link = kodiere(zustand, standard, karte, auswahl);
  assert.equal(link, "k=ueber&j=2014-2024&l=ohne,130&br=nein&fb=kurvig&ln=geneigt&ue=ja&m=9.50/50.60000/12.40000&s=test:1&r=Frankfurt+a.+Main&y=2014");
  assert.deepEqual(dekodiere(`#${link}`, standard), { zustand, karte, auswahl });
});

test("kein Limit gewählt", () => {
  const link = kodiere({ ...standard, limits: new Set() }, standard);
  assert.equal(link, "l=-");
  assert.equal(dekodiere(link, standard).zustand.limits.size, 0);
});

test("Ungültiges wird ignoriert", () => {
  const { zustand, karte: k, auswahl } = dekodiere("#k=toString&j=2030-2040&l=99&br=constructor&m=40/1/2&r=Ulm", standard);
  assert.deepEqual(zustand, { ...standard });
  assert.equal(k, null);
  assert.equal(auswahl, null); // eine Richtung ohne Stelle
  assert.deepEqual(dekodiere("j=1990-2014", standard).zustand.jahre, [2013, 2014]); // auf die Daten begrenzt
});
