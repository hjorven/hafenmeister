// Hafenmeister: Ton und Musik
//
// Der Hafen (Wellen, Brandung, Möwen, Wind, Regen, ferner Diesel) klingt aus echten Aufnahmen
// mit freier Lizenz (CC0, Herkunft in klaenge/QUELLEN.md, zusammen unter 1 MB). Alles andere
// (Oberfläche, Münzen, Hörner, Glocken, Musik) wird zur Laufzeit mit der Web Audio API erzeugt (P100).
//
// main.js lädt diese Datei automatisch und ruft init(game) auf. Danach:
//   game.audio.play('muenze');    // oder ohne Import: game.emit('sound', 'muenze')
//
// Direkt ohne Spielobjekt (z.B. Testseite):
//   import { audio } from './audio.js';
//   audio.init();                 // einmal beim Start, wartet auf die erste Berührung
//   audio.play('muenze');         // Effekt abspielen
//   audio.horn('L');              // Schiffshorn nach Größe
//   audio.setPhase('abend');      // 'tag' | 'abend' | 'nacht'
//   audio.setWeather('sturm');    // 'ruhig' | 'wind' | 'sturm'
//   audio.setFest(true);          // Festmusik (Hafenfest mit Musik, P38), tags und abends
//   audio.setHarbor({ stufe: 3, boote: 12 });
//   audio.setVolume('musik', 0.4);
//   audio.toggleMute();
//
// Details und Liste aller Klänge: web/js/audio/README.md

const STORAGE_KEY = 'hafenmeister.audio.v1';
const DEFAULTS = Object.freeze({ master: 0.8, musik: 0.5, atmo: 0.7, effekte: 0.8, stumm: false });
const VOLUME_KEYS = ['master', 'musik', 'atmo', 'effekte'];
const BUSES = ['musik', 'atmo', 'effekte'];
const MAX_VOICES = 24;
const SFX_GAIN = 2.2; // Effekte sind leise gebaut, hier auf Spielniveau angehoben
const MUSIC_GAIN = 3;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
// Regler 0..1 auf Lautstärke abbilden, damit sich der Regler gleichmäßig anfühlt.
const perceptual = (v) => v * v;

function loadSettings() {
  const s = { ...DEFAULTS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const data = JSON.parse(raw);
      for (const k of VOLUME_KEYS) {
        if (typeof data[k] === 'number' && isFinite(data[k])) s[k] = clamp(data[k], 0, 1);
      }
      if (typeof data.stumm === 'boolean') s.stumm = data.stumm;
    }
  } catch (e) { /* privater Modus oder gesperrter Speicher: Standardwerte */ }
  return s;
}

function saveSettings(s) {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch (e) { /* egal */ }
}

// ---------------------------------------------------------------------------
// Atmosphäre: Werte je Wetter und Tageszeit
// ---------------------------------------------------------------------------

// wave: Wellenteppich (Aufnahme), wind: Windschleife (Aufnahme), heulen: Sturm in den Wanten,
// rain: Regen (Aufnahme), steg: wie oft Wellen an den Steg schlagen, rig: Fallen am Mast
const WETTER = {
  ruhig: { wave: 1.0, waveEvery: [5, 9], wind: 0.14, heulen: 0, rain: 0, gull: 1, rig: 1, steg: 1, thunder: false },
  wind: { wave: 1.3, waveEvery: [4, 7], wind: 0.42, heulen: 0.12, rain: 0, gull: 0.6, rig: 2.2, steg: 1.5, thunder: false },
  sturm: { wave: 1.7, waveEvery: [3, 5], wind: 0.8, heulen: 0.45, rain: 0.55, gull: 0, rig: 3.5, steg: 2, thunder: true },
};

// Aufnahmen im Ordner klaenge/ (Herkunft und Lizenz: klaenge/QUELLEN.md).
// loop: läuft durchgehend (wird beim Laden nahtlos gemacht), teile: einzelne Klänge, durch Stille getrennt
const AUFNAHMEN = {
  wellen: { loop: true },
  wind: { loop: true },
  regen: { loop: true },
  diesel: { loop: true },
  moewen: { teile: true },
  steg: { teile: true },
  brandung: { teile: true },
};

// Häufige Klänge leiser und mit leichter Tonhöhen-Streuung, seltene deutlicher (V52)
const HAEUFIG = {
  klick: 40, auswahl: 30, abbrechen: 30, platz: 25, muenze: 12, 'leine-greifen': 35,
  'leine-einrasten': 20, anlegen: 30, eintrag: 30, bewertung: 15, platsch: 40,
};
const HAEUFIG_LAUT = 0.75;
const SELTEN = { stufe: 1.2, erfolg: 1.15, stufenziel: 1.15, moment: 1.1, stammgast: 1.1, fertig: 1.1 };

const TAGESZEIT = {
  tag: { gull: 1, vol: 1 },
  abend: { gull: 0.35, vol: 0.9 },
  nacht: { gull: 0, vol: 0.75 },
};

// ---------------------------------------------------------------------------
// Musik: 6/8-Takt, leichte Seemannslied-Stimmung, D-Dur
// ---------------------------------------------------------------------------

const DUR = [0, 4, 7];
const MOLL = [0, 3, 7];
const DUR7 = [0, 4, 7, 11]; // großer Septakkord: weich und warm (ruhiger Abend)
const MOLL7 = [0, 3, 7, 10];
const PENTA_DUR = [62, 64, 66, 69, 71]; // D E Fis A H
const PENTA_MOLL = [62, 65, 67, 69, 72]; // D F G A C

const MUSIK = {
  tag: {
    e: 0.21, pad: 0.03, pluck: 0.85, bass: 0.2, pulse: false, melody: 0.9, scale: PENTA_DUR,
    chords: [[62, DUR], [67, DUR], [62, DUR], [69, DUR], [71, MOLL], [67, DUR], [62, DUR], [69, DUR]],
  },
  abend: {
    e: 0.26, pad: 0.035, pluck: 0.35, bass: 0.17, pulse: false, melody: 0.7, scale: PENTA_DUR,
    chords: [[71, MOLL], [67, DUR], [62, DUR], [69, DUR]],
  },
  nacht: {
    e: 0.3, pad: 0.03, pluck: 0, bass: 0.13, pulse: false, melody: 0.45, scale: PENTA_DUR,
    chords: [[62, DUR], [71, MOLL], [67, DUR], [62, DUR]],
  },
  sturm: {
    e: 0.19, pad: 0.03, pluck: 0, bass: 0.13, pulse: true, melody: 0.5, scale: PENTA_MOLL,
    chords: [[62, MOLL], [70, DUR], [65, DUR], [69, DUR]],
  },
  // Ruhiger Abend (P46, features/stimmung.js): alles kassiert, alle versorgt. Langsamer, Septakkorde,
  // weichere Fläche hinter einem tieferen Filter, sparsam gezupft
  ruhig: {
    e: 0.3, pad: 0.045, padCut: 650, pluck: 0.3, bass: 0.15, pulse: false, melody: 0.6, scale: PENTA_DUR,
    chords: [[62, DUR7], [67, DUR7], [71, MOLL7], [69, DUR]],
  },
  // Hafenfest (P38, features/hafenfest.js): Kapelle auf der Bühne, schneller und zum Schunkeln
  fest: {
    e: 0.16, pad: 0.025, pluck: 1, bass: 0.22, pulse: true, melody: 1, scale: PENTA_DUR,
    chords: [[62, DUR], [67, DUR], [69, DUR], [62, DUR], [67, DUR], [62, DUR], [69, DUR], [62, DUR]],
  },
};

// Nordsee (P89): eigene Musikfarbe, "rau, weit, warm". G-Dur statt D-Dur, etwas langsamer, ein
// Akkordeon spielt die Melodie (statt der Flöte), darunter ein leiser Bordun aus Grundton und Quinte wie
// beim Shanty. Abends und nachts e-Moll-Farben. Gewählt mit audio.setRevier('nordsee').
const PENTA_G = [67, 69, 71, 74, 76]; // G A H D E
const PENTA_A_MOLL = [69, 72, 74, 76, 79]; // A C D E G
const MUSIK_NORDSEE = {
  tag: {
    e: 0.24, pad: 0.022, pluck: 0.55, bass: 0.18, drone: 0.05, pulse: false, melody: 0.9, scale: PENTA_G, stimme: 'akkordeon',
    chords: [[67, DUR], [72, DUR], [67, DUR], [74, DUR], [64, MOLL], [72, DUR], [67, DUR], [74, DUR]],
  },
  abend: {
    e: 0.28, pad: 0.03, pluck: 0.3, bass: 0.16, drone: 0.05, pulse: false, melody: 0.75, scale: PENTA_G, stimme: 'akkordeon',
    chords: [[64, MOLL], [72, DUR], [67, DUR], [74, DUR]],
  },
  nacht: {
    e: 0.32, pad: 0.028, pluck: 0, bass: 0.12, drone: 0.04, pulse: false, melody: 0.45, scale: PENTA_G, stimme: 'akkordeon',
    chords: [[67, DUR], [64, MOLL], [72, DUR], [67, DUR]],
  },
  sturm: {
    e: 0.2, pad: 0.03, pluck: 0, bass: 0.13, drone: 0.05, pulse: true, melody: 0.5, scale: PENTA_A_MOLL, stimme: 'akkordeon',
    chords: [[69, MOLL], [67, DUR], [65, DUR], [64, DUR]],
  },
  ruhig: {
    e: 0.32, pad: 0.04, padCut: 600, pluck: 0.25, bass: 0.14, drone: 0.04, pulse: false, melody: 0.6, scale: PENTA_G, stimme: 'akkordeon',
    chords: [[67, DUR7], [72, DUR7], [64, MOLL7], [74, DUR]],
  },
  // Fest an der Nordsee (Kutterkorso, eigenes Hafenfest): Shanty zum Schunkeln
  fest: {
    e: 0.17, pad: 0.02, pluck: 1, bass: 0.22, drone: 0, pulse: true, melody: 1, scale: PENTA_G, stimme: 'akkordeon',
    chords: [[67, DUR], [72, DUR], [74, DUR], [67, DUR], [72, DUR], [67, DUR], [74, DUR], [67, DUR]],
  },
};

// Rhythmen für einen 6/8-Takt: [Achtel-Position, Länge in Achteln]
const RHYTHMEN = [
  [[0, 2], [2, 1], [3, 3]],
  [[0, 3], [3, 2], [5, 1]],
  [[0, 1], [1, 1], [2, 1], [3, 3]],
  [[0, 2], [2, 1], [3, 2], [5, 1]],
  [[0, 3], [3, 3]],
];
const SCHLUSS = [[[0, 6]], [[0, 3], [3, 3]]];

// ---------------------------------------------------------------------------
// Effekte
// ---------------------------------------------------------------------------

