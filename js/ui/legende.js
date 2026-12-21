// legende.js — der Rahmen der Legende rechts: auf- und zuklappen, die Ansicht wählen (Autobahnen oder
// Stadt), Quellen und Lizenzen. Den Inhalt je Ansicht füllen stellenLegende.js und netzLegende.js; im
// HTML gehört er mit `data-nur` zu einer Ansicht, `data-aktiv` an der Legende blendet ein.
//
// data-tip nur an reinen Hinweis-Zeichen (ⓘ), nie an Bedienelementen: Der Tooltip fängt Klicks darauf
// ab (Touch, js/ui/tooltip.js). Knöpfe tragen `title`.
import { zeitraumText } from "../data/netz.js";
import { datum, t, zahl } from "../sprache/texte.js";
import { esc } from "../utils/html.js";
import { lizenzHtml, ohneLizenzHtml } from "./lizenz.js";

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

/** Den gewählten Knopf einer Gruppe markieren (Rolle radio). `daten` = Name in dataset. */
export function setzeChips(container, daten, wert) {
  for (const b of container.querySelectorAll("button")) {
    const an = b.dataset[daten] === wert;
    b.classList.toggle("is-active", an);
    b.setAttribute("aria-checked", String(an));
  }
}

/** Zeile der Stufen: Farbpunkt, Name, Menge. */
export const stufenZeile = (farbe, name, menge, titel) => `<div class="legend-item"><span class="label-wrapper">
  <span class="punkt" style="background:${farbe}"></span>${esc(name)}</span><span class="count-badge" title="${esc(titel)}">${esc(menge)}</span></div>`;

/** [2010, 2011, 2012, 2013, 2014, 2024] -> „2010–2014, 2024“ */
function jahresliste(jahre) {
  const teile = [];
  for (const j of jahre) {
    if (teile.length && teile.at(-1)[1] === j - 1) teile.at(-1)[1] = j; else teile.push([j, j]);
  }
  return teile.map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(", ");
}

/** `netz`: die Quelle der Ansicht „stadt“ aus dem Manifest, ohne sie fehlt die Wahl der Ansicht. */
export function erstelleLegende({ manifest, netz = null, beiWechsel }) {
  const legende = $("legend");
  const wahl = $("ansichten");

  // Ein-/Ausklappen: Wurzel und Abschnitte (Zustand als Klasse, CSS entscheidet)
  legende.addEventListener("click", (e) => {
    const kopf = e.target.closest("[data-toggle]");
    if (!kopf || e.target.closest("input, label, .info-icon, .sprachwahl, .ansichten")) return;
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

  wahl.hidden = !netz;
  wahl.addEventListener("click", (e) => {
    const b = e.target.closest("[data-ansicht]");
    if (b && b.dataset.ansicht !== legende.dataset.aktiv) beiWechsel(b.dataset.ansicht);
  });

  function quellenText(q) {
    const stadt = q.familie === "strecke";
    const umfang = stadt
      ? t("quellen.umfang_netz", { abschnitte: zahl(q.abschnitte), km: zahl(q.kilometer), zeitraum: zeitraumText(q.zeitraum) })
      : t("quellen.umfang", { stellen: zahl(q.stellen), messungen: zahl(q.messungen), jahre: jahresliste(q.jahre) });
    return `<div class="quelle-eintrag" data-nur="${stadt ? "stadt" : "autobahn"}">
      <div class="quelle-name" lang="de">${esc(q.name)}</div>
      <div class="pop-meta">${esc(umfang)}</div>
      <div class="pop-meta" lang="de">${esc(q.fahrzeuge)}. ${esc(q.art)}.</div>
      <ul lang="de"><li><a href="${esc(q.portal)}" target="_blank" rel="noopener">${esc(q.titel)}</a>, ${esc(q.herausgeber)} – ${lizenzHtml(q)}${ohneLizenzHtml(q)}</li>
      ${q.nennung ? `<li lang="en">${esc(q.nennung)}</li>` : ""}${q.hinweise.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>
    </div>`;
  }

  /** Erzeugte Texte neu bauen (beim Start und nach einem Sprachwechsel). */
  function uebersetze() {
    if (netz) wahl.querySelector('[data-ansicht="stadt"]').textContent = t("ansicht.stadt", { ort: netz.ort });
    const deutsch = t("quellen.deutsch");
    $("quellen-text").innerHTML = (deutsch ? `<div class="pop-meta">${esc(deutsch)}</div>` : "")
      + manifest.quellen.map(quellenText).join("")
      + `<div class="pop-meta">${esc(t("quellen.karte", { datum: datum(manifest.erzeugt) }))}</div>`;
  }
  uebersetze();

  return {
    uebersetze,
    /** `laedt`: Die Daten der Ansicht sind noch unterwegs. */
    zeigeAnsicht(name, { laedt = false } = {}) {
      legende.dataset.aktiv = name;
      legende.classList.toggle("laedt", laedt);
      setzeChips(wahl, "ansicht", name);
    },
  };
}
