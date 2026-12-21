// Kleine Kartendaten für die Unit-Tests, im Aufbau von index.json: drei Stellen, fünf Richtungen.
export const INDEX = {
  version: 2,
  quellen: ["test"],
  stellen: {
    felder: ["id", "quelle", "kennung", "name", "strasse", "land", "lon", "lat", "chunk"],
    werte: [
      ["test:1", 0, "0001", "Nord", "A 7", "NI", 10, 52, 0],
      ["test:2", 0, "0002", "Süd", "A 8", "BW", 9, 48, 0],
      ["test:3", 0, "0003", "Alt", "A 9", "BY", 11, 49, 0],
    ],
  },
  richtungen: {
    felder: ["stelle", "ziel", "nahziel", "winkel", "zaehlkarte"],
    werte: [
      [0, "Hamburg", "AS A", 5, "bast_kfz:0001-1"], [0, "Kassel", "AS B", 185, null],
      [1, "Ulm", null, 100, null], [1, "Karlsruhe", null, 280, null], [2, "Nürnberg", null, 170, null],
    ],
  },
  messungen: {
    felder: ["richtung", "jahr", "limit", "art", "zusatz", "tempo", "v85", "ueber", "bezug", "fahrbahn", "neigung",
      "ballungsraum", "lkw_uev", "unvollstaendig"],
    werte: [
      [0, 2014, null, "fest", null, 130.0, 152.0, 48.0, 130, "gerade", "eben", 0, "nein", 0],
      [0, 2024, 130, "anlage", null, 122.0, 138.0, 30.0, 130, "gerade", "eben", 0, "ja", 0],
      [1, 2024, null, "fest", null, 126.0, 147.0, 40.0, 130, "gerade", "eben", 0, "nein", 0],
      [2, 2024, 120, "zeitweise", "8–20 Uhr", 118.0, 135.0, null, null, "kurvig", "steigung", 1, "zeitweise", 0],
      [3, 2024, 130, "fest", null, 116.0, null, null, 130, "kurvig", "kuppe", 1, null, 1],
      [4, 2013, 80, "fest", "wegen Straßenschäden", 84.0, 96.0, 62.0, 80, "gerade", null, null, "nein", 0],
    ],
  },
};
