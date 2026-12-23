// Hafenmeister: Musik-Maschine für die komponierten Themen (P101, V47 bis V51)
//
// Statt einer frei erfundenen Melodie spielt die Maschine die Themen aus themen.js in Varianten:
//   - Thema nach Meer und Lage: Morgen, Mittag, Abend, Nacht, Sturm, Fest; ruhiger Abend (P46) als warme
//     Fassung des Abend-Themas (V47, V48)
//   - Form je Stück anders (A B A, A A' B, ...), Wiederholungen verziert, nachts schlichter
//   - Instrumente nach Ausbaustufe: Stufe 0 und 1 nur Gitarre, ab Stufe 6 kleines Ensemble (V49)
//   - Lage: viele Boote dichtere Begleitung, Großschiff im Hafen tiefer Grundton, Sturm in Moll (V50)
//   - Nach jedem Stück eine bis zweieinhalb Minuten nur Hafen (V51); ein Wechsel der Lage (Abend beginnt,
//     Sturm, Fest, neuer Morgen) kürzt die Pause, damit das passende Stück bald kommt
//
// Der Planer (waehleThema, planeStueck, besetzung) ist reines JavaScript ohne Web Audio und in
// tests/musik.test.mjs geprüft. Die Klänge erzeugt MusikMaschine zur Laufzeit (eigene Synthese,
// Gitarre und Bass als gezupfte Saite nach Karplus-Strong, keine Audiodateien).

import { THEMEN, BESETZUNG, INSTRUMENT_NAMEN, teilLesen, akkordBei } from './themen.js';

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export const PAUSE = Object.freeze({ min: 60, max: 150, erstes: 4, wechsel: [5, 10], nachStueck: 12 });

/** Kleiner Zufallsgenerator mit Startwert (für Tests und Hörproben wiederholbar) */
export function zufall(seed = (Math.random() * 2 ** 32) >>> 0) {
  let s = seed >>> 0;
  const r = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.zw = (a, b) => a + r() * (b - a);
  r.wahl = (arr) => arr[Math.floor(r() * arr.length)];
  return r;
}

/**
 * Tageszeit für die Musik aus Phase, Uhrzeit und Dunkelheit.
 * Der Spieltag läuft 6:30 bis 19:00, danach Abend bis 22:00 (render/landschaft/zeit.js).
 */
export function tageszeitAus({ phase = 'tag', uhrzeit = null, nacht = 0 } = {}) {
  if (nacht >= 0.6) return 'nacht';
  if (phase === 'abend' || phase === 'nacht') return phase === 'nacht' ? 'nacht' : 'abend';
  if (Number.isFinite(uhrzeit) && uhrzeit >= 4 && uhrzeit < 11) return 'morgen';
  return 'mittag';
}

/** Welches Thema passt zur Lage: { meer, id, ruhig } */
export function waehleThema(lage) {
  const meer = lage.meer === 'nordsee' ? 'nordsee' : 'ostsee';
  if (lage.wetter === 'sturm') return { meer, id: 'sturm', ruhig: false };
  const tz = lage.tageszeit || 'mittag';
  if (lage.fest && tz !== 'nacht') return { meer, id: 'fest', ruhig: false };
  if (lage.ruhig && (tz === 'abend' || tz === 'nacht')) return { meer, id: 'abend', ruhig: true };
  return { meer, id: THEMEN[meer][tz] ? tz : 'mittag', ruhig: false };
}

/**
 * Knoten trennen, sobald alle Klangquellen darunter verklungen sind (ohne Quelle gleich). Für Musik und Hafenklang
 * (W2-30, Welle-1-Fund ton B4): ohne das blieben Hüllkurven, Filter und Panner hängen, die Zahl lebender Knoten wuchs.
 */
export function abbauen(knoten) {
  if (!knoten || !knoten.length) return;
  const quellen = knoten.filter((n) => typeof n.stop === 'function');
  let offen = quellen.length;
  const weg = () => { for (const n of knoten) try { n.disconnect(); } catch (e) { /* egal */ } };
  if (!offen) { weg(); return; }
  for (const q of quellen) q.onended = () => { if (--offen === 0) weg(); };
}

const TAGESZEITEN = ['morgen', 'mittag', 'abend', 'nacht'];

/**
 * Vorspulen (3x, 8x): der Abend dauert dann nur wenige Sekunden, ein Stück aber 25 bis 70. Statt nach der
 * Uhrzeit beim Start wählt das nächste Stück unter den Tageszeiten, die seit dem letzten Stück vorbeikamen,
 * die am längsten nicht gespielte. So kommen Abend und Nacht reihum dran (W2-30, Welle-1-Fund ton B3).
 * gesehen: Tageszeiten seit dem letzten Stück, zuletzt: { tageszeit: Zeitpunkt des letzten Stücks }
 */
export function tageszeitReihum(aktuell, gesehen = [], zuletzt = {}) {
  const kandidaten = [aktuell, ...TAGESZEITEN.filter((tz) => tz !== aktuell && gesehen.includes(tz))];
  let beste = aktuell;
  for (const tz of kandidaten) if ((zuletzt[tz] ?? -Infinity) < (zuletzt[beste] ?? -Infinity)) beste = tz;
  return beste;
}

/** Stimmung für Vergleiche: ändert sie sich, ist es ein Wechsel der Lage (Pause wird kürzer). */
export function stimmungsSchluessel(lage) {
  const w = waehleThema(lage);
  return `${w.meer}/${w.id}${w.ruhig ? '/ruhig' : ''}`;
}

