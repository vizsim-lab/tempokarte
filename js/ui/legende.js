// legende.js — die Legende rechts: Kennzahl, Stufen mit Zählern, Auswertung je Tempolimit (zugleich
// der Filter), Zeitraum, Strecke, Quellen. Setzt nur ZUSTAND und ruft `geaendert()`; was die Karte
// daraus macht, entscheidet main.js.
//
// data-tip nur an reinen Hinweis-Zeichen (ⓘ), nie an Bedienelementen: Der Tooltip fängt Klicks darauf
// ab (Touch, js/ui/tooltip.js). Knöpfe tragen `title`. Texte über t(); nach einem Sprachwechsel baut
// `uebersetze()` alles Erzeugte neu.
import {
  KENNZAHLEN, OHNE_WERT, STRECKE, formatiere, gruppenName, standardZustand, stufenText,
} from "../data/modell.js";
import { datum, prozent, t, zahl } from "../sprache/texte.js";
import { spannen } from "./diagramme.js";
import { lizenzHtml, ohneLizenzHtml } from "./lizenz.js";
import { schild } from "./schild.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const $ = (id) => document.getElementById(id);

/** Legende auf- oder zuklappen – von js/ui/platz.js, wenn eine Seitenleiste Platz braucht. Von Hand
 *  (Titelzeile) meldet die Legende das als Ereignis „legende-klappt“ (detail.vonHand). */
export function klappeLegende(zu) {
  const legende = $("legend");
  if (!legende || legende.classList.contains("collapsed") === zu) return;
  legende.classList.toggle("collapsed", zu);
  const pfeil = legende.querySelector(".toggle-root");
  pfeil?.classList.toggle("open", !zu);
  pfeil?.setAttribute("aria-expanded", String(!zu));
}

function setzeChips(container, attr, wert) {
  container.querySelectorAll(`[data-${attr}]`).forEach((b) => {
    const an = b.dataset[attr] === wert;
    b.classList.toggle("is-active", an);
    b.setAttribute("aria-checked", String(an));
  });
}

