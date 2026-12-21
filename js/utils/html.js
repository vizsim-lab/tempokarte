// html.js — Text für HTML entschärfen. REIN. Alles, was aus Daten oder Antworten fremder Dienste kommt
// (Namen, Ziele, Hinweise, Fehlermeldungen), geht nur durch esc() ins HTML.
const ERSATZ = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ERSATZ[c]);
