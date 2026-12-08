// Namen, die von der Küste abhängen (P85 Teil 3, docs/zusammenspiel.md, Abschnitt "Ausbauten je Küste").
//
// Der Ausbau zu Stufe 3 heißt "Durchstich zur Ostsee", weil der Hafen auf der ersten Karte (Küste 1, Nehrung)
// hinter einer Nehrung liegt. Auf den meisten der 15 Küsten liegt der Hafen aber schon am offenen Wasser:
// Dort sticht der Ausbau nichts durch, er baut Molen und Wellenbrecher vor den Hafen. Die Wirkung im Spiel
// ist dieselbe (Einfahrt 4 m tief für L-Yachten, mehr Plätze, nächste Stufe), nur Name und Bild stimmen dann.
// Welche Art gilt, rechnet render/landschaft/formen.js (engpassArt) aus der Landschaft und meldet es hier an;
// ohne Landschaft (Node, Regeltests) gilt die Nehrung wie bisher.
import { ECONOMY } from './economy.js';
import { tr as tr_ } from '../i18n.js';

let quelle = () => 'durchstich';
let nrQuelle = () => 1;
let revier = 'ostsee';

// Stufe 1 und 2 an der Ostsee (Kartenprüfung 29.11.2026): "am See" stimmt nur, wo eine Nehrung einen See
// abschließt (engpassArt 'durchstich'). An offenen Küsten liegt der Steg an der Förde, im Bodden, hinter dem
// Haken usw. stufe1/stufe2: Namen der Stufen, im: wo ein Bojenfeld liegt ("Bojenfeld im See").
const OFFEN = {
  1: { stufe1: tr_('Bootssteg an der Lagune'), stufe2: tr_('Dorfhafen an der Lagune'), im: tr_('in der Lagune') },
  2: { stufe1: tr_('Bootssteg in der Bucht'), stufe2: tr_('Dorfhafen in der Bucht'), im: tr_('in der Bucht') },
  3: { stufe1: tr_('Bootssteg an der Mündung'), stufe2: tr_('Dorfhafen an der Mündung'), im: tr_('in der Mündung') },
  4: { stufe1: tr_('Bootssteg am Bodden'), stufe2: tr_('Dorfhafen am Bodden'), im: tr_('im Bodden') },
  5: { stufe1: tr_('Bootssteg in den Schären'), stufe2: tr_('Schärenhafen'), im: tr_('zwischen den Schären') },
  6: { stufe1: tr_('Bootssteg unterm Kliff'), stufe2: tr_('Dorfhafen an der Steilküste'), im: tr_('vor dem Kliff') },
  7: { stufe1: tr_('Bootssteg am Priel'), stufe2: tr_('Dorfhafen am Priel'), im: tr_('im Priel') },
  8: { stufe1: tr_('Bootssteg an der Förde'), stufe2: tr_('Dorfhafen an der Förde'), im: tr_('in der Förde') },
  9: { stufe1: tr_('Bootssteg hinter dem Haken'), stufe2: tr_('Dorfhafen hinter dem Haken'), im: tr_('hinter dem Haken') },
  10: { stufe1: tr_('Bootssteg auf der Insel'), stufe2: tr_('Inselhafen'), im: tr_('im Sund') },
  11: { stufe1: tr_('Bootssteg am Sund'), stufe2: tr_('Dorfhafen am Sund'), im: tr_('im Sund') },
  12: { stufe1: tr_('Bootssteg in der Bucht'), stufe2: tr_('Dorfhafen in der Bucht'), im: tr_('in der Bucht') },
  14: { stufe1: tr_('Bootssteg in der Bucht'), stufe2: tr_('Dorfhafen in der Bucht'), im: tr_('in der Bucht') },
  15: { stufe1: tr_('Bootssteg in der Bucht'), stufe2: tr_('Dorfhafen in der Bucht'), im: tr_('in der Bucht') },
};
// Küsten, auf denen engpassArt 'durchstich' misst, wo aber kein See liegt: Shilshole Bay (13) hat links und
// rechts des Seegatts einen Steinwall; der Ausbau weitet eine schon vorhandene Lücke (Karten 13 bis 15, 29.11.).
const SONDER = {
  13: { stufe1: tr_('Bootssteg in der Bucht'), stufe2: tr_('Dorfhafen in der Bucht'), im: tr_('in der Bucht'),
    ausbau2: tr_('Einfahrt im Wellenbrecher'), stufe3: tr_('Hafen hinter dem Wellenbrecher') },
};
const OFFEN_SONST = { stufe1: tr_('Bootssteg an der Küste'), stufe2: tr_('Dorfhafen an der Küste'), im: tr_('vor dem Hafen') };

