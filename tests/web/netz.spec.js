// Ansicht „Straßen in …“: Wechsel, Uhrzeit, Auswertung je Limit, Seitenleiste, Link. Mit einem kleinen
// erfundenen Netz (tests/unit/netzdaten.js); das echte prüft tests/unit/vertrag.test.js.
import { expect, test } from "@playwright/test";
import { ersetzeNetz, oeffne } from "./helpers.js";

const abschnitt = (page) => page.locator("#abschnitt");
const stelleUhr = (page, stunde) => page.locator("#stunde").fill(String(stunde));
/** Gezeichnete Abschnitte einer Ebene, als Kennungen. */
const gezeichnet = (page, ebene = "netz") => page.evaluate((e) => {
  const { karte, netz } = window.__app;
  return [...new Set(karte.queryRenderedFeatures({ layers: [e] }).map((f) => netz().netz.ids[f.properties.i]))].sort();
}, ebene);
/** Zeile der Auswertung: [km, Mittel] */
async function zeile(page, gruppe) {
  const zellen = page.locator(`#netz-limits-zeilen tr:has([data-netz-limit="${gruppe}"]) td`);
  return [await zellen.nth(0).textContent(), await zellen.nth(1).textContent()];
}
/** Bildschirmpunkt der Ringstraße (Mitte), `dy` Pixel darunter. Nach Osten fährt man auf der Südseite. */
async function ringstrasse(page, dy) {
  await page.evaluate(async () => {
    const { karte } = window.__app;
    karte.jumpTo({ center: [13.4075, 52.5], zoom: 15.5 });
    await new Promise((ok) => { karte.once("idle", ok); karte.triggerRepaint(); });
  });
  const p = await page.evaluate(() => window.__app.karte.project([13.4075, 52.5]));
  return [p.x, p.y + dy];
}

test.beforeEach(({ page }) => ersetzeNetz(page));

test("Wechsel in die Stadt und zurück an den alten Ort", async ({ page }) => {
  const fehler = await oeffne(page, "#m=9.00/50.60000/12.40000");
  await expect(page.locator("#stunde")).toBeHidden();
  await page.getByRole("radio", { name: "Straßen in Teststadt" }).click();
  await expect(page.locator("#stunde")).toBeVisible();
  await expect(page.locator("#kennzahl-chips")).toBeHidden();
  await expect(page.locator("#fc-abschnitte")).toHaveText("6");
  await expect.poll(() => gezeichnet(page)).toHaveLength(6); // die Karte fliegt hin
  await expect(page.locator("#quellen-text")).toContainText("Data by Test AG");
  await expect(page.locator("#quellen-text")).toContainText("April bis Juni 2019");
  await page.getByRole("radio", { name: "Autobahnen" }).click();
  await expect(page.locator("#kennzahl-chips")).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__app.karte.getCenter().lat.toFixed(2))).toBe("50.60");
  expect(await gezeichnet(page)).toEqual([]);
  expect(fehler).toEqual([]);
});

test("Uhrzeit: andere Werte, nachts zählt die Straße zum Nachtlimit", async ({ page }) => {
  await oeffne(page, "#a=stadt");
  await expect(page.locator("#stunde-wert")).toHaveText("14–15 Uhr");
  expect(await zeile(page, "50")).toEqual(["1,4", "30,0"]);
  expect(await zeile(page, "30")).toEqual(["0,4", "18,0"]);
  await stelleUhr(page, 23);
  await expect(page.locator("#stunde-wert")).toHaveText("23–24 Uhr");
  await expect.poll(() => zeile(page, "30")).toEqual(["1,4", "36,0"]);
  await expect(page.locator('[data-netz-limit="50"]')).toHaveCount(0); // gibt es um diese Zeit nicht
  await expect.poll(() => gezeichnet(page)).toEqual(["haupt00", "haupt01"]);
  await expect.poll(() => gezeichnet(page, "netz-ohne")).toEqual(["autob00", "leer000", "neben00", "schule0"]);
});

