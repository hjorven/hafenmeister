// Tests fuer die Services-Regeln. Aufruf: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SERVICES, SERVICE_BY_ID, SERVICE_TEXTE, RUF_BONUS_MAX } from '../web/js/data/services.js';
import { ECONOMY } from '../web/js/data/economy.js';
import { erstelleRegeln, neuerZustand, mitZahlen } from '../web/js/services/rules.js';

const R = erstelleRegeln();
const boote = (n, klasse = 'M', antrieb = 'segel') => Array.from({ length: n }, () => ({ klasse, antrieb }));

test('Katalog ist vollstaendig und eindeutig', () => {
  const ids = new Set();
  for (const s of SERVICES) {
    assert.ok(!ids.has(s.id), `doppelte id ${s.id}`);
    ids.add(s.id);
    assert.ok(s.abStufe >= 1 && s.abStufe <= 9, s.id);   // Stufe 7: Läden (P70), 8: Fährlinie (P71), 9: Werft (P72)
    assert.ok(s.stufen.length >= 1, s.id);
    assert.ok(Number.isFinite(s.lage.x) && Number.isFinite(s.lage.y), s.id);
    for (const [i, st] of s.stufen.entries()) {
      // geschenkt (P71 Fährlinie): die erste Stufe kommt mit dem Ausbau und kostet nichts
      assert.ok(st.kosten > 0 || (s.geschenkt && i === 0 && st.kosten === 0), `${s.id} kosten`);
      for (const b of st.braucht ?? []) assert.ok(SERVICE_BY_ID[b.id], `${s.id} braucht ${b.id}`);
      for (const syn of st.wirkung?.synergie ?? []) assert.ok(SERVICE_BY_ID[syn.id], `${s.id} synergie ${syn.id}`);
    }
  }
});

test('Freischalten nach Hafenstufe, Ruf, Voraussetzung und Geld', () => {
  const z = neuerZustand();
  assert.equal(R.pruefe(z, 'travellift', { stufe: 3, ruf: 5, geld: 1e6 }).ok, false);
  const ohneKran = R.pruefe(z, 'travellift', { stufe: 4, ruf: 5, geld: 1e6 });
  assert.equal(ohneKran.ok, false);
  assert.match(ohneKran.fehlt.join(), /Mastenkran/);
  assert.equal(R.bauen(z, 'mastenkran', { stufe: 4, ruf: 3, geld: 1e6 }).ok, true);
  assert.equal(R.pruefe(z, 'travellift', { stufe: 4, ruf: 3, geld: 10 }).geldFehlt, true);
  const ok = R.bauen(z, 'travellift', { stufe: 4, ruf: 3, geld: 1e6 });
  assert.equal(ok.ok, true);
  assert.equal(ok.kosten, ECONOMY.services.travellift.stufen[0].kosten);
  assert.equal(z.gebaut.travellift, 1);
  assert.equal(R.pruefe(z, 'kreuzfahrtterminal', { stufe: 5, ruf: 5, geld: 1e9 }).ok, false);
});

test('Voll ausgebaut', () => {
  const z = neuerZustand();
  R.bauen(z, 'mastenkran', { stufe: 6, ruf: 5 });
  assert.equal(R.pruefe(z, 'mastenkran', { stufe: 6, ruf: 5 }).fertig, true);
});

test('Liste zeigt nur Services der erreichten Hafenstufe', () => {
  const ids = R.liste(neuerZustand(), { stufe: 1 }).map((x) => x.id);
  assert.deepEqual(ids, ['bootsverleih', 'baecker']);
  assert.ok(R.liste(neuerZustand(), { stufe: 6 }).length === SERVICES.filter((s) => s.abStufe <= 6).length);
  assert.ok(R.liste(neuerZustand(), { stufe: 7 }).length === SERVICES.filter((s) => s.abStufe <= 7).length);
  assert.ok(R.liste(neuerZustand(), { stufe: 8 }).length === SERVICES.filter((s) => s.abStufe <= 8).length);
  assert.ok(R.liste(neuerZustand(), { stufe: 9 }).length === SERVICES.length);
});

