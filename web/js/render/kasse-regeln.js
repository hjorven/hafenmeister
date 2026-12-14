// Kasse zum Anfassen (Paket P97, docs/kasse.md): reine Regeln ohne Three.js, damit sie sich mit
// node --test prüfen lassen. Das Bild baut render/kasse.js.
//
// Nichts hier ändert Geld oder Spielregeln. Die Kasse zeigt nur, was ohnehin passiert:
//   - welche Kasse im Hafen steht (Blechdose, Geldkassette, Tresor),
//   - wie voll sie ist (Geld im Verhältnis zum nächsten Ziel),
//   - wie viele Münzen bei einer Einnahme oder beim Bauen fliegen,
//   - wie viele kleine Figuren für die Gäste des Tages am Hafenbüro stehen (eine je fünf Gäste).

export const KASSE = {
  figurJe: 5,          // eine Figur je fünf Gäste heute (V15), keine Zahl (Jorven 12.11.)
  figurenMax: 16,      // mehr Figuren passen nicht vor das Büro
  muenzenMax: 6,       // höchstens so viele Münzen je Einnahme
  bauMuenzenMax: 9,    // höchstens so viele Münzen je Bau
  flugMin: 0.55,       // Sekunden für den kürzesten Flug
  flugMax: 1.4,        // Sekunden für den längsten Flug
  flugTempo: 70,       // Meter je Sekunde, aus denen die Flugdauer wächst
  // So viel fasst jede Kasse; mehr läuft über (Münzen liegen davor). Ein Sparziel ersetzt das.
  fasst: { dose: 1500, kassette: 20000, tresor: 250000 },
};

/** Welche Kasse steht: am Hafenbüro der Tresor, am Hafenmeister die Geldkassette, sonst die Blechdose. */
export function kassenArt(gebaeude) {
  if (gebaeude === 'hafenbuero') return 'tresor';
  if (gebaeude === 'hafenmeister') return 'kassette';
  return 'dose';
}

/**
 * Wie voll die Kasse ist, 0 bis 1 (ab 1 läuft sie über, höchstens 1,25). Ohne Sparziel wächst die
 * Füllung mit der Wurzel (ein Viertel des Fassungsvermögens zeigt die halbe Kasse).
 * art: 'dose' | 'kassette' | 'tresor' (wie viel sie fasst, KASSE.fasst).
 * sparziel: Preis des angehefteten Sparziels (P18); dann ist sie voll, sobald es bezahlbar ist.
 */
export function fuellung(geld, art, { sparziel = 0, kreativ = false } = {}) {
  if (kreativ) return 1;
  const g = Number(geld);
  if (!(g > 0)) return 0;
  const spar = Number(sparziel) > 0;
  const anteil = g / (spar ? Number(sparziel) : KASSE.fasst[art] ?? KASSE.fasst.dose);
  // übergelaufen: langsam weiter bis 1,25 (dann liegen alle Münzen davor)
  if (anteil >= 1) return Math.min(1.25, 1 + (anteil - 1) * 0.25);
  // Sparziel: gerade wie der Balken am Geld; sonst Wurzel, damit auch wenig Geld schon zu sehen ist
  return spar ? anteil : Math.sqrt(anteil);
}

/** Münzen für eine Einnahme: eine bis sechs, mehr Geld gibt mehr Münzen (logarithmisch). */
export function muenzenFuer(betrag, max = KASSE.muenzenMax) {
  const b = Number(betrag);
  if (!(b > 0)) return 0;
  return Math.max(1, Math.min(max, 1 + Math.floor(Math.log2(Math.max(1, b) / 8))));
}

/** Münzen für einen Bau: mindestens drei, bis neun. */
export function bauMuenzenFuer(kosten) {
  const k = Number(kosten);
  if (!(k > 0)) return 0;
  return Math.max(3, Math.min(KASSE.bauMuenzenMax, Math.floor(Math.log2(k / 50))));
}

/** Kleine Figuren am Hafenbüro: eine je fünf Gäste heute, höchstens figurenMax. */
export function figurenFuer(gaeste) {
  const g = Number(gaeste);
  if (!(g > 0)) return 0;
  return Math.min(KASSE.figurenMax, Math.floor(g / KASSE.figurJe));
}

/** Flugdauer in Sekunden für eine Strecke in Metern. */
export function flugDauer(meter) {
  const m = Math.max(0, Number(meter) || 0);
  return Math.min(KASSE.flugMax, KASSE.flugMin + m / KASSE.flugTempo);
}

/**
 * Lage einer Münze im Flug, k von 0 bis 1: gerade Linie von a nach b plus Bogen nach oben.
 * Der Bogen ist ein Drittel der Strecke hoch, mindestens 3 m, höchstens 40 m.
 */
export function flugPunkt(a, b, k, out = { x: 0, y: 0, z: 0 }) {
  const t = Math.min(1, Math.max(0, k));
  const d = Math.hypot(b.x - a.x, b.z - a.z);
  const bogen = Math.min(40, Math.max(3, d / 3));
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.y = a.y + (b.y - a.y) * t + 4 * bogen * t * (1 - t);
  return out;
}