// label: Anzeige in der Testseite, wet: Hallanteil, gap: Mindestabstand in s,
// queue: zu schnelle Aufrufe werden um gap versetzt nachgespielt statt verworfen
export const SOUNDS = {
  klick: { label: 'Antippen', wet: 0, gap: 0.03 },
  auswahl: { label: 'Boot ausgewählt', wet: 0.1, gap: 0.05 },
  abbrechen: { label: 'Abbrechen', wet: 0, gap: 0.05 },
  platz: { label: 'Platz zugewiesen', wet: 0.1, gap: 0.05 },
  anlegen: { label: 'Boot legt an', wet: 0.15, gap: 0.08 },
  passt: { label: 'Passt! Boot auf Zentimeter in der Box (P96)', wet: 0.3, gap: 0.4 },
  ablegen: { label: 'Boot legt ab (Motor)', wet: 0.15, gap: 0.2 },
  platsch: { label: 'Platschen', wet: 0.1, gap: 0.05 },
  muenze: { label: 'Münze kassieren', wet: 0.15, gap: 0.03, queue: true },
  'strich-ende': { label: 'Münzstrich fertig', wet: 0.35, gap: 0.2 },
  'leine-greifen': { label: 'Leine greifen', wet: 0.1, gap: 0.1 },
  'leine-einrasten': { label: 'Leine rastet ein', wet: 0.15, gap: 0.06, queue: true },
  'vorspulen-start': { label: 'Vorspulen Start', wet: 0.3, gap: 0.3 },
  'vorspulen-ende': { label: 'Vorspulen Ende', wet: 0.3, gap: 0.3 },
  kasse: { label: 'Alles kassieren', wet: 0.2, gap: 0.3 },
  bauen: { label: 'Bauen (Hämmern)', wet: 0.15, gap: 0.3 },
  fertig: { label: 'Bau fertig', wet: 0.3, gap: 0.2 },
  stufe: { label: 'Neue Ausbaustufe', wet: 0.4, gap: 1 },
  erfolg: { label: 'Erfolg (Wimpel, Pokal mit { gross: true })', wet: 0.35, gap: 0.6 },
  bewertung: { label: 'Bewertung (Anker)', wet: 0.25, gap: 0.1 },
  abgelehnt: { label: 'Boot fährt weiter', wet: 0.2, gap: 0.3 },
  fehler: { label: 'Geht nicht', wet: 0, gap: 0.15 },
  hinweis: { label: 'Hinweis', wet: 0.25, gap: 0.3 },
  glocke: { label: 'Schiffsglocke', wet: 0.35, gap: 0.5 },
  horn: { label: 'Schiffshorn', wet: 0.3, gap: 0.25 },
  hafenhorn: { label: 'Hafenhorn (Kassieren)', wet: 0.45, gap: 0.8 },
  glockenschlag: { label: 'Ein Schlag der Hafenglocke (antippen)', wet: 0.4, gap: 0.12 },
  moewen: { label: 'Möwen fliegen auf', wet: 0.3, gap: 0.6 },
  plaetschern: { label: 'Leises Plätschern (Wellenring)', wet: 0.25, gap: 0.25 },
  fernglas: { label: 'Fernglas ansetzen', wet: 0.1, gap: 0.4 },
  sturmwarnung: { label: 'Sturmwarnung', wet: 0.4, gap: 2 },
  regatta: { label: 'Regatta-Startschuss', wet: 0.5, gap: 1 },
  seenot: { label: 'Seenotretter läuft aus', wet: 0.3, gap: 2 },
  serie: { label: 'Serie passgenau (schritt 1 bis 3, 3 = Akkord)', wet: 0.45, gap: 0.15 },
  abendruhe: { label: 'Ruhiger Abend (Lichterketten an)', wet: 0.55, gap: 3 },
  stammgast: { label: 'Neuer Stammgast', wet: 0.4, gap: 1 },
  stufenziel: { label: 'Stufenziel erreicht', wet: 0.4, gap: 2 },
  moment: { label: 'Moment im Hafen (P104: Voll, Stirnplatz, Päckchen, Serie)', wet: 0.5, gap: 2 },
  miau: { label: 'Hafenkatze miaut (antippen)', wet: 0.15, gap: 0.5 },
  wuff: { label: 'Hafenhund bellt (antippen)', wet: 0.2, gap: 0.5 },
  reiher: { label: 'Graureiher fliegt auf', wet: 0.3, gap: 0.8 },
  rohrsaenger: { label: 'Teichrohrsänger im Schilf (Naturecke)', wet: 0.25, gap: 4 },
  froesche: { label: 'Frösche am Abend (Naturecke)', wet: 0.3, gap: 5 },
  eintrag: { label: 'Neu im Logbuch (leise, höchstens alle 12 s)', wet: 0.2, gap: 12 },
  feuerwerk: { label: 'Feuerwerk (Rakete, Knall, Knistern)', wet: 0.5, gap: 0.35 },
  donner: { label: 'Donner zum Blitz', wet: 0.3, gap: 4 },
  austernfischer: { label: 'Austernfischer rufen (Nordsee)', wet: 0.3, gap: 1.5 },
  kutter: { label: 'Krabbenkutter tuckert (Nordsee)', wet: 0.2, gap: 3 },
};

// Schiffshörner: kleine Boote hoch und kurz, große tief und lang
const HOERNER = {
  S: { f: [523], len: 0.35, cut: 3500, peak: 0.11, wet: 0.15 },
  M: { f: [311], len: 0.7, cut: 2500, peak: 0.12, wet: 0.25 },
  L: { f: [185, 233], len: 1.1, cut: 1800, peak: 0.09, wet: 0.35 },
  XL: { f: [98, 147], len: 1.8, cut: 1100, peak: 0.09, wet: 0.5 },
  XXL: { f: [65, 98, 131], len: 2.6, cut: 800, peak: 0.065, wet: 0.6 }, // Kreuzfahrtschiff
};

// ---------------------------------------------------------------------------

class HafenAudio {
  constructor() {
    this.supported = typeof window !== 'undefined' && !!(window.AudioContext || window.webkitAudioContext);
    this.settings = typeof window !== 'undefined' ? loadSettings() : { ...DEFAULTS };
    this.state = { phase: 'tag', wetter: 'ruhig', stufe: 1, boote: 3, nacht: 0, revier: 'ostsee', nebel: 0, regen: 0, naehe: 0.6 };
    this._aufn = null;   // geladene Aufnahmen (AUFNAHMEN), erst nach der ersten Berührung
    this.ctx = null;
    this._initialized = false;
    this._listeners = new Set();
    this._lastPlayed = new Map();
    this._voiceEnds = [];
    this._timer = null;
    this._amb = null;
    this._mus = null;
    this._hiddenSuspended = false;
    this._onGesture = this._onGesture.bind(this);
    this._onVisibility = this._onVisibility.bind(this);
  }

  // ---- Öffentliche Schnittstelle ------------------------------------------

  /** Einmal beim Start aufrufen. Ton beginnt mit der ersten Berührung oder Taste. */
  init() {
    if (this._initialized || !this.supported) return this;
    this._initialized = true;
    // Browser erlauben Ton erst nach einer Nutzeraktion. Auf iOS zählt touchend,
    // in Chrome pointerup oder keydown. Die Listener bleiben, damit der Ton nach
    // einer Unterbrechung (Anruf, Bildschirmsperre) wieder anspringt.
    for (const ev of ['pointerdown', 'pointerup', 'touchend', 'mousedown', 'keydown']) {
      window.addEventListener(ev, this._onGesture, { capture: true, passive: true });
    }
    document.addEventListener('visibilitychange', this._onVisibility);
    return this;
  }

  /** true, sobald Ton tatsächlich läuft. */
  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Kann direkt aus einem Klick-Handler aufgerufen werden. */
  unlock() {
    if (!this.supported) return Promise.resolve(false);
    if (!this.ctx) this._build();
    const ctx = this.ctx;
    // iOS: einen stillen Puffer innerhalb der Geste abspielen
    try {
      const b = ctx.createBuffer(1, 1, ctx.sampleRate);
      const s = ctx.createBufferSource();
      s.buffer = b;
      s.connect(ctx.destination);
      s.start(0);
    } catch (e) { /* egal */ }
    const p = ctx.state === 'running' ? Promise.resolve() : ctx.resume();
    return Promise.resolve(p).then(() => {
      if (ctx.state === 'running') {
        this._startEngines();
        const p = this._pending;
        this._pending = null;
        if (p && Date.now() - p.at < 600) this.play(p.name, p.opts);
      }
      this._emit();
      return ctx.state === 'running';
    }).catch(() => false);
  }

  /** Effekt abspielen. opts: { pan: -1..1, volume: 0..1, delay: s, ... } */
  play(name, opts = {}) {
    const def = SOUNDS[name];
    if (def && !this.ready && this.ctx && !this.settings.stumm) {
      // Ton wird gerade freigeschaltet (erste Berührung): kurz merken und gleich nachholen
      this._pending = { name, opts, at: Date.now() };
      return false;
    }
    if (!def || !this.ready || this.settings.stumm || this.settings.effekte <= 0 || this.settings.master <= 0) return false;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    let t = now + 0.01 + Math.max(0, opts.delay || 0);
    const last = this._lastPlayed.get(name);
    if (last != null && t - last < def.gap) {
      // Schneller Münzstrich: jede Münze hörbar, nur leicht versetzt. Höchstens 0,6 s Rückstau.
      if (!def.queue || last + def.gap - now > 0.6) return false;
      t = last + def.gap;
    }
    this._voiceEnds = this._voiceEnds.filter((e) => e > now);
    if (this._voiceEnds.length >= MAX_VOICES + (def.queue ? 12 : 0)) return false;
    this._lastPlayed.set(name, t);

    const bus = this.bus.effekte;
    const out = ctx.createGain();
    // V52: häufige Klänge leiser und jedes Mal ein wenig anders hoch, seltene etwas lauter
    const streu = HAEUFIG[name];
    const art = streu ? HAEUFIG_LAUT : (SELTEN[name] || 1);
    out.gain.value = SFX_GAIN * art * clamp(opts.volume == null ? 1 : opts.volume, 0, 1.5);
    const pan = this._panner(opts.pan);
    // V45: ferne Klänge dumpfer (Tiefpass nach Abstand, opts.fern 0 nah bis 1 weit weg)
    const fern = clamp(Number(opts.fern) || 0, 0, 1);
    let lp = null;
    if (fern > 0.05 && ctx.createBiquadFilter) {
      lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900 + 17000 * (1 - fern) * (1 - fern);
      lp.connect(pan || bus.dry);
    }
    out.connect(lp || pan || bus.dry);
    if (pan) pan.connect(bus.dry);
    let wetAmount = def.wet;
    if (name === 'horn') wetAmount = (HOERNER[String(opts.groesse || 'M').toUpperCase()] || HOERNER.M).wet;
    if (wetAmount > 0) wetAmount += 0.25 * fern;
    let send = null;
    if (wetAmount > 0) {
      send = ctx.createGain();
      send.gain.value = wetAmount;
      (pan || lp || out).connect(send);
      send.connect(bus.wet);
    }
    this._streu = streu ? rand(-streu, streu) : 0;
    let dur;
    try {
      dur = this._sfx[name].call(this, t, out, opts) || 1;
    } finally {
      this._streu = 0;
    }
    this._voiceEnds.push(t + dur);
    this._cleanup([out, pan, send, lp], dur + (t - now));
    return true;
  }

  /** Gleiche Funktion wie play(), Name für die Gesten-Module. */
  sfx(name, opts = {}) {
    return this.play(name, opts);
  }

  /** Schiffshorn. groesse: 'S' | 'M' | 'L' | 'XL' | 'XXL'. opts.stoesse: Anzahl Töne. */
  horn(groesse = 'M', opts = {}) {
    return this.play('horn', { ...opts, groesse });
  }

  setPhase(phase) {
    if (!TAGESZEIT[phase] || phase === this.state.phase) return;
    this.state.phase = phase;
    if (this._mus) this._mus.pendingChange = true;
    this._emit();
  }

  /** Ruhiger Abend (P46): abends wärmere Musik, bis der nächste Tag beginnt */
  setRuhig(an) {
    if (!!an === !!this.state.ruhig) return;
    this.state.ruhig = !!an;
    if (this._mus) this._mus.pendingChange = true;
    this._emit();
  }

  /** Revier (P89): an der Nordsee eigene Musikfarbe (Akkordeon, G-Dur) und Austernfischer im Hafenklang */
  setRevier(revier) {
    const r = revier === 'nordsee' ? 'nordsee' : 'ostsee';
    if (r === this.state.revier) return;
    this.state.revier = r;
    if (this._mus) this._mus.pendingChange = true;
    this._emit();
  }

  /** Hafenfest mit Musik (P38): tags und abends spielt die Festmusik */
  setFest(an) {
    if (!!an === !!this.state.fest) return;
    this.state.fest = !!an;
    if (this._mus) this._mus.pendingChange = true;
  }

  setWeather(wetter) {
    if (!WETTER[wetter] || wetter === this.state.wetter) return;
    this.state.wetter = wetter;
    if (this._mus) this._mus.pendingChange = true;
    if (this._amb) this._amb.next.wind = 0;
    this._emit();
  }

  /** Dunkelheit 0 (Tag) bis 1 (Nacht) aus dem Licht der Landschaft: nachts schweigen die Möwen, der Hafen wird leiser. */
  setNacht(n) {
    if (Number.isFinite(n)) this.state.nacht = clamp(n, 0, 1);
  }

  /** Wetter-Einzelheiten aus 'weather': nebel und regen je 0..1 (Nebelhorn, Regen auf der Persenning). */
  setWetterDetails({ nebel, regen } = {}) {
    if (Number.isFinite(nebel)) this.state.nebel = clamp(nebel, 0, 1);
    if (Number.isFinite(regen)) this.state.regen = clamp(regen, 0, 1);
  }

  /** Nähe der Kamera 0 (ganz heraus) bis 1 (ganz nah): nah klingt der Hafen klar, fern dumpfer (V45). */
  setNaehe(n) {
    if (!Number.isFinite(n)) return;
    this.state.naehe = clamp(n, 0, 1);
    if (this._atmoLp && this.ctx) this._atmoLp.frequency.setTargetAtTime(3000 * Math.pow(6, this.state.naehe), this.ctx.currentTime, 0.4);
  }

  /** stufe: Ausbaustufe 1..5, boote: Anzahl Boote im Hafen. Steuert, wie belebt es klingt. */
  setHarbor({ stufe, boote } = {}) {
    if (typeof stufe === 'number' && isFinite(stufe)) this.state.stufe = clamp(Math.round(stufe), 1, 9);
    if (typeof boote === 'number' && isFinite(boote)) this.state.boote = Math.max(0, Math.round(boote));
  }

  /** bus: 'master' | 'musik' | 'atmo' | 'effekte', value 0..1 */
  setVolume(bus, value) {
    if (!VOLUME_KEYS.includes(bus)) return;
    this.settings[bus] = clamp(Number(value) || 0, 0, 1);
    saveSettings(this.settings);
    this._applyVolumes();
    this._emit();
  }

  getVolume(bus) {
    return this.settings[bus];
  }

  setMuted(muted) {
    this.settings.stumm = !!muted;
    saveSettings(this.settings);
    this._applyVolumes();
    // Ein Knopfdruck auf "Ton an" ist eine Nutzeraktion, also gleich freischalten.
    if (!muted) this.unlock();
    this._emit();
  }

  toggleMute() {
    this.setMuted(!this.settings.stumm);
    return this.settings.stumm;
  }

  get muted() {
    return this.settings.stumm;
  }