/** Wie dicht die Begleitung ist (V50): nach liegenden Booten, nachts eine Stufe leiser */
export function dichteAus(lage) {
  const b = lage.boote ?? 0;
  let d = b < 6 ? 0 : b < 25 ? 1 : 2;
  if (lage.tageszeit === 'nacht') d -= 1;
  if ((lage.stufe ?? 1) <= 1) d = Math.min(d, 1);
  return ['licht', 'normal', 'dicht'][clamp(d, 0, 2)];
}

/**
 * Instrumente, die gerade mitspielen dürfen (V49): nach Stufe, beim Fest die ganze Kapelle,
 * nachts ohne Schlagwerk und Horn, bei Sturm ohne Glockenspiel.
 */
export function besetzung(lage, themaId) {
  const meer = lage.meer === 'nordsee' ? 'nordsee' : 'ostsee';
  let stufe = clamp(Math.round(lage.stufe ?? 1), 0, 9);
  if (themaId === 'fest') stufe = Math.max(stufe, 6);
  const tz = lage.tageszeit;
  return BESETZUNG[meer].filter((i) => {
    if (i.ab > stufe) return false;
    if ((tz === 'nacht' || themaId === 'nacht') && (i.rolle === 'takt' || i.rolle === 'schluss')) return false;
    if (themaId === 'abend' && i.rolle === 'takt') return false;
    if (themaId === 'sturm' && i.rolle === 'echo') return false;
    return true;
  });
}

/** Ruhige Fassung (P46): Dur-Akkorde auf Tonika und Subdominante als großer Septakkord, Moll mit kleiner Septime */
function ruhigeAkkorde(takte) {
  const letzter = takte[takte.length - 1].akkorde.at(-1);
  const tonika = letzter.grund % 12;
  return takte.map((t) => ({
    ...t,
    akkorde: t.akkorde.map((a) => {
      if (a.toene.length > 3) return a;
      const stufe = ((a.grund % 12) - tonika + 12) % 12;
      if (a.moll) return { ...a, toene: [0, 3, 7, 10] };
      if (stufe === 0 || stufe === 5) return { ...a, toene: [0, 4, 7, 11] };
      return a;
    }),
  }));
}

/** Tonleiter (Tonklassen) eines Themas aus seinen Melodien */
function tonleiter(takte) {
  const s = new Set();
  for (const t of takte) for (const n of t.noten) s.add(n.midi % 12);
  return s;
}

/** Verzierung: zwischen Terzen ein Durchgangston (die erste Note gibt ein Achtel ab) */
function verzieren(takt, leiter, rng) {
  const noten = [];
  const alt = takt.noten;
  for (let i = 0; i < alt.length; i++) {
    const n = alt[i];
    const naechste = alt[i + 1];
    const abstand = naechste ? naechste.midi - n.midi : 0;
    if (naechste && n.laenge >= 2 && Math.abs(abstand) >= 3 && Math.abs(abstand) <= 4 && naechste.ab === n.ab + n.laenge && rng() < 0.6) {
      const richtung = Math.sign(abstand);
      let mitte = null;
      for (let k = 1; k < Math.abs(abstand); k++) if (leiter.has(((n.midi + richtung * k) % 12 + 12) % 12)) { mitte = n.midi + richtung * k; break; }
      if (mitte != null) {
        noten.push({ ...n, laenge: n.laenge - 1 });
        noten.push({ ab: n.ab + n.laenge - 1, laenge: 1, midi: mitte, verziert: true });
        continue;
      }
    }
    noten.push(n);
  }
  return { ...takt, noten };
}

/** Schlichte Fassung (nachts): kurze Noten verschmelzen mit der vorigen */
function schlicht(takt) {
  const noten = [];
  for (const n of takt.noten) {
    const vor = noten[noten.length - 1];
    if (n.laenge === 1 && vor && vor.ab + vor.laenge === n.ab && n.ab % 3 !== 0) vor.laenge += 1;
    else noten.push({ ...n });
  }
  return { ...takt, noten };
}

/**
 * Plant ein ganzes Stück als Liste von Takten:
 *   { teil: 'A'|'B'|null, nr, abschnitt, rolle: 'intro'|'haupt'|'schluss', daten, e, takt, art, dichte,
 *     instrumente: [ids], melodie: id|null, abschnittEnde }
 */
