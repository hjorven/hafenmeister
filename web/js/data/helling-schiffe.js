// Schiffe aus Helling (P149, Paket B aus Issue 610, docs/schiffspass.md): welches Modell im Hafen zu welchem
// Typ aus dem Schiffspass gehört, und die Sätze an der Pinnwand. Reine Daten, ohne DOM.
// Nur vorhandene Modelle. Container und Gastanker laufen nie ein: sie fahren draußen vorbei und grüßen.

export const MODELL_FUER = {
  ruderboot: 'S1-1',      // Holzruderboot
  kinderjolle: 'S4-1',    // Kinderjolle
  holzjolle: 'S4-5',      // Holzjolle
  kutter: 'M4-3',         // Stellnetzkutter
  motorboot: 'S5-3',      // Runabout aus Mahagoni
  yacht: 'L1-1',          // Moderne Serienyacht
  schlepper: 'XL3-5',     // Hafenschlepper
  retter: 'L4-1',         // Seenotrettungsboot
  faehre: 'XL3-3',        // Personenfähre
  megayacht: 'XL2-1',     // Moderne Motoryacht
  grosssegler: 'XL1-2',   // Brigg
  expedition: 'XXL1-1',   // Expeditionsschiff
  kreuzfahrt: 'XXL1-3',   // Mittleres Kreuzfahrtschiff
};
export const NUR_VORBEI = ['container', 'gastanker'];
// Für Expeditions- und Kreuzfahrtschiffe gibt es keinen Gastliegeplatz: Sie kommen mit dem nächsten regelmäßigen
// Besuch an der Kreuzfahrtpier (Service kreuzfahrtterminal, ab Stufe 6) und tragen dann den Namen aus dem Pass.
export const MIT_KREUZFAHRT = ['expedition', 'kreuzfahrt'];
export const PIER = 'kreuzfahrtterminal';
export const PIER_STUFE = 6;

/** Heimathafen auf der Bootskarte („„Bella“ aus Helling“) */
export const HEIMAT = 'Helling';

const q = (name) => `„${name}“`;

/** Sätze an der Pinnwand und im Feld. Namen sind fremde Eingabe: nur als Text zeigen (textContent). */
export const PASS_TEXTE = {
  feld: 'Schiffspass',
  feldHilfe: 'Schiff aus Helling? Pass hier einfügen.',
  knopf: 'Einlaufen lassen',
  angemeldet: (name) => `Die ${q(name)} kommt morgen früh.`,
  wartet: (name, stufe) => `Die ${q(name)} wartet, bis dein Hafen groß genug ist (Stufe ${stufe}).`,
  wartetWinter: (name) => `Die ${q(name)} kommt, sobald die Saison wieder beginnt.`,
  wartetPier: (name) => `Die ${q(name)} wartet, bis dein Hafen eine Kreuzfahrtpier hat (ab Stufe 6).`,
  pier: (name, inTagen) => `Die ${q(name)} kommt mit dem nächsten Kreuzfahrtbesuch${inTagen > 1 ? `, in ${inTagen} Tagen` : inTagen === 1 ? ', morgen' : ', heute'}.`,
  unterwegs: (name) => `Die ${q(name)} hat sich per Funk angemeldet und läuft heute ein.`,
  da: (name) => `Die ${q(name)} liegt im Hafen.`,
  vorbei: (name) => `Die ${q(name)} ist zu groß für jeden Hafen. Sie fährt draußen vorbei und grüßt mit dem Horn.`,
  vorbeiGewesen: (name) => `Die ${q(name)} ist draußen vorbeigefahren und hat mit dem Horn gegrüßt.`,
  abgereist: (name) => `Die ${q(name)} ist wieder ausgelaufen. Gruß für Helling zum Kopieren:`,
  hin: 'Die „Hin“ kommt nach Hause. Sie läuft bald ein und macht neben der Her fest.',
  hinDa: 'Die „Hin“ liegt neben der Her. Gruß für Helling zum Kopieren:',
  schonDa: (name) => `Die ${q(name)} kennt dein Hafen schon. Jedes Schiff kommt nur einmal mit seinem Pass.`,
  nichtOstsee: 'Schiffe aus Helling laufen nur in Häfen an der Ostsee ein.',
  kreativ: 'Im Kreativmodus kommen keine Schiffe aus Helling.',
  kopieren: 'Kopieren',
  kopiert: 'Kopiert',
};

/** Zeile auf der Bootskarte */
export const karteZeile = (werft, sterne) => `Gebaut in Helling, ${werft}, ${sterne} ${sterne === 1 ? 'Stern' : 'Sterne'}`;

/** Logbuch und Chronik */
export const CHRONIK = {
  fest: (name) => `Die ${q(name)} aus Helling hat festgemacht.`,
  vorbei: (name) => `Die ${q(name)} aus Helling ist draußen vorbeigefahren und hat gegrüßt.`,
};
