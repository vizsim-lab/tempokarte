// abschnitt.js — Seitenleiste eines Straßenabschnitts: eine Fahrtrichtung mit den Werten der gewählten
// Stunde, der Tagesverlauf mit dem Limit, alle Stunden als Tabelle, Herkunft und Lizenz.
//
// Die Stunde gehört der Ansicht (js/ansicht/netz.js): Ein Klick in den Tagesverlauf meldet sie nur.
import { STUNDEN, formatiere, limitUm, regelText, stundeText, wert, zeitraumText } from "../data/netz.js";
import { gruppenName } from "../data/modell.js";
import { datum, t, zahl } from "../sprache/texte.js";
import { esc } from "../utils/html.js";
import { TG, tagesgang } from "./diagramme.js";
import { lizenzHtml, ohneLizenzHtml } from "./lizenz.js";
import { schild } from "./schild.js";

const ALLE = Array.from({ length: STUNDEN }, (_, h) => h);

export function erstelleAbschnitt({ netz, quelle, gibStunde, beiStunde, beiWechsel, beiSchliessen }) {
  const el = document.getElementById("abschnitt");
  let i = null; // gewählter Abschnitt
  let tabelleOffen = false;

  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-schliessen]")) { schliesse(); return; }
    const richtung = e.target.closest("[data-abschnitt]");
    if (richtung && Number(richtung.dataset.abschnitt) !== i) beiWechsel(Number(richtung.dataset.abschnitt));
  });

  function zeige(neu) {
    const anderer = neu !== i && neu !== netz.gegen[i];
    i = neu;
    el.hidden = false;
    zeichne();
    if (anderer) el.scrollTop = 0;
  }

  function schliesse() {
    if (el.hidden) return;
    el.hidden = true;
    i = null;
    beiSchliessen?.();
  }

  const fakt = (name, text, tip = "") => `<div><dt>${esc(name)}${tip ? ` <span class="info-icon" data-tip="${esc(tip)}">i</span>` : ""}</dt><dd>${esc(text)}</dd></div>`;

  function zeichne() {
    const stunde = gibStunde();
    const werte = (k) => ALLE.map((h) => wert(netz, i, h, k) ?? null);
    const [tempo, v85, drueber] = ["tempo", "v85", "drueber"].map((k) => wert(netz, i, stunde, k));
    const richtungen = [i, netz.gegen[i]].filter((x) => x >= 0).sort((a, b) => a - b).map((x) =>
      `<button type="button" class="legend-chip${x === i ? " is-active" : ""}" role="radio" aria-checked="${x === i}" data-abschnitt="${x}">→ ${esc(t(`himmel.${netz.himmel[x]}`))}</button>`).join("");
    const held = tempo === undefined
      ? `<div class="pop-hero is-leer">${esc(t("abschnitt.keine_messung"))}</div><div class="pop-meta">${esc(stundeText(stunde))}</div>`
      : `<div class="pop-hero">${esc(zahl(tempo))} <span class="pop-unit">${esc(t("abschnitt.held", { stunde: stundeText(stunde) }))}</span></div>`;
    const tg = tagesgang({ mittel: werte("tempo"), v85: werte("v85"), limits: ALLE.map((h) => limitUm(netz, i, h)), stunde });
    const zeilen = ALLE.map((h) => `<tr class="${h === stunde ? "is-aktiv" : ""}"><td>${esc(stundeText(h))}</td>
      <td>${esc(kurz(wert(netz, i, h, "tempo")))}</td><td>${esc(kurz(wert(netz, i, h, "v85")))}</td><td>${esc(limitKurz(h))}</td></tr>`).join("");
    const { zeitweise } = netz.regel[i];
    el.innerHTML = `
      <header class="detail-kopf">
        <div>
          <div class="pop-eyebrow">${esc(t(`abschnitt.klasse.${netz.klasse[i]}`))} · ${esc(quelle.ort)}</div>
          <h2 class="detail-titel"${netz.name[i] ? ' lang="de"' : ""}>${esc(netz.name[i] ?? t("abschnitt.ohne_namen"))}</h2>
        </div>
        <button class="detail-zu" data-schliessen aria-label="${esc(t("schliessen"))}" type="button">×</button>
      </header>
      <div class="legend-chips detail-richtungen" role="radiogroup" aria-label="${esc(t("detail.richtung"))}">${richtungen}</div>
      <div class="detail-held">${schild(netz.regel[i].gruppen[stunde], { gross: true })}<div>${held}
        <div class="pop-meta">${esc(regelText(netz.regel[i]))}${netz.einbahn[i] ? `, ${esc(t("abschnitt.einbahn"))}` : ""}</div></div></div>
      <dl class="detail-fakten">
        ${fakt("V85", formatiere(v85, "v85"), t("netz.hinweis.v85"))}
        ${fakt(t("abschnitt.drueber"), drueber == null ? "–" : drueber > 0 ? t("abschnitt.drueber_um", { n: drueber }) : t("abschnitt.drueber_nicht"), t("netz.hinweis.drueber"))}
      </dl>
      <div class="detail-abschnitt">${esc(t("abschnitt.tagesgang"))}</div>
      <div class="vt-wrap" id="abschnitt-tagesgang">${tg.svg}<div class="tg-tooltip" hidden></div></div>
      <div class="vt-legende">
        <span><i class="vt-i is-linie"></i>${esc(t("abschnitt.spalte.mittel"))}</span><span><i class="vt-i is-linie is-v85"></i>V85</span>
        <span><i class="vt-i is-punkt"></i>${esc(t("abschnitt.ueber_limit"))}</span><span><i class="vt-i is-limit"></i>${esc(t("detail.spalte.limit"))}</span>
      </div>
      <details class="abschnitt-stunden"${tabelleOffen ? " open" : ""}><summary>${esc(t("abschnitt.tabelle"))}</summary>
        <table class="detail-tabelle"><thead><tr><th>${esc(t("stunde.titel"))}</th><th>${esc(t("abschnitt.spalte.mittel"))}</th><th>V85</th><th>${esc(t("detail.spalte.limit"))}</th></tr></thead>
        <tbody>${zeilen}</tbody></table></details>
      <div class="detail-abschnitt">${esc(t("abschnitt.strecke"))}</div>
      <table class="pop-table">
        <tr><td>${esc(t("abschnitt.laenge"))}</td><td>${esc(`${zahl(netz.laenge[i])} m`)}</td></tr>
        ${zeitweise ? `<tr><td>${esc(t("abschnitt.zeitweise"))}</td><td>${esc(zeitweise)}</td></tr>` : ""}
      </table>
      <div class="pop-meta">${esc(t("abschnitt.osm", { stand: datum(quelle.osm_stand) }))}</div>
      <div class="detail-abschnitt">${esc(t("detail.herkunft"))}</div>
      <div class="pop-meta" lang="de">${esc(quelle.titel)}. ${esc(quelle.fahrzeuge)}.</div>
      <div class="pop-meta">${esc(t("abschnitt.zeitraum", { zeitraum: zeitraumText(quelle.zeitraum) }))}</div>
      <div class="pop-meta">${esc(t("detail.lizenz"))}: ${lizenzHtml(quelle)}</div>${ohneLizenzHtml(quelle)}
      ${quelle.nennung ? `<div class="pop-meta" lang="en">${esc(quelle.nennung)}</div>` : ""}`;
    el.querySelector("details").addEventListener("toggle", (e) => { tabelleOffen = e.target.open; });
    bindeTagesgang(tg);
  }

  /** Ganze km/h ohne Einheit für die Tabelle. */
  const kurz = (v) => (v == null ? "–" : zahl(v));
  const limitKurz = (h) => {
    const limit = limitUm(netz, i, h);
    return limit == null ? gruppenName(netz.regel[i].gruppen[h]) : zahl(limit);
  };

  /** Maus oder Finger über dem Tagesverlauf: Werte der Stunde; Klick wählt sie. */
  function bindeTagesgang(tg) {
    const wrap = el.querySelector("#abschnitt-tagesgang");
    const [svg, tip] = [wrap.querySelector("svg"), wrap.querySelector(".tg-tooltip")];
    const stundeBei = (e) => {
      const box = svg.getBoundingClientRect();
      return tg.stundeBei(((e.clientX - box.left) / box.width) * TG.breite);
    };
    svg.addEventListener("pointermove", (e) => {
      const h = stundeBei(e);
      tip.innerHTML = `<div class="tg-tip-kopf">${esc(stundeText(h))}</div>
        <div><b>${esc(kurz(wert(netz, i, h, "tempo")))}</b> ${esc(t("abschnitt.spalte.mittel"))}</div><div><b>${esc(kurz(wert(netz, i, h, "v85")))}</b> V85</div>
        <div><b>${esc(limitKurz(h))}</b> ${esc(t("detail.spalte.limit"))}</div>`;
      tip.hidden = false;
      const breite = wrap.clientWidth;
      const x = (tg.mitte(h) / TG.breite) * breite;
      tip.style.left = `${x < breite / 2 ? Math.min(breite - 110, x + 14) : Math.max(0, x - 124)}px`;
    });
    svg.addEventListener("pointerleave", () => { tip.hidden = true; });
    svg.addEventListener("click", (e) => beiStunde(stundeBei(e)));
  }

  return {
    zeige,
    schliesse,
    aktualisiere() { if (i != null) zeichne(); },
    get gewaehlt() { return i; },
  };
}
