// Start, Kennzahlen, Filter und die Auswertung je Tempolimit.
import { expect, test } from "@playwright/test";
import { limitZeile, oeffne, punktVon } from "./helpers.js";

test("Start: alle Zählstellen im freien Teil der Karte, ohne Fehler", async ({ page }) => {
  const fehler = await oeffne(page);
  await expect(page.locator("#fc-stellen")).toHaveText("112");
  await expect(page.locator("#fc-richtungen")).toHaveText("218");
  const frei = await page.evaluate(() => {
    const { karte, daten, platz } = window.__app;
    const f = platz.frei();
    return daten.stellen.every((s) => {
      const p = karte.project([s.lon, s.lat]);
      return p.x > f.links && p.x < f.rechts && p.y > f.oben && p.y < f.unten;
    });
  });
  expect(frei).toBe(true);
  expect(fehler).toEqual([]);
});

test("Auswertung 2024 trifft die Werte aus Tabelle 7 der BASt-Studie", async ({ page }) => {
  await oeffne(page, "#j=2024-2024");
  expect(await limitZeile(page, "ohne")).toEqual(["78", "124,1"]);
  expect(await limitZeile(page, "120")).toEqual(["17", "112,0"]);
  expect(await limitZeile(page, "100")).toEqual(["16", "99,7"]);
  expect(await limitZeile(page, "80")).toEqual(["4", "85,0"]);
  expect(await limitZeile(page, "130")).toEqual(["6", "122,2"]);
  await expect(page.locator("#limits-hinweis")).toContainText("2 Richtungen"); // Geisingen
});

test("Auswertung folgt dem Kartenausschnitt", async ({ page }) => {
  await oeffne(page, "#j=2024-2024");
  await punktVon(page, "Hirschfeld", 11);
  await expect.poll(() => limitZeile(page, "120")).toEqual(["0", "–"]);
  const [n] = await limitZeile(page, "130");
  expect(Number(n)).toBeGreaterThan(0);
});

test("Limit abwählen: Stellen verschwinden, die Zeile bleibt stehen", async ({ page }) => {
  await oeffne(page, "#j=2024-2024");
  const vorher = await limitZeile(page, "ohne");
  await page.locator('[data-limit="ohne"]').uncheck();
  await expect(page.locator("#fc-richtungen")).toHaveText("45"); // 123 − 78
  expect(await limitZeile(page, "ohne")).toEqual(vorher);
  await expect(page.locator('#limits-zeilen tr:has([data-limit="ohne"])')).toHaveClass(/is-aus/);
  await page.locator("#filter-zurueck").click();
  await expect(page.locator("#fc-richtungen")).toHaveText("218");
  await expect(page.locator("#filter-zurueck")).toBeHidden();
});

test("Kennzahl wechseln: Farbreihe, Stufen und Auswertung ziehen mit", async ({ page }) => {
  await oeffne(page, "#j=2024-2024");
  await page.locator('[data-kennzahl="ueber"]').click();
  await expect(page.locator('[data-kennzahl="ueber"]')).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#stufen-legende")).toContainText("unter 20 %");
  expect((await limitZeile(page, "ohne"))[1]).toMatch(/^\d+ %$/);
  const zeichen = await page.evaluate(() => window.__app.karte.querySourceFeatures("stellen").map((f) => f.properties.z));
  expect(zeichen.length).toBeGreaterThan(0);
  expect(zeichen.every((z) => z.startsWith("o-"))).toBe(true);
});

test("Zeitraum: bis 2014 nur die alten Tabellen", async ({ page }) => {
  await oeffne(page);
  await page.locator("#jahr-bis").fill("2014");
  await expect(page.locator("#jahre-wert")).toHaveText("2010–2014");
  await expect(page.locator("#fc-stellen")).toHaveText("60");
});

test("Filter nach Strecke", async ({ page }) => {
  await oeffne(page, "#j=2024-2024");
  await page.locator('[data-toggle="strecke"]').click();
  await page.locator('[data-merkmal="fahrbahn"][data-wert="kurvig"]').click();
  await expect(page.locator("#fc-richtungen")).toHaveText("26");
  await expect(page.locator("#strecke-aktiv")).toHaveText("1");
  // drei der acht Richtungen mit Tempo 130 liegen in Kurven, zwei davon sind Geisingen
  expect((await limitZeile(page, "130"))[0]).toBe("1");
});

test("Kärtchen unter der Maus: beide Richtungen, die auf dieser Straßenseite hervorgehoben", async ({ page }) => {
  await oeffne(page);
  const p = await punktVon(page, "Hirschfeld", 9);
  await page.mouse.move(p.x + 5, p.y + 5);
  await page.mouse.move(p.x + 4, p.y + 4);
  const karte = page.locator(".maplibregl-popup");
  await expect(karte).toContainText("A 72 Hirschfeld");
  await expect(karte.locator(".hk-zeile")).toHaveCount(2);
  await expect(karte.locator(".is-aktiv")).toContainText("Zwickau"); // nach Nordosten: rechts ist Südosten
  await page.mouse.move(p.x - 4, p.y - 4);
  await expect(karte.locator(".is-aktiv")).toContainText("Plauen");
});
