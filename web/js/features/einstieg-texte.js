// Texte des Einstiegs und der Hinweise beim ersten Mal (features/einstieg.js). Eigene Datei seit W2-20,
// damit einstieg.js unter 60 KB bleibt (tests/code-gesundheit.test.mjs). Finger und Maus getrennt, wo es einen
// Unterschied macht; Zahlen (Anteil beim Rundgang, Ruf-Tage) kommen aus den Regeln.
import { rulesFromEconomy } from '../sim.js';
import { ECONOMY } from '../data/economy.js';

const TOUCH = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

// Welchen Anteil der Rundgang am Abend von liegen gelassenen Münzen holt (Balancing, nicht fest im Text)
const REGELN = rulesFromEconomy(ECONOMY);
export function anteilText(a) {
  const namen = { 0.5: 'die Hälfte', 0.25: 'ein Viertel', 0.75: 'drei Viertel', 0.8: 'vier Fünftel', 0.6: 'drei Fünftel', 0.4: 'zwei Fünftel' };
  return namen[a] ?? `${Math.round(a * 100)} Prozent`;
}
const ANTEIL = anteilText(REGELN.roundShare ?? REGELN.uncollectedShare ?? 0.5);

/**
 * Schritt "Der Tag läuft" je Lage (W2-20): ort sagt, wo die Zeitsteuerung wirklich steht (Linkshänder rechts,
 * Handy quer links in der Spalte, hilfe.js zeitOrt), selbst = Boote fahren selbst ein (Einstellung nicht "Nie",
 * barriere B2), stufe0 = nur eine Box, also kein "bis zum Abend kommen weitere Boote" (einstieg B2).
 */
export function tempoText({ touch = TOUCH, ort = 'Unten links', selbst = true, stufe0 = false } = {}) {
  const kommen = stufe0 ? 'Jede neue Box bringt einen Gast mehr.' : 'Bis zum Abend kommen weitere Boote.';
  const selbstSatz = stufe0
    ? (selbst ? ' Wer an der Boje lange wartet, fährt selbst in eine freie Box.' : '')
    : (selbst ? ' Wer länger wartet, fährt selbst ein, aber nur von Hand kannst du Wünsche erfüllen, und die bringen mehr.'
      : ' Nur von Hand kannst du Wünsche erfüllen, und die bringen mehr.');
  const zeit = ` ${ort} hältst du die Zeit an oder spulst vor: 1x, 3x oder 8x.${touch ? '' : ' Taste F schaltet 3x ein und aus.'}`;
  return {
    titel: 'Der Tag läuft',
    text: kommen + selbstSatz + zeit,
    kurz: `${stufe0 ? 'Jede neue Box bringt einen Gast.' : 'Weitere Boote kommen.'} Vorspulen geht ${ort.toLowerCase()} mit dem Doppelpfeil.`,
  };
}

