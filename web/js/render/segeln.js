// Segeln wie echt (Welle 2, Paket W2-04, docs/segeln.md): reine Regeln ohne Three, damit Node-Tests sie
// mit festen Kursen prüfen können (tests/segeln.test.mjs). render/boat-anim.js nutzt sie je Bild.
//
// Winkel: rel = Windrichtung (woher er kommt) minus Kurs des Boots, in rad. rel = 0 heißt Wind genau von
// vorn, ±π Wind genau von achtern. Vorzeichen wie in boat-anim.js (sin(rel) >= 0: Lee an Steuerbord).

const TAU = Math.PI * 2;
const GRAD = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** Winkel auf -π..π. */
export function wrap(a) {
  a = (a + Math.PI) % TAU;
  if (a < 0) a += TAU;
  return a - Math.PI;
}

/** Unter so viel Grad zum wahren Wind geht unter Segeln nichts: Segel bergen, unter Motor weiter. */
export const GEGENWIND_GRAD = 40;
/** Erst ab so viel Grad wieder Segel setzen (kleiner Abstand, damit ein Boot an der Grenze nicht flattert). */
export const SETZEN_GRAD = 45;
/** So lange muss eine neue Lage anhalten, bevor das Boot Segel setzt oder birgt (kein Flattern). */
export const NACHLAUF_S = 4;
/** Segel erst, wenn rundum so viel freies Wasser ist (Stege, Liegeplätze, Molen, Ufer): im Hafen unter Motor. */
export const HAFEN_ABSTAND_M = 25;

/** Windgeschwindigkeit in m/s aus der Windstärke 0..1 des Spiels (P34): Flaute 2 m/s bis Starkwind 12 m/s. */
export function windMs(staerke) {
  return 2 + 10 * clamp(Number(staerke) || 0, 0, 1);
}

/**
 * Scheinbarer Wind an Bord: wahrer Wind plus Fahrtwind von vorn. Gibt den Winkel zum Bug zurück
 * (gleiches Maß wie rel). Fährt das Boot, dreht der Scheinwind nach vorn; im Stand ist er der wahre Wind.
 */
export function scheinWind(rel, staerke, fahrt = 0) {
  const w = windMs(staerke);
  const v = Number(fahrt) || 0;   // rückwärts negativ: Fahrtwind von achtern
  return Math.atan2(w * Math.sin(rel), w * Math.cos(rel) + v);
}

/**
 * Großbaum: am Wind dicht (fast mittschiffs), halber Wind halb offen, vor dem Wind weit offen.
 * Betrag in rad, ohne Seite: 0,08 + 0,8 * (1 - cos(rel)) / 2. relSchein am besten nach dem Scheinwind.
 */
export function baumWinkel(relSchein) {
  return 0.08 + 0.8 * (1 - Math.cos(relSchein)) / 2;
}

/** Fock: dreht mit dem Baum nach Lee, etwas weniger weit (die Schot führt sie vor den Wanten). */
export function fockWinkel(relSchein) {
  return 0.04 + 0.5 * (1 - Math.cos(relSchein)) / 2;
}

// Krängung nach Kurs zum wahren Wind: am Wind am stärksten, halber Wind 0,7, raum 0,4, vor dem Wind 0,1.
const KRAENGUNG = [[0, 1], [45, 1], [90, 0.7], [135, 0.4], [180, 0.1]];
export function kraengungsFaktor(rel) {
  const g = Math.abs(wrap(rel)) / GRAD;
  for (let i = 1; i < KRAENGUNG.length; i++) {
    const [g1, k1] = KRAENGUNG[i], [g0, k0] = KRAENGUNG[i - 1];
    if (g <= g1) return k0 + (k1 - k0) * (g - g0) / (g1 - g0);
  }
  return KRAENGUNG[KRAENGUNG.length - 1][1];
}

/**
 * Neigung in der Kurve (rad, gleiches Vorzeichen wie die Krängung in boat-anim.js).
 * Gleitende kleine Motorboote legen sich in die Kurve hinein, Verdränger (Segler, Kutter, Fähren,
 * große Schiffe) legen sich klein nach außen.
 */
export function kurvenNeigung(turnRate, speed, info = {}) {
  const gleiter = info.kind === 'motor' && (info.size === 'S' || info.size === 'M');
  if (gleiter) return -clamp(turnRate * speed * 0.08, -0.12, 0.12);
  return clamp(turnRate * speed * 0.03, -0.05, 0.05);
}

/** Heckflagge: weht nach Lee, ganz mit dem Scheinwind (Ruhelage zeigt nach achtern). Drehung in rad. */
export function flaggenWinkel(relSchein) {
  return wrap(relSchein);
}

/**
 * Lee-Seite mit Hysterese: platt vor dem Wind (sin(rel) nahe 0) schlägt der Baum nicht bei jedem
 * kleinen Kurswechsel über, erst wenn der Wind deutlich von der anderen Seite kommt.
 */
export function leeSeite(vorher, rel) {
  const s = Math.sin(rel);
  if (vorher !== 1 && vorher !== -1) return s >= 0 ? 1 : -1;
  return s * vorher < -0.12 ? -vorher : vorher;
}

/** Liegt der Kurs zu hoch am Wind für Segel? Mit Abstand zwischen Bergen und wieder Setzen. */
export function zuHochAmWind(rel, segelGesetzt) {
  const g = Math.abs(wrap(rel)) / GRAD;
  return segelGesetzt ? g < GEGENWIND_GRAD : g < SETZEN_GRAD;
}

/**
 * Entscheidet, ob ein Boot auf einer Überfahrt (Ablegen hinaus, Anfahrt von See) Segel führen darf.
 * auto = false: keine Regel (Regatta, Tagestörn-Runden, Warten, Anlegen): erlaubt sofort.
 * Beim Beginn einer Überfahrt gilt die Lage sofort, danach erst nach NACHLAUF_S Sekunden gleicher Lage.
 */
export class SegelRegel {
  constructor() { this.erlaubt = true; this.auto = false; this.uhr = 0; }
  schritt(dt, { auto, rel, draussen }) {
    if (!auto) { this.auto = false; this.uhr = 0; this.erlaubt = true; return true; }
    const will = !!draussen && !zuHochAmWind(rel, this.erlaubt);
    if (!this.auto) { this.auto = true; this.uhr = 0; this.erlaubt = will; return will; }
    if (will === this.erlaubt) { this.uhr = 0; return will; }
    this.uhr += Math.max(0, dt);
    if (this.uhr >= NACHLAUF_S) { this.erlaubt = will; this.uhr = 0; }
    return this.erlaubt;
  }
}
