// Ereignisse im Spiel: verbindet den Planer (scheduler.js) mit dem Spielobjekt.
// Wird von main.js geladen (Eintrag './events/events.js' in MODULES).
//
// Eingänge (von der Sim und vom Bauen):
//   game.emit('day:start', { day, stage })   neuer Spieltag
//   game.emit('stufe', 1..6)                 neue Ausbaustufe (auch 'stage'), sonst game.state.stufe
//   game.emit('build', { id, level })        Bauwerk gebaut oder ausgebaut (z. B. 'mole', 'seenotretter')
//   game.emit('phase', 'tag' | 'abend')      Tageszeit (alternativ body[data-phase])
// Ausgänge:
//   game.emit('event:announce', { event, day, startDay, endDay })
//   game.emit('event:start', { event, day, endDay })
//   game.emit('event:end', { event, day })
//   game.emit('event:nachspiel', { event, day, endDay })   Nachspiel nach einem Ereignis (G3)
//   game.emit('sturm', { tag })                     am Sturmtag (Seenotretter rücken aus)
//   game.emit('weather', { wind, fog, rain, snow, sun, event, part, wetter })   bei jedem Tageswechsel
//   game.emit('wetter', { bewoelkung, wind })   dasselbe im Format von render/landscape.js
//   game.emit('season', { year, seasonDay, winterDay, part, winter })  wenn die Jahreszeit wechselt
// Abfrage:
//   game.events.modifiers()  Wirkung heute für die Spielregeln
//   game.events.season(day)  Jahreslauf: Saison und Winter (ECONOMY.zeit, 16 und 2 Tage)
//   game.events.forecast(n), game.events.weather(day), game.events.current, game.events.planned
//   game.events.gross (angekündigtes großes Ereignis), game.events.nachspiel (heute), game.events.bauStufe(id)
//   game.events.eigen (angesetztes eigenes Hafenfest, P38)
//   game.events.save(), game.events.load(daten)
//
// Mit den Spielregeln (sim.js) folgt das Modul game.state.day und game.state.phase; der eigene
// Stand liegt in game.state.modules.events und wird mit dem Spielstand gespeichert.
// Ohne Spielregeln zählt eine Ersatzuhr die Tage (120 s pro Tag, letzte 30 s Abend).
import { createScheduler } from './scheduler.js';
import { DEFAULT_MODS } from '../data/events.js';
import { initEffects } from './effects.js';
import { initBanner } from './banner.js';
import { initVorbereiten } from './vorbereiten-ui.js';
import { initFeuer } from './feuer.js';

const DAY_SECONDS = 120;
const EVENING_SECONDS = 30;

