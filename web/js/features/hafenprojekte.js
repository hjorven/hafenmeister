// Hafenprojekte im Spiel (W2-25, docs/hafenprojekte.md): Einträge im Baumenü (Reiter Hafen), Regeln einhängen,
// Bild im Hafen (render/hafenprojekte-bild.js). Regeln ohne Browser in features/hafenprojekte-regeln.js.
//
// Schnittstelle: game.hafenprojekte = { angebote(), kaufen(id), stand(), bonus(), feierText() }
// Ereignisse: 'build' { id: 'projekt:<id>' }, 'hafenprojekt:beauftragt' { id, nr, kosten },
//   'hafenprojekt:fertig' { id, nr, fertig } (morgens, aus dem Nacht-Ereignis projektFertig).

import { regelnBereit } from './regeln-bereit.js';
import { RANG } from '../ui/bauen/hilfen.js';
import { angebote, kaufen, projektState, haengeEin, bonus, offen, gebaut, TEXTE, IDS, ZAHLEN } from './hafenprojekte-regeln.js';

const anker = (x) => String(Math.round(x * 100) / 100).replace('.', ',');

export async function init(game) {
  const schnittstelle = game.hafenprojekte = {
    angebote: () => [], kaufen: () => ({ ok: false }), stand: () => null, bonus: () => 0, feierText: () => null,
  };
  const api = await regelnBereit(game);
  const st = () => api.state;
  haengeEin(api.addHook, st);
  if (st()) projektState(st());

  function kaufenBrowser(id) {
    const r = kaufen(st(), id, (k) => api.spend(k, 'bau'));
    if (r.ok) {
      game.emit('build', { id: `projekt:${id}`, level: r.angebot.nr });
      game.emit('hafenprojekt:beauftragt', { id, nr: r.angebot.nr, kosten: r.angebot.kosten });
      game.emit('sim:change', { reason: 'hafenprojekt' });
    }
    return { ...r, geldFehlt: r.grund === 'geld' };
  }

  Object.assign(schnittstelle, {
    angebote: () => (st() ? angebote(st()) : []),
    kaufen: kaufenBrowser,
    stand: () => (st() ? structuredClone(projektState(st())) : null),
    bonus: () => (st() ? bonus(st()) : 0),
    // Satz für die Regionsfeier (features/aufstieg.js)
    feierText: () => (IDS.length ? `Neu im Baumenü, Reiter Hafen: ${IDS.length} Hafenprojekte wie ${TEXTE[IDS[0]]?.name ?? ''} und ${TEXTE[IDS.at(-1)]?.name ?? ''}. Sie bauen sich Abschnitt für Abschnitt und machen den Hafen schöner.` : null),
  });

  // Einträge im Baumenü (Andockstelle game.bauen.anbieten, W2-01)
  function eintrag(a) {
    const t = TEXTE[a.id] ?? { name: a.id, satz: '', abschnitte: [] };
    const z = ZAHLEN.projekte[a.id];
    const lage = () => game.hafenprojekteBild?.ort?.(a.id) ?? null;
    return {
      key: `projekt:${a.id}`, art: 'hafen', id: a.id, name: a.nr === 1 ? t.name : `${t.name}, Abschnitt ${a.nr}`,
      kosten: a.kosten, gesperrt: a.gesperrt, ohneSchild: true, hebtNote: true,
      kurz: `Abschnitt ${a.nr} von ${a.von}: ${a.abschnitt}`,
      nutzen: [
        a.nr === 1 ? t.satz : `${t.name}: als Nächstes ${a.abschnitt}.`,
        `Abschnitt ${a.nr} von ${a.von}, fertig ${ZAHLEN.bautage > 1 ? `nach ${ZAHLEN.bautage} Nächten` : 'über Nacht'}. Ein Bautrupp baut einen Abschnitt zur Zeit.`,
        `Gäste bewerten den Hafen um ${anker(z?.anker ?? 0)} Anker besser${bonus(st()) > 0 ? `, mit allen Hafenprojekten zusammen dann um ${anker(bonus(st()) + (z?.anker ?? 0))}` : ''}.`,
      ],
      fertigTitel: `${t.name}: Abschnitt ${a.nr} beauftragt`,
      fertigText: `Der Bautrupp fängt an: ${a.abschnitt}. ${ZAHLEN.bautage > 1 ? `In ${ZAHLEN.bautage} Tagen` : 'Morgen früh'} ist es fertig.`,
      bedarf: () => null,
      ort: lage,
      kaufen: () => kaufenBrowser(a.id),
    };
  }
  game.bauen?.anbieten?.(() => (offen(st()) ? angebote(st()).map(eintrag) : []), { rang: RANG.neu });

  // Morgens: fertiger Abschnitt (Nacht-Ereignis der Regeln)
  game.on('sim:projektFertig', (e) => {
    game.emit('hafenprojekt:fertig', e);
    game.emit('sim:change', { reason: 'hafenprojekt' });
    const t = TEXTE[e.id];
    if (t && e.fertig) game.logbuch?.merken?.({ a: 'text', art: 'hafenprojekt', text: `${t.name} ist fertig.` });
  });

  // Zum Ausprobieren (docs/tests.md): ?hafenprojekte=alle baut im Testmodus alle Abschnitte, =2 je Projekt zwei
  const q = new URLSearchParams(globalThis.location?.search ?? '');
  const wunsch = q.get('hafenprojekte');
  if (wunsch) {
    const legeAn = () => {
      const s = st();
      if (!s?.testmodus || !s.regionDone) return;
      const m = projektState(s);
      const bis = wunsch === 'alle' ? Infinity : Math.max(0, Number(wunsch) || 0);
      for (const id of IDS) m.gebaut[id] = Math.min(bis, ZAHLEN.projekte[id].kosten.length);
      if (q.get('projektbau')) m.bau = { id: q.get('projektbau'), nr: (m.gebaut[q.get('projektbau')] ?? 0) + 1, bisTag: s.day + 1 };
      game.emit('build', { id: 'projekt:test' });
      game.emit('sim:change', { reason: 'hafenprojekt' });
    };
    legeAn();
    game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') setTimeout(legeAn, 0); });
  }

  // Bild: Modelle beim Hafenmeisterhaus (render/hafenprojekte-bild.js)
  if (!game.scene) return;
  const { bildInit } = await import('../render/hafenprojekte-bild.js');
  bildInit(game, { st, gebaut: (id) => gebaut(st(), id), imBau: () => st()?.modules?.hafenprojekte?.bau ?? null });
}

export default init;
