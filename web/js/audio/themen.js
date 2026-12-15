// Hafenmeister: komponierte Musik-Themen (P101, V47, V48)
//
// Eigene Kompositionen für dieses Spiel (Jorven / Hafenmeister, 14.12.2026), keine fremden Melodien.
// Jedes Meer hat sechs Themen: Morgen, Mittag, Abend, Nacht, Sturm und Fest. Der "ruhige Abend" (P46)
// spielt das Abend-Thema in einer wärmeren, langsameren Fassung (Septakkorde), siehe musik.js.
//
// Schreibweise
//   takt:  Achtel je Takt (6 = 6/8 oder 3/4, 8 = 4/4)
//   e:     Sekunden je Achtel (Grundtempo, die Maschine streut es um wenige Prozent)
//   art:   Begleitmuster der Gitarre: 'wiege' (6/8 gezupft), 'walzer' (3/4), 'gerade' (4/4), 'polka' (Fest)
//   A, B:  zwei Teile zu je 8 Takten
//     akkorde:  ein Akkord je Takt, "Am D" teilt den Takt in zwei Hälften. Akkorde: G, Em, D7, Cmaj7, Bm7, Gsus4
//     melodie:  Noten je Takt, Takte mit "|" getrennt. "F#5:2" heißt Fis in der 5. Oktave, zwei Achtel lang,
//               "r:2" ist eine Pause. Die Längen eines Takts ergeben genau `takt`.
//
// Die Maschine (musik.js) spielt diese Themen nicht frei weiter, sondern in Varianten: andere Form (A B A,
// A A' B, ...), Verzierungen, schlichtere Fassung nachts, andere Instrumente je Ausbaustufe und Lage.
// Ein Prüfskript (tests/musik.test.mjs) stellt sicher, dass jeder Takt aufgeht und die betonten Noten zum
// Akkord passen.