  getSettings() {
    return { ...this.settings, ready: this.ready, ...this.state };
  }

  /** Wird bei jeder Änderung aufgerufen. Gibt eine Abmelde-Funktion zurück. */
  onChange(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  }

  /**
   * Fertiges Bedienfeld: Stummschalter und vier Regler.
   * Klassen beginnen mit hm-audio-, Aussehen in web/audio/audio.css.
   */
  createPanel() {
    const el = document.createElement('div');
    el.className = 'hm-audio-panel';
    const mute = document.createElement('button');
    mute.type = 'button';
    mute.className = 'hm-audio-mute';
    mute.addEventListener('click', () => this.toggleMute());
    el.appendChild(mute);
    const rows = [['master', 'Gesamt'], ['musik', 'Musik'], ['atmo', 'Hafen'], ['effekte', 'Effekte']];
    const inputs = {};
    for (const [key, text] of rows) {
      const label = document.createElement('label');
      label.className = 'hm-audio-row';
      const span = document.createElement('span');
      span.textContent = text;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = '0';
      input.max = '100';
      input.step = '1';
      input.addEventListener('input', () => {
        this.setVolume(key, Number(input.value) / 100);
        if (key === 'effekte' || key === 'master') this.play('klick');
      });
      label.append(span, input);
      el.appendChild(label);
      inputs[key] = input;
    }
    const update = () => {
      mute.textContent = this.settings.stumm ? 'Ton an' : 'Ton aus';
      mute.setAttribute('aria-pressed', String(this.settings.stumm));
      el.classList.toggle('hm-audio-stumm', this.settings.stumm);
      for (const key of Object.keys(inputs)) {
        const v = String(Math.round(this.settings[key] * 100));
        if (inputs[key].value !== v) inputs[key].value = v;
      }
    };
    update();
    el.hmAudioDestroy = this.onChange(update);
    return el;
  }

  // ---- Aufbau ---------------------------------------------------------------

  _build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    try {
      // Klingelt nicht, wenn das iPhone auf lautlos steht, und lässt eigene Musik weiterlaufen.
      if (navigator.audioSession) navigator.audioSession.type = 'ambient';
    } catch (e) { /* egal */ }
    const ctx = this.ctx = new AC({ latencyHint: 'interactive' });
    if (ctx.onstatechange !== undefined) ctx.onstatechange = () => this._emit();

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.knee.value = 10;
    comp.ratio.value = 4;
    comp.attack.value = 0.005;
    comp.release.value = 0.25;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    this._noise = { white: this._makeNoise('white', 3), brown: this._makeNoise('brown', 4) };
    const ir = this._makeImpulse(2.4, 2.8);

