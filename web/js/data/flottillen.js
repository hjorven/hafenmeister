// Flottillen (Paket P32, docs/flottillen.md): Texte und Arten. Zahlen stehen in data/economy.js
// (flottillen), die Gruppengröße je Bootsart im Feld `group` der Bootsdaten (data/boats/*.js).
// Diese Datei kennt weder Three.js noch das DOM.

/**
 * Wer als Flottille kommt, je Bootsart: Anlass (für Bootskarte und Funk) und ob alle dasselbe
 * Modell fahren (Charterflotten und Vereine mit gleichen Booten). Nur Arten mit group[1] >= 3.
 */
import { tr } from '../i18n.js';
export const FLOTTILLEN_ARTEN = {
  S2: { anlass: tr('Kanu-Wandergruppe'), mehrzahl: tr('Kanus'), gleichesModell: true },
  M1: { anlass: tr('Segelverein auf Geschwaderfahrt'), mehrzahl: tr('Kleinkreuzer'), gleichesModell: false },
  M2: { anlass: tr('Klassikertreffen'), mehrzahl: tr('Holzboote'), gleichesModell: false },
  M3: { anlass: tr('Motorbootclub auf Ausfahrt'), mehrzahl: tr('Kajütboote'), gleichesModell: false },
  L1: { anlass: tr('Charterflottille'), mehrzahl: tr('Yachten'), gleichesModell: true },
  L3: { anlass: tr('Motoryacht-Rallye'), mehrzahl: tr('Motoryachten'), gleichesModell: false },
};

/** Namen der Flottillen (wie Vereins- und Charterflotten an der Küste heißen). */
export const FLOTTILLEN_NAMEN = [
  tr('Ostseewind'), tr('Möwenschar'), tr('Blaue Bucht'), tr('Sundfahrer'), tr('Haff-Geschwader'), tr('Nordlicht'), tr('Wellenreiter'),
  tr('Kap Arkona'), tr('Bodden-Bummler'), tr('Fördeflotte'), tr('Seeschwalben'), tr('Hanse-Törn'), tr('Lotsenbrüder'), tr('Leuchtfeuer'),
  tr('Strandhafer'), tr('Kompassrose'), tr('Glückauf'), tr('Achtern Wind'), tr('Kranich'), tr('Sturmvogel'),
];