// Ostsee: hell, Gitarre, Flöte, Akkordeon; Seemannslied-Wiege, Walzer am Abend
export const MUSIK = {
  morgen: {
    name: 'Morgenwind', takt: 6, e: 0.2, art: 'wiege',
    A: {
      akkorde: 'G | C | G | D7 | Em | C | D | G',
      melodie: 'D5:2 G5:1 B5:2 A5:1 | G5:3 E5:3 | D5:2 G5:1 B5:2 D6:1 | C6:3 A5:3 | B5:2 A5:1 G5:2 E5:1 | E5:3 G5:2 E5:1 | F#5:2 A5:1 D6:2 C6:1 | B5:3 G5:3',
    },
    B: {
      akkorde: 'C | G | Am | D | C | G | Am D | G',
      melodie: 'E5:2 G5:1 C6:3 | B5:2 A5:1 G5:3 | A5:2 C6:1 E6:2 D6:1 | D6:3 A5:3 | G5:2 E5:1 C6:2 B5:1 | D6:2 B5:1 G5:3 | A5:2 C6:1 F#5:2 A5:1 | G5:6',
    },
  },
  mittag: {
    name: 'Hafenbetrieb', takt: 8, e: 0.17, art: 'gerade',
    A: {
      akkorde: 'D | G | D | A | D | G | A7 | D',
      melodie: 'A4:1 D5:1 F#5:1 A5:1 F#5:2 D5:2 | G5:2 B5:1 A5:1 G5:2 D5:2 | F#5:1 A5:1 D6:2 A5:2 F#5:2 | E5:2 A5:1 B5:1 C#6:2 A5:2 | F#5:2 D5:1 F#5:1 A5:2 F#5:2 | B5:2 G5:1 B5:1 D6:2 B5:2 | A5:2 E5:1 F#5:1 G5:2 C#5:2 | D5:6 r:2',
    },
    B: {
      akkorde: 'G | D | Em | A | G | D | Em A | D',
      melodie: 'D6:2 B5:2 G5:2 B5:2 | A5:2 F#5:2 D5:2 F#5:2 | G5:1 F#5:1 E5:2 G5:2 B5:2 | A5:4 E5:4 | B5:1 C#6:1 D6:2 B5:2 G5:2 | A5:2 F#5:1 G5:1 A5:2 D6:2 | E6:2 D6:2 C#6:2 B5:1 C#6:1 | D6:6 r:2',
    },
  },
  abend: {
    name: 'Abendlicht', takt: 6, e: 0.27, art: 'walzer',
    A: {
      akkorde: 'D | Bm | G | A | D | Bm | Em A | D',
      melodie: 'F#5:4 E5:1 D5:1 | D5:4 F#5:2 | B5:4 A5:1 G5:1 | E5:6 | F#5:2 A5:2 D6:2 | D6:3 C#6:1 B5:2 | G5:2 E5:1 A5:2 G5:1 | F#5:6',
    },
    B: {
      akkorde: 'G | D | Em | A | Bm | G | Em A | D',
      melodie: 'D6:4 B5:2 | A5:4 F#5:2 | G5:3 B5:1 E6:2 | C#6:4 A5:2 | B5:2 D6:2 F#6:2 | D6:4 B5:2 | B5:2 G5:1 A5:2 C#6:1 | D6:6',
    },
  },
  nacht: {
    name: 'Ankerlicht', takt: 6, e: 0.34, art: 'wiege',
    A: {
      akkorde: 'G | Em | C | D | G | Em | C D | G',
      melodie: 'B4:3 D5:3 | E5:4 D5:2 | E5:3 G5:3 | F#5:4 E5:1 D5:1 | B4:3 D5:3 | G5:4 E5:2 | E5:2 G5:1 F#5:3 | G5:6',
    },
    B: {
      akkorde: 'C | G | Am | Em | C | G | Am D | G',
      melodie: 'G5:3 E5:3 | D5:4 B4:2 | C5:3 E5:3 | B4:6 | E5:2 G5:1 C6:3 | B5:4 G5:2 | A5:2 E5:1 F#5:2 A5:1 | G5:6',
    },
  },
  sturm: {
    name: 'Sturmlage', takt: 6, e: 0.2, art: 'wiege',
    A: {
      akkorde: 'Dm | C | Dm | A | Dm | Bb | C | Dm',
      melodie: 'D5:2 F5:1 A5:2 F5:1 | E5:2 G5:1 C6:2 G5:1 | F5:2 A5:1 D6:2 A5:1 | C#6:3 A5:3 | D6:2 C6:1 A5:2 F5:1 | F5:2 D5:1 Bb4:3 | C5:2 E5:1 G5:2 E5:1 | D5:6',
    },
    B: {
      akkorde: 'F | C | Dm | A | Bb | F | Gm A | Dm',
      melodie: 'A5:2 C6:1 A5:2 F5:1 | G5:2 E5:1 C5:3 | F5:2 A5:1 D6:3 | C#6:2 B5:1 A5:3 | D6:2 Bb5:1 F5:3 | A5:2 F5:1 C5:3 | Bb5:2 G5:1 A5:2 C#6:1 | D6:6',
    },
  },
  fest: {
    name: 'Hafenfest', takt: 8, e: 0.14, art: 'polka',
    A: {
      akkorde: 'G | C G | D | D7 | D7 | D7 | G | G',
      melodie: 'D5:1 G5:1 B5:1 G5:1 D6:2 B5:2 | C6:1 B5:1 A5:1 G5:1 B5:2 G5:2 | A5:1 F#5:1 D5:1 F#5:1 A5:2 F#5:2 | C6:2 A5:2 F#5:2 D5:2 | F#5:1 G5:1 A5:1 B5:1 C6:2 A5:2 | D6:2 C6:1 A5:1 F#5:2 A5:2 | G5:1 A5:1 B5:1 C6:1 D6:2 B5:2 | G5:6 r:2',
    },
    B: {
      akkorde: 'C | C | G | G | D | D | G | G',
      melodie: 'E6:2 C6:2 G5:2 C6:2 | E6:1 D6:1 C6:1 B5:1 C6:4 | D6:2 B5:2 G5:2 B5:2 | D6:1 C6:1 B5:1 A5:1 B5:4 | A5:2 F#5:2 D5:2 F#5:2 | A5:1 B5:1 C6:1 B5:1 A5:4 | B5:2 D6:2 B5:1 G5:1 A5:2 | G5:6 r:2',
    },
  },
};