test("V85 über dem Limit: blau darunter, orange darüber, grau ohne Vergleich", async ({ page }) => {
  await oeffne(page, "#a=stadt");
  await page.getByRole("radio", { name: "V85 über Limit" }).click();
  await expect(page.locator("#netz-stufen")).toContainText("nicht über dem Limit");
  await expect(page.locator("#netz-stufen")).toContainText("Limit unbekannt oder zeitweise");
  expect(await zeile(page, "50")).toEqual(["1,4", "−6,0"]); // 48 und 40 gegen 50
  expect(await zeile(page, "80")).toEqual(["1,4", "+21,0"]);
  expect(await zeile(page, "zeitweise")).toEqual(["0,7", "–"]);
  const farbe = await page.evaluate(() => window.__app.karte.getPaintProperty("netz", "line-color"));
  expect(farbe).toContain("#8fbcf5");
  expect(farbe.at(-1)).toBe("#c9ced6");
});

test("Filter nach Limit und Straßenklasse, zurücksetzen", async ({ page }) => {
  await oeffne(page, "#a=stadt");
  await page.locator('[data-netz-limit="50"]').uncheck();
  await expect(page.locator("#fc-abschnitte")).toHaveText("4");
  await expect(page.locator('#netz-limits-zeilen tr:has([data-netz-limit="50"])')).toHaveClass(/is-aus/);
  await expect.poll(() => gezeichnet(page)).toEqual(["autob00", "leer000", "neben00", "schule0"]);
  await page.getByRole("radio", { name: "Autobahn", exact: true }).click();
  await expect.poll(() => gezeichnet(page)).toEqual(["autob00"]);
  await page.locator("#netz-zurueck").click();
  await expect(page.locator("#fc-abschnitte")).toHaveText("6");
  await expect(page.locator("#netz-zurueck")).toBeHidden();
});

test("Klick auf eine Straßenseite öffnet diese Fahrtrichtung", async ({ page }) => {
  const fehler = await oeffne(page, "#a=stadt");
  await page.mouse.click(...await ringstrasse(page, 6));
  await expect(abschnitt(page).locator("h2")).toHaveText("Ringstraße");
  const gewaehlt = abschnitt(page).locator('[data-abschnitt][aria-checked="true"]');
  await expect(gewaehlt).toHaveText("→ nach Osten");
  await expect(abschnitt(page).locator(".pop-hero")).toContainText("32 km/h im Mittel, 14–15 Uhr");
  await expect(abschnitt(page).locator(".detail-held")).toContainText("Tempo 50, von 22 bis 6 Uhr Tempo 30");
  await abschnitt(page).getByRole("radio", { name: "nach Westen" }).click();
  await expect(abschnitt(page).locator(".pop-hero")).toContainText("28");
  await page.mouse.click(...await ringstrasse(page, 6));
  await expect(gewaehlt).toHaveText("→ nach Osten");
  await page.mouse.click(...await ringstrasse(page, -6)); // die andere Straßenseite
  await expect(gewaehlt).toHaveText("→ nach Westen");
  await page.mouse.click(700, 100); // ins Leere: schließt
  await expect(abschnitt(page)).toBeHidden();
  expect(fehler).toEqual([]);
});

test("Tagesverlauf: Klick wählt die Stunde für Karte und Legende, Tabelle nennt alle Werte", async ({ page }) => {
  await oeffne(page, "#a=stadt&s=test_netz:haupt00");
  const verlauf = abschnitt(page).locator("svg .vt-treffer");
  const box = await verlauf.boundingBox();
  const ueber = (h) => [box.x + ((h + 0.5) / 24) * box.width, box.y + box.height / 2];
  await page.mouse.move(...ueber(23));
  await expect(abschnitt(page).locator(".tg-tooltip")).toContainText("48 V85");
  await expect(abschnitt(page).locator(".tg-tooltip")).toContainText("30 Limit");
  await page.mouse.click(...ueber(23));
  await expect(page.locator("#stunde-wert")).toHaveText("23–24 Uhr");
  await expect(abschnitt(page).locator(".detail-held .schild")).toHaveText("30");
  await expect(abschnitt(page).locator(".detail-fakten dd").nth(1)).toHaveText("um 18 km/h");
  // Nachts gilt 30: acht Stunden mit einem V85 über dem Limit
  await expect(abschnitt(page).locator("svg .is-ueber")).toHaveCount(8);
  await abschnitt(page).locator("summary").click();
  await expect(abschnitt(page).locator("tbody tr").nth(5).locator("td")).toHaveText(["5–6 Uhr", "44", "52", "30"]);
  await stelleUhr(page, 14);
  await expect(abschnitt(page).locator("details")).toHaveAttribute("open", ""); // bleibt beim Neuzeichnen offen
});

