// Schiffe aus Helling (P149, Issue 610, docs/schiffspass.md): Pass einreichen, Ankunft, Gruß, Grenzen. Ohne Browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as sim from '../web/js/sim.js';
import { createState } from '../web/js/state.js';
import { HAFEN } from '../web/js/data/harbor.js';
import { BOAT_CATALOG } from '../web/js/data/boat-catalog.js';
import * as stamm from '../web/js/features/stammgaeste.js';
import * as post from '../web/js/features/gaestepost.js';
import * as hh from '../web/js/features/hin-und-her-regeln.js';
import * as hp from '../web/js/features/helling-regeln.js';
import { MODELL_FUER } from '../web/js/data/helling-schiffe.js';
import { SCHIFFE } from '../web/js/data/helling-pass.js';

const HIN = 'HL-20TJ-0TR0-0B0D-628X-1H6';                                      // Hin, Ruderboot, Nummer 88
const YACHT = 'HL-2AJ4-03W0-1KJ5-970W-4GW9-3G02-0MJ0-28E2-841E-7W0';            // Königin der Förde, Yacht, 412
const KREUZFAHRT = 'HL-2W2T-09C0-4PH9-A184-2HRK-5RA9-1D9B-C';                   // Lebenswerk, Kreuzfahrtschiff, 1204
const RETTER = 'HL-2EDP-03G0-15N1-H788-2J8F-3RE4-64';                          // Süderoog, Retter, 301

function neu(seed = 7, stufe = 3) {
  const ctx = sim.createContext({ boatTypes: BOAT_CATALOG, harbor: HAFEN });
  stamm.haengeEin((n, f) => sim.addHook(ctx, n, f));
  post.haengeEin((n, f) => sim.addHook(ctx, n, f));
  hh.haengeEin((n, f) => sim.addHook(ctx, n, f));
  hp.haengeEin((n, f) => sim.addHook(ctx, n, f));
  const state = createState({ seed });
  state.stage = stufe;
  for (const b of ctx.berths) if (b.requires) state.buildings[b.requires] = 1;
  return { ctx, state };
}

/** Einen Tag mit Spieler: alle wartenden Boote einweisen, abends kassieren, bis zum Morgen danach. Alle Ereignisse. */
function tag(state, ctx) {
  const ev = [];
  const start = state.day;
  for (let i = 0; i < 4000 && state.day === start; i++) {
    for (const e of sim.tick(state, ctx, 1)) ev.push(e);
    for (const id of [...state.queue]) {
      const b = state.boats[id];
      const frei = b && sim.availableBerths(state, ctx).filter((p) => sim.isFree(state, ctx, p.id) && !sim.whyNotFit(b, p, ctx.rules, state.stage) && !sim.hookWhyNotFit(state, ctx, b, p));
      const platz = frei?.find((p) => b.wishes?.includes('ehrenplatz') && sim.berthHas(state, ctx, p, 'ehrenplatz')) ?? frei?.[0];
      if (platz) { try { for (const e of sim.assign(state, ctx, id, platz.id)) ev.push(e); } catch { /* passt nicht */ } }
    }
    if (state.phase !== 'day') sim.collectAll(state, ctx, true);
  }
  for (const e of sim.tick(state, ctx, 1)) ev.push(e);     // Morgen des neuen Tags: die Ankünfte stehen fest
  return ev;
}

const hellingBoote = (state) => [...Object.values(state.boats), ...state.upcoming].filter((b) => b?.helling != null);

test('Jeder Typ aus Helling hat ein vorhandenes Modell oder fährt vorbei', () => {
  const { ctx } = neu();
  for (const typ of SCHIFFE) {
    if (['container', 'gastanker'].includes(typ)) { assert.equal(MODELL_FUER[typ], undefined); continue; }
    const d = hp.bootDaten(ctx, typ);
    assert.ok(d, `Modell für ${typ}`);
    assert.equal(d.modelId, MODELL_FUER[typ]);
    assert.equal(d.stationed, false, `${typ} wird kein Dauerlieger`);
  }
});

