// Eine Vektorkachel (Mapbox Vector Tile 2.1) mit genau einer Linie: Ebene „transportation“, class =
// motorway. Von Hand kodiert, damit die Tests weder Netz noch ein weiteres Paket brauchen.
const varint = (n) => {
  const b = [];
  let v = n >>> 0;
  while (v > 127) { b.push((v & 127) | 128); v >>>= 7; }
  return [...b, v];
};
const feld = (nr, bytes) => [...varint((nr << 3) | 2), ...varint(bytes.length), ...bytes]; // mit Länge
const zahl = (nr, n) => [...varint(nr << 3), ...varint(n)];
const text = (s) => [...Buffer.from(s)];
const zickzack = (n) => (n << 1) ^ (n >> 31);

export function kachel(z, x, y, linie) {
  const weite = 4096;
  const punkte = linie.map(([lon, lat]) => {
    const s = Math.sin((lat * Math.PI) / 180);
    const px = ((lon / 360 + 0.5) * 2 ** z - x) * weite;
    const py = ((0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 2 ** z - y) * weite;
    return [Math.round(px), Math.round(py)];
  });
  const da = ([a, b]) => a > -weite && a < 2 * weite && b > -weite && b < 2 * weite;
  if (!punkte.some(da)) return Buffer.alloc(0);
  const geometrie = [];
  let [cx, cy] = [0, 0];
  punkte.forEach(([a, b], i) => {
    if (i === 0) geometrie.push(...varint((1 << 3) | 1)); // MoveTo, 1×
    if (i === 1) geometrie.push(...varint(((punkte.length - 1) << 3) | 2)); // LineTo, n×
    geometrie.push(...varint(zickzack(a - cx)), ...varint(zickzack(b - cy)));
    [cx, cy] = [a, b];
  });
  const objekt = [...feld(2, [0, 0]), ...zahl(3, 2), ...feld(4, geometrie)]; // class = motorway, Linie
  const ebene = [...feld(1, text("transportation")), ...feld(2, objekt), ...feld(3, text("class")),
    ...feld(4, feld(1, text("motorway"))), ...zahl(5, weite), ...zahl(15, 2)];
  return Buffer.from(feld(3, ebene));
}