test("Stunde ohne Messung: keine Zahl, das Limit steht da", async ({ page }) => {
  await oeffne(page, "#a=stadt&h=3&s=test_netz:neben00");
  await expect(abschnitt(page).locator(".pop-hero")).toHaveText("keine Messung");
  await expect(abschnitt(page).locator(".detail-held")).toContainText("Tempo 30, Einbahnstraße");
  await expect(abschnitt(page).locator(".detail-fakten dd")).toHaveText(["–", "–"]);
});

test("Kärtchen unter der Maus: beide Richtungen mit Limit der Stunde", async ({ page }) => {
  await oeffne(page, "#a=stadt");
  const [x, y] = await ringstrasse(page, 6);
  await page.mouse.move(x + 2, y);
  await page.mouse.move(x, y);
  const karte = page.locator(".maplibregl-popup");
  await expect(karte).toContainText("Ringstraße");
  await expect(karte.locator(".hk-zeile")).toHaveCount(2);
  await expect(karte.locator(".is-aktiv")).toContainText("nach Osten32 km/h");
  await stelleUhr(page, 23);
  await expect(karte).toHaveCount(0); // die Werte gelten nicht mehr
});

test("Zustand landet im Link und kommt nach dem Neuladen wieder, auch auf Englisch", async ({ page }) => {
  await oeffne(page, "#a=stadt&s=test_netz:haupt01");
  await page.getByRole("radio", { name: "V85", exact: true }).click();
  await stelleUhr(page, 5);
  await page.getByRole("radio", { name: "Hauptstraßen" }).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#a=stadt&k=v85&h=5&kl=h&m=[\d./]+&s=test_netz:haupt01$/);
  await page.locator('[data-sprache="en"]').click();
  await expect(abschnitt(page)).toContainText("limit 50, from 22:00 to 6:00 limit 30");
  await expect(page.locator("#stunde-wert")).toHaveText("5:00–6:00");
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.bereit === "1");
  await expect(page.locator("#netz-klasse .is-active")).toHaveText("main roads");
  await expect(abschnitt(page).locator('[aria-checked="true"]')).toHaveText("→ west");
});

test("Straßennetz fehlt: Meldung, die Autobahnen bleiben", async ({ page }) => {
  await page.route(/\/data\/strecke\//, (r) => r.fulfill({ status: 404, body: "" }));
  await oeffne(page, "#a=stadt");
  await expect(page.locator("#fehler")).toContainText("Das Straßennetz konnte nicht geladen werden");
  await expect(page.locator("#legend")).toHaveAttribute("data-aktiv", "autobahn");
  await expect(page.locator("#fc-stellen")).toHaveText("112");
});

test("Ohne Straßennetz im Manifest gibt es keine Wahl", async ({ page }) => {
  await page.unrouteAll();
  await ersetzeNetz(page, null);
  await oeffne(page, "#a=stadt");
  await expect(page.locator("#ansichten")).toBeHidden();
  await expect(page.locator("#fc-stellen")).toHaveText("112");
});

test.describe("Handy", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Der Streifen zeigt die Ansichten und in der Stadt die Uhrzeit", async ({ page }) => {
    await oeffne(page);
    await page.getByRole("radio", { name: "Straßen in Teststadt" }).tap();
    await expect(page.locator("#legend")).toHaveClass(/collapsed/);
    await expect(page.locator("#stunde")).toBeVisible();
    await expect(page.locator("#fc-abschnitte")).toBeHidden();
    await expect(page.locator("#netz-kennzahl")).toBeHidden();
    await page.locator(".legend-heading").tap();
    await expect(page.locator("#netz-kennzahl")).toBeVisible();
    expect(await page.locator("#legend").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });

  test("Finger daneben trifft trotzdem, das Sheet lässt den Abschnitt frei", async ({ page }) => {
    await oeffne(page, "#a=stadt");
    await page.touchscreen.tap(...await ringstrasse(page, 14));
    await expect(abschnitt(page).locator("h2")).toHaveText("Ringstraße");
    await expect.poll(() => page.evaluate(() => {
      const { karte, netz } = window.__app;
      const { netz: n, abschnitt: a } = netz();
      return karte.project(n.mitte[a.gewaehlt]).y < document.getElementById("abschnitt").getBoundingClientRect().top - 10;
    })).toBe(true);
    expect(await abschnitt(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});