test('Gültiger Pass: am nächsten Morgen läuft die Yacht ein, bleibt eine Nacht, danach Gruß-Code', () => {
  const { ctx, state } = neu(7, 3);
  tag(state, ctx);
  const r = hp.einreichen(state, ctx, YACHT);
  assert.equal(r.ok, true, r.text);
  assert.match(r.text, /„Königin der Förde“ kommt morgen früh/);
  assert.equal(hellingBoote(state).length, 0, 'nicht sofort');
  const k = post.postState(state).karten.find((x) => x.art === 'helling');
  assert.equal(k?.nummer, 412);
  tag(state, ctx);                                        // der Tag, an dem der Pass kam, geht zu Ende
  const boote = hellingBoote(state);
  assert.equal(boote.length, 1, 'am Morgen danach erwartet');
  const b = boote[0];
  assert.equal(b.bootsname, 'Königin der Förde');
  assert.equal(b.modelId, 'L1-1');
  assert.equal(b.heimathafen, 'Helling');
  assert.equal(b.nights, 1);
  assert.ok(b.funk, 'meldet sich per Funk');
  let ev = tag(state, ctx);
  assert.ok(ev.some((e) => e.type === 'moored' && e.boatId === b.id), 'macht fest');
  ev = tag(state, ctx);
  const p = hp.hellingState(state).paesse[0];
  assert.equal(p.stand, 'abgereist');
  assert.match(p.gruss, /^HG-/);
  // Kann wie jeder zufriedene Gast als Stammgast wiederkommen
  const s = stamm.stammState(state);
  if (p.anker >= stamm.STAMM.abBewertung) assert.ok(s.liste.some((g) => g.bootsname === 'Königin der Förde' && g.heimathafen === 'Helling'));
});

test('Tippfehler, zweimal derselbe Pass, Unsinn: ein Satz, nichts gemerkt', () => {
  const { ctx, state } = neu(5, 3);
  const falsch = YACHT.slice(0, 10) + (YACHT[10] === 'A' ? 'B' : 'A') + YACHT.slice(11);
  assert.equal(hp.einreichen(state, ctx, falsch).ok, false);
  assert.equal(hp.einreichen(state, ctx, '<img src=x onerror=alert(1)>').ok, false);
  assert.equal(hp.hellingState(state).paesse.length, 0);
  assert.equal(hp.einreichen(state, ctx, `https://hafenmeister.jorven.de/?schiff=${YACHT}`).ok, true);
  const zwei = hp.einreichen(state, ctx, YACHT.toLowerCase());
  assert.equal(zwei.ok, false);
  assert.match(zwei.text, /nur einmal/);
  assert.equal(hp.hellingState(state).paesse.length, 1);
});

test('Zu großes Schiff wartet auf die Stufe und kommt dann; höchstens eines am Tag', () => {
  const { ctx, state } = neu(9, 3);
  const r = hp.einreichen(state, ctx, RETTER);
  assert.equal(r.ok, true);
  assert.match(r.text, /„Süderoog“ wartet, bis dein Hafen groß genug ist \(Stufe 4\)/);
  assert.equal(hp.einreichen(state, ctx, YACHT).ok, true);
  for (let i = 0; i < 3; i++) tag(state, ctx);
  assert.equal(hp.hellingState(state).paesse.find((x) => x.nummer === 301).stand, 'wartet', 'Retter noch nicht');
  state.stage = 4;
  const proTag = new Map();
  for (let i = 0; i < 6; i++) {
    tag(state, ctx);
    for (const b of state.upcoming) if (b.helling != null) proTag.set(state.day, (proTag.get(state.day) || 0) + 1);
  }
  assert.ok([...proTag.values()].every((n) => n <= 1), 'höchstens ein Schiff am Tag');
  assert.notEqual(hp.hellingState(state).paesse.find((x) => x.nummer === 301).stand, 'wartet');
});

test('Kreuzfahrtschiff: wartet auf die Kreuzfahrtpier, kommt mit dem nächsten regelmäßigen Besuch', () => {
  const { ctx, state } = neu(9, 5);
  const r = hp.einreichen(state, ctx, KREUZFAHRT);
  assert.equal(r.ok, true);
  assert.match(r.text, /Kreuzfahrtpier/);
  tag(state, ctx);
  assert.equal(hp.hellingState(state).paesse[0].stand, 'wartet');
  state.stage = 6;
  state.modules.services = { gebaut: { kreuzfahrtterminal: 1 }, besuche: { kreuzfahrtterminal: state.day + 2 }, summe: {} };
  tag(state, ctx);
  const p = hp.hellingState(state).paesse[0];
  assert.equal(p.stand, 'pier');
  assert.match(hp.passText(p, state, ctx), /nächsten Kreuzfahrtbesuch, morgen/);
  tag(state, ctx);
  assert.equal(p.stand, 'da', `Tag ${state.day}, Besuch ${p.pier}, ${JSON.stringify(state.modules.services)}`);
  tag(state, ctx);
  assert.equal(p.stand, 'abgereist');
  assert.match(p.gruss, /^HG-/);
  assert.equal(hellingBoote(state).length, 0, 'kein Gastboot');
});