test('Einnahmen: Tagesgeschaeft mit Wetter, Kunden mit Filter, keine laufenden Kosten', () => {
  const z = neuerZustand();
  R.bauen(z, 'bootsverleih', { stufe: 1 });
  R.bauen(z, 'ausruester', { stufe: 3, ruf: 3 });
  const sonne = R.tagesabschluss(z, { tag: 1, wetter: 'sonne', boote: boote(2) }, () => 0.99);
  const verleih = sonne.einnahmen.find((e) => e.id === 'bootsverleih');
  assert.equal(verleih.betrag, ECONOMY.services.bootsverleih.stufen[0].wirkung.proTag);
  // 2 Boote x 0,25 = 0,5 Kunden, mit rng 0,99 abgerundet auf 0
  assert.equal(sonne.einnahmen.find((e) => e.id === 'ausruester'), undefined);
  const mitKunde = R.tagesabschluss(z, { tag: 2, wetter: 'sonne', boote: boote(2) }, () => 0.1);
  assert.equal(mitKunde.einnahmen.find((e) => e.id === 'ausruester').betrag, ECONOMY.services.ausruester.stufen[0].wirkung.kunden.preis);
  const sturm = R.tagesabschluss(z, { tag: 3, wetter: 'sturm', boote: [] }, () => 0.5);
  assert.equal(sturm.einnahmen.length, 0);
  assert.equal(sturm.summe, 0);
});

test('Synergie: Segelmacher verdient mehr mit Mastenkran', () => {
  const z = neuerZustand();
  R.bauen(z, 'segelclub', { stufe: 4, ruf: 3 });
  R.bauen(z, 'segelmacher', { stufe: 4, ruf: 3 });
  const ohne = R.tagesabschluss(z, { tag: 1, boote: boote(100) }, () => 0).einnahmen.find((e) => e.id === 'segelmacher').betrag;
  R.bauen(z, 'mastenkran', { stufe: 4, ruf: 3 });
  const mit = R.tagesabschluss(z, { tag: 2, boote: boote(100) }, () => 0).einnahmen.find((e) => e.id === 'segelmacher').betrag;
  assert.equal(ohne, 7 * 90);
  assert.equal(mit, Math.round(7 * 90 * 1.2));
});

test('Winter: nur Werft und Winterlager verdienen', () => {
  const z = neuerZustand();
  const k = { stufe: 4, ruf: 4 };
  R.bauen(z, 'bootsverleih', k);
  R.bauen(z, 'mastenkran', k);
  R.bauen(z, 'travellift', k);
  R.bauen(z, 'travellift', k);
  R.bauen(z, 'winterlager', k);
  const r = R.tagesabschluss(z, { tag: 31, winter: true, boote: [] }, () => 0);
  assert.deepEqual(r.einnahmen.map((e) => e.id).sort(), ['travellift', 'winterlager']);
});

test('Kreuzfahrtschiff kommt regelmaessig, wird angekuendigt und weicht dem Sturm aus', () => {
  const z = neuerZustand();
  const k = { stufe: 6, ruf: 5, tag: 10 };
  const bes = ECONOMY.services.kreuzfahrtterminal.stufen[0].wirkung.besuch;
  const erster = 10 + bes.ersterNach;
  R.bauen(z, 'fahrgastanleger', k);
  R.bauen(z, 'kreuzfahrtterminal', k);
  assert.equal(z.besuche.kreuzfahrtterminal, erster);
  const vorher = R.tagesabschluss(z, { tag: erster - 1, boote: [] }, () => 0);
  assert.ok(vorher.angekuendigt.some((a) => a.id === 'kreuzfahrtterminal' && a.tag === erster));
  const sturm = R.tagesabschluss(z, { tag: erster, wetter: 'sturm', boote: [] }, () => 0);
  assert.equal(sturm.besuche.filter((b) => b.art === 'kreuzfahrt').length, 0);
  const da = R.tagesabschluss(z, { tag: erster + 1, boote: [] }, () => 0);
  const b = da.besuche.find((x) => x.art === 'kreuzfahrt');
  assert.equal(b.einnahme, bes.einnahme);
  assert.equal(z.besuche.kreuzfahrtterminal, erster + 1 + bes.alleTage);
  assert.equal(z.anzahl.kreuzfahrt, 1);            // Zähler für das Stufenziel, Sturmtag zählt nicht
  assert.equal(R.naechsteBesuche(z, erster + 1).find((x) => x.id === 'kreuzfahrtterminal').inTagen, bes.alleTage);
});