export function planeStueck(lage, rng = zufall()) {
  const wahl = waehleThema(lage);
  const thema = THEMEN[wahl.meer][wahl.id];
  let A = teilLesen(thema.A, thema.takt);
  let B = teilLesen(thema.B, thema.takt);
  if (wahl.ruhig) { A = ruhigeAkkorde(A); B = ruhigeAkkorde(B); }
  const leiter = tonleiter([...A, ...B]);
  const e = thema.e * (wahl.ruhig ? 1.12 : 1) * rng.zw(0.97, 1.03);
  const nacht = wahl.id === 'nacht' || lage.tageszeit === 'nacht';
  const stufe = clamp(Math.round(lage.stufe ?? 1), 0, 9);

  // Form des Stücks
  let form;
  if (wahl.id === 'fest') form = ['A', 'A', 'B', 'B', 'A'];
  else if (nacht) form = rng() < 0.5 ? ['A', 'B'] : ['A', 'B', 'A'];
  else if (stufe <= 1) form = rng.wahl([['A', 'B'], ['A', 'A'], ['A', 'B', 'A']]);
  else form = rng.wahl([['A', 'B', 'A'], ['A', 'A', 'B'], ['A', 'B', 'B', 'A'], ['A', 'A', 'B', 'A']]);

  const alle = besetzung(lage, wahl.id);
  const ids = alle.map((i) => i.id);
  const rolle = (r) => alle.find((i) => i.rolle === r)?.id ?? null;
  const melodieInstr = rolle('melodie');
  const dichte = dichteAus({ ...lage, tageszeit: nacht ? 'nacht' : lage.tageszeit });
  const basis = new Set(alle.filter((i) => ['begleitung', 'bass', 'akkorde', 'bordun'].includes(i.rolle)).map((i) => i.id));
  if (nacht) { const f = rolle('flaeche'); if (f) basis.add(f); }

  const takte = [];
  const gemeinsam = { thema: wahl, name: thema.name, e, takt: thema.takt, art: thema.art, dichte };

  // Vorspiel: die letzten zwei Akkorde von A ohne Melodie (Kadenz führt ins Thema), nachts nur einer
  const vorspiel = nacht ? A.slice(-1) : A.slice(-2);
  for (const t of vorspiel) takte.push({ ...gemeinsam, teil: null, nr: -1, abschnitt: -1, rolle: 'intro', daten: { akkorde: t.akkorde, noten: [] }, instrumente: [...basis], melodie: null, abschnittEnde: false });

  const gesehen = {};
  form.forEach((teil, abschnitt) => {
    const wdh = gesehen[teil] = (gesehen[teil] ?? -1) + 1;
    let quelle = teil === 'A' ? A : B;
    if (nacht) quelle = quelle.map(schlicht);
    else if (wdh > 0 && wahl.id !== 'sturm' && rng() < 0.7) quelle = quelle.map((t) => verzieren(t, leiter, rng));

    // Wer spielt die Melodie: ohne Melodie-Instrument die Gitarre; manchmal beginnt die Gitarre allein
    // und die Flöte (Fiddel) übernimmt; in einer Wiederholung übernimmt ab Stufe 4 mal das Akkordeon
    let melodie = melodieInstr ?? 'gitarre';
    if (melodieInstr && abschnitt === 0 && wahl.id !== 'fest' && rng() < 0.3) melodie = 'gitarre';
    if (melodieInstr && wdh > 0 && ids.includes('akkordeon') && rng() < 0.35) melodie = 'akkordeon';

    // Aufbau: der erste Abschnitt ohne Gegenstimme, Schlagwerk und Echo (außer beim Fest)
    const instr = abschnitt === 0 && wahl.id !== 'fest'
      ? alle.filter((i) => !['gegenstimme', 'takt', 'echo'].includes(i.rolle) && (i.rolle !== 'flaeche' || nacht)).map((i) => i.id)
      : [...ids];
    quelle.forEach((daten, nr) => takte.push({
      ...gemeinsam, teil, nr, abschnitt, rolle: 'haupt', daten, instrumente: instr, melodie, abschnittEnde: nr === quelle.length - 1,
    }));
  });

  // Schluss: ein Takt Tonika ausklingen
  const tonika = A[A.length - 1].akkorde.at(-1);
  takte.push({
    ...gemeinsam, teil: null, nr: -1, abschnitt: form.length, rolle: 'schluss',
    daten: { akkorde: [{ ...tonika, ab: 0, laenge: thema.takt }], noten: [] },
    instrumente: alle.filter((i) => ['begleitung', 'bass', 'flaeche', 'schluss', 'bordun', 'akkorde'].includes(i.rolle)).map((i) => i.id),
    melodie: null, abschnittEnde: true,
  });
  return { ...gemeinsam, takte, form, instrumente: ids, dauer: takte.length * thema.takt * e };
}

// ---------------------------------------------------------------------------
// Klang
// ---------------------------------------------------------------------------

// Lautstärken der Instrumente (gemessen an der alten Musik: Mittel etwa -26 dB)
const LAUT = {
  gitarre: 0.16, gitarreMelodie: 0.36, bass: 0.075, floete: 0.07, fiddel: 0.05, akkordeon: 0.022, akkordeonMelodie: 0.05,
  streicher: 0.012, klarinette: 0.016, fiddel2: 0.01, schellen: 0.05, trommel: 0.12, glocken: 0.03, horn: 0.03, grundton: 0.025,
};

export class MusikMaschine {
  /**
   * ctx: AudioContext (oder OfflineAudioContext), ziel: Knoten, in den die Musik läuft,
   * rauschen: { white } Puffer für Schellen und Bogen, rng: Zufall (optional)
   */
  constructor(ctx, ziel, { rauschen = null, rng = zufall() } = {}) {
    this.ctx = ctx;
    this.ziel = ziel;
    this.rauschen = rauschen;
    this.rng = rng;
    this.lage = { meer: 'ostsee', tageszeit: 'morgen', wetter: 'ruhig', fest: false, ruhig: false, stufe: 1, boote: 3, grossschiff: false };
    this.stueck = null;     // laufendes Stück (Plan)
    this.idx = 0;           // nächster Takt
    this.naechster = 0;     // Startzeit des nächsten Takts
    this.pauseBis = ctx.currentTime + PAUSE.erstes;
    this.endeZeit = -Infinity;
    this.wechsel = false;   // Lage hat sich geändert: Stück am Abschnittsende beenden
    this._schluessel = stimmungsSchluessel(this.lage);
    this._saiten = new Map();
    this._akkord = null;
    this._gegen = null;
    this.tempo = 1;                 // Spieltempo (1, 3, 8): ab 3x wechselt die Tageszeit kein Stück mehr
    this._gesehen = new Set(['morgen']);
    this._zuletzt = {};
  }