    this.bus = {};
    for (const name of BUSES) {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      gain.connect(this.master);
      const dry = ctx.createGain();
      if (name === 'atmo') {
        // V45: weit herausgezoomt klingt der Hafen dumpfer, nah am Steg klar (setNaehe)
        this._atmoLp = ctx.createBiquadFilter();
        this._atmoLp.type = 'lowpass';
        this._atmoLp.frequency.value = 3000 * Math.pow(6, this.state.naehe);
        this._atmoLp.Q.value = 0.5;
        dry.connect(this._atmoLp);
        this._atmoLp.connect(gain);
      } else dry.connect(gain);
      let wet = dry;
      if (name !== 'atmo') {
        wet = ctx.createGain();
        const conv = ctx.createConvolver();
        conv.buffer = ir;
        wet.connect(conv);
        conv.connect(gain);
      }
      this.bus[name] = { node: gain, dry, wet };
    }
    this._applyVolumes(true);
  }

  _setDuck(factor) {
    this._duck = clamp(factor, 0, 1);
    this._applyVolumes();
  }

  _applyVolumes(instant = false) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    const s = this.settings;
    const duck = this._duck == null ? 1 : this._duck;
    const set = (param, v) => {
      if (instant) param.setValueAtTime(v, now);
      else param.setTargetAtTime(v, now, 0.05);
    };
    set(this.master.gain, s.stumm ? 0 : perceptual(s.master));
    for (const name of BUSES) set(this.bus[name].node.gain, perceptual(s[name]) * (name === 'effekte' ? 1 : duck));
  }

  _makeNoise(kind, seconds) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (kind === 'brown') {
      let last = 0;
      for (let i = 0; i < len; i++) {
        last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
        d[i] = last * 3.5;
      }
    } else {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    // Übergang am Schleifenende glätten
    const fade = Math.min(2000, len >> 2);
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k;
    }
    return buf;
  }

  _makeImpulse(seconds, decay) {
    const ctx = this.ctx;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * 0.5;
    }
    return buf;
  }

  _startEngines() {
    if (!this._aufn) this._ladeAufnahmen();
    if (!this._amb) this._ambStart();
    if (!this._mus) this._musStart();
    if (!this._timer) this._timer = setInterval(() => this._tick(), 50);
  }

  _tick() {
    if (!this.ready) return;
    const now = this.ctx.currentTime;
    this._ambTick(now);
    this._musTick(now);
  }

  _onGesture() {
    if (this.ready || (typeof document !== 'undefined' && document.hidden)) return;
    if (this.settings.stumm && !this.ctx) return; // stumm: Kontext erst bei "Ton an" anlegen
    this.unlock();
  }

  _onVisibility() {
    if (!this.ctx) return;
    if (document.hidden) {
      // Hintergrund: Ton anhalten, spart Akku auf Handy und Tablet
      if (this.ctx.state === 'running') {
        this._hiddenSuspended = true;
        this.ctx.suspend().catch(() => {});
      }
    } else if (this._hiddenSuspended) {
      this._hiddenSuspended = false;
      // Kann auf iOS scheitern, dann springt der Ton bei der nächsten Berührung an.
      this.ctx.resume().then(() => this._emit()).catch(() => {});
    }
  }

  _emit() {
    const s = this.getSettings();
    for (const fn of this._listeners) {
      try { fn(s); } catch (e) { console.error(e); }
    }
  }

  // ---- Bausteine ------------------------------------------------------------

  _panner(pan) {
    if (typeof pan !== 'number' || !isFinite(pan) || !this.ctx.createStereoPanner) return null;
    const p = this.ctx.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    return p;
  }

  _cleanup(nodes, after) {
    setTimeout(() => {
      for (const n of nodes) {
        if (n) try { n.disconnect(); } catch (e) { /* egal */ }
      }
    }, (after + 1.5) * 1000);
  }

  /** Lautstärke-Hüllkurve: 0 -> peak in a, halten, dann abklingen in d. */
  _env(dest, t, a, peak, d, hold = 0) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    if (hold > 0) g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + d);
    g.connect(dest);
    return g;
  }

  _filter(dest, type, freq, q = 1) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.connect(dest);
    return f;
  }

  _osc(dest, type, freq, t, stop, detune = 0) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    const cent = detune + (this._streu || 0);
    if (cent) o.detune.value = cent;
    o.connect(dest);
    o.start(t);
    o.stop(stop);
    return o;
  }

  /** Einzelner Ton mit Hüllkurve, optional mit Tonhöhengleiten. */
  _tone(dest, { type = 'sine', f, t, a = 0.005, d = 0.3, hold = 0, peak = 0.2, glide = 0, glideT = 0, detune = 0 }) {
    const g = this._env(dest, t, a, peak, d, hold);
    const end = t + a + hold + d + 0.05;
    const o = this._osc(g, type, f, t, end, detune);
    if (glide) o.frequency.exponentialRampToValueAtTime(glide, t + (glideT || a + hold + d));
    return end - t;
  }

  /** Gefiltertes Rauschen mit Hüllkurve. */
  _burst(dest, { kind = 'white', t, a = 0.002, d = 0.1, hold = 0, peak = 0.2, ftype = 'bandpass', f = 1000, q = 1, fTo = 0, fToT = 0 }) {
    const g = this._env(dest, t, a, peak, d, hold);
    const fl = this._filter(g, ftype, f, q);
    if (fTo) {
      fl.frequency.setValueAtTime(f, t);
      fl.frequency.exponentialRampToValueAtTime(fTo, t + (fToT || a + hold + d));
    }
    const end = t + a + hold + d + 0.05;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise[kind];
    src.loop = true;
    if (this._streu) src.playbackRate.value = Math.pow(2, this._streu / 1200);
    src.connect(fl);
    src.start(t, Math.random() * (src.buffer.duration - 0.5));
    src.stop(end);
    return end - t;
  }

  /** Metallischer Klang aus unharmonischen Teiltönen (Glocke, Fall am Mast). */
  _metal(dest, t, f, ratios, gains, decays, peak) {
    let len = 0;
    for (let i = 0; i < ratios.length; i++) {
      len = Math.max(len, this._tone(dest, { f: f * ratios[i], t, a: 0.002, d: decays[i], peak: peak * gains[i] }));
    }
    return len;
  }

  /** Ausgang für Atmosphäre-Ereignisse, wird nach dur wieder abgebaut. */
  _ambVoice(pan, vol, dur) {
    const g = this.ctx.createGain();
    g.gain.value = vol;
    const p = this._panner(pan);
    g.connect(p || this.bus.atmo.dry);
    if (p) p.connect(this.bus.atmo.dry);
    this._cleanup([g, p], dur + 0.5);
    return g;
  }

  // ---- Aufnahmen ----------------------------------------------------------------

  /** Lädt die Aufnahmen aus klaenge/ einmal, sobald Ton läuft. Fehlt eine, bleibt nur dieser Teil still. */
  _ladeAufnahmen() {
    this._aufn = {};
    const ctx = this.ctx;
    for (const [name, def] of Object.entries(AUFNAHMEN)) {
      const url = new URL(`./klaenge/${name}.mp3`, import.meta.url).href;
      fetch(url)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.arrayBuffer();
        })
        // Ältere Safari kennen decodeAudioData nur mit Rückruf
        .then((data) => new Promise((ok, fail) => {
          const p = ctx.decodeAudioData(data, ok, fail);
          if (p && typeof p.catch === 'function') p.catch(fail);
        }))
        .then((buf) => {
          this._aufn[name] = def.loop ? this._nahtlos(buf) : this._teile(buf);
        })
        .catch((e) => console.warn(`Ton: Aufnahme ${name} nicht geladen`, e));
    }
  }

  /**
   * Schleife ohne Naht: Anfang und Ende (dort sitzt die Stille des MP3-Kodierers) werden
   * abgeschnitten, das Ende blendet gleich laut in den Anfang über.
   */
  _nahtlos(buf, blende = 1.5) {
    const rate = buf.sampleRate;
    const rand0 = Math.floor(0.08 * rate);
    const L = buf.length - 2 * rand0;
    const F = Math.min(Math.floor(blende * rate), Math.floor(L / 3));
    if (L <= 0 || F <= 0) return buf;
    const out = this.ctx.createBuffer(buf.numberOfChannels, L - F, rate);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const a = buf.getChannelData(c).subarray(rand0, rand0 + L);
      const d = out.getChannelData(c);
      for (let i = 0; i < F; i++) {
        const k = i / F;
        d[i] = a[i] * Math.sqrt(k) + a[L - F + i] * Math.sqrt(1 - k);
      }
      d.set(a.subarray(F, L - F), F);
    }
    return out;
  }

  /** Einzelne Klänge einer Sammeldatei finden: Stellen, die lauter als die Stille dazwischen sind. */
  _teile(buf) {
    const d = buf.getChannelData(0);
    const rate = buf.sampleRate;
    const block = Math.floor(rate * 0.01);
    const n = Math.floor(d.length / block);
    const rms = new Float32Array(n);
    let max = 0;
    for (let b = 0; b < n; b++) {
      let sum = 0;
      for (let i = b * block; i < (b + 1) * block; i++) sum += d[i] * d[i];
      rms[b] = Math.sqrt(sum / block);
      if (rms[b] > max) max = rms[b];
    }
    const schwelle = max * 0.01;
    const teile = [];
    let start = -1, still = 0;
    for (let b = 0; b <= n; b++) {
      const laut = b < n && rms[b] > schwelle;
      if (laut) {
        if (start < 0) start = b;
        still = 0;
      } else if (start >= 0 && (++still >= 20 || b === n)) {
        const ende = b - still + 1;
        if (ende - start >= 15) teile.push({ start: Math.max(0, start - 2) * 0.01, dur: (ende - start + 4) * 0.01 });
        start = -1;
      }
    }
    return { buf, teile };
  }

  /** Einen der einzelnen Klänge einer Aufnahme spielen. Gibt die Länge zurück (0, wenn nicht geladen). */
  _teil(name, dest, t, { rate = 1, vol = 1 } = {}) {
    const a = this._aufn && this._aufn[name];
    if (!a || !a.teile || !a.teile.length) return 0;
    const p = a.teile[Math.floor(Math.random() * a.teile.length)];
    const g = this.ctx.createGain();
    g.gain.value = vol;
    g.connect(dest);
    const s = this.ctx.createBufferSource();
    s.buffer = a.buf;
    s.playbackRate.value = rate;
    s.connect(g);
    s.start(t, p.start, p.dur);
    const len = p.dur / rate;
    this._cleanup([s, g], len + Math.max(0, t - this.ctx.currentTime));
    return len;
  }

  // ---- Atmosphäre -------------------------------------------------------------

  _ambStart() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const dest = this.bus.atmo.dry;
    const kanal = (node) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(node || dest);
      return g;
    };
    // Wellenteppich: schwillt an und ab wie Wellen, die an den Strand laufen
    const wellen = kanal();
    const wellenFilter = this._filter(wellen, 'lowpass', 1400, 0.5);
    // Wind in den Bäumen am Ufer, dazu bei Sturm das Heulen in den Wanten (schmales Band, wandert)
    const wind = kanal();
    const windFilter = this._filter(wind, 'lowpass', 2500, 0.5);
    const heulen = kanal();
    const heulenFilter = this._filter(heulen, 'bandpass', 900, 7);
    // Regen: auf die Persenning (heller Anteil hervorgehoben)
    const regen = kanal();
    const regenFilter = this._filter(regen, 'peaking', 2800, 0.9);
    regenFilter.gain.value = 5;
    // Ferner Diesel: Schiffe im großen Hafen, sehr leise und dumpf
    const diesel = kanal();
    const dieselFilter = this._filter(diesel, 'lowpass', 650, 0.7);

    this._amb = {
      wellen, wellenFilter, wind, windFilter, heulen, heulenFilter, regen, regenFilter, diesel, dieselFilter,
      quellen: {},
      revier: null,
      next: {
        wave: now + 0.3, steg: now + rand(1, 3), gull: now + rand(2, 6), rig: now + rand(1, 3),
        bell: now + rand(4, 10), thunder: now + rand(15, 30), wind: now, ship: now + rand(30, 60),
        brandung: now + rand(3, 8), glucks: now + rand(2, 5), nebelhorn: now + rand(6, 14), naehe: now,
      },
    };
  }

  /** Schleifen starten, sobald ihre Aufnahme geladen ist; an der Nordsee laufen die Wellen tiefer. */
  _ambSchleifen(now) {
    const a = this._amb;
    const nordsee = this.state.revier === 'nordsee';
    const ziele = {
      wellen: [a.wellenFilter, nordsee ? 0.86 : 1],
      wind: [a.windFilter, 1],
      heulen: [a.heulenFilter, 1.1, 'wind'],
      regen: [a.regenFilter, 1],
      diesel: [a.dieselFilter, 1],
    };
    for (const [art, [ziel, rate, datei]] of Object.entries(ziele)) {
      const buf = this._aufn && this._aufn[datei || art];
      if (!buf) continue;
      let src = a.quellen[art];
      if (!src) {
        src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        src.playbackRate.value = rate;
        src.connect(ziel);
        src.start(now, Math.random() * buf.duration);
        a.quellen[art] = src;
      } else if (a.revier !== this.state.revier) src.playbackRate.setTargetAtTime(rate, now, 2);
    }
    a.revier = this.state.revier;
  }

  _ambTick(now) {
    const a = this._amb;
    const w = WETTER[this.state.wetter];
    // Die Phase kennt nur Tag und Abend; die kurze Nacht am Ende des Abends kommt aus dem Licht (setNacht)
    const z0 = TAGESZEIT[this.state.phase];
    const nacht = this.state.phase === 'nacht' ? 1 : clamp((this.state.nacht - 0.5) / 0.4, 0, 1);
    const z = nacht > 0 ? { gull: z0.gull * (1 - nacht), vol: z0.vol + (TAGESZEIT.nacht.vol - z0.vol) * nacht } : z0;
    const { stufe, boote, nebel } = this.state;
    const nordsee = this.state.revier === 'nordsee';
    const naehe = this.state.naehe;
    const n = a.next;
    const horizon = now + 0.25;

    if (n.naehe <= now) {
      this._ambSchleifen(now);
      // Kamerahöhe: höchstens zweimal je Sekunde nachsehen
      if (this._naeheQuelle) this.setNaehe(this._naeheQuelle());
      n.naehe = now + 0.5;
    }

    // Wind, Heulen, Regen und Diesel nachführen. Nordsee: mehr Wind (V44)
    if (n.wind <= now) {
      const windMal = nordsee ? 1.35 : 1;
      a.windFilter.frequency.setTargetAtTime(rand(1400, 4200), now, 1.2);
      a.wind.gain.setTargetAtTime(Math.min(1, w.wind * windMal) * rand(0.75, 1.15) * z.vol, now, 1.2);
      a.heulenFilter.frequency.setTargetAtTime(rand(600, 1350), now, 0.9);
      a.heulen.gain.setTargetAtTime(w.heulen * windMal * rand(0.5, 1.2) * z.vol, now, 0.8);
      const regen = Math.max(w.rain, this.state.regen || 0);
      a.regen.gain.setTargetAtTime(regen * 0.9 * rand(0.85, 1.05), now, 2);
      const dieselZiel = stufe >= 3 ? 0.05 + 0.1 * Math.min(1, boote / 40) * (stufe >= 5 ? 1.4 : 1) : 0;
      a.diesel.gain.setTargetAtTime(dieselZiel * (1 - 0.6 * nacht), now, 3);
      n.wind = now + rand(1.2, 2.4);
    }

    // Welle läuft an den Strand / die Mole: der Wellenteppich schwillt an und ab
    if (n.wave < horizon) {
      const t = Math.max(n.wave, now);
      const base = 0.32 * Math.min(1.5, w.wave) * z.vol;
      const peak = Math.min(1.1, base * rand(1.5, 2.1));
      a.wellen.gain.setTargetAtTime(peak, t, 0.8);
      a.wellen.gain.setTargetAtTime(base, t + 2, 1.4);
      a.wellenFilter.frequency.setTargetAtTime(rand(2500, 4500) * Math.min(1.3, w.wave), t, 0.8);
      a.wellenFilter.frequency.setTargetAtTime(1300, t + 2, 1.4);
      n.wave = t + rand(w.waveEvery[0], w.waveEvery[1]);
    }

    // Wellen schlagen an den Steg, ab und zu knarrt ein Festmacher. Nah lauter als weit weg (V45)
    if (n.steg < horizon) {
      const t = Math.max(n.steg, now);
      const nahMal = 0.35 + 0.65 * naehe;
      const out = this._ambVoice(rand(-0.7, 0.7), z.vol * nahMal, 4);
      this._teil('steg', out, t, { rate: rand(0.88, 1.12), vol: rand(0.25, 0.5) * Math.min(1.4, w.steg) });
      if (boote > 0 && Math.random() < 0.18 + 0.1 * w.steg) this._knarren(t + rand(0.2, 0.9), rand(-0.7, 0.7), z.vol * nahMal);
      n.steg = t + rand(2.5, 6) / w.steg;
    }

    // Nordsee (V44): ab und zu eine Brandungswelle vom Strand, und das Watt gluckert, wenn es ruhig ist
    if (n.brandung < horizon) {
      const t = Math.max(n.brandung, now);
      if (nordsee) {
        const out = this._ambVoice(rand(-0.9, 0.9), z.vol, 5);
        this._teil('brandung', this._filter(out, 'lowpass', 1800 + 2500 * naehe, 0.6), t, { rate: rand(0.85, 1), vol: rand(0.3, 0.55) * Math.min(1.5, w.wave) });
      }
      n.brandung = t + rand(6, 13) / Math.min(1.5, w.wave);
    }
    if (n.glucks < horizon) {
      const t = Math.max(n.glucks, now);
      if (nordsee && this.state.wetter !== 'sturm') this._gluckern(t, z.vol * (0.4 + 0.6 * naehe));
      n.glucks = t + rand(1.5, 4.5);
    }

    // Möwen (Aufnahmen). Im Nebel seltener
    if (n.gull < horizon) {
      const t = Math.max(n.gull, now);
      const rate = w.gull * z.gull * (1 - 0.7 * (nebel || 0));
      if (rate > 0 && Math.random() < rate) {
        // Nordsee (P89): jeder dritte Ruf vom Watt kommt von Austernfischern
        if (nordsee && Math.random() < 0.35) {
          this._sfx.austernfischer.call(this, t, this._ambVoice(rand(-0.9, 0.9), rand(0.3, 0.7), 3), { fern: true });
        } else {
          const out = this._ambVoice(rand(-0.9, 0.9), 1, 6);
          const len = this._teil('moewen', out, t, { rate: rand(0.9, 1.1), vol: rand(0.2, 0.55) });
          // Manchmal antwortet eine zweite Möwe
          if (len && Math.random() < 0.3) this._teil('moewen', this._ambVoice(rand(-0.9, 0.9), 1, 6), t + len * rand(0.4, 0.9), { rate: rand(0.9, 1.1), vol: rand(0.12, 0.35) });
        }
      }
      n.gull = t + rand(7, 20) / Math.max(0.35, rate || 0.35);
    }

    // Fallen klappern an den Masten, mehr Boote und mehr Wind = öfter
    if (n.rig < horizon) {
      const t = Math.max(n.rig, now);
      if (boote > 0) this._rigging(t, w.wind * 0.25);
      // Wurzel: ein voller Hafen klappert öfter, aber nicht im Sekundentakt (Prüfwelle 29.11.)
      const busy = 0.3 + Math.sqrt(Math.min(boote, 60)) / 4;
      n.rig = t + rand(1.5, 5) / (w.rig * busy);
    }

    // Glockentonne an der Ansteuerung (ab Stufe 5)
    if (n.bell < horizon) {
      const t = Math.max(n.bell, now);
      if (stufe >= 5) {
        const out = this._ambVoice(rand(-0.9, -0.5), 0.6 * z.vol, 5);
        this._metal(out, t, rand(370, 400), [0.5, 1, 1.19, 1.5, 2, 2.5], [0.6, 1, 0.5, 0.35, 0.3, 0.15], [4, 3, 2, 1.6, 1.2, 0.8], 0.05);
      }
      n.bell = t + rand(6, 16) / Math.min(2, w.wave);
    }

    // Nebelhorn (V46): bei Nebel ruft das Feuerschiff draußen, tief, lang und dumpf
    if (n.nebelhorn < horizon) {
      const t = Math.max(n.nebelhorn, now);
      if ((nebel || 0) >= 0.4) {
        const out = this._ambVoice(rand(-0.6, 0.6), 0.9 * nebel, 7);
        this._sfx.horn.call(this, t, this._filter(out, 'lowpass', 380, 0.7), { groesse: 'XXL', stoesse: 1 });
      }
      n.nebelhorn = t + rand(22, 40);
    }

    // Fernes Schiffshorn, wenn der Hafen groß ist
    if (n.ship < horizon) {
      const t = Math.max(n.ship, now);
      if (stufe >= 4 && this.state.wetter !== 'sturm' && (nebel || 0) < 0.4) {
        const out = this._ambVoice(rand(-0.8, 0.8), 0.6, 4);
        const lp = this._filter(out, 'lowpass', 500, 0.7);
        this._sfx.horn.call(this, t, lp, { groesse: Math.random() < 0.5 ? 'XL' : 'XXL' });
      }
      n.ship = t + rand(40, 90);
    }

    // Ferner Donner bei Sturm
    if (n.thunder < horizon) {
      const t = Math.max(n.thunder, now);
      if (w.thunder) {
        const out = this._ambVoice(rand(-0.6, 0.6), 1, 6);
        this._burst(out, { kind: 'brown', t, a: 0.15, hold: 0.4, d: 3.5, peak: 0.5, ftype: 'lowpass', f: 220, fTo: 70, fToT: 3, q: 0.7 });
      }
      n.thunder = t + rand(15, 40);
    }
  }

  /** Ein Festmacher knarrt: Haftreibung, kurze Stöße durch ein enges Band (kein freies Tonmaterial dafür gefunden). */
  _knarren(t, pan, vol) {
    const dur = rand(0.35, 0.8);
    const out = this._ambVoice(pan, vol, dur + 1);
    const g = this._env(out, t, 0.08, 0.05, dur * 0.5, dur * 0.4);
    const bp = this._filter(g, 'bandpass', rand(450, 900), 6);
    const o = this._osc(bp, 'sawtooth', rand(26, 40), t, t + dur + 0.2);
    o.frequency.linearRampToValueAtTime(rand(55, 85), t + dur);
  }

  /** Watt gluckert (Nordsee): zwei bis vier kleine Blasen, die im Schlick aufsteigen. */
  _gluckern(t, vol) {
    const out = this._ambVoice(rand(-0.8, 0.8), vol, 1.5);
    const anzahl = 2 + Math.floor(Math.random() * 3);
    let tt = t;
    for (let i = 0; i < anzahl; i++) {
      const f = rand(280, 620);
      this._tone(out, { f, t: tt, a: 0.003, d: rand(0.04, 0.08), peak: rand(0.015, 0.03), glide: f * rand(1.5, 2.2), glideT: 0.05 });
      tt += rand(0.06, 0.25);
    }
  }

  _rigging(t, wind) {
    const out = this._ambVoice(rand(-0.8, 0.8), rand(0.5, 1), 1.5);
    const f = rand(1500, 2600);
    const peak = 0.025 + wind * 0.08;
    this._metal(out, t, f, [1, 2.32, 4.25, 6.63], [1, 0.5, 0.3, 0.15], [0.45, 0.3, 0.2, 0.12], peak);
    if (Math.random() < 0.4) this._metal(out, t + rand(0.08, 0.2), f * 0.98, [1, 2.32, 4.25], [1, 0.5, 0.3], [0.35, 0.25, 0.15], peak * 0.7);
  }

  // ---- Musik ----------------------------------------------------------------

  _musStart() {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const input = ctx.createGain();
    input.gain.setValueAtTime(0, now);
    input.gain.linearRampToValueAtTime(MUSIC_GAIN, now + 4);
    input.connect(this.bus.musik.dry);
    const send = ctx.createGain();
    send.gain.value = 0.35;
    input.connect(send);
    send.connect(this.bus.musik.wet);
    this._mus = {
      input,
      nextBar: now + 0.3,
      bar: 12, // 4 Takte Begleitung, dann die erste Melodie
      chord: 0,
      prog: this._musProg(),
      melody: null,
      pendingChange: false,
    };
  }

  _musProg() {
    const M = this.state.revier === 'nordsee' ? MUSIK_NORDSEE : MUSIK;
    if (this.state.wetter === 'sturm') return M.sturm;
    if (this.state.fest && this.state.phase !== 'nacht') return M.fest;
    if (this.state.ruhig && this.state.phase !== 'tag') return M.ruhig;
    return M[this.state.phase];
  }

  _musAudible() {
    const s = this.settings;
    return !s.stumm && s.master > 0 && s.musik > 0;
  }

  _musTick(now) {
    const m = this._mus;
    if (!this._musAudible()) {
      m.nextBar = now + 0.3;
      return;
    }
    if (m.nextBar < now - 0.1) m.nextBar = now + 0.05; // nach Pause oder Hintergrund
    while (m.nextBar < now + 0.3) {
      if (m.pendingChange) {
        m.pendingChange = false;
        m.prog = this._musProg();
        m.chord = 0;
        m.bar = 12;
        m.melody = null;
      }
      this._musBar(m.nextBar);
      m.nextBar += m.prog.e * 6;
    }
  }

  _musBar(t) {
    const m = this._mus;
    const p = m.prog;
    const e = p.e;
    const bar = m.bar % 16;
    const [root, quality] = p.chords[m.chord % p.chords.length];
    const out = m.input;

    // Fläche: weiche, leicht verstimmte Sägezähne hinter einem Tiefpass
    const padLen = e * 6;
    const lp = this._filter(out, 'lowpass', p.padCut ?? 900, 0.6);
    for (const iv of quality) {
      const f = mtof(root - 12 + iv);
      const g = this._env(lp, t, 0.5, p.pad, 0.9, Math.max(0, padLen - 0.5));
      const end = t + padLen + 1;
      this._osc(g, 'sawtooth', f, t, end, -7);
      this._osc(g, 'sawtooth', f, t, end, 7);
    }

    // Bordun (Nordsee): Grundton und Quinte der Tonart tief und leise über den ganzen Takt
    if (p.drone > 0) {
      const tonika = p.scale[0] - 24;
      for (const iv of [0, 7]) this._tone(out, { type: 'sine', f: mtof(tonika + iv), t, a: 0.4, hold: Math.max(0, padLen - 0.6), d: 0.8, peak: p.drone });
    }

    // Bass
    if (p.pulse) {
      for (let s = 0; s < 6; s++) {
        this._tone(out, { type: 'triangle', f: mtof(root - 24), t: t + s * e, a: 0.01, d: e * 0.9, peak: s % 3 === 0 ? p.bass : p.bass * 0.6 });
      }
    } else {
      this._tone(out, { type: 'triangle', f: mtof(root - 24), t, a: 0.01, d: e * 2.5, peak: p.bass });
      this._tone(out, { type: 'triangle', f: mtof(root - 24 + 7), t: t + 3 * e, a: 0.01, d: e * 2, peak: p.bass * 0.75 });
    }

    // Gezupfte Begleitung
    if (p.pluck > 0) {
      const tones = quality.map((iv) => root + iv);
      const steps = [[1, tones[1]], [2, tones[2]], [4, tones[1]], [5, tones[0] + 12]];
      for (const [s, note] of steps) {
        if (Math.random() < p.pluck) {
          this._tone(out, { type: 'triangle', f: mtof(note), t: t + s * e, a: 0.003, d: 0.4, peak: 0.045 });
        }
      }
    }

    // Melodie: 16 Takte im Kreis, Takt 0..7 Melodie, Takt 8..15 Pause
    if (bar === 0) m.melody = Math.random() < p.melody ? this._musMelody(m.chord, p) : null;
    if (m.melody && bar < 8) {
      for (const n of m.melody[bar]) {
        if (p.stimme === 'akkordeon') this._akkordeon(out, t + n.step * e, n.len * e, mtof(n.midi));
        else this._flute(out, t + n.step * e, n.len * e, mtof(n.midi));
      }
    }

    m.bar++;
    m.chord++;
  }

  /** Erzeugt 8 Takte Melodie: Phrase A (4 Takte) und A' (gleicher Anfang, anderes Ende). */
  _musMelody(startChord, p) {
    const scale = [];
    for (const o of [0, 12, 24]) for (const s of p.scale) scale.push(s + o);
    const usable = scale.filter((x) => x >= 66 && x <= 88);
    const nearestIdx = (midi) => {
      let best = 0;
      for (let i = 0; i < usable.length; i++) if (Math.abs(usable[i] - midi) < Math.abs(usable[best] - midi)) best = i;
      return best;
    };
    const chordAt = (b) => p.chords[(startChord + b) % p.chords.length];
    const isChordTone = (midi, b) => {
      const [root, q] = chordAt(b);
      return q.some((iv) => ((midi - root - iv) % 12 + 12) % 12 === 0);
    };
    const r1 = pick(RHYTHMEN);
    const r2 = pick(RHYTHMEN);
    const rhythm = [r1, r2, r1, pick(SCHLUSS)];
    let idx = nearestIdx(74 + Math.floor(rand(-2, 5)));
    const gen = (b, from, last) => {
      const notes = [];
      const pattern = rhythm[b % 4];
      for (let k = 0; k < pattern.length; k++) {
        const [step, len] = pattern[k];
        if (last && k === pattern.length - 1) {
          // Phrasenende auf dem Grundton des Akkords
          const root = chordAt(b)[0];
          let target = root;
          while (target < 70) target += 12;
          idx = nearestIdx(target);
        } else if (step === 0 || step === 3) {
          let tries = 0;
          let cand = idx;
          do {
            cand = clamp(idx + Math.round(rand(-2, 2)), 0, usable.length - 1);
            tries++;
          } while (!isChordTone(usable[cand], b) && tries < 8);
          idx = cand;
        } else {
          idx = clamp(idx + pick([-2, -1, -1, 1, 1, 2]), 0, usable.length - 1);
        }
        notes.push({ step, len, midi: usable[idx] });
      }
      return notes;
    };
    const bars = [];
    for (let b = 0; b < 4; b++) bars.push(gen(b, idx, b === 3));
    bars.push(bars[0].map((n) => ({ ...n })), bars[1].map((n) => ({ ...n })));
    idx = nearestIdx(bars[1][bars[1].length - 1].midi);
    bars.push(gen(6, idx, false), gen(7, idx, true));
    return bars;
  }

  /** Akkord für die Serie (P46): der, den die Musik gerade spielt, eine Lage über der Melodie; ohne Musik D-Dur. */
  _serieAkkord() {
    const m = this._mus;
    const chords = m?.prog?.chords;
    let [root, q] = chords?.length ? chords[((m.chord - 1) % chords.length + chords.length) % chords.length] : [62, DUR];
    while (root < 74) root += 12;
    while (root > 85) root -= 12;
    return [root, q];
  }

  /** Flötenartige Stimme mit leichtem Vibrato. */
  /**
   * Akkordeon (Nordsee, P89): zwei leicht gegeneinander verstimmte Zungen (Musette), Rechteck und Sägezahn
   * hinter einem Tiefpass, dazu ein langsames Balg-Tremolo.
   */
  _akkordeon(dest, t, len, f) {
    const ctx = this.ctx;
    const hold = Math.max(0.06, len * 0.88 - 0.04);
    const lp = this._filter(dest, 'lowpass', 2200, 0.8);
    const g = this._env(lp, t, 0.035, 0.03, 0.16, hold);
    const end = t + hold + 0.3;
    const amp = ctx.createGain();
    amp.gain.value = 0.85;
    amp.connect(g);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.6;
    const tiefe = ctx.createGain();
    tiefe.gain.value = 0.15;
    lfo.connect(tiefe);
    tiefe.connect(amp.gain);
    lfo.start(t);
    lfo.stop(end);
    this._osc(amp, 'square', f, t, end, -6);
    const saw = ctx.createGain();
    saw.gain.value = 0.6;
    saw.connect(amp);
    this._osc(saw, 'sawtooth', f, t, end, 6);
    const okt = ctx.createGain();
    okt.gain.value = 0.18;
    okt.connect(amp);
    this._osc(okt, 'square', f * 2, t, end, 3);
  }

  _flute(dest, t, len, f) {
    const ctx = this.ctx;
    const hold = Math.max(0.05, len * 0.85 - 0.05);
    const g = this._env(dest, t, 0.05, 0.06, 0.25, hold);
    const end = t + hold + 0.4;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(f * 0.006, t + Math.min(0.3, hold));
    lfo.connect(depth);
    lfo.start(t);
    lfo.stop(end);
    const o1 = this._osc(g, 'sine', f, t, end);
    const tri = ctx.createGain();
    tri.gain.value = 0.25;
    tri.connect(g);
    const o2 = this._osc(tri, 'triangle', f, t, end);
    depth.connect(o1.frequency);
    depth.connect(o2.frequency);
  }
}

