// stellen.js — Ansicht „Autobahnen“: die Zählstellen auf der Karte mit ihren Filtern, der Auswertung
// je Tempolimit und der Seitenleiste. Was eine Ansicht können muss, steht im Kopf von main.js.
import { ansicht, auswertung, entpacke, features, juengste, standardZustand, zaehleStufen } from "../data/modell.js";
import { bindeHover, erstelleAusrichtung, fuegeEbenenHinzu, setzeAuswahl, setzeStellen, treffer, zeigeStellen } from "../map/ebenen.js";
import { bindeSymbole } from "../map/symbole.js";
import { erstelleDetail } from "../ui/detail.js";
import { erstelleStellenLegende } from "../ui/stellenLegende.js";
import { dekodiere, kodiere } from "../utils/permalinkFormat.js";

export function erstelleStellenAnsicht({ karte, manifest, index, platz, merkeLink }) {
  const daten = entpacke(index);
  const standard = standardZustand(daten);
  const zustand = standardZustand(daten);
  let aktiv = false;
  let eintraege = [];
  let alleLimits = []; // Einträge ohne den Filter nach Limit, für die Auswertung
  let jeRichtung = new Map();

  bindeSymbole(karte);
  fuegeEbenenHinzu(karte);
  const ausrichtung = erstelleAusrichtung(karte, daten, () => zeichneKarte());
  const detail = erstelleDetail({
    manifest,
    beiSchliessen: () => { setzeAuswahl(karte, null); merkeLink(); },
    beiWechsel: merkeLink,
  });
  const legende = erstelleStellenLegende({ daten, zustand, geaendert: () => zeichne() });
  const popup = bindeHover(karte, {
    daten,
    winkelVon: ausrichtung.winkelVon,
    aktiv: () => aktiv,
    gibEintrag: (r) => jeRichtung.get(r),
    gibKennzahl: () => zustand.kennzahl,
    gibRand: (punkt) => platz.popupRand(punkt),
  });

  function zaehle() {
    const imAusschnitt = platz.ausschnitt();
    const sichtbar = ({ stelle }) => imAusschnitt([stelle.lon, stelle.lat]);
    legende.zeichneZahlen({
      stufen: zaehleStufen(eintraege.filter(sichtbar)),
      auswertung: auswertung(alleLimits.filter(sichtbar), daten.limits),
      stellen: new Set(eintraege.map((e) => e.stelle)).size,
      richtungen: eintraege.length,
    });
  }

  const zeichneKarte = () => setzeStellen(karte, features(daten, eintraege, zustand, ausrichtung.winkelVon));

  let nr = 0;
  function zeichne() {
    alleLimits = ansicht(daten, zustand, { ohneLimitfilter: true });
    eintraege = alleLimits.filter((e) => zustand.limits.has(e.m.gruppe));
    jeRichtung = new Map(eintraege.map((e) => [e.richtung, e]));
    zeichneKarte();
    zaehle();
    merkeLink();
    document.documentElement.dataset.gezeichnet = String(++nr);
  }

  /** Seitenleiste öffnen: die gezeigte Messung der Richtung, sonst ihre jüngste (oder `jahr`). */
  function oeffne(richtung, { jahr = null, sofort = false } = {}) {
    const m = richtung.messungen.find((x) => x.jahr === jahr) ?? jeRichtung.get(richtung)?.m
      ?? juengste(richtung, zustand.jahre) ?? richtung.messungen.at(-1);
    detail.zeige(m);
    setzeAuswahl(karte, richtung.stelle);
    platz.waehle([richtung.stelle.lon, richtung.stelle.lat], { sofort });
    merkeLink();
  }

  return {
    daten, zustand, detail, ausrichtung, oeffne, zeichne, zaehle,
    eintraege: () => eintraege,
    zeige(an) {
      aktiv = an;
      zeigeStellen(karte, an);
      if (an) return;
      popup.remove();
      detail.schliesse();
    },
    klick(punkt) {
      popup.remove(); // was das Kärtchen zeigte, steht gleich in der Seitenleiste
      const ziel = treffer(karte, punkt, daten, ausrichtung.winkelVon);
      if (ziel) oeffne(ziel.richtung); else detail.schliesse();
    },
    uebersetze() {
      popup.remove();
      legende.uebersetze();
      zeichne();
      detail.aktualisiere();
    },
    rahmen() {
      const [lon, lat] = ["lon", "lat"].map((k) => daten.stellen.map((s) => s[k]));
      return [[Math.min(...lon), Math.min(...lat)], [Math.max(...lon), Math.max(...lat)]];
    },
    link(lage) {
      const m = detail.messung;
      return kodiere(zustand, standard, lage, m && {
        stelle: detail.stelle.id,
        ziel: m.richtung === detail.stelle.richtungen[0] ? null : m.richtung.ziel,
        jahr: m === juengste(m.richtung, zustand.jahre) ? null : m.jahr,
      });
    },
    /** Zustand aus dem Hash; liefert, was zu öffnen ist: { ort, oeffne } oder null. */
    lies(hash) {
      const { zustand: neu, auswahl } = dekodiere(hash, standard);
      Object.assign(zustand, neu);
      legende.zeichne();
      const s = auswahl && daten.stellen.find((x) => x.id === auswahl.stelle);
      if (!s) return null;
      const r = s.richtungen.find((x) => x.ziel === auswahl.ziel) ?? s.richtungen[0];
      return { ort: [s.lon, s.lat], zoom: 11, oeffne: () => oeffne(r, { jahr: auswahl.jahr, sofort: true }) };
    },
  };
}