  /** Spieltempo aus dem Spiel (game.speed). Pause zählt nicht als Tempo. */
  setTempo(tempo) {
    this.tempo = Number.isFinite(tempo) && tempo > 0 ? tempo : 1;
  }

  /** Lage setzen (Teilwerte). Ändert sich die Stimmung, endet das Stück am nächsten Abschnitt und die Pause wird kürzer. */
  setLage(teil) {
    Object.assign(this.lage, teil);
    if (TAGESZEITEN.includes(this.lage.tageszeit)) this._gesehen.add(this.lage.tageszeit);
    const neu = stimmungsSchluessel(this.lage);
    if (neu === this._schluessel) return false;
    const alt = this._schluessel;
    this._schluessel = neu;
    // Vorspulen: nur Sturm und Fest beenden ein Stück; die Tageszeit holt das nächste Stück reihum nach
    const nurTageszeit = (k) => TAGESZEITEN.includes(k.split('/')[1]);
    if (this.tempo > 1 && nurTageszeit(alt) && nurTageszeit(neu)) {
      if (alt.replace('/ruhig', '') === neu.replace('/ruhig', '')) { this._ruhigWechsel = true; return true; }
      return false;
    }
    // Mittag nach Morgen und Nacht nach Abend sind kein Wechsel: das nächste Stück nimmt einfach das neue Thema,
    // das laufende Abendstück spielt zu Ende
    if ((/\/morgen$/.test(alt) && /\/mittag$/.test(neu)) || (/\/abend$/.test(alt) && /\/nacht$/.test(neu))) return false;
    // ruhiger Abend: gleiches Thema, nur wärmer; ab dem nächsten Abschnitt ohne Pause
    if (alt.replace('/ruhig', '') === neu.replace('/ruhig', '')) { this._ruhigWechsel = true; return true; }
    this.wechsel = true;
    const jetzt = this.ctx.currentTime;
    if (!this.stueck) this.pauseBis = Math.min(this.pauseBis, Math.max(jetzt + this.rng.zw(...PAUSE.wechsel), this.endeZeit + PAUSE.nachStueck));
    return true;
  }

  /** Plant Takte bis jetzt + vorlauf. Gibt true zurück, solange ein Stück läuft. */
  tick(jetzt, vorlauf = 0.35) {
    if (!this.stueck) {
      if (jetzt < this.pauseBis) return false;
      this._neuesStueck(jetzt + 0.1);
    }
    if (this.naechster < jetzt - 0.1) this.naechster = jetzt + 0.05;   // nach Stummschalten oder Hintergrund
    while (this.stueck && this.naechster < jetzt + vorlauf) {
      const t = this.stueck.takte[this.idx];
      this._spieleTakt(t, this.naechster);
      this.naechster += t.takt * t.e;
      this.idx++;
      // Lage gewechselt: nach dem Abschnitt Schluss, statt weiterzuspielen
      if (t.abschnittEnde && t.rolle === 'haupt') {
        if (this.wechsel) this.idx = this.stueck.takte.length - 1;
        else if (this._ruhigWechsel) this._ruhigUmstellen();
      }
      if (this.idx >= this.stueck.takte.length) this._stueckEnde();
    }
    return !!this.stueck;
  }

  /** Spielt sofort ein Stück (Tonprobe), ohne auf die Pause zu warten. */
  jetztSpielen() {
    this.stueck = null;
    this.pauseBis = this.ctx.currentTime;
  }

  /** Was gerade läuft (für das Ton-Feld und die Tonprobe) */
  get zustand() {
    const s = this.stueck;
    const jetzt = this.ctx.currentTime;
    return {
      spielt: !!s,
      name: s?.name ?? null,
      thema: s ? `${s.thema.meer}/${s.thema.id}${s.thema.ruhig ? '/ruhig' : ''}` : null,
      instrumente: s ? s.instrumente.map((i) => INSTRUMENT_NAMEN[i] ?? i) : [],
      pauseNoch: s ? 0 : Math.max(0, this.pauseBis - jetzt),
    };
  }

  /** Akkord, den die Musik zuletzt gespielt hat: [grund (MIDI), toene] oder null */
  aktuellerAkkord() {
    return this._akkord ? [this._akkord.grund, this._akkord.toene] : null;
  }

  _neuesStueck(t) {
    this.wechsel = false;
    this._ruhigWechsel = false;
    const aktuell = this.lage.tageszeit;
    let lage = this.lage;
    if (this.tempo > 1 && TAGESZEITEN.includes(aktuell) && TAGESZEITEN.includes(waehleThema(lage).id)) {
      lage = { ...lage, tageszeit: tageszeitReihum(aktuell, [...this._gesehen], this._zuletzt) };
    }
    this._zuletzt[lage.tageszeit] = this.ctx.currentTime;
    this._gesehen = new Set(TAGESZEITEN.includes(aktuell) ? [aktuell] : []);
    this.stueck = planeStueck(lage, this.rng);
    this.stueck.lage = lage;
    this.idx = 0;
    this.naechster = t;
    this._gegen = null;
  }

