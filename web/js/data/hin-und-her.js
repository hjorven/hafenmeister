// Gretes Geschichte „Hin und Her“ (P148, Paket A aus Issue 610, docs/hin-und-her.md): alle Texte an einer Stelle.
//
// „Hin“ und „Her“ sind zwei gleiche Ruderboote, gebaut vom alten Werftmeister für zwei Geschwister: Fischer
// Hinrichs hatte Hin, Grete hat Her. Hafenmeister erzählt Gretes Hälfte, Helling (das Spiel der Werft gegenüber)
// die von Hinrichs. Festgelegt und in beiden Spielen gleich, bitte nicht ändern: die Namen Grete, Fischer
// Hinrichs, Hin und Her, das Haus mit den grünen Läden, Her liegt auf Platz eins, Platz zwei bleibt frei, der
// Streit ist vierzig Jahre her, Hin ist im Eiswinter gesunken. Warum Grete den Platz besetzt hält, verrät nur
// Helling; darum sagt sie es hier nie.
//
// Reine Daten ohne Logik. Regeln: features/hin-und-her-regeln.js, Bild: features/hin-und-her.js.

/** Absender der Briefe: name (Kopf der Karte) und dativ („Post von …“ in der Abendzeile). */
export const ABSENDER = {
  grete: { name: 'Grete', dativ: 'Grete', ort: 'aus dem Haus mit den grünen Läden' },
  werft: { name: 'Werft gegenüber', dativ: 'der Werft gegenüber', ort: 'von drüben' },
  hinrichs: { name: 'Fischer Hinrichs', dativ: 'Fischer Hinrichs', ort: 'vom Steg' },
};

/** Die sieben Briefe, Nummer 1 bis 7 (Texte wörtlich aus dem Auftrag). */
export const BRIEFE = {
  1: { von: 'grete', text: 'Platz eins ist meiner, Platz zwei bleibt leer. Frag nicht, für wen.' },
  2: { von: 'grete', text: 'Da sitzt ein Fischer in einem neuen Ruderboot und guckt auf mein Haus. Das Boot ist gut gebaut. Von der Werft gegenüber, sagt er. Mehr sagt er nicht.' },
  3: { von: 'werft', text: 'Moin. Unser Fischer Hinrichs ist seit Tagen bei euch. Isst er was? Er redet ja nicht. Fragt mal nach dem Boot, das „Hin“ hieß.' },
  4: { von: 'grete', text: 'Na gut. Er ist mein Bruder. Her ist meins, Hin war seins, bis zum Eiswinter. Er denkt, ich hätte ihm den Platz weggenommen.' },
  5: { von: 'grete', text: 'Kannst du der Werft schreiben? Ich will wissen, ob man Hin noch einmal bauen kann. Er soll es erst sehen, wenn es schwimmt.' },
  6: { von: 'werft', text: 'Hin ist unterwegs. Haltet Platz zwei frei. Und seht zu, dass er gerade am Steg steht.' },
  7: { von: 'hinrichs', text: 'Vierzig Jahre habe ich gedacht, sie will mich hier nicht haben. Dabei hat sie mir den Platz warm gehalten. Ich Dösbaddel.' },
};
export const LETZTER_BRIEF = 7;

/** Karte der Werft, sobald der eigene Schiffslift steht (Werfthafen, Stufe 9, P150). Kein Brief der Geschichte. */
export const LIFT_KARTE = { von: 'werft', text: 'Jetzt habt ihr also selbst einen Lift. Wenn mal was klemmt: Wir sind gegenüber.' };

/**
 * Adresse von Helling (P150). Leer, solange Helling nicht öffentlich ist: dann zeigt Hafenmeister weder Link noch
 * Knopf. Jorven entscheidet, wann und wo Helling öffentlich wird.
 */
export const HELLING_URL = '';
export const HELLING_HINWEIS = 'Die Werft gegenüber ist ein eigenes Spiel: Helling';
export const HELLING_SCHILD = 'Helling';

/** Satz unter der Pinnwand, wenn die Geschichte ohne Schiffspass aus Helling bei Brief 6 endet. */
export const ENDE_OHNE_PASS = 'Was Hinrichs dazu sagt, weiß man in der Werft gegenüber.';

/** Begrüßung in Stufe 0 (features/anfang.js): ein Satz über das Ruderboot. */
export const GRUSS_STUFE0 = 'Das Ruderboot gehört Grete aus dem Haus mit den grünen Läden. Sie leiht es dir.';

/** Name am Heck des Ruderboots vom Verleih und auf Platz eins. */
export const HER = 'Her';
export const HIN = 'Hin';

/**
 * Was Grete sagt, wenn man Her oder Platz eins antippt: je Stand der Geschichte ein Satz.
 * Schlüssel: Nummer des letzten Briefs (0 = noch keiner), 'hin' = Hin liegt auf Platz zwei.
 */
export const GRETE_SAGT = {
  0: 'Das ist Her. Platz eins gehört mir, den Platz daneben lass bitte frei.',
  1: 'Platz zwei bleibt leer. Für wen, geht dich nichts an.',
  2: 'Der Fischer guckt schon wieder rüber. Soll er doch.',
  3: 'Die Werft fragt nach Hin? Woher wissen die das?',
  4: 'Hin und Her, so hat der alte Werftmeister sie genannt. Eins für jeden von uns.',
  5: 'Wenn Hin wieder schwimmt, soll er es als Erster sehen. Nicht vorher.',
  6: 'Platz zwei bleibt frei. Er kommt bald, sagt die Werft.',
  hin: 'Hin und Her liegen wieder nebeneinander. Mehr sag ich dazu nicht.',
};

/** Weitere Sätze beim Antippen: Platz zwei, das Boot von Hinrichs, Hin, das Haus. */
export const SAETZE = {
  zwei: 'Platz zwei. Grete hält ihn frei.',
  hinrichs: 'Fischer Hinrichs in seinem neuen Ruderboot von der Werft gegenüber. Er guckt auf das Haus mit den grünen Läden.',
  hin: 'Hin, neu gebaut in der Werft gegenüber. Es liegt gerade am Steg, neben Her.',
  haus: 'Hier wohnt Grete, im Haus mit den grünen Läden.',
};

/** Moment, Chronik und Logbuch, wenn Hin festgemacht hat. */
export const MOMENT = { titel: 'Hin und Her', chronik: 'Hin und Her liegen nebeneinander.' };