// Welle 1 gross B5 (W2-11): Nach dem Winter und nach Sturm kamen alle großen Besuche am selben Tag.
test('Große Besuche stauen sich nicht nach Winter und Sturm, höchstens einer am Tag', () => {
  const z = neuerZustand();
  const k = { stufe: 6, ruf: 5, tag: 1 };
  for (const id of ['seenotretter', 'seenotretter', 'museumshafen', 'museumshafen', 'museumshafen', 'fahrgastanleger', 'kreuzfahrtterminal', 'marineanleger']) R.bauen(z, id, k);
  const gross = new Set(['kreuzfahrt', 'flottenbesuch', 'windjammer', 'tag-der-seenotretter']);
  const jeTag = new Map();
  let ohneWinter = 0;
  for (let tag = 2; tag <= 90; tag++) {
    const winter = tag >= 30 && tag <= 39;
    const wetter = tag === 50 || tag === 51 ? 'sturm' : 'sonne';
    const r = R.tagesabschluss(z, { tag, winter, wetter, boote: [] }, () => 0.5);
    const n = r.besuche.filter((b) => gross.has(b.art)).length;
    jeTag.set(tag, n);
    if (!winter) ohneWinter += n;
    if (winter) assert.equal(r.besuche.length, 0, `Tag ${tag}: Besuch im Winter`);
  }
  for (const [tag, n] of jeTag) assert.ok(n <= 1, `Tag ${tag}: ${n} große Besuche zugleich`);
  // Nach dem Winter (Tag 40) und dem Sturm (Tag 52) kommen sie nacheinander, keiner fällt aus
  assert.equal(jeTag.get(40), 1);
  assert.equal(jeTag.get(41), 1);
  assert.ok(ohneWinter >= 30, `nur ${ohneWinter} große Besuche in 79 Tagen`);
  // Kein Termin liegt im Winter oder in der Vergangenheit
  for (const t of Object.values(z.besuche)) assert.ok(t > 90);
});

test('Effekte: Ruf gedeckelt, Gaeste multipliziert, Freischaltungen', () => {
  const z = neuerZustand();
  for (const s of SERVICES) z.gebaut[s.id] = s.stufen.length;
  const e = R.effekte(z);
  assert.equal(e.ruf, RUF_BONUS_MAX);
  assert.ok(e.sturmschutz <= 0.8);
  assert.ok(e.gaeste.M > 1);
  for (const f of ['kreuzfahrtschiff', 'marine', 'traditionssegler', 'regatta']) assert.ok(e.freischalten.includes(f), f);
  assert.ok(e.hafengeld.segel > 1);
});

test('Eine Quelle: alle Service-Zahlen kommen aus economy.js, Namen aus data/services.js', () => {
  for (const s of SERVICES) {
    const z = ECONOMY.services[s.id];
    assert.ok(z, `${s.id} fehlt in ECONOMY.services`);
    assert.equal(s.abStufe, z.abStufe);
    assert.equal(s.stufen.length, z.stufen.length, `${s.id}: Zahl der Stufen`);
    s.stufen.forEach((st, i) => {
      assert.equal(st.kosten, z.stufen[i].kosten);
      assert.ok(st.name && !/ \d$/.test(st.name), `${s.id} Stufe ${i + 1} braucht einen Namen in data/services.js`);
      const schutz = st.wirkung.sturmschutz;
      if (schutz != null) assert.ok(typeof schutz === 'number' && schutz >= 0 && schutz <= 1, `${s.id}: sturmschutz ist eine Zahl`);
      if (st.wirkung.besuch) assert.ok(st.wirkung.besuch.text, `${s.id}: Besuch braucht einen Text`);
    });
  }
  for (const id of Object.keys(ECONOMY.services)) assert.ok(SERVICE_BY_ID[id], `${id} hat keine Texte in data/services.js`);
  // Kein zweiter Zahlensatz in data/services.js
  for (const s of SERVICE_TEXTE) {
    assert.equal(s.abStufe, undefined, s.id);
    for (const st of s.stufen) for (const k of ['kosten', 'wirkung', 'ruf', 'braucht', 'abStufe']) assert.equal(st[k], undefined, `${s.id}.${k}`);
  }
});

