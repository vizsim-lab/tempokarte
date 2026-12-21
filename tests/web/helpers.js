// Gemeinsame Schritte der Browser-Tests. Getestet wird der Build mit den echten Kartendaten; das Netz
// außer dem Testserver ist gesperrt – die Karte muss auch ohne Hintergrundkarte und Suche laufen.
import { NETZ } from "../unit/netzdaten.js";
import { kachel } from "./kachel.js";

/** Netz außer dem Testserver sperren. `autobahn`: [[lon, lat], …] – dann antwortet eine
 *  Ersatz-Hintergrundkarte mit dieser einen Linie. */
export async function sperreNetz(page, { autobahn = null } = {}) {
  await page.route(/^https?:\/\/(?!127\.0\.0\.1[:/])/, (route) => {
    const url = new URL(route.request().url());
    const kopf = { "access-control-allow-origin": "*" };
    if (autobahn && url.pathname === "/planet") {
      return route.fulfill({ headers: kopf, contentType: "application/json", body: JSON.stringify({
        tilejson: "3.0.0", tiles: ["https://tiles.openfreemap.org/test/{z}/{x}/{y}.pbf"], minzoom: 0, maxzoom: 14 }) });
    }
    const zxy = /^\/test\/(\d+)\/(\d+)\/(\d+)\.pbf$/.exec(url.pathname);
    if (autobahn && zxy) {
      return route.fulfill({ headers: kopf, contentType: "application/x-protobuf", body: kachel(...zxy.slice(1).map(Number), autobahn) });
    }
    return route.abort();
  });
}

const NETZQUELLE = {
  code: "test_netz", familie: "strecke", name: "Teststadt, Fahrten", traeger: "Test", titel: "Testfahrten", herausgeber: "Test AG",
  art: "Tempo je Abschnitt", fahrzeuge: "Pkw", weg: "erfunden", portal: "https://example.org/netz", lizenz: "CC0", lizenz_url: "https://example.org/cc0",
  nennung: "Data by Test AG", hinweise: ["Nur zum Testen"], datei: "strecke/test_netz.json", ort: "Teststadt", zeitraum: "2019-Q2",
  osm_stand: "2020-01-01", abschnitte: 6, kilometer: 5,
};
/** Statt der echten Straßennetze eins mit sechs Abschnitten (tests/unit/netzdaten.js); `null`: gar keins. */
export async function ersetzeNetz(page, netz = NETZ) {
  await page.route(/\/data\/manifest\.json$/, async (route) => {
    const antwort = await route.fetch();
    const manifest = await antwort.json();
    manifest.quellen = [...manifest.quellen.filter((q) => q.familie !== "strecke"), ...(netz ? [NETZQUELLE] : [])];
    await route.fulfill({ response: antwort, json: manifest });
  });
  await page.route(/\/data\/strecke\//, (route) => route.fulfill({ json: netz }));
}

/** Seite öffnen und warten, bis die Karte bereit ist. `hash`: #-Teil, auch mit ?lang= davor. */
export async function oeffne(page, hash = "", optionen = {}) {
  const fehler = [];
  page.on("pageerror", (e) => fehler.push(e.message));
  await sperreNetz(page, optionen);
  await page.goto(`/index.html${hash}`);
  await page.waitForFunction(() => document.documentElement.dataset.bereit === "1");
  return fehler;
}

/** Bildschirmpunkt einer Stelle (nach Name), auf Wunsch versetzt um (dx, dy) Pixel. */
export async function punktVon(page, name, zoom, [dx, dy] = [0, 0]) {
  return page.evaluate(async ({ name, zoom, dx, dy }) => {
    const { karte, daten } = window.__app;
    const s = daten.stellen.find((x) => x.name === name);
    karte.jumpTo({ center: [s.lon, s.lat], zoom });
    await new Promise((ok) => { karte.once("idle", ok); karte.triggerRepaint(); });
    const p = karte.project([s.lon, s.lat]);
    return { x: p.x + dx, y: p.y + dy };
  }, { name, zoom, dx, dy });
}

/** Zeile der Auswertung je Limit: [Richtungen, Mittel] als Text. */
export async function limitZeile(page, gruppe) {
  const zellen = page.locator(`#limits-zeilen tr:has([data-limit="${gruppe}"]) td`);
  return [await zellen.nth(0).textContent(), await zellen.nth(1).textContent()];
}