  _ruhigUmstellen() {
    this._ruhigWechsel = false;
    // Rest des Stücks in der neuen Fassung neu planen, ohne Vorspiel. Beim Vorspulen kann gerade ein Stück
    // einer anderen Tageszeit laufen: dann bleibt es, wie es ist.
    const basis = { ...(this.stueck.lage ?? this.lage), ruhig: !!this.lage.ruhig };
    if (waehleThema(basis).id !== this.stueck.thema.id) return;
    const neu = planeStueck(basis, this.rng);
    neu.lage = basis;
    const rest = neu.takte.filter((x) => x.rolle !== 'intro');
    this.stueck = { ...neu, takte: [...this.stueck.takte.slice(0, this.idx), ...rest] };
  }

  _stueckEnde() {
    const s = this.stueck;
    const gewechselt = this.wechsel;
    this.endeZeit = this.naechster + 2;
    this.stueck = null;
    this.wechsel = false;
    // Wegen eines Wechsels früher beendet: das passende Stück kommt nach kurzer Pause
    if (gewechselt) { this.pauseBis = this.endeZeit + PAUSE.nachStueck; return; }
    const kurz = (s?.thema?.id === 'abend' || s?.thema?.id === 'nacht') ? 0.8 : 1;
    this.pauseBis = this.endeZeit + this.rng.zw(PAUSE.min, PAUSE.max) * kurz;
  }

  // ---- ein Takt ------------------------------------------------------------

  /** Neuer Knoten der laufenden Stimme: wird abgebaut, wenn alle Klangquellen des Takts verklungen sind. */
  _neu(n) {
    this._stimme?.push(n);
    return n;
  }

  _spieleTakt(t, t0) {
    this._stimme = [];
    try {
      this._spieleTaktKnoten(t, t0);
    } finally {
      const knoten = this._stimme;
      this._stimme = null;
      abbauen(knoten);
    }
  }

  _spieleTaktKnoten(t, t0) {
    const e = t.e;
    const hat = (id) => t.instrumente.includes(id);
    const daten = t.daten;
    const grossschiff = this.lage.grossschiff && t.thema.id !== 'nacht';
    this._akkord = daten.akkorde[0];

    // Gitarre: Begleitmuster nach Art und Dichte
    if (hat('gitarre')) this._begleitung(t, t0, hat('bass'), t.melodie === 'gitarre');

    for (const a of daten.akkorde) {
      const ta = t0 + a.ab * e;
      const len = a.laenge * e;
      // Bass
      if (hat('bass')) this._bass(t, a, ta, len);
      // Akkordeon: Ostsee Akkorde, Nordsee Bordun aus Grundton und Quinte der Tonart
      if (hat('akkordeon') && t.melodie !== 'akkordeon') this._akkordeonBegleitung(t, a, ta, len);
      // Streicher-Fläche
      if (hat('streicher')) this._streicher(a, ta, len, t.rolle === 'schluss');
      // Großschiff im Hafen: tiefer Grundton (V50)
      if (grossschiff && t.rolle !== 'intro') this._grundton(a, ta, len);
      // Gegenstimme: haltende Akkordtöne mit kurzer Stimmführung
      if (hat('klarinette')) this._gegenstimme('klarinette', a, ta, len, 58, 70);
      if (hat('fiddel2')) this._gegenstimme('fiddel2', a, ta, len, 62, 74);
    }

    // Melodie
    if (t.melodie) for (const n of daten.noten) this._melodieNote(t.melodie, t0 + n.ab * e, n.laenge * e, n.midi);

    // Schlagwerk
    if (hat('schellen')) this._schellen(t, t0);
    if (hat('trommel')) this._trommel(t, t0);

    // Glockenspiel: Echo am Phrasenende (Takt 4 und 8 eines Teils)
    if (hat('glocken') && t.rolle === 'haupt' && (t.nr === 3 || t.nr === 7)) {
      const letzte = daten.noten[daten.noten.length - 1];
      if (letzte && letzte.laenge >= 3) {
        const a = akkordBei(daten, letzte.ab);
        const toene = a.toene.slice(0, 3).map((iv) => a.grund + 24 + iv);
        toene.forEach((m, i) => this._glocke(t0 + (letzte.ab + 1 + i * 0.5) * e, m, i === 2 ? 1 : 0.7));
      }
    }
    // Horn: am Schluss und zu Beginn eines Abschnitts ein tiefer, weicher Ton
    if (hat('horn') && (t.rolle === 'schluss' || (t.rolle === 'haupt' && t.nr === 0 && t.abschnitt > 0))) {
      const a = daten.akkorde[0];
      this._horn(t0, t.takt * e * (t.rolle === 'schluss' ? 1.6 : 0.9), a.grund - 12);
    }
  }