test('Andere Zahlen überlagern (Versuche): Stufe ersetzt ihre Felder, wirkung als Ganzes', () => {
  const R2 = erstelleRegeln(mitZahlen(SERVICES, { bootsverleih: { stufen: [{ kosten: 99, wirkung: { proTag: 50 } }] } }));
  const s = R2.byId.bootsverleih.stufen[0];
  assert.equal(s.kosten, 99);
  assert.equal(s.wirkung.proTag, 50);
  assert.equal(s.wirkung.wetter, undefined);
  assert.equal(s.name, SERVICE_BY_ID.bootsverleih.stufen[0].name);
  assert.equal(SERVICE_BY_ID.bootsverleih.stufen[0].kosten, ECONOMY.services.bootsverleih.stufen[0].kosten);
});

test('Zustand bleibt JSON', () => {
  const z = neuerZustand();
  R.bauen(z, 'bootsverleih', { stufe: 1, tag: 1 });
  R.tagesabschluss(z, { tag: 1, boote: [] });
  assert.deepEqual(JSON.parse(JSON.stringify(z)), z);
});

test('Angebote an Land: Bäcker ab Stufe 1, Café ab 2, Eisdiele erst ab 4', () => {
  const ids = (stufe) => R.liste(neuerZustand(), { stufe }).map((x) => x.id);
  assert.ok(ids(1).includes('baecker'));
  assert.ok(!ids(1).includes('hafencafe'));
  assert.ok(ids(2).includes('hafencafe') && ids(2).includes('grillplatz'));
  assert.ok(!ids(3).includes('eisdiele') && ids(3).includes('fahrradverleih'));
  assert.ok(ids(4).includes('eisdiele'));
  // Eisdiele verdient bei Regen weniger als bei Sonne
  const z = neuerZustand();
  R.bauen(z, 'eisdiele', { stufe: 4, ruf: 5, tag: 1 });
  const boote = Array.from({ length: 20 }, () => ({ klasse: 'M', antrieb: 'segel' }));
  const sonne = R.tagesabschluss(z, { tag: 2, wetter: 'sonne', boote }, () => 0).summe;
  const regen = R.tagesabschluss(z, { tag: 3, wetter: 'regen', boote }, () => 0).summe;
  assert.ok(sonne > regen, `${sonne} > ${regen}`);
});

test('Windjammertreffen: dritte Stufe des Museumshafens erst in Stufe 6, Besuch regelmäßig für zwei Tage', () => {
  const z = neuerZustand();
  const k5 = { stufe: 5, ruf: 5, tag: 1, geld: 1e9 };
  R.bauen(z, 'museumshafen', k5);
  R.bauen(z, 'museumshafen', k5);
  assert.equal(z.gebaut.museumshafen, 2);
  assert.equal(R.pruefe(z, 'museumshafen', k5).ok, false);              // Treffen erst ab Hafenstufe 6
  const k6 = { stufe: 6, ruf: 5, tag: 10, geld: 1e9 };
  assert.equal(R.bauen(z, 'museumshafen', k6).ok, true);
  const wj = ECONOMY.services.museumshafen.stufen[2].wirkung.besuch;
  assert.equal(z.besuche.museumshafen, 10 + wj.ersterNach);
  const r = R.tagesabschluss(z, { tag: 10 + wj.ersterNach, boote: [] }, () => 0);
  const b = r.besuche.find((x) => x.art === 'windjammer');
  assert.equal(b.dauer, 2);
  assert.equal(z.besuche.museumshafen, 10 + wj.ersterNach + wj.alleTage);
  assert.ok(R.effekte(z).freischalten.includes('traditionssegler'));
});

