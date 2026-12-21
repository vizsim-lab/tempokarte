// Handy und schmale Fenster: Legende als Sheet, nie zwei Panels übereinander, die Auswahl bleibt frei.
import { expect, test } from "@playwright/test";
import { oeffne } from "./helpers.js";

test.describe("Handy", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("Legende startet als Streifen und klappt auf", async ({ page }) => {
    const fehler = await oeffne(page);
    const legende = page.locator("#legend");
    await expect(legende).toHaveClass(/collapsed/);
    await expect(page.locator("#fc-stellen")).toBeVisible();
    await expect(page.locator("#kennzahl-chips")).toBeHidden();
    await page.locator(".legend-heading").tap();
    await expect(legende).not.toHaveClass(/collapsed/);
    await expect(page.locator("#limits")).toBeVisible();
    // nichts ragt seitlich über das Fenster hinaus
    expect(await legende.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(fehler).toEqual([]);
  });

  test("Stelle antippen: Sheet statt Legende, die Stelle liegt darüber frei", async ({ page }) => {
    await oeffne(page, "#m=10.00/50.63000/12.43000&s=bast_tempo:4113");
    await expect(page.locator("#detail svg.vt")).toBeVisible();
    await expect(page.locator("#legend")).toHaveClass(/collapsed/);
    await expect.poll(() => page.evaluate(() => {
      const { karte, detail } = window.__app;
      const y = karte.project([detail.stelle.lon, detail.stelle.lat]).y;
      return y > 0 && y < document.getElementById("detail").getBoundingClientRect().top - 10;
    })).toBe(true);
    expect(await page.locator("#detail").evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  });
});

test("Schmaler Laptop: Legende klappt für die Seitenleiste zu und danach wieder auf", async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 768 });
  await oeffne(page);
  const legende = page.locator("#legend");
  await expect(legende).not.toHaveClass(/collapsed/);
  await page.evaluate(() => { const a = window.__app; a.oeffne(a.daten.stellen[0].richtungen[0]); });
  await expect(legende).toHaveClass(/collapsed/);
  await page.locator("#detail [data-schliessen]").click();
  await expect(legende).not.toHaveClass(/collapsed/);
});
