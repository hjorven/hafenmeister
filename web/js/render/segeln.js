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
 * Kreuzt das Boot (W2-37), bleiben die Segel auch in der Wende stehen; bei Flaute geht es unter Motor.
 * Beim Beginn einer Überfahrt gilt die Lage sofort, danach erst nach NACHLAUF_S Sekunden gleicher Lage.
 */
export class SegelRegel {
  constructor() { this.erlaubt = true; this.auto = false; this.uhr = 0; }
  // kreuzt (W2-37): das Boot faehrt Schlaege am Wind, auch durch die Wende bleiben die Segel stehen.
  // flaute: zu wenig Wind, auf Ueberfahrten unter Motor.
  schritt(dt, { auto, rel, draussen, kreuzt = false, flaute = false }) {
    if (!auto) { this.auto = false; this.uhr = 0; this.erlaubt = true; return true; }
    const will = !!draussen && !flaute && (kreuzt || !zuHochAmWind(rel, this.erlaubt));
    if (!this.auto) { this.auto = true; this.uhr = 0; this.erlaubt = will; return will; }
    if (will === this.erlaubt) { this.uhr = 0; return will; }
    this.uhr += Math.max(0, dt);
    if (this.uhr >= NACHLAUF_S) { this.erlaubt = will; this.uhr = 0; }
    return this.erlaubt;
  }
}

// ------------------------------------------------------------------------------------------------
// Kreuzen gegen den Wind (Welle 2, Paket W2-37, docs/segeln.md): Schläge, Wende, Fahrt nach Kurs und
// Windstärke, Ausweichregeln unter Segeln. Weiter ohne Three, Tests in tests/segeln.test.mjs.

/** Kurs hoch am Wind beim Kreuzen: so viel Grad zum wahren Wind (über SETZEN_GRAD, die Segel bleiben stehen). */
export const KREUZ_GRAD = 47;
/** Liegt das Ziel näher als so viel Grad am Wind, wird gekreuzt statt Segel zu bergen. */
export const KREUZEN_UNTER_GRAD = 44;
/** Unter dieser Windstärke (0..1) ist Flaute: auf Überfahrten unter Motor, sonst schlaffe Segel und wenig Fahrt. */
export const FLAUTE_UNTER = 0.2;
/** Gerefftes Großsegel bei Starkwind: so viel der Segelhöhe bleibt stehen. */
export const REFF_HOEHE = 0.62;

/** Richtung (x, z) eines Kurses in der Spielkonvention (Kurs 0 = +x, 90 Grad = -z). */
export function richtungVon(kurs) {
  return { x: Math.cos(kurs), z: -Math.sin(kurs) };
}

/** Kurs von a nach b (rad). */
export function kursNach(a, b) {
  return Math.atan2(-(b.z - a.z), b.x - a.x);
}

/** Muss ein Boot auf diesem Kurs (rad) bei diesem Wind (woher, rad) kreuzen? */
export function mussKreuzen(windVon, kurs) {
  return Math.abs(wrap(windVon - kurs)) < KREUZEN_UNTER_GRAD * GRAD;
}

/**
 * Kurs am Wind für einen Schlag: seite +1 = Wind von Steuerbord (Steuerbordbug), -1 = Backbordbug.
 * rel = windVon - kurs: Steuerbordbug heißt sin(rel) < 0 (Lee an Backbord, wie leeSeite in boat-anim.js).
 */
export function schlagKurs(windVon, seite) {
  return wrap(windVon + (seite >= 0 ? 1 : -1) * KREUZ_GRAD * GRAD);
}

/** Bug, über den der Wind kommt: +1 Steuerbordbug, -1 Backbordbug (bei Wind genau von vorn oder achtern +1). */
export function bugSeite(windVon, kurs) {
  const s = Math.sin(windVon - kurs);
  return s > 1e-9 ? -1 : 1;
}

/**
 * Fahrt nach Kurs zum wahren Wind (einfache Polare, Anteil der Reisefahrt): am Wind 0,7, halber Wind 1,0,
 * raum 0,9, vor dem Wind 0,75. Bei Flaute fährt ein Segelboot nur gut halb so schnell.
 */
