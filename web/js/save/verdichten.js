// Schlanker Spielstand (W2-33, Welle 1 speichern B4): Boote stehen ohne die Werte im Speicher, die ohnehin
// aus ihrer Bootsart und ihrem Modell folgen (Name, Größe, Art, Motor ...) oder die noch auf dem Startwert
// stehen (makeBoat in regeln/ankuenfte.js). Beim Laden kommen genau diese Werte zurück.
//
// Verlustfrei: Ein Wert fällt nur weg, wenn er genau dem Wert entspricht, der beim Laden wieder eingesetzt wird.
// Fehlte ein Feld im Boot schon vorher (ältere Boote, Sonderfälle), merkt sich das Boot das in _f, damit es
// beim Laden nicht plötzlich einen Startwert bekommt (paid: undefined heißt "bezahlt", false "offen").
// Ein verdichtetes Boot trägt _v: 1. Boote ohne _v (alte Stände, Werkzeuge ohne Verdichter) bleiben, wie sie sind.
//
// Länge, Breite und Tiefgang bleiben immer im Stand: Sie entscheiden, ob ein Boot in seine Box passt, und
// sollen sich nicht ändern, wenn später einmal die Maße eines Modells in den Daten angepasst werden.
// id, status, typeId und modelId bleiben ebenfalls (state.js prüft sie, ohne sie lässt sich nichts ableiten).
//
// Angemeldet von bridge.js über save/storage.js setzeVerdichter(); ohne Anmeldung speichert storage.js alles.

const BLEIBT = new Set(['id', 'status', 'typeId', 'modelId', 'length', 'beam', 'draft']);
const MARKE = '_v';
const FEHLT = '_f';

const kopie = (v) => (v !== null && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v);

function gleich(a, b) {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * Packer für save/storage.js. ctx: Regel-Kontext (typeById), makeBoat: Startwerte eines Boots.
 * Gibt { packen(spiel), entpacken(spiel) } zurück; beide arbeiten auf Kopien und ändern das Original nicht.
 */
export function verdichter(ctx, makeBoat) {
  const start = makeBoat({});

  // Werte, die beim Laden für dieses Boot wieder eingesetzt würden
  function erwartet(b) {
    const ref = { ...start };
    const t = ctx?.typeById?.[b.typeId];
    if (t) {
      const m = b.modelId != null ? t.models?.find((x) => x.id === b.modelId) : null;
      ref.name = m ? m.name : t.name;
      ref.size = t.size;
      ref.kind = t.kind;
      ref.motor = t.motor;
      ref.special = t.special;
      ref.dayVisitors = t.dayVisitors;
    }
    return ref;
  }

  function bootPacken(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b) || b[MARKE]) return b;
    const ref = erwartet(b);
    const aus = {};
    for (const [k, v] of Object.entries(b)) {
      if (BLEIBT.has(k) || !(k in ref) || !gleich(v, ref[k])) aus[k] = v;
    }
    const fehlt = Object.keys(ref).filter((k) => !BLEIBT.has(k) && !(k in b));
    aus[MARKE] = 1;
    if (fehlt.length) aus[FEHLT] = fehlt;
    return aus;
  }

  function bootEntpacken(b) {
    if (!b || typeof b !== 'object' || Array.isArray(b) || b[MARKE] !== 1) return b;
    const fehlt = new Set(Array.isArray(b[FEHLT]) ? b[FEHLT] : []);
    const ref = erwartet(b);
    const aus = {};
    for (const [k, v] of Object.entries(ref)) if (!BLEIBT.has(k) && !fehlt.has(k)) aus[k] = kopie(v);
    for (const [k, v] of Object.entries(b)) if (k !== MARKE && k !== FEHLT) aus[k] = v;
    return aus;
  }

  const ueberBoote = (spiel, fn) => {
    if (!spiel || typeof spiel !== 'object') return spiel;
    const neu = { ...spiel };
    if (spiel.boats && typeof spiel.boats === 'object' && !Array.isArray(spiel.boats)) {
      neu.boats = Object.fromEntries(Object.entries(spiel.boats).map(([id, b]) => [id, fn(b)]));
    }
    if (Array.isArray(spiel.upcoming)) neu.upcoming = spiel.upcoming.map((b) => (b && typeof b === 'object' ? fn(b) : b));
    return neu;
  };

  return {
    packen: (spiel) => ueberBoote(spiel, bootPacken),
    entpacken: (spiel) => ueberBoote(spiel, bootEntpacken),
    bootPacken,
    bootEntpacken,
  };
}