export function erstelleLegende({ manifest, daten, zustand, geaendert }) {
  const legende = $("legend");
  let stand = null; // zuletzt gezeichnete Zahlen: { stufen, auswertung, stellen, richtungen }

  // Ein-/Ausklappen: Wurzel und Abschnitte (Zustand als Klasse, CSS entscheidet)
  legende.addEventListener("click", (e) => {
    const kopf = e.target.closest("[data-toggle]");
    if (!kopf || e.target.closest("input, label, .info-icon, .sprachwahl")) return;
    const ziel = kopf.dataset.toggle === "legend-root" ? legende : kopf.closest(".legend-section");
    const zu = ziel.classList.toggle("collapsed");
    const pfeil = kopf.querySelector(".toggle-arrow");
    pfeil?.classList.toggle("open", !zu);
    pfeil?.setAttribute("aria-expanded", String(!zu));
    if (ziel === legende) legende.dispatchEvent(new CustomEvent("legende-klappt", { detail: { zu, vonHand: true } }));
  });
  if (legende.classList.contains("collapsed")) {
    const pfeil = legende.querySelector(".toggle-root");
    pfeil?.classList.remove("open");
    pfeil?.setAttribute("aria-expanded", "false");
  }

  $("kennzahl-chips").addEventListener("click", (e) => {
    const b = e.target.closest("[data-kennzahl]");
    if (!b || b.dataset.kennzahl === zustand.kennzahl) return;
    zustand.kennzahl = b.dataset.kennzahl;
    zeichne();
    geaendert();
  });

  // Tempolimits: die Zeilen der Auswertung sind zugleich der Filter
  $("limits-zeilen").addEventListener("change", (e) => {
    const gruppe = e.target.dataset.limit;
    if (!gruppe) return;
    if (e.target.checked) zustand.limits.add(gruppe); else zustand.limits.delete(gruppe);
    zeichne();
    geaendert();
  });

  // Zeitraum: zwei Regler übereinander
  const von = $("jahr-von");
  const bis = $("jahr-bis");
  for (const r of [von, bis]) {
    r.min = daten.jahre[0];
    r.max = daten.jahre[1];
    r.step = 1;
    r.addEventListener("input", () => {
      let [a, b] = [Number(von.value), Number(bis.value)];
      if (a > b) { if (r === von) b = a; else a = b; }
      zustand.jahre = [a, b];
      zeichne();
      geaendert();
    });
  }

  $("strecke-filter").addEventListener("click", (e) => {
    const b = e.target.closest("[data-merkmal]");
    if (!b) return;
    zustand.strecke[b.dataset.merkmal] = b.dataset.wert || null;
    zeichne();
    geaendert();
  });

  $("filter-zurueck").addEventListener("click", () => {
    const { jahre, limits, strecke } = standardZustand(daten);
    Object.assign(zustand, { jahre, limits, strecke });
    zeichne();
    geaendert();
  });

  /** Erzeugte Texte neu bauen (beim Start und nach einem Sprachwechsel). */
  function uebersetze() {
    $("strecke-filter").innerHTML = Object.keys(STRECKE).map((k) => `
      <div class="strecke-zeile"><span id="str-${k}">${esc(t(`strecke.${k}`))}</span>
        <div class="legend-chips legend-chips--klein" role="radiogroup" aria-labelledby="str-${k}">
          ${["", ...Object.keys(STRECKE[k])].map((w) => `<button type="button" class="legend-chip" role="radio" data-merkmal="${k}" data-wert="${w}">${esc(t(w ? `strecke.${k}.${w}` : "strecke.alle"))}</button>`).join("")}
        </div></div>`).join("");
    const deutsch = t("quellen.deutsch");
    $("quellen-text").innerHTML = (deutsch ? `<div class="pop-meta">${esc(deutsch)}</div>` : "") + manifest.quellen.map((q) => `
      <div class="quelle-eintrag">
        <div class="quelle-name">${esc(q.name)}</div>
        <div class="pop-meta">${esc(t("quellen.umfang", { stellen: zahl(q.stellen), messungen: zahl(q.messungen), jahre: jahresliste(q.jahre) }))}</div>
        <div class="pop-meta" lang="de">${esc(q.fahrzeuge)}. ${esc(q.art)}.</div>
        <ul lang="de"><li><a href="${esc(q.portal)}" target="_blank" rel="noopener">${esc(q.titel)}</a>, ${esc(q.herausgeber)} – ${lizenzHtml(q)}${ohneLizenzHtml(q)}</li>
        ${q.hinweise.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
      </div>`).join("") + `<div class="pop-meta">${esc(t("quellen.karte", { datum: datum(manifest.erzeugt) }))}</div>`;
    zeichne();
  }

  /** [2010, 2011, 2012, 2013, 2014, 2024] -> „2010–2014, 2024“ */
  function jahresliste(jahre) {
    const teile = [];
    for (const j of jahre) {
      if (teile.length && teile.at(-1)[1] === j - 1) teile.at(-1)[1] = j; else teile.push([j, j]);
    }
    return teile.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(", ");
  }

  /** Knöpfe, Regler und Häkchen nach dem Zustand, dann die zuletzt gemeldeten Zahlen. */
  function zeichne() {
    setzeChips($("kennzahl-chips"), "kennzahl", zustand.kennzahl);
    $("kennzahl-hinweis").textContent = t(`kennzahl.${zustand.kennzahl}_hinweis`);
    [von.value, bis.value] = zustand.jahre;
    $("jahre-wert").textContent = zustand.jahre[0] === zustand.jahre[1] ? zustand.jahre[0] : zustand.jahre.join("–");
    $("jahre-hinweis").textContent = t("filter.jahre_hinweis");
    $("strecke-filter").querySelectorAll("[data-merkmal]").forEach((b) => {
      const an = (zustand.strecke[b.dataset.merkmal] ?? "") === b.dataset.wert;
      b.classList.toggle("is-active", an);
      b.setAttribute("aria-checked", String(an));
    });
    const aktiv = Object.values(zustand.strecke).filter((v) => v != null).length;
    $("strecke-aktiv").hidden = !aktiv;
    $("strecke-aktiv").textContent = aktiv;
    const ganz = zustand.jahre.join() === daten.jahre.join() && zustand.limits.size === daten.limits.length;
    $("filter-zurueck").hidden = ganz && !aktiv;
    if (stand) zeichneZahlen(stand);
  }

  /** `stufen` aus zaehleStufen, `auswertung` je Limit (ohne Limitfilter), Zahl der gezeigten Stellen. */
  function zeichneZahlen(neu) {
    stand = neu;
    const { farben } = KENNZAHLEN[zustand.kennzahl];
    const zeile = (farbe, name, n) => `<div class="legend-item"><span class="label-wrapper">
      <span class="punkt" style="background:${farbe}"></span>${esc(name)}</span><span class="count-badge" title="${esc(t("stufe.anzahl"))}">${zahl(n)}</span></div>`;
    $("stufen-legende").innerHTML = stufenText(zustand.kennzahl).map((name, i) => zeile(farben[i], name, neu.stufen[i])).join("")
      + (neu.stufen.ohne ? zeile(OHNE_WERT, t("stufe.ohne"), neu.stufen.ohne) : "");

    const k = KENNZAHLEN[zustand.kennzahl];
    const { zeilen, achse } = spannen(neu.auswertung, k);
    $("limits-zeilen").innerHTML = neu.auswertung.map((a, i) => {
      const an = zustand.limits.has(a.gruppe);
      const name = gruppenName(a.gruppe);
      return `<tr class="${an ? "" : "is-aus"}"><th scope="row"><label title="${esc(t(an ? "limits.ausblenden" : "limits.zeigen", { limit: name }))}">
        <input type="checkbox" data-limit="${a.gruppe}"${an ? " checked" : ""} aria-label="${esc(name)}">${schild(a.gruppe)}</label></th>
        <td>${zahl(a.n)}</td><td class="limits-mittel">${a.n ? esc(wert(a.mittel)) : "–"}</td>
        <td class="limits-spanne"${a.n ? ` title="${esc(t("limits.spanne_titel", { min: formatiere(a.min, zustand.kennzahl), max: formatiere(a.max, zustand.kennzahl), stellen: zahl(a.stellen) }))}"` : ""}>${zeilen[i]}</td></tr>`;
    }).join("");
    $("limits-achse").innerHTML = achse;
    const ohne = neu.auswertung.reduce((n, a) => n + a.ohne, 0);
    $("limits-hinweis").hidden = !ohne;
    $("limits-hinweis").textContent = ohne ? t(ohne === 1 ? "limits.ohne_wert_1" : "limits.ohne_wert", { n: zahl(ohne) }) : "";
    $("fc-stellen").textContent = zahl(neu.stellen);
    $("fc-richtungen").textContent = zahl(neu.richtungen);
  }

  /** Mittel ohne Einheit (sie steht in der Kopfzeile der Kennzahl): „124,1“ bzw. „33 %“. */
  const wert = (v) => (zustand.kennzahl === "ueber" ? prozent(v) : zahl(v, 1));

  uebersetze();
  return { zeichne, zeichneZahlen, uebersetze };
}
