// Die Zeichen richten sich an der Autobahn der Hintergrundkarte aus (js/map/achsen.js).
import { expect, test } from "@playwright/test";
import { oeffne, punktVon } from "./helpers.js";

const winkel = (page) => page.evaluate(() => {
  const { ausrichtung, daten } = window.__app;
  return ausrichtung.winkelVon(daten.stellen.find((s) => s.name === "Hirschfeld"));
});
// Eine Straße genau durch Hirschfeld (12,43 / 50,63), nach Osten leicht ansteigend: rund 80°
const STRASSE = [[12.2, 50.6045], [12.6612, 50.6555]];

test("ohne Hintergrundkarte gilt die Peilung zum Fernziel", async ({ page }) => {
  await oeffne(page);
  await punktVon(page, "Hirschfeld", 11);
  const [ist, daten] = [await winkel(page), await page.evaluate(() => window.__app.daten.stellen.find((s) => s.name === "Hirschfeld").richtungen[0].winkel)];
  expect(ist).toBe(daten);
});

test("mit Hintergrundkarte gilt der Verlauf der nächsten Autobahn", async ({ page }) => {
  await oeffne(page, "", { autobahn: STRASSE });
  await punktVon(page, "Hirschfeld", 11);
  await expect.poll(() => winkel(page)).toBeGreaterThan(76);
  expect(await winkel(page)).toBeLessThan(84);
});