  _begleitung(t, t0, mitBass, leise) {
    const e = t.e;
    const d = t.rolle === 'schluss' ? 'schluss' : t.dichte;
    const vol = LAUT.gitarre * (leise ? 0.5 : 1) * (mitBass ? 1 : 1.3) * (t.thema.id === 'nacht' ? 0.8 : 1);
    for (const a of t.daten.akkorde) {
      const g = a.grund;                       // 60..71
      const tief = g - 12 - (g - 12 > 55 ? 12 : 0);   // Bass-Saite E2..D3
      const t3 = g + a.toene[1], t5 = g + a.toene[2], okt = g + 12;
      const bassTon = mitBass ? t5 - 12 : tief;
      const anschlag = (ab, noten, v = 1, strum = 0) => noten.forEach((m, i) => {
        if (ab < a.laenge - 1e-9) this._saite('gitarre', t0 + (a.ab + ab) * e + i * strum, m, vol * v * (i === 0 ? 1 : 0.8));
      });
      if (d === 'schluss') { anschlag(0, [tief, g, t3, t5, okt], 1, 0.035); continue; }
      const L = a.laenge;
      switch (t.art) {
        case 'walzer':
          anschlag(0, [bassTon], 1);
          if (d !== 'licht') anschlag(2, [t3, t5], 0.6, 0.012);
          anschlag(4, [t3, t5], 0.55, 0.012);
          if (d === 'dicht') { anschlag(1, [t5], 0.4); anschlag(3, [okt], 0.4); anschlag(5, [t5], 0.35); }
          break;
        case 'gerade':
          anschlag(0, [bassTon], 1);
          if (L > 4) anschlag(4, [mitBass ? t3 : t5 - 12], 0.85);
          if (d !== 'licht') { anschlag(2, [t3, t5, okt], 0.5, 0.01); if (L > 6) anschlag(6, [t3, t5, okt], 0.5, 0.01); }
          if (d === 'dicht') for (const s of [1, 3, 5, 7]) anschlag(s, [t5, okt], 0.28, 0.008);
          break;
        case 'polka':
          anschlag(0, [bassTon], 1);
          anschlag(2, [t3, t5, okt], 0.55, 0.008);
          if (L > 4) { anschlag(4, [mitBass ? t3 : t5 - 12], 0.9); anschlag(6, [t3, t5, okt], 0.55, 0.008); }
          if (d === 'dicht') for (const s of [3, 7]) anschlag(s, [t5, okt], 0.3, 0.006);
          break;
        default: // wiege, 6/8
          if (d === 'licht') { anschlag(0, [bassTon], 1); if (L > 3) anschlag(3, [t3, t5], 0.6, 0.015); break; }
          anschlag(0, [bassTon], 1); anschlag(1, [t3], 0.55); anschlag(2, [t5], 0.55);
          if (L > 3) { anschlag(3, [okt], 0.65); anschlag(4, [t5], 0.5); anschlag(5, [t3], 0.5); }
          if (d === 'dicht') { anschlag(0, [t3, t5], 0.35, 0.02); if (L > 3) anschlag(3, [t3, t5], 0.35, 0.02); }
      }
    }
  }

  _bass(t, a, ta, len) {
    const e = t.e;
    const g = a.grund - 24 + (a.grund - 24 < 40 ? 12 : 0);   // E2..Dis3
    const q = g + 7 - (g + 7 > 52 ? 12 : 0);
    const v = LAUT.bass * (t.thema.id === 'nacht' ? 0.75 : 1);
    if (t.rolle === 'schluss') { this._saite('bass', ta, g, v); return; }
    this._saite('bass', ta, g, v);
    const halbe = (t.art === 'gerade' || t.art === 'polka') ? 4 : 3;
    if (len / e > halbe + 0.5 && t.art !== 'walzer') this._saite('bass', ta + halbe * e, q, v * 0.8);
  }

  // ---- Instrumente ------------------------------------------------------------

  /** Gezupfte Saite (Karplus-Strong), je Tonhöhe einmal berechnet und dann als Puffer abgespielt */
  _saite(art, t, midi, vol) {
    const ctx = this.ctx;
    const key = `${art}:${midi}`;
    let s = this._saiten.get(key);
    if (!s) {
      s = saitePuffer(ctx, mtof(midi), art === 'bass' ? { dauer: 2.2, hell: 0.12, daempf: 0.9975 } : { dauer: 2.6, hell: 0.45, daempf: 0.996 });
      this._saiten.set(key, s);
    }
    const src = this._neu(ctx.createBufferSource());
    src.buffer = s.puffer;
    src.playbackRate.value = s.rate;
    const g = this._neu(ctx.createGain());
    g.gain.value = vol;
    src.connect(g);
    g.connect(this.ziel);
    src.start(t);
    src.stop(t + s.puffer.duration / s.rate);
  }

  _melodieNote(instr, t, len, midi) {
    if (instr === 'gitarre') this._saite('gitarre', t, midi, LAUT.gitarreMelodie);
    else if (instr === 'floete') this._floete(t, len, midi);
    else if (instr === 'fiddel') this._fiddel(t, len, midi, LAUT.fiddel);
    else if (instr === 'akkordeon') this._akkordeon(t, len, midi, LAUT.akkordeonMelodie);
  }

  _env(dest, t, a, peak, d, hold = 0) {
    const g = this._neu(this.ctx.createGain());
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
    g.connect(dest);
    return g;
  }

  _filter(dest, type, freq, q = 1, gain = 0) {
    const f = this._neu(this.ctx.createBiquadFilter());
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    if (gain) f.gain.value = gain;
    f.connect(dest);
    return f;
  }

  _osc(dest, type, f, t, stop, detune = 0) {
    const o = this._neu(this.ctx.createOscillator());
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (detune) o.detune.value = detune;
    o.connect(dest);
    o.start(t);
    o.stop(stop);
    return o;
  }

  _vibrato(t, end, f, rate, tiefe, verzoegerung, ziele) {
    const lfo = this._neu(this.ctx.createOscillator());
    lfo.frequency.value = rate;
    const d = this._neu(this.ctx.createGain());
    d.gain.setValueAtTime(0, t);
    d.gain.linearRampToValueAtTime(f * tiefe, t + verzoegerung);
    lfo.connect(d);
    for (const o of ziele) d.connect(o.frequency);
    lfo.start(t);
    lfo.stop(end);
  }

