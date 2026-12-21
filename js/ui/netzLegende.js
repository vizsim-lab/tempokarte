// netzLegende.js — die Legende der Ansicht „Straßen in …“: Uhrzeit, Kennzahl, Stufen in Kilometern,
// Auswertung je Tempolimit (zugleich der Filter), Straßenklasse. Setzt nur ZUSTAND und ruft
// `geaendert()`; was die Karte daraus macht, entscheidet js/ansicht/netz.js.
import { KENNZAHLEN, KLASSEN, formatiere, standardZustand, stufenTexte, stundeText, zeitraumText } from "../data/netz.js";
import { OHNE_WERT, gruppenName } from "../data/modell.js";
import { datum, t, zahl } from "../sprache/texte.js";
import { esc } from "../utils/html.js";
import { spannen } from "./diagramme.js";
import { setzeChips, stufenZeile } from "./legende.js";
import { schild } from "./schild.js";

const $ = (id) => document.getElementById(id);
/** Meter als Kilometer: ganz, unter zehn mit einer Nachkommastelle. */
const km = (meter) => zahl(meter / 1000, meter > 0 && meter < 9950 ? 1 : 0);

export function erstelleNetzLegende({ netz, quelle, zustand, geaendert }) {
  let stand = null; // zuletzt gezeichnete Zahlen: { limits, stufen, abschnitte, laenge }
  const aendere = (neu) => {
    Object.assign(zustand, neu);
    zeichne();
    geaendert();
  };

  $("stunde").addEventListener("input", (e) => aendere({ stunde: Number(e.target.value) }));
  $("netz-kennzahl").addEventListener("click", (e) => {
    const b = e.target.closest("[data-netz-kennzahl]");
    if (b) aendere({ kennzahl: b.dataset.netzKennzahl });
  });
  $("netz-klasse").addEventListener("click", (e) => {
    const b = e.target.closest("[data-klasse]");
    if (b) aendere({ klasse: b.dataset.klasse || null });
  });
  $("netz-limits-zeilen").addEventListener("change", (e) => {
    const gruppe = e.target.dataset.netzLimit;
    if (!gruppe) return;
    const limits = new Set(zustand.limits);
    if (e.target.checked) limits.add(gruppe); else limits.delete(gruppe);
    aendere({ limits });
  });
  $("netz-zurueck").addEventListener("click", () => {
    const { limits, klasse } = standardZustand(netz);
    aendere({ limits, klasse });
  });

  /** Erzeugte Texte neu bauen (beim Start und nach einem Sprachwechsel). */
  function uebersetze() {
    $("netz-klasse").innerHTML = ["", ...KLASSEN].map((k) =>
      `<button type="button" class="legend-chip" role="radio" data-klasse="${k}">${esc(k ? t(`netz.klasse.${k}`) : t("strecke.alle"))}</button>`).join("");
    $("netz-limits-tip").dataset.tip = t("netz.limits_tip", { stand: datum(quelle.osm_stand) });
    zeichne();
  }

  /** Knöpfe, Regler und Häkchen nach dem Zustand, dann die zuletzt gemeldeten Zahlen. */
  function zeichne() {
    const stunde = $("stunde");
    stunde.value = zustand.stunde;
    stunde.setAttribute("aria-valuetext", stundeText(zustand.stunde));
    $("stunde-wert").textContent = stundeText(zustand.stunde);
    setzeChips($("netz-kennzahl"), "netzKennzahl", zustand.kennzahl);
    $("netz-hinweis").textContent = t(`netz.hinweis.${zustand.kennzahl}`, { zeitraum: zeitraumText(quelle.zeitraum) });
    setzeChips($("netz-klasse"), "klasse", zustand.klasse ?? "");
    $("netz-zurueck").hidden = zustand.klasse == null && zustand.limits.size === netz.gruppen.length;
    if (stand) zeichneZahlen(stand);
  }

  /** `limits`, `stufen` aus auswertung(), `abschnitte`, `laenge` aus umfang() (js/data/netz.js). */
  function zeichneZahlen(neu) {
    stand = neu;
    const k = KENNZAHLEN[zustand.kennzahl];
    const zeile = (farbe, name, meter) => stufenZeile(farbe, name, `${km(meter)} km`, t("netz.stufe_km"));
    $("netz-stufen").innerHTML = stufenTexte(zustand.kennzahl).map((name, i) => zeile(k.farben[i], name, neu.stufen[i])).join("")
      + (neu.stufen.ohne ? zeile(OHNE_WERT, t("netz.stufe_ohne"), neu.stufen.ohne) : "");

    // Zeilen nur für Limits, die es im Ausschnitt gibt – und für abgewählte, sonst kämen sie nicht wieder
    const limits = neu.limits.filter((a) => a.laenge || a.ohne || !zustand.limits.has(a.gruppe));
    const { zeilen, achse } = spannen(limits, k);
    const mittel = (v) => formatiere(v, zustand.kennzahl, 1).replace(" km/h", "");
    $("netz-limits-zeilen").innerHTML = limits.map((a, i) => {
      const an = zustand.limits.has(a.gruppe);
      const name = gruppenName(a.gruppe);
      return `<tr class="${an ? "" : "is-aus"}"><th scope="row"><label title="${esc(t(an ? "limits.ausblenden" : "limits.zeigen", { limit: name }))}">
        <input type="checkbox" data-netz-limit="${a.gruppe}"${an ? " checked" : ""} aria-label="${esc(name)}">${schild(a.gruppe)}</label></th>
        <td>${km(a.laenge + a.ohne)}</td><td class="limits-mittel">${a.n ? esc(mittel(a.mittel)) : "–"}</td>
        <td class="limits-spanne"${a.n ? ` title="${esc(t("netz.spanne_titel", { min: formatiere(a.min, zustand.kennzahl), max: formatiere(a.max, zustand.kennzahl) }))}"` : ""}>${zeilen[i]}</td></tr>`;
    }).join("");
    $("netz-limits-achse").innerHTML = achse;
    $("netz-limits-leer").hidden = limits.length > 0;
    $("fc-abschnitte").textContent = zahl(neu.abschnitte);
    $("fc-km").textContent = zahl(neu.laenge / 1000);
  }

  uebersetze();
  return { zeichne, zeichneZahlen, uebersetze };
}