test('Barkasse: ab Stufe 6, braucht den Fahrgastanleger, verdient nicht bei Sturm', () => {
  const z = neuerZustand();
  const k = { stufe: 6, ruf: 5, tag: 1, geld: 1e9 };
  assert.equal(R.liste(z, { stufe: 5 }).some((x) => x.id === 'barkasse'), false);
  const ohne = R.pruefe(z, 'barkasse', k);
  assert.equal(ohne.ok, false);
  assert.match(ohne.fehlt.join(), /Fahrgastanleger/);
  R.bauen(z, 'fahrgastanleger', k);
  assert.equal(R.bauen(z, 'barkasse', k).ok, true);
  const sonne = R.tagesabschluss(z, { tag: 2, boote: [] }, () => 0).einnahmen.find((e) => e.id === 'barkasse');
  assert.equal(sonne.betrag, 220);
  const sturm = R.tagesabschluss(z, { tag: 3, wetter: 'sturm', boote: [] }, () => 0).einnahmen.find((e) => e.id === 'barkasse');
  assert.equal(sturm, undefined);
});

test('Liste der Großschiffbesuche fürs Abschlussziel passt zum Katalog', async () => {
  const { GROSSSCHIFF_BESUCHE } = await import('../web/js/data/services.js');
  const arten = new Set(SERVICES.flatMap((s) => s.stufen.map((st) => st.wirkung?.besuch?.art).filter(Boolean)));
  for (const a of GROSSSCHIFF_BESUCHE) assert.ok(arten.has(a), `Besuchsart ${a} gibt es nicht`);
  assert.ok(!GROSSSCHIFF_BESUCHE.includes('windjammer'));
  // Der Marinestützpunkt bringt mehr zählende Besuche als der Anleger (Roadmap Svc F6)
  const [anleger, stuetzpunkt] = SERVICE_BY_ID.marineanleger.stufen.map((st) => st.wirkung.besuch);
  assert.ok(GROSSSCHIFF_BESUCHE.includes(stuetzpunkt.art));
  assert.ok(stuetzpunkt.alleTage < anleger.alleTage);
});

// P71 Fährhafen: Die Fährlinie kommt mit dem Ausbau zu Stufe 8 geschenkt, fährt mehrmals am Tag und fällt bei Sturm aus
test('Fährlinie: geschenkt ab Stufe 8, Abfahrten je Tag, Sturm fällt aus', () => {
  const z = neuerZustand();
  assert.deepEqual(R.geschenke(z, { stufe: 7 }), []);
  assert.equal(R.stufeVon(z, 'faehre'), 0);
  assert.deepEqual(R.geschenke(z, { stufe: 8 }), ['faehre']);
  assert.equal(R.stufeVon(z, 'faehre'), 1);
  assert.deepEqual(R.geschenke(z, { stufe: 8 }), [], 'nur einmal');
  const b1 = ECONOMY.services.faehre.stufen[0].wirkung.besuch;
  const tag = (n, wetter) => R.tagesabschluss(z, { tag: n, wetter, boote: [] }, () => 0.5);
  const t1 = tag(1, 'sonne');
  const f1 = t1.besuche.find((b) => b.art === 'faehre');
  assert.ok(f1, 'Fähre fährt am ersten Tag');
  assert.equal(f1.fahrten, b1.fahrten);
  assert.equal(f1.einnahme, b1.einnahme * b1.fahrten);
  const t2 = tag(2, 'sturm');
  assert.ok(!t2.besuche.some((b) => b.art === 'faehre'), 'bei Sturm keine Fahrt');
  assert.deepEqual(t2.ausfall?.map((a) => a.art), ['faehre']);
  assert.ok(tag(3, 'sonne').besuche.some((b) => b.art === 'faehre'), 'am Tag nach dem Sturm fährt sie wieder');
  assert.equal(z.anzahl.faehre, 2 * b1.fahrten, 'Zähler zählt Abfahrten');
});