  /** Flöte (Ostsee): Sinus mit etwas Dreieck, Atemgeräusch im Ansatz, verzögertes Vibrato */
  _floete(t, len, midi) {
    const f = mtof(midi);
    const hold = Math.max(0.05, len * 0.86 - 0.05);
    const g = this._env(this.ziel, t, 0.06, LAUT.floete, 0.22, hold);
    const end = t + hold + 0.35;
    const o1 = this._osc(g, 'sine', f, t, end);
    const tri = this._neu(this.ctx.createGain());
    tri.gain.value = 0.22;
    tri.connect(g);
    const o2 = this._osc(tri, 'triangle', f, t, end);
    this._vibrato(t, end, f, 5.1, 0.005, Math.min(0.35, hold), [o1, o2]);
    if (this.rauschen?.white) {
      const atem = this._env(this.ziel, t, 0.02, LAUT.floete * 0.18, 0.12);
      const bp = this._filter(atem, 'bandpass', f * 2, 1.5);
      const src = this._neu(this.ctx.createBufferSource());
      src.buffer = this.rauschen.white;
      src.connect(bp);
      src.start(t, this.rng() * 2);
      src.stop(t + 0.2);
    }
  }

  /** Fiddel (Nordsee): Sägezahn hinter zwei Korpus-Resonanzen, Bogenansatz, Vibrato nach kurzem Halten */
  _fiddel(t, len, midi, peak) {
    const f = mtof(midi);
    const hold = Math.max(0.06, len * 0.9 - 0.06);
    const lp = this._filter(this.ziel, 'lowpass', 4200, 0.7);
    const k2 = this._filter(lp, 'peaking', 2800, 1.2, 5);
    const k1 = this._filter(k2, 'peaking', 480, 1.4, 7);
    const g = this._env(k1, t, 0.07, peak, 0.16, hold);
    const end = t + hold + 0.3;
    const o1 = this._osc(g, 'sawtooth', f, t, end, -3);
    const o2 = this._osc(g, 'sawtooth', f, t, end, 4);
    this._vibrato(t, end, f, 5.6, 0.007, Math.min(0.3, hold * 0.8), [o1, o2]);
  }

  /** Akkordeon: zwei leicht verstimmte Zungen (Musette) hinter einem Tiefpass, Balg-Tremolo */
  _akkordeon(t, len, midi, peak, dest = this.ziel) {
    const f = mtof(midi);
    const ctx = this.ctx;
    const hold = Math.max(0.06, len * 0.9 - 0.04);
    const lp = this._filter(dest, 'lowpass', 2000, 0.8);
    const g = this._env(lp, t, 0.04, peak, 0.15, hold);
    const end = t + hold + 0.25;
    const amp = this._neu(ctx.createGain());
    amp.gain.value = 0.85;
    amp.connect(g);
    const lfo = this._neu(ctx.createOscillator());
    lfo.frequency.value = 5.4;
    const tiefe = this._neu(ctx.createGain());
    tiefe.gain.value = 0.12;
    lfo.connect(tiefe);
    tiefe.connect(amp.gain);
    lfo.start(t);
    lfo.stop(end);
    this._osc(amp, 'square', f, t, end, -6);
    const saw = this._neu(ctx.createGain());
    saw.gain.value = 0.6;
    saw.connect(amp);
    this._osc(saw, 'sawtooth', f, t, end, 6);
  }

  _akkordeonBegleitung(t, a, ta, len) {
    const e = t.e;
    const nord = t.thema.meer === 'nordsee';
    const v = LAUT.akkordeon * (t.thema.id === 'nacht' ? 0.7 : 1);
    if (nord) {
      // Bordun: Grundton und Quinte der Tonart (Schlussakkord) tief, darüber der Akkord leise
      const ton = this.stueck?.takte?.at(-1)?.daten.akkorde[0].grund ?? a.grund;
      this._akkordeon(ta, len, ton - 12, v * 0.8);
      this._akkordeon(ta, len, ton - 5, v * 0.6);
      return;
    }
    const toene = a.toene.slice(0, 3).map((iv) => a.grund + iv);
    if (t.art === 'polka' || t.art === 'gerade') {
      // Nachschlag auf 2 und 4
      for (const s of [2, 6]) if (s < a.laenge) toene.forEach((m) => this._akkordeon(ta + s * e, e * 1.2, m, v * 0.8));
    } else {
      toene.forEach((m) => this._akkordeon(ta, len, m, v * 0.7));
    }
  }

  _streicher(a, ta, len, schluss) {
    const lp = this._filter(this.ziel, 'lowpass', 1300, 0.5);
    const g = this._env(lp, ta, Math.min(0.6, len * 0.4), LAUT.streicher, schluss ? 1.6 : 0.7, Math.max(0, len - 0.6));
    const end = ta + len + 1.8;
    for (const iv of a.toene.slice(0, 3)) {
      const f = mtof(a.grund - 12 + iv);
      this._osc(g, 'sawtooth', f, ta, end, -8);
      this._osc(g, 'sawtooth', f, ta, end, 8);
    }
  }