/** Revier des Spiels (features/gezeiten.js meldet es): an der Nordsee heißen Stufe 3 und ihr Ausbau anders. */
export function setzeRevier(r) { revier = r === 'nordsee' ? 'nordsee' : 'ostsee'; }

/** Revier des laufenden Spiels ('ostsee' oder 'nordsee'). */
export function aktuellesRevier() { return revier; }
const NAMEN_NORDSEE = ECONOMY.nordsee?.schleuse?.namen ?? null;
const STUFEN_NORDSEE = ECONOMY.nordsee?.stufenNamen ?? {};

/** formen.js: Funktion, die 'durchstich' (Nehrung am Engpass) oder 'einfahrt' (offenes Wasser) liefert. */
export function engpassQuelle(f) { quelle = f; }

/** 'durchstich' oder 'einfahrt' für die aktuelle Küste. */
export function engpassArt() {
  try { return quelle() === 'einfahrt' ? 'einfahrt' : 'durchstich'; } catch { return 'durchstich'; }
}

const offen = () => engpassArt() === 'einfahrt';

/** formen.js: Funktion, die die Nummer der Küstenform liefert (1 bis 15). */
export function kuesteQuelle(f) { nrQuelle = f; }

/** Nummer der aktuellen Küstenform (ohne Landschaft 1). */
export function kuesteNr() {
  try { const n = Number(nrQuelle()); return Number.isFinite(n) ? n : 1; } catch { return 1; }
}

const sonder = () => (revier === 'nordsee' ? null : SONDER[kuesteNr()] ?? null);
const offenNamen = () => OFFEN[kuesteNr()] ?? OFFEN_SONST;

/** Wo das Wasser vor den Stegen liegt, für Texte wie "Muringbojen im See": "im See", "in der Förde" ... */
export function gewaesserIm() { return sonder()?.im ?? (offen() ? offenNamen().im : tr_('im See')); }

/** Name der Ausbaustufe n, passend zur Küste. */
export function stufenName(n, r = revier) {
  const s = (ECONOMY.stufen || []).find((x) => x.stufe === n);
  if (r === 'nordsee' && NAMEN_NORDSEE && n === 3) return offen() ? NAMEN_NORDSEE.stufeOffen : NAMEN_NORDSEE.stufe;
  if (r === 'nordsee' && STUFEN_NORDSEE[n]) return STUFEN_NORDSEE[n];
  const so = r === 'nordsee' ? null : SONDER[kuesteNr()];
  if (so?.[`stufe${n}`]) return so[`stufe${n}`];
  if (r !== 'nordsee' && (n === 1 || n === 2) && offen()) return offenNamen()[`stufe${n}`];
  return (offen() && s?.nameOffen) || s?.name || tr_('Stufe {n}', { n });
}

/** Name des großen Bauprojekts, das aus Stufe s (Eintrag aus ECONOMY.stufen) herausführt. */
export function ausbauName(s) {
  if (revier === 'nordsee' && NAMEN_NORDSEE && s?.stufe === 2) return offen() ? NAMEN_NORDSEE.ausbauOffen : NAMEN_NORDSEE.ausbau;
  // Der Ausbau aus Stufe 1 macht den Hafen zu Stufe 2 und trägt ihren Namen (an der Ostsee "Dorfhafen am See")
  if (revier === 'nordsee' && s?.stufe === 1 && STUFEN_NORDSEE[2]) return STUFEN_NORDSEE[2];
  if (s?.stufe === 1 && sonder()?.stufe2) return sonder().stufe2;
  if (s?.stufe === 2 && sonder()?.ausbau2) return sonder().ausbau2;
  if (revier !== 'nordsee' && s?.stufe === 1 && offen()) return offenNamen().stufe2;
  return (offen() && s?.ausbau?.nameOffen) || s?.ausbau?.name || null;
}
