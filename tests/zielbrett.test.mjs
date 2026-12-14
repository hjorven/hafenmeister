// Zielbrett (P92, docs/zielbrett.md): welcher Auftrag auf Platz 3 steht. Ohne Browser, mit nachgebauten Modulen.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auftraege } from '../web/js/ui/zielbrett.js';

function spiel({ vorbereitung = null, besucher = null, foto = [], tag = 4 } = {}) {
  const getan = [];
  const game = {
    sim: { state: { day: tag, boats: { 7: { id: 7, funk: { platz: null } } } } },
    vorbereitung: { angebot: () => vorbereitung, handle: (art) => getan.push(['vorbereitung', art]) },
    besucher: { heute: () => besucher, zeige: (id) => getan.push(['besucher', id]) },
    fotoauftraege: { offen: () => foto, zumFoto: (m) => getan.push(['foto', m]) },
  };
  return { game, getan };
}

test('ohne Spielstand und ohne Aufträge: Platz bleibt leer', () => {
  assert.deepEqual(auftraege({}), []);
  assert.deepEqual(auftraege(spiel().game), []);
});

test('Reihenfolge: Ereignis vorbereiten, dann Besucher, dann Sonderfoto, dann Fotoauftrag', () => {
  const { game, getan } = spiel({
    vorbereitung: { art: 'sturm', titel: 'Morgen Sturm', text: '2 Gäste liegen offen.', knopf: 'Sturmklar machen', erledigt: false },
    besucher: { tag: 4, art: 'koenigsyacht', boatId: 7, name: 'Nordstern', phase: 'angemeldet' },
    foto: [{ motiv: 'regatta', sonder: true, bis: 4, honorar: 90 }, { motiv: 'abendrot', sonder: false, bis: 6, honorar: 40 }],
  });
  const a = auftraege(game);
  assert.deepEqual(a.map((x) => x.quelle + ':' + x.art), ['vorbereitung:sturm', 'besucher:koenigsyacht', 'foto:regatta', 'foto:abendrot']);
  assert.equal(a[0].kurz, 'Morgen Sturm');
  assert.match(a[1].titel, /Königsyacht „Nordstern“ kommt heute/);
  assert.match(a[2].text, /Nur heute/);
  assert.match(a[3].text, /Bis Tag 6/);
  for (const x of a) x.knopf.tun();
  assert.deepEqual(getan, [['vorbereitung', 'sturm'], ['besucher', 7], ['foto', 'regatta'], ['foto', 'abendrot']]);
});

test('erledigte oder reine Hinweise der Vorbereitung treten hinter offene Aufträge zurück', () => {
  const { game } = spiel({
    vorbereitung: { art: 'regatta', titel: '3 Plätze freigehalten', text: 'Ab dem Start nur für Segelboote.', knopf: null, erledigt: true },
    foto: [{ motiv: 'abendrot', sonder: false, bis: 6, honorar: 40 }],
  });
  const a = auftraege(game);
  assert.deepEqual(a.map((x) => x.quelle), ['foto', 'vorbereitung']);
  assert.equal(a[1].knopf, null);
  const info = spiel({ vorbereitung: { art: 'hansewoche', titel: 'In 4 Tagen: Hanse-Woche', text: 'x', nurInfo: true, knopf: 'Plätze freihalten' } });
  assert.equal(auftraege(info.game)[0].knopf, null, 'Hinweis ohne Knopf, der nichts tut');
});

test('Besucher nur am Tag der Anmeldung und solange er nicht fest liegt', () => {
  for (const [h, erwartet] of [
    [{ tag: 3, art: 'koenigsyacht', boatId: 7, phase: 'angemeldet' }, 0],
    [{ tag: 4, art: 'koenigsyacht', boatId: 7, phase: 'fest' }, 0],
    [{ tag: 4, art: 'koenigsyacht', boatId: 7, phase: 'wartet' }, 1],
    [{ tag: 4, art: 'unbekannt', boatId: 7, phase: 'wartet' }, 0],
  ]) assert.equal(auftraege(spiel({ besucher: h }).game).length, erwartet, JSON.stringify(h));
  const { game } = spiel({ besucher: { tag: 4, art: 'weltumsegler', boatId: 7, phase: 'wartet' } });
  game.sim.state.boats[7].funk.platz = 'K01';
  const a = auftraege(game)[0];
  assert.match(a.text, /K01 ist freigehalten/);
  assert.equal(a.knopf.text, 'Funk ansehen');
});

test('ein kaputtes Modul legt das Brett nicht lahm', () => {
  const { game } = spiel({ foto: [{ motiv: 'abendrot', sonder: false, bis: 6, honorar: 40 }] });
  game.vorbereitung.angebot = () => { throw new Error('kaputt'); };
  const warn = console.warn;
  console.warn = () => {};
  try { assert.equal(auftraege(game).length, 1); } finally { console.warn = warn; }
});