// Nordsee (P89, V48): rauer und weiter, Fiddel statt Flöte, Shanty-Anklang, Bordun, Mixolydisch und Moll
export const MUSIK_NORDSEE = {
  morgen: {
    name: 'Ebbe am Morgen', takt: 6, e: 0.22, art: 'wiege',
    A: {
      akkorde: 'G | F | G | D | G | F | C D | G',
      melodie: 'G5:2 A5:1 B5:2 G5:1 | A5:2 F5:1 C6:2 A5:1 | B5:2 D6:1 B5:2 G5:1 | A5:3 F#5:3 | D5:2 G5:1 B5:2 D6:1 | C6:2 A5:1 F5:3 | E5:2 G5:1 F#5:2 A5:1 | G5:6',
    },
    B: {
      akkorde: 'Em | F | G | D | Em | C | F D | G',
      melodie: 'B5:2 G5:1 E5:3 | F5:2 A5:1 C6:3 | B5:2 A5:1 G5:3 | A5:2 F#5:1 D5:3 | E5:2 G5:1 B5:2 E6:1 | C6:2 G5:1 E5:3 | F5:2 A5:1 A5:2 F#5:1 | G5:6',
    },
  },
  mittag: {
    name: 'Krabbenkutter', takt: 8, e: 0.17, art: 'gerade',
    A: {
      akkorde: 'D | C | D | A | D | C | G A | D',
      melodie: 'A4:2 D5:1 E5:1 F#5:2 A5:2 | G5:2 E5:1 G5:1 C6:2 G5:2 | F#5:1 G5:1 A5:2 D6:2 A5:2 | E5:2 C#5:2 E5:2 A5:2 | D6:2 A5:1 F#5:1 D5:2 F#5:2 | E5:2 G5:2 C6:2 G5:2 | B5:2 G5:2 A5:1 G5:1 E5:2 | D5:6 r:2',
    },
    B: {
      akkorde: 'G | D | C | D | G | D | C A | D',
      melodie: 'B5:2 D6:2 B5:2 G5:2 | A5:2 F#5:2 A5:2 D6:2 | C6:2 G5:2 E5:2 G5:2 | F#5:2 A5:2 D5:4 | G5:1 A5:1 B5:2 D6:2 B5:2 | A5:2 D6:2 F#5:2 A5:2 | G5:2 E5:2 C#5:2 E5:2 | D5:6 r:2',
    },
  },
  abend: {
    name: 'Deichabend', takt: 6, e: 0.28, art: 'walzer',
    A: {
      akkorde: 'Em | C | G | D | Em | Am | B7 | Em',
      melodie: 'E5:2 G5:2 B5:2 | C6:4 B5:1 A5:1 | B5:4 G5:2 | A5:4 F#5:2 | G5:2 B5:2 E6:2 | E6:3 D6:1 C6:2 | B5:2 A5:2 F#5:2 | G5:6',
    },
    B: {
      akkorde: 'C | G | D | Em | C | G | Am B7 | Em',
      melodie: 'E6:3 D6:1 C6:2 | B5:4 D6:2 | A5:4 F#5:2 | G5:4 E5:2 | C6:2 E6:2 C6:2 | D6:4 B5:2 | C6:2 A5:1 B5:2 D#6:1 | E6:6',
    },
  },
  nacht: {
    name: 'Leuchtfeuer', takt: 6, e: 0.36, art: 'wiege',
    A: {
      akkorde: 'Am | G | Am | Em | Am | F | G | Am',
      melodie: 'E5:3 A5:3 | G5:4 D5:2 | E5:2 A5:1 C6:3 | B5:6 | A5:3 E5:3 | F5:4 A5:2 | G5:3 B4:3 | A4:6',
    },
    B: {
      akkorde: 'F | C | G | Am | F | C | G E | Am',
      melodie: 'A5:3 C6:3 | G5:4 E5:2 | D5:3 G5:3 | A5:6 | C6:2 A5:1 F5:3 | E5:3 G5:3 | B4:2 D5:1 B4:2 G#4:1 | A4:6',
    },
  },
  sturm: {
    name: 'Windstau', takt: 6, e: 0.19, art: 'wiege',
    A: {
      akkorde: 'Dm | C | Dm | Am | Dm | C | Bb C | Dm',
      melodie: 'A4:2 D5:1 F5:2 D5:1 | E5:2 G5:1 C5:2 E5:1 | F5:2 A5:1 D6:2 A5:1 | C6:2 A5:1 E5:3 | D6:2 C6:1 A5:2 F5:1 | G5:2 E5:1 C5:3 | D5:2 F5:1 E5:2 G5:1 | D5:6',
    },
    B: {
      akkorde: 'F | C | Gm | Dm | F | C | Gm A | Dm',
      melodie: 'F5:2 A5:1 C6:3 | C6:2 G5:1 E5:3 | D5:2 G5:1 Bb5:3 | A5:2 F5:1 D5:3 | C6:2 A5:1 F5:2 A5:1 | G5:2 E5:1 C6:3 | Bb5:2 G5:1 A5:2 C#6:1 | D6:6',
    },
  },
  fest: {
    name: 'Kutterkorso', takt: 8, e: 0.15, art: 'polka',
    A: {
      akkorde: 'G | C | G | D | G | C | D7 | G',
      melodie: 'D5:1 G5:1 G5:1 A5:1 B5:2 G5:2 | C6:1 B5:1 A5:1 G5:1 E5:2 G5:2 | D5:1 G5:1 B5:1 D6:1 B5:2 G5:2 | A5:1 B5:1 A5:1 F#5:1 D5:4 | G5:1 A5:1 B5:1 C6:1 D6:2 B5:2 | E6:2 C6:2 G5:2 E5:2 | F#5:2 A5:2 C6:2 A5:2 | G5:6 r:2',
    },
    B: {
      akkorde: 'Em | C | G | D | Em | C | Am D | G',
      melodie: 'B5:2 G5:1 B5:1 E6:2 B5:2 | C6:2 G5:1 C6:1 E6:2 C6:2 | D6:2 B5:1 G5:1 D5:2 G5:2 | A5:2 F#5:1 A5:1 D6:4 | E6:1 D6:1 B5:2 G5:2 B5:2 | C6:1 B5:1 G5:2 E5:2 G5:2 | A5:2 C6:2 F#5:2 A5:2 | G5:6 r:2',
    },
  },
};

