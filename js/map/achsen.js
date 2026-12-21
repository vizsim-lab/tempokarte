// achsen.js — die Achse der Autobahn an einer Zählstelle, aus den Linien der Hintergrundkarte.
//
// Die Daten kennen die Fahrtrichtung nur ungefähr (Peilung zum Fernziel, pipeline
// tempokarte.richtung). Damit die Trennlinie der Halbkreise auf der gezeichneten Straße liegt, sucht
// die Karte die nächste Autobahn und dreht das Zeichen auf deren Verlauf; welche der beiden
// Richtungen gemeint ist, entscheidet weiter das Fernziel. REIN, getestet in tests/unit/achsen.test.js.

const GRAD_IN_METER = 111_320;

/** Punkte einer Linie in Metern um `mitte` (für Entfernungen unter ein paar Kilometern genau genug). */
function lokal(linie, [lon, lat]) {
  const k = Math.cos((lat * Math.PI) / 180) * GRAD_IN_METER;
  return linie.map(([x, y]) => [(x - lon) * k, (y - lat) * GRAD_IN_METER]);
}

/** Nächster Punkt einer Linie zum Ursprung: { abstand, i (Segment), p } */
function lotfuss(punkte) {
  let best = null;
  for (let i = 0; i + 1 < punkte.length; i += 1) {
    const [ax, ay] = punkte[i];
    const dx = punkte[i + 1][0] - ax;
    const dy = punkte[i + 1][1] - ay;
    const n = dx * dx + dy * dy;
    const u = n === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / n));
    const p = [ax + u * dx, ay + u * dy];
    const abstand = Math.hypot(...p);
    if (!best || abstand < best.abstand) best = { abstand, i, p };
  }
  return best;
}

/** Punkt auf der Linie, `weit` Meter ab dem Lotfuß (schritt +1: vorwärts, -1: rückwärts). */
function gehe(punkte, { i, p }, weit, schritt) {
  let ort = p;
  let rest = weit;
  for (let k = schritt > 0 ? i + 1 : i; k >= 0 && k < punkte.length; k += schritt) {
    const d = Math.hypot(punkte[k][0] - ort[0], punkte[k][1] - ort[1]);
    if (d >= rest) {
      const u = d === 0 ? 0 : rest / d;
      return [ort[0] + u * (punkte[k][0] - ort[0]), ort[1] + u * (punkte[k][1] - ort[1])];
    }
    rest -= d;
    ort = punkte[k];
  }
  return ort;
}

/**
 * Winkel der nächsten Linie (Grad ab Norden, 0 bis unter 180) oder null.
 * `spanne`: Die Achse ist die Sehne über so viele Meter beiderseits des Punkts – so lang wie das
 * Zeichen, damit ein Knick im Vektor es nicht verdreht. `hoechstens`: weiter weg gilt keine Linie.
 */
export function achse(punkt, linien, { spanne = 200, hoechstens = 1500 } = {}) {
  let best = null;
  for (const linie of linien) {
    const punkte = lokal(linie, punkt);
    const f = lotfuss(punkte);
    if (f && f.abstand <= hoechstens && (!best || f.abstand < best.f.abstand)) best = { f, punkte };
  }
  if (!best) return null;
  const [ax, ay] = gehe(best.punkte, best.f, spanne, -1);
  const [bx, by] = gehe(best.punkte, best.f, spanne, 1);
  if (ax === bx && ay === by) return null;
  return ((Math.atan2(bx - ax, by - ay) * 180) / Math.PI + 360) % 180;
}

/** Von den beiden Richtungen der Achse die, die näher an `winkel` (zum Fernziel) liegt. */
export function fahrtrichtung(winkel, achsenwinkel) {
  if (achsenwinkel == null) return winkel ?? 0;
  if (winkel == null) return achsenwinkel;
  const abweichung = Math.abs(((winkel - achsenwinkel + 540) % 360) - 180);
  return abweichung <= 90 ? achsenwinkel : achsenwinkel + 180;
}

/** Auf welcher Hälfte des Zeichens liegt der Zeiger? 0 = rechts der Fahrtrichtung, 1 = links. */
export function haelfte(dx, dy, winkel) {
  const w = (winkel * Math.PI) / 180;
  return dx * Math.cos(w) + dy * Math.sin(w) >= 0 ? 0 : 1; // Bildschirm: y nach unten
}
