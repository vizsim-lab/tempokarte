// Permalink und Sprache: Der Zustand steht in der Adresse und kommt von dort zurück.
import { expect, test } from "@playwright/test";
import { oeffne, sperreNetz } from "./helpers.js";

test("Zustand landet im Link und kommt nach dem Neuladen wieder", async ({ page }) => {
  await oeffne(page);
  await page.locator('[data-kennzahl="v85"]').click();
  await page.locator('[data-limit="80"]').uncheck();
  await page.evaluate(() => { const a = window.__app; a.oeffne(a.daten.stellen.find((s) => s.name === "Hirschfeld").richtungen[1]); });
  await expect.poll(() => page.evaluate(() => location.hash)).toMatch(/^#k=v85&l=ohne,130,120,100,zeitweise&m=[\d./]+&s=bast_tempo:4113&r=Plauen$/);
  await page.reload();
  await page.waitForFunction(() => document.documentElement.dataset.bereit === "1");
  await expect(page.locator('[data-kennzahl="v85"]')).toHaveClass(/is-active/);
  await expect(page.locator('[data-limit="80"]')).not.toBeChecked();
  await expect(page.locator("#detail h2")).toHaveText("A 72 Hirschfeld");
});

test("Englisch: Legende, Detail und Titel, Namen bleiben deutsch", async ({ page }) => {
  await oeffne(page, "#s=bast_tempo:4113&r=Plauen");
  await page.locator('[data-sprache="en"]').click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page).toHaveTitle(/how fast people really drive/);
  await expect(page.locator("#limits thead")).toContainText("Average");
  await expect(page.locator("#detail")).toContainText("Distribution of speeds");
  await expect(page.locator("#detail")).toContainText("AS Reichenbach");
  await expect(page.locator("#detail .pop-hero")).toContainText("124.6");
  expect(await page.evaluate(() => location.search)).toBe("?lang=en");
});

test("Kartendaten fehlen: die Seite sagt es", async ({ page }) => {
  await sperreNetz(page);
  await page.route(/\/data\/index\.json$/, (r) => r.fulfill({ status: 404, body: "" }));
  await page.goto("/index.html");
  await expect(page.locator("#fehler")).toContainText("index.json: HTTP 404");
});