export const THEMEN = { ostsee: MUSIK, nordsee: MUSIK_NORDSEE };

// Instrumente je Meer (V48) und ab welcher Ausbaustufe sie dazukommen (V49).
// Stufe 0 und 1: nur Gitarre (sie spielt dann auch die Melodie). Stufe 6: kleines Ensemble.
export const BESETZUNG = {
  ostsee: [
    { id: 'gitarre', ab: 0, rolle: 'begleitung' },
    { id: 'bass', ab: 2, rolle: 'bass' },
    { id: 'floete', ab: 3, rolle: 'melodie' },
    { id: 'akkordeon', ab: 4, rolle: 'akkorde' },
    { id: 'streicher', ab: 5, rolle: 'flaeche' },
    { id: 'klarinette', ab: 6, rolle: 'gegenstimme' },
    { id: 'schellen', ab: 6, rolle: 'takt' },
    { id: 'glocken', ab: 7, rolle: 'echo' },
    { id: 'horn', ab: 8, rolle: 'schluss' },
  ],
  nordsee: [
    { id: 'gitarre', ab: 0, rolle: 'begleitung' },
    { id: 'bass', ab: 2, rolle: 'bass' },
    { id: 'fiddel', ab: 3, rolle: 'melodie' },
    { id: 'akkordeon', ab: 4, rolle: 'bordun' },
    { id: 'streicher', ab: 5, rolle: 'flaeche' },
    { id: 'fiddel2', ab: 6, rolle: 'gegenstimme' },
    { id: 'trommel', ab: 6, rolle: 'takt' },
    { id: 'glocken', ab: 7, rolle: 'echo' },
    { id: 'horn', ab: 8, rolle: 'schluss' },
  ],
};