// ---------------------------------------------------------------------------
// Effekt-Erzeuger. Jeder bekommt (t, out, opts) und gibt die Dauer in s zurück.
// ---------------------------------------------------------------------------

HafenAudio.prototype._sfx = {
  klick(t, out) {
    return this._tone(out, { f: 1100, glide: 850, t, a: 0.002, d: 0.05, peak: 0.12 });
  },

  auswahl(t, out) {
    this._tone(out, { type: 'triangle', f: 660, t, d: 0.08, peak: 0.13 });
    return 0.06 + this._tone(out, { type: 'triangle', f: 990, t: t + 0.06, d: 0.14, peak: 0.12 });
  },

  abbrechen(t, out) {
    this._tone(out, { type: 'triangle', f: 700, t, d: 0.08, peak: 0.1 });
    return 0.06 + this._tone(out, { type: 'triangle', f: 500, t: t + 0.06, d: 0.12, peak: 0.1 });
  },

  platz(t, out) {
    // Holzklopfen auf dem Steg
    this._burst(out, { t, d: 0.05, peak: 0.3, f: 900, q: 3 });
    return this._tone(out, { f: 230, glide: 150, t, a: 0.002, d: 0.12, peak: 0.25 });
  },

  anlegen(t, out) {
    // dumpfer Stoß gegen den Fender, Wasser schwappt, Leine knarzt
    this._tone(out, { f: 90, glide: 55, t, a: 0.01, d: 0.35, peak: 0.4 });
    this._burst(out, { kind: 'brown', t, a: 0.03, d: 0.45, peak: 0.25, ftype: 'lowpass', f: 450, q: 0.7 });
    const g = this._env(out, t + 0.18, 0.05, 0.11, 0.25, 0.15);
    const bp = this._filter(g, 'bandpass', 1200, 4);
    const o = this._osc(bp, 'sawtooth', 48, t + 0.18, t + 0.7);
    o.frequency.linearRampToValueAtTime(31, t + 0.6);
    return 0.8;
  },

  passt(t, out, o) {
    // P96 (V10): Boot liegt auf wenige Zentimeter in der Box. Zwei trockene Holzklopfer ("tock-tock"),
    // dann ein heller Doppelton nach oben; in der letzten freien Box eine Stufe höher und mit Quinte.
    this._burst(out, { t, d: 0.04, peak: 0.28, f: 1100, q: 4 });
    this._tone(out, { f: 330, glide: 220, t, a: 0.002, d: 0.08, peak: 0.2 });
    this._burst(out, { t: t + 0.11, d: 0.04, peak: 0.3, f: 1300, q: 4 });
    this._tone(out, { f: 392, glide: 262, t: t + 0.11, a: 0.002, d: 0.08, peak: 0.22 });
    const hoch = o && o.letzte ? 2 : 0;
    this._tone(out, { type: 'triangle', f: mtof(79 + hoch), t: t + 0.24, a: 0.004, d: 0.35, peak: 0.12 });
    this._tone(out, { type: 'triangle', f: mtof(84 + hoch), t: t + 0.33, a: 0.004, d: 0.6, peak: 0.13 });
    if (hoch) this._tone(out, { type: 'sine', f: mtof(91), t: t + 0.42, a: 0.01, d: 0.7, peak: 0.06 });
    return 1.1;
  },

  ablegen(t, out) {
    // Außenborder springt an und entfernt sich
    const g = this._env(out, t, 0.2, 0.13, 1.0, 0.7);
    const lp = this._filter(g, 'lowpass', 520, 1);
    const end = t + 2;
    const o1 = this._osc(lp, 'sawtooth', 55, t, end);
    const o2 = this._osc(lp, 'square', 110, t, end, 9);
    for (const o of [o1, o2]) o.frequency.exponentialRampToValueAtTime(o === o1 ? 75 : 150, t + 0.9);
    this._burst(out, { kind: 'brown', t: t + 0.1, a: 0.3, hold: 0.5, d: 0.9, peak: 0.14, ftype: 'lowpass', f: 650 });
    return 2;
  },

  platsch(t, out) {
    this._burst(out, { t, a: 0.005, d: 0.35, peak: 0.28, f: 2500, fTo: 600, q: 0.8 });
    return this._burst(out, { kind: 'brown', t, a: 0.01, d: 0.5, peak: 0.2, ftype: 'lowpass', f: 320 });
  },

  muenze(t, out, o) {
    // opts.combo: Nummer der Münze in einem Strich (1, 2, 3, ...). Jede klingt eine
    // Stufe höher auf der Pentatonik, nach zwei Oktaven fängt es eine Oktave tiefer neu an.
    let det = (o.pitch || 0) * 100 + rand(-10, 10);
    if (o.combo > 1) {
      const PENTA = [0, 200, 400, 700, 900];
      const k = (Math.round(o.combo) - 1) % 10;
      det = Math.floor(k / 5) * 1200 + PENTA[k % 5] - 500 + rand(-5, 5);
    }
    this._tone(out, { f: 1975.5, t, a: 0.001, d: 0.08, peak: 0.12, detune: det });
    this._tone(out, { type: 'triangle', f: 2637, t: t + 0.07, a: 0.001, d: 0.12, peak: 0.05, detune: det });
    return 0.07 + this._tone(out, { f: 2637, t: t + 0.07, a: 0.001, d: 0.4, peak: 0.12, detune: det });
  },

  'strich-ende'(t, out, o) {
    // Akkord zum Abschluss eines Münzstrichs: je mehr Münzen, desto voller und heller
    const n = Math.max(1, Math.round(o.anzahl || 1));
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
    const count = clamp(1 + Math.floor(Math.log2(n + 1)), 2, notes.length);
    const peak = 0.07 / Math.sqrt(count) * 1.6;
    for (let i = 0; i < count; i++) {
      this._tone(out, { type: 'triangle', f: notes[i], t: t + i * 0.03, a: 0.005, d: 0.9, peak });
      this._tone(out, { f: notes[i] * 2, t: t + i * 0.03, a: 0.002, d: 0.4, peak: peak * 0.3 });
    }
    if (n >= 10) this._tone(out, { f: 2093, t: t + 0.2, a: 0.001, d: 1.0, peak: 0.08 });
    return 1.4;
  },

  'leine-greifen'(t, out) {
    // Tau wird gegriffen: kurzes Reiben und ein weiches Rucken
    this._burst(out, { t, a: 0.01, d: 0.12, peak: 0.12, f: 1800, q: 0.9, fTo: 900 });
    return this._tone(out, { f: 160, glide: 120, t: t + 0.02, a: 0.005, d: 0.1, peak: 0.12 });
  },

  'leine-einrasten'(t, out) {
    // Platz gefunden: hölzernes Klacken und ein kleiner heller Ton
    this._burst(out, { t, d: 0.04, peak: 0.22, f: 1400, q: 4 });
    this._tone(out, { f: 330, glide: 260, t, a: 0.002, d: 0.07, peak: 0.16 });
    return this._tone(out, { type: 'triangle', f: 1318.51, t: t + 0.04, a: 0.003, d: 0.25, peak: 0.07 });
  },

  'vorspulen-start'(t, out) {
    // Zeit zieht an: aufsteigendes Rauschen mit Tick
    this._burst(out, { t, a: 0.35, d: 0.25, peak: 0.13, f: 400, fTo: 3000, fToT: 0.6, q: 2 });
    for (let i = 0; i < 4; i++) this._tone(out, { f: 1500 + i * 250, t: t + i * 0.12, a: 0.001, d: 0.04, peak: 0.05 });
    return 0.8;
  },

  'vorspulen-ende'(t, out) {
    this._burst(out, { t, a: 0.05, d: 0.5, peak: 0.1, f: 2500, fTo: 350, q: 2 });
    return 0.35 + this._tone(out, { type: 'triangle', f: 783.99, t: t + 0.35, a: 0.004, d: 0.6, peak: 0.08 });
  },

  kasse(t, out) {
    for (let i = 0; i < 5; i++) {
      const tt = t + i * 0.06 + rand(0, 0.02);
      const det = rand(-60, 60);
      this._tone(out, { f: 1975.5, t: tt, a: 0.001, d: 0.06, peak: 0.07, detune: det });
      this._tone(out, { f: 2637, t: tt + 0.05, a: 0.001, d: 0.25, peak: 0.07, detune: det });
    }
    this._tone(out, { f: 2093, t: t + 0.38, a: 0.001, d: 0.9, peak: 0.12 });
    this._tone(out, { f: 4186, t: t + 0.38, a: 0.001, d: 0.5, peak: 0.04 });
    return 1.4;
  },

  bauen(t, out) {
    for (let i = 0; i < 3; i++) {
      const tt = t + i * 0.22;
      this._burst(out, { t: tt, d: 0.06, peak: 0.28, f: 2200, q: 1.2 });
      this._tone(out, { f: 190 - i * 8, glide: 120, t: tt, a: 0.002, d: 0.1, peak: 0.28 });
    }
    return 0.7;
  },

  fertig(t, out) {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this._tone(out, { type: 'triangle', f, t: t + i * 0.08, a: 0.004, d: 0.45, peak: 0.1 }));
    return 0.9;
  },

  stufe(t, out) {
    // kleine Fanfare mit Messing-Klang
    const play = (f, tt, len, peak) => {
      const g = this._env(out, tt, 0.03, peak, 0.3, len);
      const lp = this._filter(g, 'lowpass', f * 5, 0.8);
      this._osc(lp, 'sawtooth', f, tt, tt + len + 0.4, -5);
      this._osc(lp, 'sawtooth', f, tt, tt + len + 0.4, 5);
    };
    play(392, t, 0.12, 0.07);
    play(523.25, t + 0.16, 0.12, 0.07);
    play(659.25, t + 0.32, 0.12, 0.07);
    play(783.99, t + 0.48, 0.7, 0.08);
    play(523.25, t + 0.48, 0.7, 0.05);
    play(392, t + 0.48, 0.7, 0.05);
    [1568, 2093, 2637, 3136].forEach((f, i) => this._tone(out, { f, t: t + 0.5 + i * 0.07, a: 0.002, d: 0.5, peak: 0.04 }));
    return 2;
  },

  erfolg(t, out, o) {
    // Zwei helle Glockenschläge und ein Dreiklang nach oben; Pokal: dazu ein voller Schlussakkord
    const glocke = (f, tt, peak) => {
      this._tone(out, { f, t: tt, a: 0.002, d: 0.9, peak });
      this._tone(out, { f: f * 2.76, t: tt, a: 0.002, d: 0.35, peak: peak * 0.3 });
    };
    glocke(1046.5, t, 0.09);
    glocke(1318.51, t + 0.14, 0.09);
    [783.99, 987.77, 1174.66].forEach((f, i) => this._tone(out, { type: 'triangle', f, t: t + 0.3 + i * 0.07, a: 0.004, d: 0.5, peak: 0.07 }));
    if (!o?.gross) return 1.1;
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => this._tone(out, { type: 'triangle', f, t: t + 0.6, a: 0.01, d: 1.1, peak: 0.06 }));
    glocke(2093, t + 0.62, 0.05);
    return 1.9;
  },

  bewertung(t, out, o) {
    const n = clamp(Math.round(o.anker || 5), 1, 5);
    const scale = n >= 3 ? [880, 987.77, 1108.73, 1318.51, 1479.98] : [659.25, 622.25];
    for (let i = 0; i < n; i++) {
      const f = scale[Math.min(i, scale.length - 1)];
      this._tone(out, { f, t: t + i * 0.1, a: 0.002, d: 0.3, peak: 0.1 });
      this._tone(out, { type: 'triangle', f: f * 2, t: t + i * 0.1, a: 0.002, d: 0.15, peak: 0.03 });
    }
    return n * 0.1 + 0.4;
  },

  abgelehnt(t, out) {
    [523.25, 440, 349.23].forEach((f, i) => this._tone(out, { f, t: t + i * 0.13, a: 0.01, d: 0.25, peak: 0.09 }));
    return 0.7;
  },

  fehler(t, out) {
    this._tone(out, { type: 'triangle', f: 330, t, a: 0.005, d: 0.12, peak: 0.13 });
    return 0.1 + this._tone(out, { type: 'triangle', f: 247, t: t + 0.1, a: 0.005, d: 0.2, peak: 0.13 });
  },

  hinweis(t, out) {
    this._tone(out, { f: 784, t, a: 0.003, d: 0.3, peak: 0.1 });
    return 0.12 + this._tone(out, { f: 1175, t: t + 0.12, a: 0.003, d: 0.4, peak: 0.09 });
  },

  glocke(t, out, o) {
    // Schiffsglocke, zwei Schläge (opts.schlaege: 1..8)
    const n = clamp(Math.round(o.schlaege || 2), 1, 8);
    let tt = t;
    for (let i = 0; i < n; i++) {
      this._metal(out, tt, 1020, [1, 2.0, 2.4, 3.0, 4.1], [1, 0.5, 0.35, 0.25, 0.15], [1.6, 1.0, 0.8, 0.6, 0.4], 0.11);
      tt += i % 2 === 0 ? 0.32 : 0.75; // paarweise wie beim Glasen
    }
    return tt - t + 1.6;
  },

  horn(t, out, o) {
    const spec = HOERNER[String(o.groesse || 'M').toUpperCase()] || HOERNER.M;
    const n = clamp(Math.round(o.stoesse || 1), 1, 5);
    const len = o.kurz ? spec.len * 0.4 : spec.len;
    let tt = t;
    for (let i = 0; i < n; i++) {
      const g = this._env(out, tt, 0.07, spec.peak, 0.3, len);
      const lp = this._filter(g, 'lowpass', spec.cut, 0.7);
      const end = tt + len + 0.45;
      for (const f of spec.f) {
        for (const [type, det, mul] of [['sawtooth', -7, 1], ['sawtooth', 7, 1], ['square', 0, 0.5]]) {
          const osc = this._osc(lp, type, f * mul * 0.96, tt, end, det);
          osc.frequency.exponentialRampToValueAtTime(f * mul, tt + 0.1);
        }
      }
      tt += len + 0.35;
    }
    return tt - t + 0.6;
  },

  hafenhorn(t, out, o) {
    // Warmes Signalhorn des Hafenbüros: Dreiklang D-A-D mit weichem Einsatz.
    // opts.lang: true für einen längeren Ton
    const len = o.lang ? 1.6 : 0.9;
    const g = this._env(out, t, 0.12, 0.11, 0.6, len);
    const lp = this._filter(g, 'lowpass', 300, 0.9);
    lp.frequency.setValueAtTime(300, t);
    lp.frequency.linearRampToValueAtTime(1400, t + 0.15);
    lp.frequency.linearRampToValueAtTime(900, t + len);
    const end = t + len + 0.8;
    for (const [f, vol] of [[146.83, 1], [220, 0.7], [293.66, 0.55]]) {
      const v = this.ctx.createGain();
      v.gain.value = vol;
      v.connect(lp);
      for (const det of [-6, 6]) {
        const osc = this._osc(v, 'sawtooth', f * 0.97, t, end, det);
        osc.frequency.exponentialRampToValueAtTime(f, t + 0.12);
      }
    }
    // tiefer Grundton für Fülle, auf Handy-Lautsprechern kaum hörbar, auf Kopfhörern schön
    this._tone(out, { f: 73.42, t, a: 0.15, hold: len, d: 0.6, peak: 0.12 });
    return len + 1.4;
  },

  glockenschlag(t, out, o) {
    // Ein einzelner Schlag der Hafenglocke (P26), etwas tiefer als die Schiffsglocke. opts.staerke 0..1
    const k = clamp(o.staerke ?? 1, 0.3, 1);
    return this._metal(out, t, 880 * (1 + rand(-0.01, 0.01)), [1, 2.0, 2.4, 3.0, 4.1], [1, 0.55, 0.35, 0.25, 0.15], [1.9, 1.2, 0.9, 0.6, 0.4], 0.12 * k);
  },

  moewen(t, out, o) {
    // Möwen fliegen auf (P26): Flügelschlag und mehrere Rufe durcheinander. opts.anzahl 1..12
    const n = clamp(Math.round(o.anzahl || 4), 1, 12);
    let len = 0;
    // Flügel: kurze, dumpfe Rauschstöße, erst dicht, dann lockerer
    for (let i = 0; i < 6 + n; i++) {
      const tt = t + i * rand(0.05, 0.09) + (i > 6 ? 0.2 : 0);
      len = Math.max(len, tt - t + this._burst(out, { t: tt, a: 0.004, d: 0.07, peak: 0.07, f: rand(500, 900), q: 0.9 }));
    }
    // Rufe (Aufnahmen): zwei bis fünf Möwen, leicht verschoben und verschieden hoch
    const rufer = clamp(Math.round(1 + n / 2), 2, 5);
    for (let r = 0; r < rufer; r++) {
      const tt = t + 0.12 + r * rand(0.1, 0.35);
      const l = this._teil('moewen', out, tt, { rate: rand(0.9, 1.12), vol: 0.22 / Math.sqrt(rufer) });
      len = Math.max(len, tt - t + l);
    }
    return len + 0.3;
  },

  plaetschern(t, out, o) {
    // Leises Plätschern für den Wellenring (P26): zwei, drei weiche Tropfen und ein Schwapp
    const k = clamp(o.staerke ?? 1, 0.2, 1);
    let len = this._burst(out, { kind: 'brown', t, a: 0.02, d: 0.45, peak: 0.12 * k, ftype: 'lowpass', f: 420 });
    for (let i = 0; i < 3; i++) {
      const tt = t + 0.04 + i * rand(0.07, 0.14);
      const f = rand(700, 1100);
      len = Math.max(len, tt - t + this._tone(out, { f, t: tt, a: 0.002, d: 0.08, peak: 0.045 * k, glide: f * 1.9, glideT: 0.06 }));
    }
    return len;
  },

  miau(t, out, o) {
    // Hafenkatze (P51): ein weiches "Miau", Tonhöhe steigt und fällt, Formant über ein Bandpassfilter
    const f0 = (o.hoehe ?? 1) * rand(520, 600);
    const len = rand(0.42, 0.55);
    const g = this._env(out, t, 0.04, 0.06, len, 0.05);
    const bp = this._filter(g, 'bandpass', 1300, 1.4);
    const end = t + len + 0.15;
    for (const [type, mul] of [['sawtooth', 1], ['triangle', 2]]) {
      const osc = this._osc(bp, type, f0 * mul * 0.8, t, end);
      osc.frequency.exponentialRampToValueAtTime(f0 * mul * 1.25, t + len * 0.35);
      osc.frequency.exponentialRampToValueAtTime(f0 * mul * 0.7, t + len);
    }
    // Mund öffnet sich: Filter wandert hoch und wieder runter
    bp.frequency.setValueAtTime(800, t);
    bp.frequency.exponentialRampToValueAtTime(1900, t + len * 0.4);
    bp.frequency.exponentialRampToValueAtTime(900, t + len);
    return len + 0.2;
  },

  wuff(t, out, o) {
    // Hafenhund (P51): zwei kurze Beller, tiefer Ton mit Rauschen
    const n = clamp(Math.round(o.anzahl || 2), 1, 3);
    let len = 0;
    for (let i = 0; i < n; i++) {
      const tt = t + i * rand(0.22, 0.3);
      const f = rand(240, 290);
      len = Math.max(len, tt - t + this._tone(out, { type: 'sawtooth', f: f * 1.3, t: tt, a: 0.008, d: 0.12, peak: 0.05, glide: f * 0.8, glideT: 0.12 }));
      this._burst(out, { t: tt, a: 0.004, d: 0.1, peak: 0.08, f: 700, q: 1.2, fTo: 400 });
    }
    return len + 0.1;
  },

  austernfischer(t, out, o = {}) {
    // Austernfischer (Nordsee, P89): helle, schrille "kliep"-Rufe, die schneller werden (Trillern im Flug)
    const n = o.fern ? 4 + Math.floor(rand(0, 4)) : 7 + Math.floor(rand(0, 5));
    const peak = o.fern ? 0.035 : 0.05;
    let tt = t;
    for (let i = 0; i < n; i++) {
      const f = rand(2700, 3100);
      const len = Math.max(0.05, 0.11 - i * 0.006);
      const g = this._env(out, tt, 0.005, peak, len);
      const osc = this._osc(g, 'sine', f * 1.15, tt, tt + len + 0.05);
      osc.frequency.exponentialRampToValueAtTime(f * 0.78, tt + len);
      const h = this.ctx.createGain();
      h.gain.value = 0.25;
      h.connect(g);
      const o2 = this._osc(h, 'triangle', f * 2.2, tt, tt + len + 0.05);
      o2.frequency.exponentialRampToValueAtTime(f * 1.6, tt + len);
      tt += len + Math.max(0.04, 0.16 - i * 0.012);
    }
    return tt - t + 0.1;
  },

  kutter(t, out) {
    // Krabbenkutter (Nordsee, P89): tiefes, gleichmäßiges Diesel-Tuckern, das ausklingt
    let len = 0;
    for (let i = 0; i < 14; i++) {
      const tt = t + i * 0.16;
      const v = 0.08 * (1 - i / 16);
      len = Math.max(len, tt - t + this._burst(out, { kind: 'brown', t: tt, a: 0.01, d: 0.12, peak: v, ftype: 'lowpass', f: 160, q: 1.2 }));
      this._tone(out, { type: 'triangle', f: 52, t: tt, a: 0.005, d: 0.1, peak: v * 0.5 });
    }
    return len;
  },

  reiher(t, out) {
    // Graureiher (P51): heiseres "Kraak" und ein paar schwere Flügelschläge
    const g = this._env(out, t, 0.01, 0.05, 0.3, 0.06);
    const bp = this._filter(g, 'bandpass', 900, 2.2);
    const end = t + 0.45;
    for (const det of [0, 35]) {
      const osc = this._osc(bp, 'sawtooth', 330, t, end, det);
      osc.frequency.exponentialRampToValueAtTime(240, t + 0.35);
    }
    this._burst(out, { t, a: 0.005, d: 0.28, peak: 0.05, f: 1100, q: 1.5 });
    let len = 0.45;
    for (let i = 0; i < 4; i++) {
      const tt = t + 0.3 + i * 0.26;
      len = Math.max(len, tt - t + this._burst(out, { kind: 'brown', t: tt, a: 0.02, d: 0.14, peak: 0.07, ftype: 'lowpass', f: 380 }));
    }
    return len;
  },

  rohrsaenger(t, out) {
    // Teichrohrsänger (P52): schwatzende, rhythmische Reihe kurzer Silben ("tiri-tiri-tschrr-tschrr")
    let len = 0;
    const n = 7 + Math.floor(rand(0, 5));
    let tt = t;
    for (let i = 0; i < n; i++) {
      const kratzig = i % 3 === 2;
      const f = kratzig ? rand(2400, 2900) : rand(3300, 4600);
      if (kratzig) len = Math.max(len, tt - t + this._burst(out, { t: tt, a: 0.004, d: 0.07, peak: 0.035, f, q: 4 }));
      else {
        for (let k = 0; k < 2; k++) {
          const t2 = tt + k * 0.055;
          len = Math.max(len, t2 - t + this._tone(out, { f, t: t2, a: 0.003, d: 0.045, peak: 0.022, glide: f * rand(0.75, 1.2), glideT: 0.04 }));
        }
      }
      tt += rand(0.11, 0.17);
    }
    return len + 0.1;
  },

  froesche(t, out) {
    // Frösche am Abend (P52): mehrere tiefe, knarrende Rufe durcheinander
    let len = 0;
    for (let i = 0; i < 5; i++) {
      const tt = t + rand(0, 1.6);
      const f = rand(150, 260);
      for (let k = 0; k < 3; k++) {
        const t2 = tt + k * 0.07;
        const g = this._env(out, t2, 0.005, 0.02, 0.05, 0.02);
        const bp = this._filter(g, 'bandpass', f * 4, 3);
        this._osc(bp, 'square', f, t2, t2 + 0.09);
        len = Math.max(len, t2 - t + 0.1);
      }
    }
    return len + 0.1;
  },

  fernglas(t, out) {
    // Fernglas ansetzen (P26): leises Klicken und ein kurzes Surren der Scharfstellung
    this._burst(out, { t, a: 0.001, d: 0.03, peak: 0.12, f: 3200, q: 2 });
    this._burst(out, { t: t + 0.09, a: 0.001, d: 0.025, peak: 0.08, f: 2600, q: 2 });
    return 0.15 + this._burst(out, { t: t + 0.15, a: 0.04, hold: 0.12, d: 0.12, peak: 0.03, f: 1400, fTo: 2400, q: 6 });
  },

  sturmwarnung(t, out) {
    let len = this._sfx.horn.call(this, t, out, { groesse: 'XL', stoesse: 2, kurz: true });
    len = Math.max(len, 1.6 + this._sfx.glocke.call(this, t + 1.6, out, { schlaege: 4 }));
    return len;
  },

  regatta(t, out) {
    // Startschuss
    this._burst(out, { t, a: 0.001, d: 0.7, peak: 0.35, ftype: 'lowpass', f: 3000, fTo: 200, q: 0.7 });
    this._tone(out, { f: 60, glide: 35, t, a: 0.002, d: 0.5, peak: 0.3 });
    return 1.5;
  },

  seenot(t, out) {
    // Zweiklang-Signal, dann das Horn eines Seenotrettungskreuzers
    for (let i = 0; i < 4; i++) {
      const tt = t + i * 0.45;
      const f = i % 2 === 0 ? 466.16 : 622.25;
      const g = this._env(out, tt, 0.02, 0.04, 0.1, 0.3);
      const lp = this._filter(g, 'lowpass', 2500, 0.7);
      this._osc(lp, 'square', f, tt, tt + 0.5);
    }
    return 1.9 + this._sfx.horn.call(this, t + 1.9, out, { groesse: 'L', kurz: true, stoesse: 2 });
  },

  serie(t, out, o) {
    // Serie passgenauer Zuweisungen (P46, F30): Schritt 1 Grundton, 2 Terz, 3 der ganze Akkord.
    // Grundton aus dem Akkord, den die Musik gerade spielt, damit es zur Musik passt; er bleibt für
    // die ganze Serie gleich, auch wenn die Musik inzwischen weitergeht.
    const stufe = clamp(Math.round(o.stufe || 1), 1, 3);
    if (stufe === 1 || !this._serie) this._serie = this._serieAkkord();
    const [root, q] = this._serie;
    const toene = [root, root + q[1], root + q[2], root + 12];
    const glocke = (midi, tt, peak, d = 1.1) => {
      const f = mtof(midi);
      this._tone(out, { f, t: tt, a: 0.003, d, peak });
      this._tone(out, { f: f * 4, t: tt, a: 0.002, d: d * 0.25, peak: peak * 0.12 });
      this._tone(out, { type: 'triangle', f: f * 2, t: tt, a: 0.003, d: d * 0.5, peak: peak * 0.25 });
    };
    if (stufe === 1) { glocke(toene[0], t, 0.09); return 1.2; }
    if (stufe === 2) { glocke(toene[0], t, 0.035, 0.6); glocke(toene[1], t + 0.07, 0.09); return 1.2; }
    toene.forEach((m, i) => glocke(m, t + i * 0.09, 0.075, 1.4));
    // danach klingt der ganze Akkord gemeinsam aus, eine Oktave tiefer und weich
    for (const m of toene.slice(0, 3)) this._tone(out, { type: 'triangle', f: mtof(m - 12), t: t + 0.36, a: 0.05, d: 1.8, peak: 0.045 });
    this._tone(out, { f: mtof(toene[3] + 12), t: t + 0.42, a: 0.002, d: 0.6, peak: 0.025 });
    this._serie = null;
    return 2.3;
  },

  abendruhe(t, out) {
    // Ruhiger Abend (P46, F29): drei weiche Glockentöne nach unten, darunter ein warmer Septakkord
    [86, 83, 78].forEach((m, i) => {
      const f = mtof(m);
      this._tone(out, { f, t: t + i * 0.32, a: 0.004, d: 1.6, peak: 0.06 });
      this._tone(out, { f: f * 2.76, t: t + i * 0.32, a: 0.002, d: 0.4, peak: 0.012 });
    });
    for (const m of [62, 66, 69, 73]) this._tone(out, { type: 'triangle', f: mtof(m), t: t + 0.5, a: 0.4, d: 2.4, hold: 0.4, peak: 0.03 });
    return 3.4;
  },

  stammgast(t, out) {
    // Neuer Stammgast (L1): freundlicher Gruß, zwei Töne hoch und ein kleiner Nachschlag
    this._tone(out, { type: 'triangle', f: mtof(74), t, a: 0.005, d: 0.25, peak: 0.1 });
    this._tone(out, { type: 'triangle', f: mtof(81), t: t + 0.14, a: 0.005, d: 0.4, peak: 0.1 });
    this._tone(out, { f: mtof(86), t: t + 0.32, a: 0.003, d: 0.6, peak: 0.06 });
    return 1;
  },

  stufenziel(t, out) {
    // Ziel der Ausbaustufe erreicht (L1): kurzes Signal, leiser als die Fanfare beim Ausbau selbst
    [67, 71, 74].forEach((m, i) => this._tone(out, { type: 'triangle', f: mtof(m), t: t + i * 0.1, a: 0.004, d: 0.35, peak: 0.08 }));
    this._tone(out, { type: 'triangle', f: mtof(79), t: t + 0.3, a: 0.01, d: 0.9, peak: 0.08 });
    this._tone(out, { f: mtof(91), t: t + 0.32, a: 0.002, d: 0.5, peak: 0.025 });
    return 1.3;
  },

  moment(t, out) {
    // Moment im Hafen (P104): Glockenspiel steigt in einem Dur-Bogen auf, darunter ein weicher Schlussakkord und
    // ein heller Schimmer. Festlicher als das Stufenziel, leiser als die Fanfare beim Ausbau.
    [72, 76, 79, 84, 88].forEach((m, i) => {
      const f = mtof(m);
      this._tone(out, { f, t: t + i * 0.085, a: 0.003, d: 0.9, peak: 0.065 });
      this._tone(out, { f: f * 3, t: t + i * 0.085, a: 0.002, d: 0.25, peak: 0.012 });
    });
    for (const m of [60, 64, 67, 72]) this._tone(out, { type: 'triangle', f: mtof(m), t: t + 0.42, a: 0.06, d: 1.8, hold: 0.2, peak: 0.035 });
    this._tone(out, { f: mtof(96), t: t + 0.5, a: 0.01, d: 1.2, peak: 0.015 });
    return 2.4;
  },

  eintrag(t, out) {
    // Neu im Logbuch oder Hafenwissen: leises Umblättern und ein heller Tupfer, viel leiser als der Tutorial-Hinweis
    this._burst(out, { t, a: 0.02, d: 0.16, peak: 0.05, f: 2600, fTo: 1400, fToT: 0.15, q: 0.9 });
    this._tone(out, { type: 'triangle', f: mtof(81), t: t + 0.12, a: 0.004, d: 0.3, peak: 0.045 });
    return 0.5;
  },

  feuerwerk(t, out) {
    // Hafenfest (P38): Rakete pfeift hoch, Knall aus der Ferne, Funken knistern nach
    const steig = 0.5 + Math.random() * 0.3;
    const g = this._env(out, t, 0.05, 0.025, 0.1, steig - 0.1);
    const bp = this._filter(g, 'bandpass', 2000, 6);
    const o = this._osc(bp, 'sine', rand(900, 1200), t, t + steig + 0.1);
    o.frequency.exponentialRampToValueAtTime(rand(2200, 2800), t + steig);
    const k = t + steig;
    this._burst(out, { kind: 'brown', t: k, a: 0.003, d: 0.9, peak: 0.45, ftype: 'lowpass', f: 900, fTo: 150, fToT: 0.6, q: 0.6 });
    this._tone(out, { f: 70, glide: 40, t: k, a: 0.003, d: 0.5, peak: 0.25 });
    for (let i = 0; i < 9; i++) {
      this._burst(out, { t: k + 0.25 + Math.random() * 0.9, a: 0.001, d: 0.02, peak: 0.05 + Math.random() * 0.04, f: rand(3000, 6000), q: 2 });
    }
    return steig + 1.4;
  },

  donner(t, out) {
    // Donner zum Blitz bei Sturm (events/effects.js): erst ein Krachen, dann tiefes Grollen. Danach setzt der
    // ferne Donner der Atmosphäre eine Weile aus, damit es nicht doppelt grollt
    this._burst(out, { kind: 'white', t, a: 0.005, d: 0.4, peak: 0.12, ftype: 'lowpass', f: 2500, fTo: 400, fToT: 0.35, q: 0.7 });
    this._burst(out, { kind: 'brown', t: t + 0.05, a: 0.08, hold: 0.5, d: 3, peak: 0.55, ftype: 'lowpass', f: 300, fTo: 70, fToT: 3, q: 0.7 });
    if (this._amb) this._amb.next.thunder = Math.max(this._amb.next.thunder, t + rand(15, 30));
    return 3.6;
  },
};

