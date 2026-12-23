// Ereignisse des Spielobjekts (web/js/core/ereignisse.js): ein Fehler in einem Zuhörer darf die
// anderen nicht aufhalten. Fund aus CI (tablet-quer, 13.11.): nach dem Kassieren stieg das Geld,
// aber die Geldanzeige oben blieb bei "0 €", weil die Kette vor 'sim:change' abbrach.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEmitter } from '../web/js/core/ereignisse.js';

test('Wirft ein Zuhörer, bekommen die anderen das Ereignis trotzdem', () => {
  const gemeldet = [];
  const ev = createEmitter({ melde: (name, err) => gemeldet.push([name, err.message]) });
  const bekommen = [];
  ev.on('sim:collected', () => { throw new Error('kaputt'); });
  ev.on('sim:collected', (d) => bekommen.push(d.amount));
  ev.emit('sim:collected', { amount: 22 });
  assert.deepEqual(bekommen, [22]);
  assert.deepEqual(gemeldet, [['sim:collected', 'kaputt']], 'der Fehler wird gemeldet, nicht verschluckt');
});

test('Wie bridge.js: ein Fehler bei sim:collected hält sim:change (Geldanzeige) nicht auf', () => {
  const ev = createEmitter({ melde: () => {} });
  let anzeige = '0 €';
  const state = { money: 0 };
  ev.on('sim:collected', () => { throw new Error('Grafik'); });
  ev.on('sim:change', () => { anzeige = `${state.money} €`; });
  // dispatch() in bridge.js: erst jedes Ereignis, dann sim:change
  const dispatch = (events) => { for (const e of events) ev.emit(`sim:${e.type}`, e); ev.emit('sim:change', { events }); };
  state.money += 22;
  dispatch([{ type: 'collected', boatId: 1, amount: 22 }]);
  assert.equal(anzeige, '22 €');
});

test('Abmelden und Ereignisse ohne Zuhörer', () => {
  const ev = createEmitter();
  let n = 0;
  const ab = ev.on('x', () => n++);
  ev.emit('x');
  ab();
  ev.emit('x');
  ev.emit('niemand-hoert', 1);
  assert.equal(n, 1);
});

// W2-03 (Welle 1 code B4): Rang und erledigt für 'tap'
test('Rang: höherer Rang hört zuerst, gleicher Rang in Reihenfolge des Anmeldens', () => {
  const ev = createEmitter();
  const reihe = [];
  ev.on('tap', () => reihe.push('a0'));
  ev.on('tap', () => reihe.push('b10'), { rang: 10 });
  ev.on('tap', () => reihe.push('c0'));
  ev.on('tap', () => reihe.push('d10'), { rang: 10 });
  ev.on('tap', () => reihe.push('e-5'), { rang: -5 });
  ev.emit('tap', {});
  assert.deepEqual(reihe, ['b10', 'd10', 'a0', 'c0', 'e-5']);
});

test('erledigt: wer den Tipp nimmt, setzt es; spätere Zuhörer sehen es', () => {
  const ev = createEmitter();
  const getan = [];
  ev.on('tap', (e) => { if (!e.erledigt) getan.push('kasse'); });
  ev.on('tap', (e) => { e.erledigt = true; getan.push('glocke'); }, { rang: 10 });
  ev.on('tap', () => getan.push('tafel zu'));   // schließt bei jedem Tipp, fragt nicht
  ev.emit('tap', { erledigt: false });
  assert.deepEqual(getan, ['glocke', 'tafel zu']);
});

test('Dieselbe Funktion zweimal zählt einmal; im Zuhören Abgemeldete hören nicht mehr', () => {
  const ev = createEmitter();
  let n = 0;
  const f = () => n++;
  ev.on('x', f);
  ev.on('x', f);
  ev.emit('x');
  assert.equal(n, 1);
  let spaeter = 0;
  let ab2 = null;
  ev.on('y', () => ab2());
  ab2 = ev.on('y', () => spaeter++);
  ev.emit('y');
  assert.equal(spaeter, 0);
});
