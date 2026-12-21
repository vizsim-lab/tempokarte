// lizenz.js — die Lizenz einer Quelle in Legende und Detailansicht.
//
// Quellen ohne Lizenz (CLAUDE.md, „Quellen ohne Lizenz“; `ohne_lizenz` in manifest.json): „ohne
// Lizenz“ mit Hinweis (ⓘ), wie die Werte herausgegeben wurden, und der Link zum Formular „Daten
// entfernen lassen“.
import { datum, sprache, t } from "../sprache/texte.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/** Issue-Formular für Rechteinhaber (.github/ISSUE_TEMPLATE/daten-entfernen.yml). */
export const ENTFERNEN = "https://github.com/vizsim-lab/tempokarte/issues/new?template=daten-entfernen.yml";

/** Die Lizenz als HTML: ihr Name (verlinkt) oder „ohne Lizenz“ mit Hinweis. */
export function lizenzHtml(q) {
  if (q.ohne_lizenz) {
    return `<span class="ohne-lizenz" lang="${sprache()}">${esc(t("lizenz.ohne"))}</span> <span class="info-icon" data-tip="${esc(t("lizenz.ohne_tip"))}">i</span>`;
  }
  return `<a href="${esc(q.lizenz_url)}" target="_blank" rel="noopener">${esc(q.lizenz)}</a>`;
}

/** Nur bei einer Quelle ohne Lizenz: Weg der Herausgabe, Tag der Prüfung, „Entfernen lassen“. */
export function ohneLizenzHtml(q) {
  const o = q.ohne_lizenz;
  if (!o) return "";
  return `<div class="pop-meta ohne-lizenz-text"><span lang="de">${esc(o.herausgegeben)}</span>`
    + ` <span lang="${sprache()}">(${esc(t("lizenz.geprueft", { datum: datum(o.geprueft) }))}) · `
    + `<a href="${ENTFERNEN}" target="_blank" rel="noopener" title="${esc(t("lizenz.entfernen_titel"))}">${esc(t("lizenz.entfernen"))}</a></span></div>`;
}