const POLARE = [[0, 0.55], [KREUZ_GRAD, 0.7], [90, 1], [135, 0.9], [180, 0.75]];
export function polare(rel, staerke = 0.5) {
  const g = Math.abs(wrap(rel)) / GRAD;
  let f = POLARE[POLARE.length - 1][1];
  for (let i = 1; i < POLARE.length; i++) {
    const [g1, k1] = POLARE[i], [g0, k0] = POLARE[i - 1];
    if (g <= g1) { f = k0 + (k1 - k0) * (g - g0) / (g1 - g0); break; }
  }
  const s = Number(staerke) || 0;
  return s < FLAUTE_UNTER ? f * (0.45 + 0.55 * s / FLAUTE_UNTER) : f;
}

/** Wie hoch das Segel steht (0..1): gerefft ab Starkwind (ECONOMY.wind.stark), sonst voll. */
export function segelHoehe(staerke, stark = 0.55) {
  return (Number(staerke) || 0) >= stark ? REFF_HOEHE : 1;
}

/** Krängung begrenzen: gerefft legt sich das Boot weniger weit über (Faktor auf die Windkrängung). */
export function kraengungsGrenze(staerke, stark = 0.55) {
  const s = Number(staerke) || 0;
  return s >= stark ? Math.min(1, 0.72 / Math.max(s, 0.01)) : 1;
}

/**
 * Schläge von a nach b gegen den Wind: Wegpunkte (ohne a, mit b) mit Schlägen genau KREUZ_GRAD zum Wind,
 * abwechselnd Steuerbord- und Backbordbug, jeder Schlag höchstens schlag Meter lang. Liegt b nicht im
 * Wind (frei anliegbar), kommt [b] zurück. startSeite +1: erster Schlag mit Steuerbordbug.
 */
export function kreuzPunkte(a, b, windVon, schlag = 30, startSeite = 1) {
  const kurs = kursNach(a, b);
  if (!mussKreuzen(windVon, kurs)) return [{ x: b.x, z: b.z }];
  const u1 = richtungVon(schlagKurs(windVon, startSeite));
  const u2 = richtungVon(schlagKurs(windVon, -startSeite));
  const dx = b.x - a.x, dz = b.z - a.z;
  // d = p * u1 + q * u2 (beide >= 0, weil b im Kegel gegen den Wind liegt)
  const det = u1.x * u2.z - u1.z * u2.x;
  if (Math.abs(det) < 1e-9) return [{ x: b.x, z: b.z }];
  const p = (dx * u2.z - dz * u2.x) / det;
  const q = (u1.x * dz - u1.z * dx) / det;
  if (!(p >= 0 && q >= 0)) return [{ x: b.x, z: b.z }];
  const n = Math.max(1, Math.round(Math.max(p, q) / Math.max(5, schlag)));
  const pts = [];
  let x = a.x, z = a.z;
  for (let i = 0; i < n; i++) {
    x += u1.x * p / n; z += u1.z * p / n;
    pts.push({ x, z, wende: true });
    if (i < n - 1) { x += u2.x * q / n; z += u2.z * q / n; pts.push({ x, z, wende: true }); }
  }
  pts.push({ x: b.x, z: b.z });
  return pts;
}

/**
 * Ausweichregel unter Segeln (KVR 12 und 18), nur draußen: Segel vor Motor; zwei Segler: Steuerbordbug vor
 * Backbordbug; gleicher Bug: der in Lee hat Vorrang (hier vereinfacht: keine Regel). a und o: { segelt, kurs }.
 * Gibt +1 zurück, wenn a Vorrang hat, -1 wenn o, 0 wenn die Regel nichts sagt.
 */
export function segelVorrang(a, o, windVon) {
  if (a.segelt !== o.segelt) return a.segelt ? 1 : -1;
  if (!a.segelt) return 0;
  const ba = bugSeite(windVon, a.kurs), bo = bugSeite(windVon, o.kurs);
  if (ba !== bo) return ba > bo ? 1 : -1;
  return 0;
}