test('Container fahren vorbei und grüßen, Winter wartet, Kreativ und Wochenhafen ohne Pass', () => {
  const { ctx, state } = neu(4, 3);
  // Container-Pass bauen: Typ 9 in den Bits; einfacher über das echte Format ist hier nicht nötig, darum direkt
  hp.hellingState(state).paesse.push({ nummer: 5, typ: 'container', name: 'Riese', sterne: 3, werft: 4, bautag: 1, anstrich: 'blue', eingang: state.day, ab: state.day + 1, stand: 'vorbei' });
  tag(state, ctx);
  tag(state, ctx);
  const c = hp.hellingState(state).paesse[0];
  assert.equal(c.stand, 'vorbei');
  assert.ok(c.tag != null);
  assert.match(c.gruss, /^HG-/);
  assert.equal(hellingBoote(state).length, 0);
  // Winter: nichts kommt
  const w = neu(4, 3);
  w.state.day = w.ctx.rules.seasonDays + 1;
  hp.einreichen(w.state, w.ctx, YACHT);
  tag(w.state, w.ctx);
  assert.equal(hellingBoote(w.state).length, 0);
  assert.match(hp.passText(hp.hellingState(w.state).paesse[0], w.state, w.ctx), /Saison/);
  // Kreativ, Wochenhafen
  const k = neu(4, 3);
  k.state.modules.kreativ = { an: true };
  assert.equal(hp.einreichen(k.state, k.ctx, YACHT).ok, false);
  k.state.modules.kreativ = { an: false };
  k.state.modules.wochenhafen = { jahr: 2026, woche: 50 };
  assert.equal(hp.aktiv(k.state), false);
});

test('Pass „Hin“ gehört zu Gretes Geschichte: Brief 6 kommt, kein Gast in einer Box', () => {
  const { ctx, state } = neu(6, 5);
  state.modules.hinUndHer = { brief: 5, brief5: state.day, tag: state.day - 1, stufe: 5, gaeste: 0 };
  const r = hp.einreichen(state, ctx, HIN);
  assert.equal(r.ok, true);
  assert.match(r.text, /„Hin“ kommt nach Hause/);
  const h = hh.hhState(state);
  assert.equal(h.hinPass, true);
  assert.equal(h.passDa, true);
  for (let i = 0; i < 4; i++) tag(state, ctx);
  assert.ok(h.brief >= 6, `Brief 6 ist da (${h.brief})`);
  assert.ok(h.hinDa != null, 'Hin hat festgemacht');
  assert.equal(hellingBoote(state).length, 0, 'kein Ruderboot „Hin“ als Gast');
  assert.match(hp.hellingState(state).paesse[0].gruss ?? '', /^HG-/);
});

test('Alter Spielstand ohne helling und kaputte Einträge laden', () => {
  const { state } = neu(3, 3);
  delete state.modules.helling;
  assert.deepEqual(hp.hellingState(state).paesse, []);
  state.modules.helling = { paesse: [null, { nummer: 'x' }, { nummer: 3, typ: 'yacht', name: 'A'.repeat(99), stand: 'da' }, { nummer: 4, typ: 'yacht', stand: 'quatsch' }], letzterTag: 'gestern' };
  const s = hp.hellingState(state);
  assert.equal(s.paesse.length, 1);
  assert.equal(s.paesse[0].name.length, 24);
  assert.equal(s.letzterTag, null);
});

test('Karten der Schiffe verdrängen keine Gästekarten an der Pinnwand', () => {
  const { state } = neu(3, 3);
  const p = post.postState(state);
  for (let i = 0; i < 9; i++) post.anPinnwand(p, { id: `helling-${i}`, art: 'helling', nummer: i, bootsname: `S${i}` });
  for (let i = 0; i < 15; i++) post.anPinnwand(p, { id: p.naechsteId++, art: 'ankuendigung', stammId: 100 + i, bootsname: `B${i}`, stand: 'offen', ankunft: 4, besuchTag: 9 });
  assert.equal(p.karten.filter((k) => k.art === 'ankuendigung').length, post.POST.pinnwand);
  assert.equal(p.karten.filter((k) => k.art === 'helling').length, 6);
});
