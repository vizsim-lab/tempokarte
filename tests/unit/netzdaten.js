// Ein kleines Straßennetz im Aufbau von strecke/<code>.json, für Unit- und Browser-Tests. `packe`
// schreibt es wie pipeline/src/tempokarte/netzdatei.py.
const zeichen = (v) => (!v ? " " : String.fromCharCode(v < 92 ? v + 35 : v + 69));

function polylinie(linie) {
  let [text, lat0, lon0] = ["", 0, 0];
  const plus = (d) => {
    let v = d < 0 ? ~(d << 1) : d << 1;
    while (v >= 32) { text += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; }
    text += String.fromCharCode(v + 63);
  };
  for (const [lon, lat] of linie.map((p) => p.map((x) => Math.round(x * 1e5)))) {
    plus(lat - lat0);
    plus(lon - lon0);
    [lat0, lon0] = [lat, lon];
  }
  return text;
}

/** [{ id, linie, strasse, klasse, einbahn, regel, mittel: {Stunde: km/h}, v85 }] -> Datei */
export function packe(abschnitte) {
  const strassen = [...new Set(abschnitte.map((a) => a.strasse).filter(Boolean))].sort();
  const regeln = [...new Set(abschnitte.map((a) => JSON.stringify(a.regel)))];
  const stunden = (je) => Array.from({ length: 24 }, (_, h) => zeichen(typeof je === "function" ? je(h) : je[h])).join("");
  return {
    version: 2, n: abschnitte.length, strassen, regeln: regeln.map((r) => JSON.parse(r)),
    id: abschnitte.map((a) => a.id).join(""),
    linien: abschnitte.map((a) => polylinie(a.linie)),
    strasse: abschnitte.map((a) => strassen.indexOf(a.strasse)),
    regel: abschnitte.map((a) => regeln.indexOf(JSON.stringify(a.regel))),
    klasse: abschnitte.map((a) => (a.einbahn ? a.klasse.toUpperCase() : a.klasse)).join(""),
    mittel: abschnitte.map((a) => stunden(a.mittel)).join(""),
    v85: abschnitte.map((a) => stunden(a.v85)).join(""),
  };
}

const NACHTS = { limit: 50, stunden: [30, 22, 6] };
const HAUPT = [[13.4, 52.5], [13.405, 52.5], [13.41, 52.5]]; // 678 m nach Osten
export const ABSCHNITTE = [
  { id: "haupt00", linie: HAUPT, strasse: "Ringstraße", klasse: "h", regel: NACHTS, mittel: (h) => (h < 6 ? 44 : 32), v85: (h) => (h < 6 ? 52 : 48) },
  { id: "haupt01", linie: HAUPT.toReversed(), strasse: "Ringstraße", klasse: "h", regel: NACHTS, mittel: { 14: 28, 23: 40 }, v85: { 14: 40, 23: 41 } },
  { id: "neben00", linie: [[13.4, 52.5], [13.4, 52.504]], strasse: "Beispielweg", klasse: "n", einbahn: true, regel: { limit: 30 }, mittel: { 14: 18 }, v85: { 14: 31 } },
  { id: "autob00", linie: [[13.38, 52.49], [13.4, 52.49]], klasse: "a", einbahn: true, regel: { limit: 80 }, mittel: { 14: 78, 3: 92 }, v85: { 14: 101, 3: 123 } },
  { id: "schule0", linie: [[13.41, 52.5], [13.42, 52.5]], strasse: "Schulstraße", klasse: "n", regel: { limit: 50, zeitweise: "30 @ (Mo-Fr 07:00-17:00)" }, mittel: { 14: 26 }, v85: { 14: 36 } },
  { id: "leer000", linie: [[13.42, 52.5], [13.42, 52.51]], klasse: "n", regel: {}, mittel: { 14: 24 }, v85: { 14: 33 } },
];
export const NETZ = packe(ABSCHNITTE);
