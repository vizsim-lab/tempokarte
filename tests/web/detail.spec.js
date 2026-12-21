// Seitenleiste einer Zählstelle: Verteilung, Vergleich, Richtungswechsel, Herkunft.
import { expect, test } from "@playwright/test";
import { oeffne, punktVon } from "./helpers.js";

const detail = (page) => page.locator("#detail");

test("Klick auf eine Hälfte öffnet diese Richtung", async ({ page }) => {
  const fehler = await oeffne(page);
  const p = await punktVon(page, "Hirschfeld", 9, [-4, -4]);
  await page.mouse.click(p.x, p.y);
  await expect(detail(page)).toBeVisible();
  await expect(detail(page).locator("h2")).toHaveText("A 72 Hirschfeld");
  await expect(detail(page).locator('[data-richtung][aria-checked="true"]')).toContainText("Plauen");
  await expect(detail(page).locator(".pop-hero")).toContainText("124,6");
  await expect(detail(page).locator("svg.vt")).toBeVisible();
  await page.mouse.click(700, 820); // ins Leere: schließt
  await expect(detail(page)).toBeHidden();
  expect(fehler).toEqual([]);
});

test("Hirschfeld Richtung Plauen: Vergleich mit dem Jahr vor dem Limit ist an", async ({ page }) => {
  await oeffne(page, "#s=bast_tempo:4113&r=Plauen");
  await expect(detail(page).locator(".vt-legende")).toContainText("2014, ohne Limit");
  await expect(detail(page).locator("svg .vt-vergleich")).toHaveCount(1);
  await expect(detail(page).locator("svg .vt-limit-text")).toHaveText("Limit 130");
  await expect(detail(page).locator("#detail-strecke")).toContainText("über 150 km/h");
  await detail(page).locator('[data-vergleich="0"]').click();
  await expect(detail(page).locator("svg .vt-vergleich")).toHaveCount(0);
});

test("Jahr und Richtung wechseln", async ({ page }) => {
  await oeffne(page, "#s=bast_tempo:4113&r=Plauen");
  await detail(page).locator('tr[data-jahr="2014"]').click();
  await expect(detail(page).locator(".pop-hero")).toContainText("126,7");
  await expect(detail(page).locator("svg .vt-limit-text")).toHaveText("Richtgeschwindigkeit 130");
  await detail(page).locator('[data-richtung="0"]').click();
  await expect(detail(page).locator(".pop-hero")).toContainText("131,4"); // dasselbe Jahr, Gegenrichtung
  await detail(page).locator('tr[data-jahr="2013"]').focus();
  await page.keyboard.press("Enter");
  await expect(detail(page).locator("tr.is-aktiv")).toHaveAttribute("data-jahr", "2013");
});

test("Unvollständige Verteilung (Geisingen): Hinweis statt V85 und Anteil", async ({ page }) => {
  await oeffne(page, "#s=bast_tempo:8746");
  await expect(detail(page).locator(".detail-hinweis")).toContainText("nur von 80 bis 150 km/h");
  await expect(detail(page).locator(".detail-fakten dd")).toHaveText(["–", "–"]);
  await expect(detail(page).locator(".vt-saeule.is-ueber")).toHaveCount(0);
});

test("Limit nur zeitweise: kein Anteil über dem Limit, die Linie steht trotzdem da", async ({ page }) => {
  await oeffne(page, "#s=bast_tempo:3309"); // Holdorf, 120 von 8 bis 20 Uhr
  await expect(detail(page).locator(".detail-held")).toContainText("Tempo 120, 8–20 Uhr");
  await expect(detail(page).locator(".detail-fakten dd").nth(1)).toHaveText("–");
  await expect(detail(page).locator("svg .vt-limit-text")).toHaveText("Tempo 120, 8–20 Uhr");
});

test("Tooltip der Verteilung nennt Klasse und Anteil beider Jahre", async ({ page }) => {
  await oeffne(page, "#s=bast_tempo:4113&r=Plauen");
  const box = await detail(page).locator("svg .vt-treffer").boundingBox();
  await page.mouse.move(box.x + (box.width * 7.5) / 14, box.y + box.height / 2); // achte Säule: 120–130
  const tip = detail(page).locator(".tg-tooltip");
  await expect(tip).toContainText("120 bis 130 km/h");
  await expect(tip).toContainText("32,4 % 2024");
  await expect(tip).toContainText("20,4 % 2014");
});

test("Herkunft: ohne Lizenz gekennzeichnet, Links zum Original und zur Zählkarte", async ({ page }) => {
  await oeffne(page, "#s=bast_tempo:4113&r=Plauen");
  await expect(detail(page).locator(".ohne-lizenz")).toHaveText("ohne Lizenz");
  const links = detail(page).locator(".detail-links a");
  await expect(links.nth(0)).toHaveAttribute("href", /fragdenstaat\.de\/anfrage\/geschwindigkeitsmessungen/);
  await expect(links.nth(1)).toHaveAttribute("href", /zaehlkarte\/#f=d&m=13\/50\.\d+\/12\.\d+&s=bast_kfz:4113-[12]$/);
  await detail(page).locator('tr[data-jahr="2014"]').click();
  await expect(links.nth(0)).toHaveAttribute("href", /orte-und-ergebnisse/); // andere Anfrage
});