function loadCss() {
  if (document.querySelector('link[data-hm="events"]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.dataset.hm = 'events';
  link.href = new URL('../../css/events.css', import.meta.url).href;
  document.head.appendChild(link);
}

export function init(game) {
  const seed = (game.state?.seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0;
  // Revier (P89): Spielstand (state.region) vor dem Revier der Adresse; an der Nordsee andere Feste
  const revierJetzt = () => game.state?.region ?? game.region?.id ?? 'ostsee';
  const scheduler = createScheduler({ seed, revier: revierJetzt() });

  let stage = game.state?.stufe ?? game.state?.stage ?? 1;
  const buildings = { ...(game.state?.buildings ?? {}) };
  let external = false;     // true, sobald die Sim 'day:start' sendet
  let today = 0;
  let phase = document.body.dataset.phase ?? 'tag';
  let lastPart = null;

  // Bauwerke aus drei Quellen: 'build'-Ereignisse, game.state.buildings und das Services-Modul
  function readBuildings() {
    const fromState = game.state?.buildings;
    const out = fromState && typeof fromState === 'object' ? { ...buildings, ...fromState } : { ...buildings };
    let fx = null;
    try { fx = game.services?.effekte?.(); } catch { fx = null; }
    if (fx) {
      // Gebaute Services (Stufe je id): Ereignisse, die einen Bau brauchen (Heringstage: Räucherei)
      for (const [id, lvl] of Object.entries(fx.angebote ?? {})) if (typeof lvl === 'number') out[id] = Math.max(out[id] ?? 0, lvl);
      const frei = fx.freischalten ?? [];
      if (frei.includes?.('regatta')) out.segelclub = Math.max(out.segelclub ?? 0, 1);
      if (typeof fx.sturmschutz === 'number') out.seenotretterSchutz = fx.sturmschutz;
    }
    return out;
  }

  // Faktoren aus dem Services-Modul verstärken Regatta und Hafenfest (z. B. Segelclub, Segelmacher)
  function serviceBoost(mods) {
    const id = scheduler.current?.id;
    let f = 1;
    try {
      const fx = game.services?.effekte?.();
      if (id === 'regatta' && typeof fx?.regatta === 'number') f = fx.regatta;
      if (id === 'hafenfest' && typeof fx?.hafenfest === 'number') f = fx.hafenfest;
    } catch { f = 1; }
    if (f !== 1 && f > 0) {
      mods.visitorFactor *= f;
      mods.serviceIncomeFactor *= f;
    }
    return mods;
  }

  function newDay(day) {
    if (!(day > today)) return;
    today = day;
    const changes = scheduler.advanceTo(day, { stage, buildings: readBuildings(), revier: revierJetzt() });
    for (const c of changes) {
      if (c.type === 'announce') game.emit('event:announce', { event: c.event, day: c.day, startDay: c.startDay, endDay: c.endDay });
      if (c.type === 'start') {
        game.emit('event:start', { event: c.event, day: c.day, endDay: c.endDay });
        // Seenotretter laufen aus (Services-Modul und Animationen hören darauf)
        if (c.event.id === 'sturm') game.emit('sturm', { tag: c.day });
      }
      if (c.type === 'end') {
        game.emit('event:end', { event: c.event, day: c.day });
      }
      if (c.type === 'nachspiel') game.emit('event:nachspiel', { event: c.event, day: c.day, endDay: c.endDay });
    }
    store();
    emitWeather(scheduler.weather(day));
    const season = scheduler.season(day);
    if (season.part !== lastPart) { lastPart = season.part; game.emit('season', season); }
  }

  // 'weather' für Effekte und Ton, dazu 'wetter' im Format des Landschaftsmoduls
  function emitWeather(wx) {
    // wetter: Kurzform für den Ton (audio.js kennt 'ruhig', 'wind', 'sturm')
    const wind = wx.wind ?? 0.2;
    wx = { ...wx, wetter: wx.event === 'sturm' || wind >= 0.8 ? 'sturm' : wind >= 0.5 ? 'wind' : 'ruhig' };
    game.emit('weather', wx);
    const bewoelkung = Math.min(1, Math.max(0, 1 - (wx.sun ?? 0.7) + (wx.rain ?? 0) * 0.3 + (wx.fog ?? 0) * 0.3 + (wx.snow ?? 0) * 0.2));
    game.emit('wetter', { bewoelkung, wind: wx.wind ?? 0.2 });
  }

  function setPhase(p) {
    if (p === phase) return;
    phase = p;
    game.emit('event:phase', { phase, event: scheduler.current?.event ?? null });
  }

  // Spielregeln vorhanden? Dann gilt deren Tag. sim.js zählt state.day nachts hoch und fragt
  // morgens modifiers() ab, bevor es 'day:start' sendet; deshalb hier selbst nachziehen.
  const simDay = () => (typeof game.state?.day === 'number' ? game.state.day : null);
  let knownState = null;   // Spielstand, dessen Plan übernommen ist
  function syncSim() {
    // Neuer oder geladener Spielstand: erst den gespeicherten Plan übernehmen. Sonst legt ein früher
    // Aufruf (modifiers() aus einem Regel-Hook vor dem ersten Takt) einen frischen Plan über den gespeicherten.
    if (game.state && game.state !== knownState) { knownState = game.state; restore(); return simDay() !== null; }
    const d = simDay();
    if (d === null) return false;
    external = true;
    const s = game.state.stage ?? game.state.stufe;
    if (typeof s === 'number' && s !== stage) { stage = s; scheduler.setStage(s); }
    if (d > today) newDay(d);
    return true;
  }

  // Eigenen Stand in den Spielstand legen (sim.js speichert game.state nachts)
  function store() {
    const st = game.state;
    if (!st || typeof st !== 'object') return;
    if (!st.modules || typeof st.modules !== 'object') st.modules = {};
    st.modules.events = scheduler.save();
  }

  // Stand aus dem Spielstand übernehmen (nach dem Start und nach dem Laden eines Spielstands)
  function restore() {
    const saved = game.state?.modules?.events;
    if (saved && typeof saved === 'object') game.events.load(saved);
    else if (typeof game.state?.seed === 'number') {
      scheduler.load({ seed: game.state.seed >>> 0, rng: game.state.seed >>> 0, day: 0, current: null, planned: null, nextDue: {}, count: {}, lastEndDay: null });
      today = 0;
    }
    syncSim();
    store();
  }

  // Stufe eines gebauten Bauwerks oder Service (0 = nicht gebaut)
  function bauStufe(id) {
    let n = 0;
    try { n = game.services?.stufeVon?.(id) ?? 0; } catch { n = 0; }
    return Math.max(n || 0, readBuildings()[id] ?? 0);
  }
  // Bauten machen ein Ereignis größer (G7): ihre Wirkung kommt zur Wirkung des Ereignisses dazu
  // kindFactor und sizeFactor multiplizieren sich beim Mischen (scheduler.mergeMods), Zahlen wie
  // visitorFactor werden ersetzt: deshalb hier gleich mit dem Wert des Ereignisses malgenommen.
  function bautenWirkung() {
    const def = scheduler.current?.event;
    if (!def?.bauten) return null;
    const out = {};
    for (const [id, b] of Object.entries(def.bauten)) {
      if (!b.wirkung || bauStufe(id) <= 0) continue;
      for (const [k, v] of Object.entries(b.wirkung)) {
        if (k === 'kindFactor' || k === 'sizeFactor') {
          out[k] ??= {};
          for (const [kk, vv] of Object.entries(v)) out[k][kk] = (out[k][kk] ?? 1) * vv;
        } else if (typeof v === 'number') {
          out[k] = (out[k] ?? def.mods?.[k] ?? DEFAULT_MODS[k] ?? 1) * v;
        }
      }
    }
    return Object.keys(out).length ? out : null;
  }
  // War man auf das Ereignis vorbereitet? (events/vorbereiten.js merkt es sich für das Nachspiel)
  const vorbereitet = (id) => !!game.state?.modules?.vorbereitung?.nachspiel?.[id];

  game.events = {
    scheduler,
    modifiers: () => {
      syncSim();
      scheduler.advanceTo(today, { stage, buildings: readBuildings(), revier: revierJetzt() });   // Schutzbauten aktuell halten
      return serviceBoost(scheduler.modifiers({ vorbereitet, extra: bautenWirkung() }));
    },
    bauStufe,
    get gross() { return scheduler.gross; },
    /** Vom Spieler angesetztes Hafenfest (P38, features/hafenfest.js), solange es noch kommt */
    get eigen() { return scheduler.eigen; },
    get nachspiel() { return scheduler.nachspiel; },
    weather: (day) => scheduler.weather(day),
    forecast: (n) => scheduler.forecast(n),
    season: (day) => scheduler.season(day),
    get current() { return scheduler.current; },
    get planned() { return scheduler.planned; },
    get phase() { return phase; },
    save: () => scheduler.save(),
    load(data) {
      scheduler.load(data);
      today = scheduler.day;
      lastPart = null;
      emitWeather(scheduler.weather(today || 1));
      const season = scheduler.season(today || 1);
      lastPart = season.part;
      game.emit('season', season);
      game.emit('event:loaded', { current: scheduler.current, planned: scheduler.planned });
    },
  };

  game.on('day:start', (d) => {
    external = true;
    const s = d?.stufe ?? d?.stage;
    if (typeof s === 'number') stage = s;
    const day = typeof d === 'number' ? d : d?.day;
    if (typeof day === 'number') newDay(day);
  });
  const onStage = (d) => {
    const s = typeof d === 'number' ? d : (d?.stufe ?? d?.stage);
    if (typeof s === 'number') { stage = s; scheduler.setStage(s); }
  };
  game.on('stufe', onStage);   // Name laut docs/grundgeruest.md
  // Neuer Hafen in einem anderen Revier (P89): Ankündigungen des alten Reviers fallen weg
  // Nur in den Spielstand schreiben, wenn der Planer schon diesen Spielstand führt: Beim Laden eines
  // Nordsee-Spielstands kommt 'region' vor der Übernahme im Takt (restore), und der noch leere Planer
  // überschrieb sonst das gespeicherte Ereignis des Tages (Zeitraffer: Nordsee-Ereignis nach dem Laden weg).
  game.on('region', () => { if (scheduler.setRevier(revierJetzt()) && knownState === game.state) store(); });
  game.on('stage', onStage);
  game.on('build', (d) => {
    if (d?.id) { buildings[d.id] = d.level ?? 1; scheduler.setBuilding(d.id, buildings[d.id]); }
  });
  game.on('phase', (p) => setPhase(typeof p === 'string' ? p : p?.phase));
  new MutationObserver(() => { if (document.body.dataset.phase) setPhase(document.body.dataset.phase); })
    .observe(document.body, { attributes: true, attributeFilter: ['data-phase'] });

  // Tag und Tageszeit: von den Spielregeln, sonst Ersatzuhr.
  // Die Spielregeln legen game.state asynchron an und ersetzen es beim Laden; ein neuer
  // Spielstand wird deshalb hier im Takt erkannt und übernommen.
  // Die Spielregeln stehen (bridge.js): Plan übernehmen, bevor Regel-Hooks den ersten Takt rechnen
  game.on('sim:bereit', () => syncSim());
  game.onTick(() => {
    if (syncSim()) {
      setPhase(game.state.phase === 'evening' ? 'abend' : 'tag');
      return;
    }
    if (external) return;
    const t = game.time;
    newDay(Math.floor(t / DAY_SECONDS) + 1);
    setPhase(t % DAY_SECONDS >= DAY_SECONDS - EVENING_SECONDS ? 'abend' : 'tag');
  });

  loadCss();
  initEffects(game);
  initBanner(game);
  initFeuer(game);
  // Sturm und Regatta vorbereiten (P24), sobald die Spielregeln stehen
  initVorbereiten(game).catch(() => { /* ohne Spielregeln nichts vorzubereiten */ });

  // Spielstand laden (auch nach Import), erster Tag sofort, damit Wetter und Wetterbericht stehen
  game.on('ready', () => { if (!external && today === 0 && !game.state) newDay(1); });
}
