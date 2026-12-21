// schild.js — das Tempolimit als Verkehrszeichen (Zeichen 274 bzw. 282 der StVO), als HTML-Text.
// Der Name steht für Vorleseprogramme und als Tooltip dabei; das Bild allein sagt nie etwas.
import { gruppenName } from "../data/modell.js";

const UHR = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/></svg>';

/** `gruppe`: „ohne“ | „130“ … | „zeitweise“ (limitGruppe in js/data/modell.js) */
export function schild(gruppe, { gross = false } = {}) {
  const art = gruppe === "ohne" || gruppe === "zeitweise" ? gruppe : "limit";
  const inhalt = art === "limit" ? gruppe : art === "zeitweise" ? UHR : "";
  const name = gruppenName(gruppe);
  return `<span class="schild schild--${art}${gross ? " schild--gross" : ""}" role="img" aria-label="${name}" title="${name}">${inhalt}</span>`;
}