/** Texte je Schritt, für Finger und Maus getrennt, wo es einen Unterschied macht. */
export const TEXTE = {
  willkommen: {
    titel: 'Willkommen im Hafen',
    text: 'Boote, die einen Liegeplatz suchen, kommen übers Wasser und warten an den gelben Bojen. Das erste ist schon unterwegs.',
    kurz: 'Boote warten an den gelben Bojen. Das erste ist unterwegs.',
  },
  // Stufe 0: Der Spieler ist schon länger am Strand, die erste Box steht eben (W2-20, einstieg B2)
  willkommenStufe0: {
    titel: 'Die ersten Gäste',
    text: 'Deine erste Box ist frei. Gleich kommt ein Boot übers Wasser und wartet an der gelben Boje, bis du es einweist.',
    kurz: 'Deine erste Box ist frei. Gleich wartet ein Boot an der gelben Boje.',
  },
  anlegen: {
    titel: 'Ein Boot wartet',
    text: TOUCH
      ? 'Zieh es mit dem Finger auf einen leuchtenden Platz (grünes Schild heißt frei). Oder tipp es an und lass es einfahren.'
      : 'Zieh es mit der Maus auf einen leuchtenden Platz (grünes Schild heißt frei). Oder klick es an und lass es einfahren.',
    kurz: TOUCH ? 'Boot auf einen leuchtenden Platz ziehen oder antippen und einfahren lassen.' : 'Boot auf einen leuchtenden Platz ziehen oder anklicken und einfahren lassen.',
  },
  muenzen: {
    titel: 'Liegegeld beim Anlegen',
    text: TOUCH
      ? `Angelegt. Das Boot zahlt gleich: Tipp auf die Münze am Boot, mehrere streichst du in einem Zug ein. Bezahlt zeigt einen Wimpel am Bug. Was liegen bleibt, holt abends der Hafenmeister, aber nur ${ANTEIL}.`
      : `Angelegt. Das Boot zahlt gleich: Klick auf die Münze am Boot, mehrere fährst du mit gedrückter Maustaste in einem Zug ab. Bezahlt zeigt einen Wimpel am Bug. Was liegen bleibt, holt abends der Hafenmeister, aber nur ${ANTEIL}.`,
    kurz: TOUCH ? `Tipp auf die Münze am Boot. Liegen gelassen gibt es abends nur ${ANTEIL}.` : `Klick auf die Münze am Boot. Liegen gelassen gibt es abends nur ${ANTEIL}.`,
  },
  // Wie "muenzen", solange das Boot noch in die Box fährt: Die Regel meldet das Anlegen schon beim
  // Zuweisen, die Münze kommt erst, wenn es sichtbar fest ist (render/boat-view.js). Feature-Test 14.11.
  muenzenUnterwegs: {
    titel: 'Das Boot legt an',
    text: 'Es fährt jetzt in die Box. Sobald die Leinen fest sind, zahlt es: Am Boot erscheint eine Münze.',
    kurz: 'Das Boot fährt in die Box. Gleich erscheint seine Münze.',
  },
  tempo: tempoText(),
  bauen: {
    titel: 'Hafen ausbauen',
    text: TOUCH
      ? 'Mit dem Geld baust du neue Liegeplätze und Anlagen. Das erste Bauwerk, ein Toilettenhäuschen, ist geschenkt. Tipp auf „Bauen“: Die Zeit hält an, und du siehst erst eine Vorschau. Gekauft wird erst mit „Bauen für …“.'
      : 'Mit dem Geld baust du neue Liegeplätze und Anlagen. Das erste Bauwerk, ein Toilettenhäuschen, ist geschenkt. Klick auf „Bauen“: Die Zeit hält an, und du siehst erst eine Vorschau. Gekauft wird erst mit „Bauen für …“.',
    kurz: 'Das erste Bauwerk ist geschenkt: „Bauen“, Vorschau ansehen, dann „Bauen für …“.',
  },
  // Wie "bauen", wenn das geschenkte erste Bauwerk schon vorher gebaut wurde (ui/bauen/, Roadmap J4)
  bauenOhneGeschenk: {
    titel: 'Hafen ausbauen',
    text: TOUCH
      ? 'Mit dem Geld baust du neue Liegeplätze und Anlagen. Tipp auf „Bauen“: Die Zeit hält an, und du siehst erst eine Vorschau. Gekauft wird erst mit „Bauen für …“. Mit dem Ruf deiner Gäste wächst der Hafen.'
      : 'Mit dem Geld baust du neue Liegeplätze und Anlagen. Klick auf „Bauen“: Die Zeit hält an, und du siehst erst eine Vorschau. Gekauft wird erst mit „Bauen für …“. Mit dem Ruf deiner Gäste wächst der Hafen.',
    kurz: 'Mit dem Geld baust du aus. Erst Vorschau, gekauft wird mit „Bauen für …“.',
  },
  // "Einstieg wiederholen" zu einer Zeit, in der noch nichts zu zeigen ist (W2-20, einstieg B4)
  vorabMorgen: {
    titel: 'Einstieg morgen früh',
    text: 'Der Einstieg beginnt morgen früh mit dem ersten Boot, das an den Bojen wartet.',
    kurz: 'Der Einstieg beginnt morgen früh mit dem ersten Boot.',
  },
  vorabBox: {
    titel: 'Einstieg mit der ersten Box',
    text: 'Der Einstieg beginnt, sobald deine erste Box am Steg steht. Dann kommt das erste Gastboot.',
    kurz: 'Der Einstieg beginnt mit deiner ersten Box.',
  },
  ziele: {
    titel: 'Tagesziele',
    text: 'Jeden Morgen liegen hier drei Ziele zur Wahl, leicht, mittel und schwer. Nimm eins, es zählt nur, was du selbst tust. Das war es schon. Viel Freude im Hafen.',
    kurz: 'Jeden Morgen ein Ziel zur Wahl, es zählt nur, was du selbst tust. Viel Freude im Hafen.',
  },
};