export const audio = new HafenAudio();

// ---------------------------------------------------------------------------
// Anbindung an das Grundgerüst (main.js ruft init(game) auf)
// ---------------------------------------------------------------------------

/**
 * Hängt den Ton an das Spielobjekt:
 *   game.audio                         die Audio-Instanz
 *   game.emit('sound', 'muenze')       Effekt, auch als { name, pan, volume, ... }
 *   game.emit('horn', 'XL')            Schiffshorn, auch als { groesse, stoesse, pan }
 *   game.emit('phase', 'abend')        Tageszeit, wird auch aus body[data-phase] gelesen
 *   game.emit('weather', 'sturm')      Wetter
 *   game.emit('harbor', { stufe, boote })
 * Legt außerdem einen Knopf "Ton" in die obere Leiste (#hud-top), der Stummschalter
 * und Regler öffnet. options.button = false lässt ihn weg.
 */
export function init(game, options = {}) {
  audio.init();
  if (!game) return audio;
  game.audio = audio;

  game.on('sound', (d) => {
    if (typeof d === 'string') audio.play(d);
    else if (d && d.name) audio.play(d.name, d);
  });
  game.on('horn', (d) => {
    if (typeof d === 'string') audio.horn(d);
    else audio.horn((d && d.groesse) || 'M', d || {});
  });
  game.on('phase', (p) => {
    const ph = typeof p === 'string' ? p : p && p.phase;
    const before = audio.state.phase;
    audio.setPhase(ph);
    // Abend: die Schiffsglocke schlägt, der Tag ist vorbei
    if (ph === 'abend' && before === 'tag') audio.play('glocke', { schlaege: 4, volume: 0.7 });
  });
  let lastStufe = null;
  game.on('stufe', (n) => {
    if (typeof n !== 'number') return;
    audio.setHarbor({ stufe: n });
    if (lastStufe != null && n > lastStufe) audio.play('stufe');
    lastStufe = n;
  });
  if (game.state && typeof game.state.stufe === 'number') {
    lastStufe = game.state.stufe;
    audio.setHarbor({ stufe: lastStufe });
  }
  // ui:mute ohne Daten schaltet um, mit true/false oder { stumm } gezielt
  game.on('ui:mute', (d) => {
    if (typeof d === 'boolean') audio.setMuted(d);
    else if (d && typeof d.stumm === 'boolean') audio.setMuted(d.stumm);
    else audio.toggleMute();
  });
  // Hafenhorn beim Kassieren, wenn der Auslöser das Horn war: game.emit('ui:collect', { horn: true })
  game.on('ui:collect', (d) => { if (d && d.horn) audio.play('hafenhorn'); });
  game.on('weather', (w) => {
    audio.setWeather(typeof w === 'string' ? w : w && w.wetter);
    if (w && typeof w === 'object') audio.setWetterDetails({ nebel: Number(w.fog) || 0, regen: Number(w.rain) || 0 });
  });
  // V45: Nähe der Kamera aus dem sichtbaren Ausschnitt (ganz hinein 1, ganz heraus 0), nachgesehen im Ton-Takt
  audio._naeheQuelle = () => {
    const rig = game.camera;
    const w = rig && rig.viewWidth;
    if (!Number.isFinite(w) || !(rig.minWidth > 0) || !(rig.maxWidth > rig.minWidth)) return 0.6;
    const lo = Math.log(rig.minWidth), hi = Math.log(rig.maxWidth);
    return clamp(1 - (Math.log(Math.max(w, 1)) - lo) / (hi - lo), 0, 1);
  };
  game.on('harbor', (h) => audio.setHarbor(h || {}));
  // Revier (P89): Spielstand vor Adresse, wie die Ereignisse
  const revierJetzt = () => game.state?.region ?? game.region?.id ?? 'ostsee';
  game.on('region', () => audio.setRevier(revierJetzt()));
  game.on('spielstand-geladen', () => audio.setRevier(revierJetzt()));
  game.on('sim:change', (e) => { if (e?.reason === 'load') audio.setRevier(revierJetzt()); });
  audio.setRevier(revierJetzt());
  hafenKlaenge(game);

  // Pause: Musik und Hafen leiser, aber nicht aus
  game.on('pause', (p) => audio._setDuck(p ? 0.45 : 1));

  // Nacht aus dem Licht der Landschaft (die Phase kennt nur Tag und Abend)
  game.on('licht', (z) => audio.setNacht(z && z.nacht));

  // Wie belebt der Hafen klingt: liegende Boote zählen (klappernde Fallen), höchstens einmal je Sekunde
  let bootZaehlung = 0;
  const zaehleBoote = () => {
    const jetzt = Date.now();
    if (jetzt - bootZaehlung < 1000) return;
    bootZaehlung = jetzt;
    const boats = game.state && game.state.boats;
    if (!boats) return;
    let n = 0;
    for (const b of Object.values(boats)) if (b && b.status === 'moored') n++;
    audio.setHarbor({ boote: n });
  };
  game.on('sim:change', zaehleBoote);
  game.on('sim:berthState', zaehleBoote);

  // Tageszeit aus body[data-phase] übernehmen, falls jemand sie dort setzt
  const body = document.body;
  if (body) {
    const readPhase = () => {
      const ph = body.getAttribute('data-phase');
      if (ph) audio.setPhase(ph);
    };
    readPhase();
    new MutationObserver(readPhase).observe(body, { attributes: true, attributeFilter: ['data-phase'] });
  }

  if (options.button !== false) addSoundButton();
  return audio;
}

