// netz.js — Ansicht „Straßen in …“: das Straßennetz einer Stadt mit dem Tempo je Stunde, der Auswertung
// je Tempolimit und der Seitenleiste eines Abschnitts. Die Daten (rund 1,3 MB gepackt) lädt erst der
// Wechsel hierher. Was eine Ansicht können muss, steht im Kopf von main.js.
import { ladeNetz } from "../data/laden.js";
import { auswertung, entpacke, features, rahmen, standardZustand, umfang } from "../data/netz.js";
import { bindeNetzHover, fuegeNetzHinzu, netzTreffer, setzeNetzAuswahl, stelleNetzEin, zeigeNetz } from "../map/netzebenen.js";
import { erstelleAbschnitt } from "../ui/abschnitt.js";
import { erstelleNetzLegende } from "../ui/netzLegende.js";
import { esc } from "../utils/html.js";
import { dekodiereNetz, kodiereNetz } from "../utils/permalinkFormat.js";

export async function erstelleNetzAnsicht({ karte, quelle, platz, merkeLink }) {
  const netz = entpacke(await ladeNetz(quelle));
  const standard = standardZustand(netz);
  const zustand = standardZustand(netz);
  let aktiv = false;
  let gesamt = null; // { abschnitte, laenge } nach allen Filtern, unabhängig vom Ausschnitt

  fuegeNetzHinzu(karte, { sammlung: features(netz), nennung: `© ${esc(quelle.herausgeber)} (${esc(quelle.lizenz)})` });
  const legende = erstelleNetzLegende({ netz, quelle, zustand, geaendert: () => zeichne() });
  const abschnitt = erstelleAbschnitt({
    netz,
    quelle,
    gibStunde: () => zustand.stunde,
    beiStunde: (stunde) => { zustand.stunde = stunde; legende.zeichne(); zeichne(); },
    beiWechsel: (i) => oeffne(i),
    beiSchliessen: () => { setzeNetzAuswahl(karte, netz, null); merkeLink(); },
  });
  const popup = bindeNetzHover(karte, {
    netz,
    gibZustand: () => (aktiv ? zustand : null),
    gibRand: (punkt) => platz.popupRand(punkt),
  });

  function zaehle() {
    const sichtbar = platz.ausschnitt();
    legende.zeichneZahlen({ ...auswertung(netz, zustand, (i) => sichtbar(netz.mitte[i])), ...gesamt });
  }

  // Der Regler meldet beim Ziehen viele Stunden: höchstens einmal je Bild neu zeichnen
  let nr = 0;
  let bild = 0;
  function zeichne() {
    cancelAnimationFrame(bild);
    bild = requestAnimationFrame(() => {
      if (!aktiv) return;
      popup.remove();
      gesamt = umfang(netz, zustand);
      stelleNetzEin(karte, netz, zustand);
      abschnitt.aktualisiere();
      zaehle();
      merkeLink();
      document.documentElement.dataset.gezeichnet = `netz-${++nr}`;
    });
  }

  function oeffne(i, { sofort = false } = {}) {
    abschnitt.zeige(i);
    setzeNetzAuswahl(karte, netz, i);
    platz.waehle(netz.mitte[i], { sofort });
    merkeLink();
  }

  return {
    netz, zustand, abschnitt, oeffne, zeichne, zaehle,
    zeige(an) {
      aktiv = an;
      zeigeNetz(karte, an);
      if (an) return;
      popup.remove();
      abschnitt.schliesse();
    },
    klick(punkt, { finger = false } = {}) {
      popup.remove();
      const i = netzTreffer(karte, netz, punkt, finger ? 12 : 5);
      if (i == null) abschnitt.schliesse(); else oeffne(i);
    },
    uebersetze() {
      legende.uebersetze();
      zeichne();
    },
    rahmen: () => rahmen(netz),
    link(lage) {
      const i = abschnitt.gewaehlt;
      return kodiereNetz(zustand, standard, lage, i == null ? null : `${quelle.code}:${netz.ids[i]}`);
    },
    /** Zustand aus dem Hash; liefert, was zu öffnen ist: { ort, oeffne } oder null. */
    lies(hash) {
      const { zustand: neu, auswahl } = dekodiereNetz(hash, standard);
      Object.assign(zustand, neu);
      legende.zeichne();
      const [code, id] = auswahl?.split(":") ?? [];
      const i = code === quelle.code ? netz.ids.indexOf(id) : -1;
      return i < 0 ? null : { ort: netz.mitte[i], zoom: 15, oeffne: () => oeffne(i, { sofort: true }) };
    },
  };
}
