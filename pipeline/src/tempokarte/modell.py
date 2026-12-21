"""Das gemeinsame Schema. Messstellen: Stelle -> Richtungen -> Messungen (`Bestand`). Fahrten über
Abschnitte (FCD): `Netz` aus Abschnitten mit Werten je Stunde. Jeder Adapter liefert eins von
beiden, `site.py` macht daraus die Kartendaten."""

from __future__ import annotations

from dataclasses import dataclass, field

from tempokarte.osm import Limitregel

# Wann gilt das Limit? `anlage`: eine Verkehrsbeeinflussungsanlage kann zeitweise niedriger
# schalten; `zeitweise`: nur zu bestimmten Uhrzeiten; `naesse`: nur bei Nässe
LIMIT_ARTEN = ("fest", "anlage", "zeitweise", "naesse")
RICHTGESCHWINDIGKEIT = 130


@dataclass(frozen=True)
class Limit:
    """`wert` in km/h, None = kein Tempolimit; `zusatz`: Uhrzeit oder Lage („50 m vor Tempo 100“)"""

    wert: int | None
    art: str = "fest"
    zusatz: str | None = None

    def __post_init__(self) -> None:
        if self.art not in LIMIT_ARTEN:
            raise ValueError(f"Limit-Art {self.art!r} – erlaubt: {', '.join(LIMIT_ARTEN)}")
        if self.art in ("zeitweise", "naesse") and self.wert is None:
            raise ValueError(f"Limit-Art {self.art} braucht einen Wert")

    @property
    def bezug(self) -> int | None:
        """Woran „zu schnell“ gemessen wird: das Limit, ohne Limit die Richtgeschwindigkeit. None,
        wenn das Limit nur zeitweise gilt – ein Tageswert hat dann keinen einen Bezug."""
        if self.art in ("zeitweise", "naesse"):
            return None
        return RICHTGESCHWINDIGKEIT if self.wert is None else self.wert


@dataclass
class Messung:
    jahr: int
    limit: Limit
    limit_text: str  # wie in der Quelle
    tempo: float  # mittlere Geschwindigkeit in km/h
    streuung: float | None = None  # Standardabweichung in km/h
    v85: float | None = None
    ueber: float | None = None  # Anteil über dem Bezug in %
    ueber20: float | None = None  # Anteil über dem Bezug + 20 km/h in %
    ueber_quelle: bool = False  # True: der Anteil steht so in der Quelle, sonst aus den Klassen
    klassen: list[int] | None = None  # Fahrzeuge je Klasse (kennwerte.KLASSEN)
    fahrzeuge_tag: int | None = None
    unvollstaendig: float | None = None  # Anteil der Fahrzeuge in den Klassen, wenn zu klein
    zeitraum: str | None = None  # berücksichtigte Monate
    fahrstreifen: int | None = None
    fahrbahn: str | None = None  # gerade | kurvig
    neigung: str | None = None  # eben | steigung | kuppe
    ballungsraum: bool | None = None
    lkw_ueberholverbot: str | None = None  # ja | nein | zeitweise
    lkw_ueberholverbot_text: str | None = None
    hinweise: list[str] = field(default_factory=list)


@dataclass
class Richtung:
    ziel: str  # Fernziel
    nahziel: str | None = None
    winkel: int | None = None  # ungefähre Fahrtrichtung in Grad (0 = Norden, im Uhrzeigersinn)
    messungen: list[Messung] = field(default_factory=list)


@dataclass
class Stelle:
    id: str  # "<code>:<Nummer der Quelle>", unveränderlich (Permalink)
    quelle: str
    kennung: str
    name: str
    strasse: str
    land: str
    lon: float
    lat: float
    richtungen: list[Richtung] = field(default_factory=list)
    # Fernziel -> Kennung derselben Richtung in der Zählkarte (Link in der Detailansicht)
    verweise: dict[str, str] = field(default_factory=dict)


@dataclass
class Bestand:
    stellen: list[Stelle]
    bericht: list[str]  # was beim Lesen auffiel, für das Protokoll


@dataclass
class Abschnitt:
    """Ein Stück Straße in EINER Fahrtrichtung mit Werten je Stunde des Tages."""

    id: str  # unveränderlich (Permalink)
    linie: list[tuple[float, float]]  # (Länge, Breite), in Fahrtrichtung
    strasse: str | None
    klasse: str  # autobahn | haupt | neben (tempokarte.osm)
    einbahn: bool
    regel: Limitregel
    mittel: list[int]  # km/h je Stunde 0–23, 0 = nicht gemessen
    v85: list[int]


@dataclass
class Netz:
    abschnitte: list[Abschnitt]
    bericht: list[str]