// Anzeige-Namen der Instrumente (Ton-Feld, Tonprobe)
export const INSTRUMENT_NAMEN = {
  gitarre: 'Gitarre', bass: 'Bass', floete: 'Flöte', fiddel: 'Fiddel', akkordeon: 'Akkordeon',
  streicher: 'Streicher', klarinette: 'Klarinette', fiddel2: 'zweite Fiddel', schellen: 'Schellen',
  trommel: 'Trommel', glocken: 'Glockenspiel', horn: 'Horn',
};

// ---------------------------------------------------------------------------
// Lesen der Schreibweise
// ---------------------------------------------------------------------------

const STAMM = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** "F#5" -> MIDI 78, "Bb4" -> 70, "r" -> null */
export function notenNummer(name) {
  if (name === 'r') return null;
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
  if (!m) throw new Error(`Note nicht lesbar: ${name}`);
  return 12 * (Number(m[3]) + 1) + STAMM[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
}

const ARTEN = {
  '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus4: [0, 5, 7], 6: [0, 4, 7, 9],
};

/** "F#m7" -> { grund: 66 (Fis4), toene: [0, 3, 7, 10], name } ; Grundton in der 4. Oktave (MIDI 60..71) */
export function akkord(name) {
  const m = /^([A-G])(#|b)?(.*)$/.exec(name);
  if (!m || !ARTEN[m[3]]) throw new Error(`Akkord nicht lesbar: ${name}`);
  const grund = 60 + ((STAMM[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12);
  return { name, grund, toene: ARTEN[m[3]], moll: m[3].startsWith('m') && !m[3].startsWith('maj') };
}

/**
 * Ein Teil (A oder B) als Liste von Takten:
 *   [{ akkorde: [{ ab, laenge, ...akkord }], noten: [{ ab, laenge, midi }] }]
 * ab und laenge in Achteln ab Taktbeginn.
 */
export function teilLesen(teil, takt) {
  const akk = teil.akkorde.split('|').map((s) => s.trim());
  const mel = teil.melodie.split('|').map((s) => s.trim());
  if (akk.length !== mel.length) throw new Error('Akkorde und Melodie haben verschieden viele Takte');
  return akk.map((a, i) => {
    const namen = a.split(/\s+/);
    const laenge = takt / namen.length;
    const akkorde = namen.map((n, k) => ({ ab: k * laenge, laenge, ...akkord(n) }));
    let ab = 0;
    const noten = [];
    for (const tok of mel[i].split(/\s+/)) {
      const [n, d] = tok.split(':');
      const len = Number(d);
      if (!(len > 0)) throw new Error(`Länge fehlt: ${tok}`);
      const midi = notenNummer(n);
      if (midi != null) noten.push({ ab, laenge: len, midi });
      ab += len;
    }
    if (Math.abs(ab - takt) > 1e-9) throw new Error(`Takt ${i + 1} hat ${ab} statt ${takt} Achtel: ${mel[i]}`);
    return { akkorde, noten };
  });
}

/** Akkord, der in einem Takt an Achtel-Position ab klingt */
export function akkordBei(taktDaten, ab) {
  let a = taktDaten.akkorde[0];
  for (const x of taktDaten.akkorde) if (x.ab <= ab + 1e-9) a = x;
  return a;
}