  _gegenstimme(instr, a, ta, len, lo, hi) {
    // Akkordton, der dem vorigen Ton der Gegenstimme am nächsten liegt
    const kandidaten = [];
    for (let m = lo; m <= hi; m++) if (a.toene.includes(((m - a.grund) % 12 + 12) % 12)) kandidaten.push(m);
    if (!kandidaten.length) return;
    const vor = this._gegen ?? kandidaten[Math.floor(kandidaten.length / 2)];
    let best = kandidaten[0];
    for (const m of kandidaten) if (Math.abs(m - vor) < Math.abs(best - vor) || (Math.abs(m - vor) === Math.abs(best - vor) && m !== vor)) best = m;
    this._gegen = best;
    if (instr === 'fiddel2') this._fiddel(ta, len, best, LAUT.fiddel2);
    else {
      const f = mtof(best);
      const lp = this._filter(this.ziel, 'lowpass', 1600, 0.7);
      const g = this._env(lp, ta, 0.08, LAUT.klarinette, 0.2, Math.max(0.05, len - 0.25));
      this._osc(g, 'square', f, ta, ta + len + 0.1);
    }
  }

  _grundton(a, ta, len) {
    const m = a.grund - 24 - (a.grund - 24 > 43 ? 12 : 0);   // tief, etwa 33..43 (A1..G2)
    const g = this._env(this.ziel, ta, 0.25, LAUT.grundton, 0.6, Math.max(0, len - 0.4));
    const end = ta + len + 0.8;
    this._osc(g, 'sine', mtof(m), ta, end);
    // Oberton, damit man ihn auch aus kleinen Handy-Lautsprechern ahnt
    const o = this._neu(this.ctx.createGain());
    o.gain.value = 0.35;
    o.connect(g);
    this._osc(o, 'triangle', mtof(m + 12), ta, end);
  }

  _schellen(t, t0) {
    if (!this.rauschen?.white) return;
    const e = t.e;
    const n = t.takt;
    for (let s = 0; s < n; s++) {
      const betont = t.takt === 6 ? s % 3 === 0 : s % 2 === 0;
      const v = LAUT.schellen * (betont ? 1 : 0.5) * (t.dichte === 'dicht' ? 1.15 : 1);
      const tt = t0 + s * e;
      const g = this._env(this.ziel, tt, 0.004, v, 0.07);
      const hp = this._filter(g, 'highpass', 7000, 0.7);
      const src = this._neu(this.ctx.createBufferSource());
      src.buffer = this.rauschen.white;
      src.connect(hp);
      src.start(tt, this.rng() * 2);
      src.stop(tt + 0.12);
    }
  }

  _trommel(t, t0) {
    const e = t.e;
    const schlaege = t.takt === 6 ? [[0, 1], [2, 0.35], [3, 0.75], [5, 0.35]] : [[0, 1], [2, 0.4], [4, 0.8], [6, 0.4]];
    for (const [s, v] of schlaege) {
      if (t.dichte === 'licht' && v < 0.5) continue;
      const tt = t0 + s * e;
      const g = this._env(this.ziel, tt, 0.003, LAUT.trommel * v, 0.22);
      const o = this._osc(g, 'sine', 120, tt, tt + 0.3);
      o.frequency.exponentialRampToValueAtTime(58, tt + 0.12);
    }
  }

  _glocke(t, midi, v) {
    const f = mtof(midi);
    const p = LAUT.glocken * v;
    for (const [r, g, d] of [[1, 1, 1.1], [2.76, 0.35, 0.35], [5.4, 0.12, 0.15]]) {
      const env = this._env(this.ziel, t, 0.002, p * g, d);
      this._osc(env, 'sine', f * r, t, t + d + 0.05);
    }
  }

  _horn(t, len, midi) {
    const lp = this._filter(this.ziel, 'lowpass', 650, 0.8);
    const g = this._env(lp, t, 0.18, LAUT.horn, 0.5, Math.max(0, len - 0.5));
    const end = t + len + 0.6;
    this._osc(g, 'sawtooth', mtof(midi), t, end, -4);
    this._osc(g, 'sawtooth', mtof(midi), t, end, 4);
  }
}

/**
 * Karplus-Strong: gezupfte Saite als Puffer. Die Rückkopplung mittelt zwei Nachbarn, die Periode ist
 * darum N - 0,5 Samples; playbackRate gleicht den Rest aus, die Tonhöhe stimmt auf wenige Cent.
 */
export function saitePuffer(ctx, f, { dauer = 2.5, hell = 0.45, daempf = 0.996 } = {}) {
  const sr = ctx.sampleRate;
  const N = Math.max(4, Math.round(sr / f + 0.5));
  const len = Math.floor(sr * dauer);
  const puffer = ctx.createBuffer(1, len, sr);
  const out = puffer.getChannelData(0);
  const ring = new Float32Array(N);
  let lp = 0;
  let mittel = 0;
  for (let i = 0; i < N; i++) { lp += hell * ((Math.random() * 2 - 1) - lp); ring[i] = lp; mittel += lp; }
  mittel /= N;
  let max = 0;
  for (let i = 0; i < N; i++) { ring[i] -= mittel; max = Math.max(max, Math.abs(ring[i])); }
  const norm = max > 0 ? 1 / max : 1;
  for (let i = 0; i < N; i++) ring[i] *= norm;
  let idx = 0;
  for (let n = 0; n < len; n++) {
    const a = ring[idx];
    const b = ring[idx + 1 === N ? 0 : idx + 1];
    out[n] = a;
    ring[idx] = daempf * 0.5 * (a + b);
    idx = idx + 1 === N ? 0 : idx + 1;
  }
  // weich ausblenden
  const aus = Math.min(len, Math.floor(sr * 0.3));
  for (let n = 0; n < aus; n++) out[len - 1 - n] *= n / aus;
  return { puffer, rate: f * (N - 0.5) / sr };
}
