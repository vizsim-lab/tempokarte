// laden.js — Kartendaten holen: manifest.json und index.json beim Start, details/N.json erst beim
// Klick auf eine Stelle, das Straßennetz erst mit seiner Ansicht (Aufbau:
// pipeline/src/tempokarte/site.py).
const BASIS = "./data/";
const cache = new Map();

async function json(pfad) {
  const r = await fetch(BASIS + pfad);
  if (!r.ok) throw new Error(`${pfad}: HTTP ${r.status}`);
  return r.json();
}

export async function ladeStart() {
  const manifest = await json("manifest.json");
  return { manifest, index: await json(manifest.dateien.index) };
}

/** Straßennetz einer Quelle der Familie „strecke“, noch gepackt (js/data/netz.js, entpacke). */
export const ladeNetz = (quelle) => json(quelle.datei);

/** Details einer Chunk-Datei (zwischengespeichert; nach einem Fehler beim nächsten Mal neu). */
export function ladeDetails(manifest, chunk) {
  if (!cache.has(chunk)) {
    cache.set(chunk, json(manifest.dateien.details.replace("{n}", String(chunk))).catch((e) => {
      cache.delete(chunk);
      throw e;
    }));
  }
  return cache.get(chunk);
}
