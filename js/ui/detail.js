// detail.js — Seitenleiste einer Zählstelle: eine Fahrtrichtung mit einer Messung, ihre Verteilung mit
// der Limitlinie, die Jahre zum Vergleich, die Strecke, Herkunft und Lizenz.
//
// Texte aus den Daten (Namen, Ziele, Hinweise) sind fremd: immer über esc() ins HTML. Sie bleiben
// deutsch (lang="de"); die Oberfläche folgt der gewählten Sprache (js/sprache/texte.js).
import { ladeDetails } from "../data/laden.js";
import { RICHTGESCHWINDIGKEIT, bezugText, formatiere, limitText, monate, vergleichsJahr } from "../data/modell.js";
import { prozent, t, zahl } from "../sprache/texte.js";
import { VT, anteile, verteilung } from "./diagramme.js";
import { lizenzHtml, ohneLizenzHtml } from "./lizenz.js";
import { schild } from "./schild.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ZAEHLKARTE = "https://vizsim-lab.github.io/zaehlkarte/";

export function erstelleDetail({ manifest, beiSchliessen, beiWechsel }) {
  const el = document.getElementById("detail");
  const quellen = Object.fromEntries(manifest.quellen.map((q) => [q.code, q]));
  let stelle = null;
  let m = null; // gewählte Messung (kennt ihre Richtung)
  let vergleich = null; // Vergleichsjahr (null = keins)
  let ladeNr = 0;

  el.addEventListener("click", (e) => {
    if (e.target.closest("[data-schliessen]")) { schliesse(); return; }
    const richtung = e.target.closest("[data-richtung]");
    if (richtung) { waehleRichtung(stelle.richtungen[Number(richtung.dataset.richtung)]); return; }
    const jahr = e.target.closest("[data-jahr]");
    if (jahr) { waehle(m.richtung.messungen.find((x) => x.jahr === Number(jahr.dataset.jahr))); return; }
    const v = e.target.closest("[data-vergleich]");
    if (v) {
      vergleich = Number(v.dataset.vergleich) || null;
      zeichneVerteilung();
    }
  });
  el.addEventListener("keydown", (e) => {
    const jahr = e.target.closest("tr[data-jahr]");
    if (jahr && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      waehle(m.richtung.messungen.find((x) => x.jahr === Number(jahr.dataset.jahr)));
      el.querySelector("tr.is-aktiv")?.focus();
    }
  });

  /** Messung zeigen; das Vergleichsjahr ist zunächst das letzte mit einem anderen Limit. */
  function zeige(neu) {
    m = neu;
    stelle = m.richtung.stelle;
    vergleich = vergleichsJahr(m);
    el.hidden = false;
    zeichne();
    el.scrollTop = 0;
  }

  function waehle(neu) {
    if (!neu) return;
    m = neu;
    if (vergleich === m.jahr || vergleich == null) vergleich = vergleichsJahr(m);
    zeichne();
    beiWechsel?.(m);
  }

  /** Andere Fahrtrichtung: dasselbe Jahr, sonst ihre jüngste Messung. */
  function waehleRichtung(r) {
    if (r === m.richtung) return;
    m = r.messungen.find((x) => x.jahr === m.jahr) ?? r.messungen.at(-1);
    vergleich = vergleichsJahr(m);
    zeichne();
    beiWechsel?.(m);
  }

  function schliesse() {
    if (el.hidden) return;
    el.hidden = true;
    stelle = null;
    m = null;
    beiSchliessen?.();
  }

  const fakt = (name, wert, tip = "") => `<div><dt>${esc(name)}${tip ? ` <span class="info-icon" data-tip="${esc(tip)}">i</span>` : ""}</dt><dd>${esc(wert)}</dd></div>`;

  function zeichne() {
    const r = m.richtung;
    const q = quellen[stelle.quelle];
    const richtungen = stelle.richtungen.map((x, i) => `<button type="button" class="legend-chip${x === r ? " is-active" : ""}" role="radio" aria-checked="${x === r}" data-richtung="${i}" lang="de">→ ${esc(x.ziel)}</button>`).join("");
    const jahre = [...r.messungen].reverse().map((x) => `
      <tr class="dz-zeile${x === m ? " is-aktiv" : ""}" data-jahr="${x.jahr}" tabindex="0"${x === m ? ' aria-current="true"' : ""}>
        <td>${x.jahr}</td><td>${schild(x.gruppe)}</td><td>${esc(zahl(x.tempo, 1))}</td><td>${x.v85 == null ? "–" : esc(zahl(x.v85))}</td><td>${esc(formatiere(x.ueber, "ueber"))}</td></tr>`).join("");
    el.innerHTML = `
      <header class="detail-kopf">
        <div>
          <div class="pop-eyebrow">${esc(t("detail.eyebrow", { nr: stelle.kennung, land: t(`land.${stelle.land}`) }))}</div>
          <h2 class="detail-titel" lang="de">${esc(`${stelle.strasse} ${stelle.name}`)}</h2>
        </div>
        <button class="detail-zu" data-schliessen aria-label="${esc(t("schliessen"))}" type="button">×</button>
      </header>
      <div class="legend-chips detail-richtungen" role="radiogroup" aria-label="${esc(t("detail.richtung"))}">${richtungen}</div>
      <div class="detail-held">
        ${schild(m.gruppe, { gross: true })}
        <div><div class="pop-hero">${esc(zahl(m.tempo, 1))} <span class="pop-unit">${esc(t("detail.held", { jahr: m.jahr }))}</span></div>
        <div class="pop-meta" lang="de">${esc(limitText(m))}</div></div>
      </div>
      <dl class="detail-fakten">
        ${fakt("V85", m.v85 == null ? "–" : `${zahl(m.v85, 1)} km/h`, t("kennzahl.v85_hinweis"))}
        ${fakt(bezugText(m), formatiere(m.ueber, "ueber"))}
      </dl>
      <section id="detail-verteilung" aria-live="polite"></section>
      <div class="detail-abschnitt">${esc(t("detail.jahre"))}</div>
      <table class="detail-tabelle detail-jahre">
        <thead><tr><th>${esc(t("detail.spalte.jahr"))}</th><th>${esc(t("detail.spalte.limit"))}</th><th>${esc(t("detail.spalte.mittel"))}</th><th>V85</th><th>${esc(t("detail.spalte.ueber"))}</th></tr></thead>
        <tbody>${jahre}</tbody>
      </table>
      <section id="detail-strecke"></section>
      <div class="detail-abschnitt">${esc(t("detail.herkunft"))}</div>
      <div class="pop-meta" lang="de">${esc(q.titel)} ${m.jahr}, ${esc(q.herausgeber)}. ${esc(q.fahrzeuge)}.</div>
      <div class="pop-meta">${esc(t("detail.lizenz"))}: ${lizenzHtml(q)}</div>${ohneLizenzHtml(q)}
      <div class="pop-foot detail-links">
        <a href="${esc(q.herkunft[m.jahr] ?? q.portal)}" target="_blank" rel="noopener">${esc(t("detail.original"))}</a>
        <a href="${esc(zaehlkarte())}" target="_blank" rel="noopener">${esc(t("detail.zaehlkarte"))}</a>
      </div>`;
    zeichneVerteilung();
  }

  /** Dieselbe Stelle in der Zählkarte (Dauerzählstellen); ohne bekannte Kennung nur der Ort. */
  function zaehlkarte() {
    const p = new URLSearchParams({ f: "d", m: `13/${stelle.lat}/${stelle.lon}` });
    if (m.richtung.zaehlkarte) p.set("s", m.richtung.zaehlkarte);
    return `${ZAEHLKARTE}#${p.toString().replaceAll("%2F", "/").replaceAll("%3A", ":")}`;
  }

  async function zeichneVerteilung() {
    const nr = ++ladeNr;
    const ziel = document.getElementById("detail-verteilung");
    let details;
    try {
      details = (await ladeDetails(manifest, stelle.chunk)).messungen;
    } catch (err) {
      if (nr === ladeNr) ziel.innerHTML = `<div class="pop-meta">${esc(t("detail.ladefehler", { fehler: err.message }))}</div>`;
      return;
    }
    if (nr !== ladeNr || !m) return;
    const d = details[m.index];
    const andere = m.richtung.messungen.filter((x) => x !== m);
    const v = andere.find((x) => x.jahr === vergleich) ?? null;
    const haupt = anteile(d.klassen, manifest.klassen);
    const neben = v ? anteile(details[v.index].klassen, manifest.klassen) : null;
    // Gilt das Limit nur zeitweise, steht es als Linie da, teilt die Säulen aber nicht
    const bei = m.limit ?? RICHTGESCHWINDIGKEIT;
    const text = m.limit == null ? t("verteilung.richt") : m.bezug == null ? limitText(m) : t("verteilung.limit", { limit: m.limit });
    const vt = verteilung({ haupt, vergleich: neben, linie: { bei, text }, bezug: m.unvollstaendig ? null : m.bezug });
    const chips = andere.length ? `<div class="detail-vergleich"><span id="vergleich-titel">${esc(t("detail.vergleich"))}</span>
      <div class="legend-chips legend-chips--klein" role="radiogroup" aria-labelledby="vergleich-titel">
      ${[null, ...andere.toReversed().map((x) => x.jahr)].map((j) => `<button type="button" class="legend-chip${j === (v?.jahr ?? null) ? " is-active" : ""}" role="radio" aria-checked="${j === (v?.jahr ?? null)}" data-vergleich="${j ?? 0}">${j ?? esc(t("detail.ohne_vergleich"))}</button>`).join("")}
      </div></div>` : "";
    const hinweise = (d.hinweise ?? []).map((h) => `<div class="detail-hinweis" lang="de">${esc(h)}</div>`).join("");
    ziel.innerHTML = `
      <div class="detail-abschnitt">${esc(t("verteilung.titel"))}</div>${hinweise}
      <div class="vt-wrap">${vt.svg}<div class="tg-tooltip" hidden></div></div>
      <div class="vt-legende">
        <span><i class="vt-i"></i>${m.jahr}${m.bezug && !m.unvollstaendig ? ` ${esc(t("verteilung.bis", { bezug: m.bezug }))}` : ""}</span>
        ${m.bezug && !m.unvollstaendig ? `<span><i class="vt-i is-ueber"></i>${esc(t("verteilung.ab", { bezug: m.bezug }))}</span>` : ""}
        ${v ? `<span><i class="vt-i is-vergleich"></i>${v.jahr}, ${esc(limitText(v))}</span>` : ""}
      </div>${chips}`;
    bindeTooltip(ziel.querySelector(".vt-wrap"), vt, haupt, neben, v?.jahr);
    zeichneStrecke(d);
  }

  function zeichneStrecke(d) {
    const zeilen = [
      ["fahrstreifen", d.fahrstreifen],
      ["ballungsraum", m.ballungsraum == null ? null : t(`strecke.ballungsraum.${m.ballungsraum ? "ja" : "nein"}`)],
      ["fahrbahn", m.fahrbahn && t(`strecke.fahrbahn.${m.fahrbahn}`)],
      ["neigung", m.neigung && t(`strecke.neigung.${m.neigung}`)],
      ["lkw_uev", m.lkw_uev && (m.lkw_uev === "nein" ? t("nein") : d.lkw_uev_text)],
      ["nahziel", m.richtung.nahziel],
      ["fahrzeuge", d.fahrzeuge_tag && t("detail.je_tag", { n: zahl(Math.round(d.fahrzeuge_tag / 100) * 100) })],
      ["ueber20", m.bezug && d.ueber20 != null ? formatiere(d.ueber20, "ueber") : null],
      ["streuung", d.streuung && `${zahl(d.streuung, 1)} km/h`],
      ["monate", monate(d.zeitraum)],
      ["limit_text", d.limit_text],
    ].filter(([, wert]) => wert != null && wert !== "");
    const deutsch = new Set(["nahziel", "lkw_uev", "limit_text"]);
    document.getElementById("detail-strecke").innerHTML = `
      <div class="detail-abschnitt">${esc(t("detail.strecke"))}</div>
      <table class="pop-table">${zeilen.map(([k, wert]) => `<tr><td>${esc(t(`detail.${k}`, { bezug: (m.bezug ?? 0) + 20 }))}</td><td${deutsch.has(k) ? ' lang="de"' : ""}>${esc(wert)}</td></tr>`).join("")}</table>`;
  }

  /** Maus oder Finger über der Verteilung: Anteil der Klasse, auch im Vergleichsjahr. */
  function bindeTooltip(wrap, vt, haupt, neben, jahr) {
    const svg = wrap.querySelector("svg");
    const tip = wrap.querySelector(".tg-tooltip");
    const zeigeKlasse = (e) => {
      const box = svg.getBoundingClientRect();
      const px = ((e.clientX - box.left) / box.width) * VT.breite;
      const i = vt.klasse(px);
      const k = haupt[i];
      const name = k.bis == null ? t("klasse.ab", { von: k.von }) : k.von === 0 ? t("klasse.unter", { bis: k.bis }) : t("klasse.bis", { von: k.von, bis: k.bis });
      const zeile = (j, anteil) => `<div><b>${esc(prozent(anteil, 1))}</b> ${j}</div>`;
      tip.innerHTML = `<div class="tg-tip-kopf">${esc(name)}</div>${zeile(m.jahr, k.anteil)}${neben ? zeile(jahr, neben[i].anteil) : ""}`;
      tip.hidden = false;
      tip.style.left = `${Math.min(box.width - 110, Math.max(0, (px / VT.breite) * box.width - 52))}px`;
    };
    svg.addEventListener("pointermove", zeigeKlasse);
    svg.addEventListener("pointerdown", zeigeKlasse);
    svg.addEventListener("pointerleave", () => { tip.hidden = true; });
  }

  return {
    zeige,
    schliesse,
    aktualisiere() { if (m) zeichne(); },
    get stelle() { return stelle; },
    get messung() { return m; },
  };
}