/**
 * Klänge aus dem Hafen, für die es Ereignisse gibt, die aber niemand abgespielt hat (Prüfwelle 29.11.2026):
 *   'event:announce' Sturm            Sturmwarnung
 *   'services:einsatz' seenotretter   Seenotretter läuft aus (Sturmtag)
 *   'havarie:helfer' seenotretter     Seenotretter läuft zum Havaristen aus
 *   'boat:horn' { reason: 'leave' }   großes Schiff (XL, XXL) legt ab: ein langer Ton, wie im echten Hafen
 *   'boat:cast-off'                   Boot legt ab: Außenborder, nur nah im Bild
 * Schiffsklänge nur, wenn das Schiff im Bild ist; je Art höchstens alle paar Sekunden, damit ein
 * voller Hafen am Morgen nicht dröhnt. Links und rechts nach der Lage im Bild.
 */
function hafenKlaenge(game) {
  const zuletzt = {};
  const darf = (art, abstand) => {
    const jetzt = performance.now() / 1000;
    if (jetzt - (zuletzt[art] ?? -1e9) < abstand) return false;
    zuletzt[art] = jetzt;
    return true;
  };
  // Lage im Bild: null, wenn außerhalb, sonst { pan, nah } mit nah = 1 ganz nah bis 0 weit weg
  const imBild = (d, r = 6, weit = 600) => {
    if (!d || !Number.isFinite(d.x) || !Number.isFinite(d.z)) return null;
    const cam = game.camera?.camera;
    if (!cam || !game.THREE) return null;
    if (game.boatAnim?.imBild && !game.boatAnim.imBild(d.x, d.z, r)) return null;
    const v = new game.THREE.Vector3(d.x, 0, d.z);
    const dist = cam.position.distanceTo(v);
    v.project(cam);
    if (Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05 || v.z > 1) return null;
    return { pan: clamp(v.x, -1, 1) * 0.7, nah: clamp(1 - dist / weit, 0, 1) };
  };

  game.on('event:announce', (d) => {
    if (d?.event?.id === 'sturm' && darf('sturm', 10)) audio.play('sturmwarnung', { volume: 0.8 });
  });
  game.on('services:einsatz', (d) => {
    if (d?.id === 'seenotretter' && !d.uebung && darf('seenot', 20)) audio.play('seenot', { volume: 0.8 });
  });
  game.on('havarie:helfer', (d) => {
    if (d?.art === 'seenotretter' && darf('seenot', 20)) audio.play('seenot', { volume: 0.8 });
  });
  game.on('boat:horn', (d) => {
    if (d?.reason !== 'leave' || (d.size !== 'XL' && d.size !== 'XXL')) return;
    const b = imBild(d, 20, 900);
    if (!b || !darf('horn-ablegen', 6)) return;
    audio.horn(d.size, { stoesse: 1, pan: b.pan, volume: 0.45 + 0.5 * b.nah, fern: 1 - b.nah });
  });
  game.on('boat:cast-off', (d) => {
    if (d?.size === 'XL' || d?.size === 'XXL') return;   // große Schiffe haben ihr Horn
    const b = imBild(d, 4, 260);
    if (!b || b.nah < 0.15 || !darf('ablegen', 2.5)) return;
    audio.play('ablegen', { pan: b.pan, volume: 0.25 + 0.6 * b.nah, fern: 1 - b.nah });
  });
}