// Über wie viele Tage der Ruf zählt, aus den Zahlen (data/economy.js ruf.tage über REGELN), für den Ruf-Hinweis
const ZAHLWORT = ['', 'eins', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben'];
export function rufTageText(tage) {
  if (!(tage > 1)) return 'von heute';
  return `der letzten ${ZAHLWORT[tage] ?? tage} Tage`;
}
const RUF_TAGE = rufTageText(REGELN.reputation?.days);

/**
 * Hinweise beim ersten Mal (nach dem Einstieg, je einmal pro Spielstand). Sturm und Winter erklärt
 * schon das Ereignisschild (events/banner.js) bei jedem Auftreten, darum stehen sie hier nicht.
 */
export const HINWEISE = {
  geduld: {
    titel: 'Ein Boot ist weitergefahren',
    text: 'Es hat zu lange an der Boje gewartet. Der Ring über einem wartenden Boot zeigt seine Geduld, rot heißt: gleich fährt es. Weise wartende Boote schneller zu oder bau mehr passende Plätze.',
    kurz: 'Es hat zu lange gewartet. Der Ring über dem Boot zeigt die Geduld.',
  },
  voll: {
    titel: 'Kein Platz an den Bojen',
    text: 'Alle Wartebojen waren besetzt, darum ist ein Boot gleich weitergefahren. Mehr Liegeplätze machen die Bojen schneller frei.',
    kurz: 'Alle Bojen waren besetzt. Mehr Liegeplätze helfen.',
  },
  versorgung: {
    titel: 'Versorgung für heute voll',
    text: 'Das Schild über dem Gebäude zählt, wie viele Boote heute versorgt wurden. Ist es rot, bekommen weitere Gäste diesen Wunsch nicht mehr erfüllt. Morgen zählt es neu, ein Ausbau unter „Bauen“ versorgt mehr Boote.',
    kurz: 'Rotes Schild: für heute voll. Ein Ausbau versorgt mehr Boote.',
  },
  stufe: {
    titel: 'Der Hafen kann wachsen',
    text: 'Das Ziel dieser Stufe ist geschafft. Unter „Bauen“, Reiter „Hafen“, baust du die nächste Ausbaustufe, sobald das Geld reicht.',
    kurz: 'Ziel geschafft. Unter „Bauen“, Reiter „Hafen“, geht es zur nächsten Stufe.',
  },
  // Päckchen (P27): kommt, sobald ein Boot an der Boje wartet, keine Box frei ist und es längsseits darf
  paeckchen: {
    titel: 'Hafen voll: ins Päckchen',
    text: 'Für ein wartendes Boot ist keine Box frei. Zieh es auf den weißen Rahmen neben einem gleich großen oder größeren Boot: Es legt sich längsseits daneben, zahlt das halbe Liegegeld und bleibt eine Nacht. Beide Crews geben einen halben Anker weniger. Wird eine Box frei, kannst du es umlegen.',
    kurz: 'Keine Box frei: Zieh das Boot auf den weißen Rahmen neben einem Boot. Halbes Liegegeld, eine Nacht.',
  },
  // Ruf (J5): beim ersten Gast, der nach dem Einstieg ablegt und seine Note in der Blase zeigt
  ruf: {
    titel: 'Gäste bewerten deinen Hafen',
    text: `Beim Ablegen zeigt jeder Gast seine Note über dem Boot, höchstens 5. Erfüllte Wünsche, ein guter Platz und selbst einweisen bringen mehr, was gefehlt hat, steht durchgestrichen in der Blase. Dein Ruf oben ist der Schnitt aller Bewertungen ${RUF_TAGE}. Ein guter Ruf lockt mehr und größere Boote, manche Ausbauten brauchen ihn. ${TOUCH ? 'Tipp' : 'Klick'} auf den Ruf öffnet das Gästebuch.`,
    // Am Meldeplatz unten steht nur kurz: Es muss allein erklären, was der Ruf ist und wie er entsteht
    kurz: `Jeder Gast bewertet beim Ablegen, bis 5 für erfüllte Wünsche und einen guten Platz. Dein Ruf oben ist der Schnitt ${RUF_TAGE}.`,
  },
  // Home-Bildschirm (P95, V77): einmal je Gerät nach dem ersten Spieltag, nie beim Start. iPhone/iPad: Safari
  // kann es nicht selbst anbieten, darum der Weg über Teilen; Android/Chrome: Knopf mit dem Dialog des Browsers.
  homescreen: {
    titel: 'Hafen auf den Home-Bildschirm',
    // W2-33: Die App vom Home-Bildschirm hat einen eigenen Speicher (WebKit Bug 181849), der Hafen zieht nicht von selbst mit
    text: 'Tipp in Safari unten auf Teilen, dann auf „Zum Home-Bildschirm“. Dann startet das Spiel wie eine App, im ganzen Bild und auch ohne Netz. Die App hat einen eigenen Speicher: Nimm deinen Hafen unter Spielstände mit „Hafen mitnehmen“ mit und füge ihn in der App ein.',
    kurz: 'Teilen, dann „Zum Home-Bildschirm“: startet wie eine App, auch ohne Netz.',
  },
  // Tagesziele (P95, V02): Stufe 1 bekommt sie erst an Tag 3, nach dem Einstieg; dann erklärt sie dieser Tipp einmal
  tagesziele: {
    titel: 'Jetzt gibt es Tagesziele',
    text: 'Ab heute liegen jeden Morgen drei Ziele zur Wahl, leicht, mittel und schwer. Tipp auf das Schild, nimm eins: Es zählt nur, was du selbst tust. Fünf geschaffte Tage in einer Woche bringen den Stern der Woche.',
    kurz: 'Jeden Morgen ein Ziel zur Wahl. Es zählt nur, was du selbst tust.',
  },
  app: {
    titel: 'Hafen als App',
    text: 'Leg den Hafen auf deinen Home-Bildschirm: Er startet wie eine App, im ganzen Bild und auch ohne Netz.',
    kurz: 'Als App auf den Home-Bildschirm: startet im ganzen Bild, auch ohne Netz.',
    knopf: 'Als App installieren',
  },
};

