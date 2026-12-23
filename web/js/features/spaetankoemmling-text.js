// Spätankömmling (P53, docs/spaetankoemmling.md): Texte, ohne Three.js (auch für Tests).

/** Ab dieser Dunkelheit (licht.zustand.nacht) heißt es "im Dunkeln", davor "in der Dämmerung" (W2-32, tagnacht F5). */
export const DUNKEL_AB = 0.6;

/** Titel und Satz der Meldung. nacht: Dunkelheit 0..1 beim Melden (fehlt sie, gilt "im Dunkeln"). */
export function meldungText(boot, artName = null, nacht = 1) {
  const name = boot?.bootsname ? `„${boot.bootsname}“` : null;
  const art = artName ?? 'Ein Boot';
  const wer = name ? `${art} ${name}` : art;
  const wann = nacht >= DUNKEL_AB ? 'im Dunkeln' : 'in der Dämmerung';
  return {
    titel: 'Spätankömmling',
    satz: `${wer} läuft ${wann} ein und sucht noch eine Box.`,
  };
}

/**
 * Schild an der Zeitsteuerung, solange die Nacht auf den Spätankömmling wartet (W2-32, tagnacht F4): ohne
 * es stand der Tagesbalken bis über eine Minute voll, und das Spiel wirkte wie hängengeblieben.
 */
export function warteText(boot) {
  const name = boot?.bootsname ? `„${boot.bootsname}“` : 'den Spätankömmling';
  return { kurz: `Nacht wartet auf ${name}`, lang: `Der Morgen wartet, bis ${name} fest ist. Antippen zeigt das Boot.` };
}