function addSoundButton() {
  if (document.getElementById('btn-sound')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./audio.css', import.meta.url).href;
  document.head.appendChild(link);

  const bar = document.getElementById('hud-top');
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-sound';
  btn.className = 'hud-btn hm-audio-btn';
  btn.setAttribute('aria-haspopup', 'true');
  btn.setAttribute('aria-expanded', 'false');

  const panel = audio.createPanel();
  panel.id = 'hm-audio-popover';
  panel.hidden = true;

  const close = () => {
    panel.hidden = true;
    btn.setAttribute('aria-expanded', 'false');
  };
  btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', String(!panel.hidden));
    audio.unlock();
  });
  document.addEventListener('pointerdown', (ev) => {
    if (!panel.hidden && !panel.contains(ev.target) && ev.target !== btn) close();
  }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });

  const label = () => {
    btn.textContent = audio.muted ? 'Stumm' : 'Ton';
    btn.setAttribute('aria-label', audio.muted ? 'Ton ist aus, Einstellungen öffnen' : 'Ton-Einstellungen');
    btn.classList.toggle('hm-audio-off', audio.muted);
  };
  label();
  audio.onChange(label);

  if (bar) {
    const before = document.getElementById('btn-overview');
    bar.insertBefore(btn, before && before.parentNode === bar ? before : null);
    (bar.parentNode || document.body).appendChild(panel);
  } else {
    btn.classList.add('hm-audio-float');
    document.body.append(btn, panel);
  }
}

export default init;
