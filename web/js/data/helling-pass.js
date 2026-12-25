// Schiffspass und Gruß zwischen Helling und Hafenmeister. Reine Rechnung, ohne DOM, ohne Abhängigkeiten.
// Gedacht als web/js/data/helling-pass.js in Hafenmeister. Gegenstück in Helling: js/nachbar.js (passVon, grussLesen).
//
//   HL-…  Schiffspass: ein in Helling gebautes Schiff (Typ, Anstrich, Sterne, Werft, Bautag, Nummer, Name)
//   HG-…  Gruß: Antwort aus Hafenmeister, wenn dieses Schiff festgemacht hat (Nummer, Anker, Hafenstufe)
//
// Bits, Base32 und CRC-15 sind dieselben wie in data/hafencode.js. Die Prüfsumme steht immer am Ende,
// davor dürfen spätere Versionen Felder anhängen, ohne dass alte Leser scheitern.
// Reihenfolgen nie umsortieren, Neues nur hinten anhängen.

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const SCHIFFE = ['ruderboot', 'kinderjolle', 'holzjolle', 'kutter', 'motorboot', 'yacht', 'schlepper', 'retter', 'faehre', 'container', 'gastanker', 'megayacht', 'expedition', 'grosssegler', 'kreuzfahrt'];
export const ANSTRICH = ['white', 'blue', 'greenDark', 'red', 'navy', 'yellow', 'wood'];
export const WERFTEN = [null, 'Bootsschuppen am See', 'Bootswerft an der Förde', 'Stahlwerft am Hafen', 'Großwerft am Tiefwasser', 'Kreuzfahrtwerft an der Küste'];
const ABC = ' abcdefghijklmnopqrstuvwxyzäöüßABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜ0123456789.,-\'’&!?éèêáàâåæøñçóòôíúÉÈÁÀÅÆØ';

export const GRUND_TEXT = {
  leer: 'Füge den Schiffspass ein. Er beginnt mit HL.',
  form: 'Das ist kein Schiffspass. Er beginnt mit HL, danach kommen Ziffern und Buchstaben.',
  zeichen: 'In dem Pass steht ein Zeichen, das es dort nicht gibt. Tippfehler?',
  kurz: 'Der Pass ist unvollständig. Fehlt am Ende etwas?',
  summe: 'Der Pass stimmt nicht. Vermutlich ein Tippfehler, bitte noch einmal vergleichen.',
  neuer: 'Dieser Pass kommt aus einer neueren Version von Helling.',
};

function crc15(bits) {
  let c = 0;
  for (const b of bits) { const oben = ((c >> 14) & 1) ^ b; c = (c << 1) & 0x7fff; if (oben) c ^= 0x4599; }
  return c;
}

function lese(eingabe, vorsatz, feld) {
  let t = typeof eingabe === 'string' ? eingabe.slice(0, 4000).trim() : '';
  if (!t) throw new Error('leer');
  const link = new RegExp(`[?&#]${feld}=([^&#\\s]*)`, 'i').exec(t);      // ganze Adresse erlaubt
  if (link) { try { t = decodeURIComponent(link[1]); } catch { throw new Error('zeichen'); } }
  t = t.toUpperCase().replace(/[\s\-_.·]/gu, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  const vor = vorsatz.replace(/L/g, '1');                                 // aus HL wird beim Säubern H1
  if (!t.startsWith(vor)) throw new Error('form');
  const kern = t.slice(vor.length);
  if (kern.length < 8) throw new Error('kurz');
  if (kern.length > 200) throw new Error('form');
  const bits = [];
  for (const z of kern) { const v = ALPHABET.indexOf(z); if (v < 0) throw new Error('zeichen'); for (let j = 4; j >= 0; j--) bits.push((v >> j) & 1); }
  for (let fuell = 0; fuell < 5; fuell++) {
    const ende = bits.length - fuell - 15;
    if (ende < 8 || bits.slice(bits.length - fuell).some((b) => b)) break;
    const summe = bits.slice(ende, ende + 15).reduce((s, b) => s * 2 + b, 0);
    if (summe !== crc15(bits.slice(0, ende))) continue;
    let pos = 0;
    return (n) => { if (pos + n > ende) throw new Error('kurz'); let v = 0; for (let i = 0; i < n; i++) v = v * 2 + bits[pos++]; return v; };
  }
  throw new Error('summe');
}

function schreibe(vorsatz, felder) {
  const bits = [];
  const zahl = (v, n) => { if (!Number.isInteger(v) || v < 0 || v >= 2 ** n) throw new Error(`Wert ${v} passt nicht in ${n} Bit`); for (let i = n - 1; i >= 0; i--) bits.push(Math.floor(v / 2 ** i) % 2); };
  for (const [v, n] of felder) zahl(v, n);
  zahl(crc15(bits.slice()), 15);
  while (bits.length % 5) bits.push(0);
  let t = '';
  for (let i = 0; i < bits.length; i += 5) t += ALPHABET[bits[i] * 16 + bits[i + 1] * 8 + bits[i + 2] * 4 + bits[i + 3] * 2 + bits[i + 4]];
  return `${vorsatz}-${t.match(/.{1,4}/g).join('-')}`;
}

/**
 * Schiffspass lesen. { ok: true, schiff: { typ, anstrich, sterne 1..5, werft 1..5, bautag, nummer, name } }
 * oder { ok: false, grund, text }. Der Name ist fremde Eingabe: nur als Text zeigen (textContent).
 */
export function passLesen(eingabe) {
  try {
    const z = lese(eingabe, 'HL', 'schiff');
    if (z(4) > 1) throw new Error('neuer');
    const typ = SCHIFFE[z(5)], anstrich = ANSTRICH[z(4)], sterne = z(3), werft = z(3), bautag = z(14), nummer = z(20), n = z(5);
    if (!typ || !anstrich || sterne < 1 || sterne > 5 || werft < 1 || werft > 5 || n > 24) throw new Error('form');
    let name = '';
    for (let i = 0; i < n; i++) { const c = [...ABC][z(7)]; if (!c) throw new Error('form'); name += c; }
    return { ok: true, schiff: { typ, anstrich, sterne, werft, bautag, nummer, name: name.trim() || 'Ohne Namen' } };
  } catch (err) {
    const grund = GRUND_TEXT[err.message] ? err.message : 'form';
    return { ok: false, grund, text: GRUND_TEXT[grund] };
  }
}

/** Gruß für Helling: nummer aus dem Pass, anker 1 bis 5 (halbe und Zehntel erlaubt), stufe des Hafens. */
export function grussVon({ nummer, anker, stufe }) {
  return schreibe('HG', [[1, 4], [nummer, 20], [Math.min(50, Math.max(10, Math.round(anker * 10))), 6], [Math.min(31, Math.max(1, Math.round(stufe))), 5]]);
}
