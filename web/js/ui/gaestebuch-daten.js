// Gästebuch: Daten und Texte ohne Browser (Oberfläche in ui/gaestebuch.js, Beschreibung docs/gaestebuch.md).
//
// Jede Bewertung, die in den Ruf eingeht, landet hier als Eintrag: Abreise ('departed', auch beim
// Umbau) und abgewiesene Boote, die eine Note geben ('turnedAway' mit rated). Dazu der Ruf am Ende
// jedes Tages ('dayEnd') für den Verlauf.
//
// Spielstand: state.modules.gaestebuch = {
//   eintraege: [{ id, tag, note, art, platz, boot: { name, bootsname, heimathafen, size, typeId, besuche },
//                 gruende: [{ key, n }], plus: [{ key, wert }], gezeigt }],   neueste zuerst, höchstens MAX_EINTRAEGE
//   verlauf: [{ tag, ruf }],                                                    älteste zuerst, höchstens MAX_VERLAUF
// }
//
// Die Logik läuft ohne Browser (tests/gaestebuch.test.mjs).

import * as sim from '../sim.js';
import { RULES } from '../data/rules.js';
import { ECONOMY } from '../data/economy.js';
import { ANGEBOT_TEXTE, VERSORGUNG_TEXTE } from '../data/wuensche-texte.js';
import { tr } from '../i18n.js';

export const GAESTEBUCH = {
  maxEintraege: 20,     // so viele Bewertungen zeigt das Gästebuch (der Ruf zählt die letzten Tage, economy.js ruf.tage)
  maxVerlauf: 30,       // Tage im Ruf-Verlauf
  zufriedenAb: 4,       // ab dieser Note zufrieden (wie Stammgäste, features/stammgaeste.js)
  topGruende: 3,
};

/** Gründe für Abzüge, mit Text fürs Gästebuch und Symbolname (ui/gaestebuch.js). */
export const GRUND = {
  wc:         { text: tr('kein WC'),                    lang: tr('Kein WC in der Nähe'),                        sym: 'wc' },
  dusche:     { text: tr('keine Dusche'),               lang: tr('Keine Dusche frei'),                          sym: 'dusche' },
  essen:      { text: tr('nichts zu essen'),            lang: tr('Nichts zu essen im Hafen'),                   sym: 'essen' },
  strom:      { text: tr('kein Strom am Platz'),        lang: tr('Kein Strom am Liegeplatz'),                   sym: 'strom' },
  diesel:     { text: tr('kein Diesel'),                lang: tr('Kein Diesel zu bekommen'),                    sym: 'diesel' },
  sturm:      { text: tr('ungeschützt bei Sturm'),      lang: tr('Platz ohne Schutz bei Sturm'),               sym: 'sturm' },
  stimmung:   { text: tr('schlechte Stimmung'),         lang: tr('Schlechte Stimmung im Hafen'),               sym: 'sturm' },
  umbau:      { text: tr('musste wegen Umbau weg'),     lang: tr('Musste wegen Umbau früher ablegen'),         sym: 'umbau' },
  umgelegt:   { text: tr('zu oft umgelegt'),            lang: tr('Mehrmals in eine andere Box umgelegt'),      sym: 'umbau' },
  // Wind (P34): bei Starkwind an einem offenen Platz, großes Boot mit Wind von achtern angelegt
  unruhig:    { text: tr('unruhig im Wind gelegen'),    lang: tr('Starkwind stand voll auf dem offenen Platz'), sym: 'sturm' },
  rueckenwind: { text: tr('Anleger mit Rückenwind'),    lang: tr('Bei Starkwind mit Wind von achtern angelegt'), sym: 'sturm' },
  // Baggern (P29): bei Niedrigwasser mit dem Kiel im Schlick gelegen
  schlick:    { text: tr('bei Niedrigwasser im Schlick'), lang: tr('Bei Niedrigwasser saß der Kiel im Schlick'), sym: 'sturm' },
  // Preisstufe (P35): gehobene Preise, aber nicht alles da
  teuer:      { text: tr('zu teuer für das Gebotene'),  lang: tr('Hohe Preise, aber nicht alles da'),          sym: 'teuer' },
  warten:     { text: tr('zu lange gewartet'),          lang: tr('Zu lange an der Boje gewartet'),             sym: 'warten' },
  abends:     { text: tr('abends kein Platz'),          lang: tr('Abends noch immer ohne Liegeplatz'),         sym: 'warten' },
  weggeschickt: { text: 'weggeschickt',            lang: tr('Vom Hafenmeister weggeschickt'),             sym: 'warten' },
  abgewiesen: { text: tr('keinen Platz bekommen'),      lang: tr('Keinen Liegeplatz bekommen'),                sym: 'warten' },
  // Weiter Weg (P19 B9): der Wunsch war erfüllt, zählte aber nur halb
  'weit:wc':     { text: tr('weiter Weg zum WC'),        lang: tr('Weiter Weg zum WC'),                          sym: 'wc' },
  'weit:dusche': { text: tr('weiter Weg zur Dusche'),    lang: tr('Weiter Weg zur Dusche'),                      sym: 'dusche' },
};

// Wünsche an Angebote an Land (P19 C3) und neue Wünsche (P31): Texte aus data/wuensche-texte.js, Symbol wie der Wunsch
for (const [k, t] of Object.entries({ ...VERSORGUNG_TEXTE, ...ANGEBOT_TEXTE })) GRUND[k] ??= { text: t.fehlt, lang: t.lang, sym: k };

/** Was die Note hebt. */
export const PLUS = {
  wuensche: tr('alle Wünsche erfüllt'),
  ohne:     tr('keine besonderen Wünsche'),
  komfort:  tr('bequemer Liegeplatz'),
  sonder:   tr('besonderer Gast'),
  passgenau: tr('Box passt genau'),
  vonHand:  tr('vom Hafenmeister eingewiesen'),
  bonus:    tr('Fest im Hafen'),
  windgeschuetzt: tr('ruhig gelegen trotz Starkwind'),
  stammPlatz: tr('wieder am Lieblingsplatz'),
  preis:    tr('faire Preise'),
  jugend:   tr('Jugendtraining zugesehen'),
  havarie:  tr('in Not aufgenommen'),
  natur:    tr('Abend am Schilf'),
  spaet:    tr('nachts noch aufgenommen'),
  schoen:   tr('schöner Hafen'),
};

const WUNSCH_KEYS = [...Object.keys(VERSORGUNG_TEXTE), ...Object.keys(ANGEBOT_TEXTE)];

export function buchState(state) {
  state.modules ||= {};
  const b = (state.modules.gaestebuch ||= {});
  if (!Array.isArray(b.eintraege)) b.eintraege = [];
  if (!Array.isArray(b.verlauf)) b.verlauf = [];
  return b;
}

const r1 = (x) => Math.round(x * 10) / 10;
const r2 = (x) => Math.round(x * 100) / 100;

/** Gründe und Pluspunkte aus einer Abreise ('departed' mit parts). */
export function gruendeAusAbreise(e) {
  const p = e.parts;
  const gruende = [];
  const plus = [];
  if (p) {
    // Wünsche: je Wunsch die Nächte, in denen er fehlte (meiste zuerst)
    const missed = Object.entries(p.missed || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    for (const [key, n] of missed) gruende.push({ key, n });
    // weiter Weg zum WC oder zur Dusche (P19 B9), nach den fehlenden Wünschen
    for (const [key, n] of Object.entries(p.far || {})) if (n > 0 && GRUND[`weit:${key}`]) gruende.push({ key: `weit:${key}`, n });
    if (p.penalty > 0.001) gruende.push({ key: 'sturm', n: r2(p.penalty) });
    if (p.bonus < -0.001) gruende.push({ key: 'stimmung', n: r2(-p.bonus) });
    if (p.moved > 0.001) gruende.push({ key: 'umgelegt', n: r2(p.moved) });   // P33
    // Wind (P34): Anteile aus rules.wind, die Summe steht in p.wind
    const wr = RULES.wind;
    if (p.windLage === 'offen' && wr?.exposed) gruende.push({ key: 'unruhig', n: r2(wr.exposed) });
    if (p.windRuecken && wr?.tailwind) gruende.push({ key: 'rueckenwind', n: r2(wr.tailwind) });
    // Baggern (P29): der Abzug steckt über den Hook 'rating' in p.comfort
    const schlick = p.aufGrund ? ECONOMY.baggern?.niedrigwasser?.anker ?? 0 : 0;
    if (schlick) gruende.push({ key: 'schlick', n: r2(schlick) });
    if (p.wishesTotal > 0 && !missed.length && !Object.values(p.far || {}).some((n) => n > 0)) plus.push({ key: 'wuensche', wert: 0 });
    if (!p.wishes?.length) plus.push({ key: 'ohne', wert: 0 });
    // Naturecke (P52): der Bonus steckt über den Hook 'rating' in p.comfort, eigener Pluspunkt
    const natur = p.natur ? ECONOMY.naturecke?.schuetzen?.anker ?? 0 : 0;
    if (p.comfort + schlick - natur > 0.001) plus.push({ key: 'komfort', wert: r2(p.comfort + schlick - natur) });
    if (natur > 0.001) plus.push({ key: 'natur', wert: r2(natur) });
    if (p.special > 0.001) plus.push({ key: 'sonder', wert: r2(p.special) });
    if (p.snug > 0.001) plus.push({ key: 'passgenau', wert: r2(p.snug) });
    if (p.byHand > 0.001) plus.push({ key: 'vonHand', wert: r2(p.byHand) });
    if (p.bonus > 0.001) plus.push({ key: 'bonus', wert: r2(p.bonus) });
    if (p.windLage === 'geschuetzt' && RULES.wind?.sheltered) plus.push({ key: 'windgeschuetzt', wert: r2(RULES.wind.sheltered) });
    if (p.stammPlatz > 0.001) plus.push({ key: 'stammPlatz', wert: r2(p.stammPlatz) });   // P25
    // Preisstufe (P35): günstig lobt, gehoben zieht ab (mehr, wenn Wünsche fehlten)
    if (p.preis > 0.001) plus.push({ key: 'preis', wert: r2(p.preis) });
    else if (p.preis < -0.001) gruende.push({ key: 'teuer', n: r2(-p.preis) });
    if (p.jugend > 0.001) plus.push({ key: 'jugend', wert: r2(p.jugend) });   // P39
    if (p.havarie > 0.001) plus.push({ key: 'havarie', wert: r2(p.havarie) });   // P37: eingeschleppter Havarist
    if (p.spaet > 0.001) plus.push({ key: 'spaet', wert: r2(p.spaet) });         // P53: Spätankömmling
    if (p.schoen > 0.001) plus.push({ key: 'schoen', wert: r2(p.schoen) });   // P60: Bänke, Bäume, Laternen, Anstrich
  }
  if (e.reason === 'rebuild') gruende.push({ key: 'umbau', n: 1 });
  return { gruende, plus };
}

const ABGEWIESEN = { patience: 'warten', evening: 'abends', dismissed: 'weggeschickt' };

/** Ein Ereignis der Spielregeln eintragen. Gibt den neuen Eintrag zurück (oder null). */
export function eintragen(state, e) {
  if (!e) return null;
  const buch = buchState(state);
  if (e.type === 'dayEnd') {
    const tag = e.day ?? state.day;
    const ruf = r1(sim.reputation(state));
    const letzter = buch.verlauf[buch.verlauf.length - 1];
    if (letzter && letzter.tag === tag) letzter.ruf = ruf;
    else buch.verlauf.push({ tag, ruf });
    while (buch.verlauf.length > GAESTEBUCH.maxVerlauf) buch.verlauf.shift();
    return null;
  }
  let eintrag = null;
  if (e.type === 'departed' && typeof e.rating === 'number') {
    const { gruende, plus } = gruendeAusAbreise(e);
    eintrag = { art: e.reason === 'rebuild' ? 'umbau' : 'abreise', platz: e.berthId ?? null, gruende, plus };
  } else if ((e.type === 'turnedAway' || e.type === 'dismissed') && e.rated && typeof e.rating === 'number') {
    eintrag = { art: 'abgewiesen', platz: null, gruende: [{ key: ABGEWIESEN[e.type === 'dismissed' ? 'dismissed' : e.reason] ?? 'abgewiesen', n: 1 }], plus: [] };
  }
  if (!eintrag) return null;
  const g = e.guest || {};
  eintrag = {
    id: e.boatId,
    tag: e.day ?? state.day,
    note: e.rating,
    ...eintrag,
    boot: {
      name: g.name ?? '', bootsname: g.bootsname ?? null, heimathafen: g.heimathafen ?? null,
      size: g.size ?? null, typeId: g.typeId ?? e.typeId ?? null, besuche: g.besuche ?? 1,
    },
    gezeigt: false,
  };
  // Ältere Spielregeln ohne e.day: nächtliche Abreisen zählen zum Tag, der gerade zu Ende ging
  if (e.day == null && e.type === 'departed' && e.reason !== 'rebuild') eintrag.tag = Math.max(1, state.day - 1);
  buch.eintraege.unshift(eintrag);
  if (buch.eintraege.length > GAESTEBUCH.maxEintraege) buch.eintraege.length = GAESTEBUCH.maxEintraege;
  return eintrag;
}

/** Alle Ereignisse einer Liste eintragen (Tests, Vorspulen). */
export function verarbeite(state, events) {
  const neu = [];
  for (const e of events || []) {
    const x = eintragen(state, e);
    if (x) neu.push(x);
  }
  return neu;
}

export const zufrieden = (eintrag) => eintrag.note >= GAESTEBUCH.zufriedenAb;

/** Der wichtigste Grund einer Note (für das Symbol über dem Boot), nur bei unzufriedenen Gästen. */
export function hauptgrund(eintrag) {
  if (!eintrag || zufrieden(eintrag) || !eintrag.gruende?.length) return null;
  if (eintrag.art === 'umbau') return 'umbau';
  if (eintrag.art === 'abgewiesen') return eintrag.gruende[0].key;
  // Fehlende Wünsche zuerst (die kann der Spieler bauen), dann der Rest
  const w = eintrag.gruende.find((g) => WUNSCH_KEYS.includes(g.key) || g.key.startsWith('weit:'));
  return (w ?? eintrag.gruende[0]).key;
}

/** Die häufigsten Gründe für Noten unter zufriedenAb in den Einträgen: [{ key, gaeste }]. */
export function topGruende(state, n = GAESTEBUCH.topGruende) {
  const zaehl = {};
  for (const e of buchState(state).eintraege) {
    if (zufrieden(e)) continue;
    for (const key of new Set(e.gruende.map((g) => g.key))) zaehl[key] = (zaehl[key] || 0) + 1;
  }
  return Object.entries(zaehl)
    .map(([key, gaeste]) => ({ key, gaeste }))
    .sort((a, b) => b.gaeste - a.gaeste || a.key.localeCompare(b.key))
    .slice(0, n);
}

/** Schnitt der Noten im Gästebuch und Anzahl zufriedener Gäste. */
export function zusammenfassung(state) {
  const liste = buchState(state).eintraege;
  const schnitt = liste.length ? r1(liste.reduce((a, e) => a + e.note, 0) / liste.length) : null;
  return { anzahl: liste.length, zufrieden: liste.filter(zufrieden).length, schnitt };
}

/** Satz unter dem Gästebuch: woraus der Ruf besteht (economy.js ruf.tage, ruf.mindestens). */
export function rufErklaerung(state) {
  const { days, minCount } = RULES.reputation;
  const n = sim.reputationRatings(state).length;
  const tage = days === 1 ? tr('von heute') : tr('der letzten {days} Tage', { days });
  return tr('Dein Ruf ist der Schnitt aller Bewertungen {tage}, mindestens der letzten {minCount} (gerade {n}). ', { tage, minCount, n })
    + tr('Ab 4 Sternen kommen Gäste gern wieder; wer zweimal zufrieden war, ist Stammgast und zählt beim Ruf doppelt. ')
    + tr('Ein guter Ruf lockt mehr und größere Boote an.');
}

/** Ruf-Verlauf mit dem heutigen Stand am Ende: [{ tag, ruf, heute? }]. */
export function verlauf(state) {
  const v = [...buchState(state).verlauf];
  const heute = r1(sim.reputation(state));
  if (!v.length || v[v.length - 1].tag < state.day) v.push({ tag: state.day, ruf: heute, heute: true });
  return v.slice(-GAESTEBUCH.maxVerlauf);
}

// ------------------------------------------------------------------ Texte

// Fester Zufall aus der Boots-id und dem Tag: gleiche Seite, gleicher Text (kein Würfel der Spielregeln)
function wahl(liste, eintrag, salz = 0) {
  let h = 2166136261 ^ salz;
  for (const c of `${eintrag.id}:${eintrag.tag}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return liste[Math.abs(h) % liste.length];
}

const SATZ = {
  wc: [tr('Ein WC in der Nähe hätte uns gereicht.'), tr('Wo ist hier das Klo?'), tr('Leider kein WC gefunden.')],
  dusche: [tr('Eine warme Dusche hätte gutgetan.'), tr('Die Dusche war immer besetzt.'), tr('Nach drei Tagen auf See: keine Dusche.')],
  essen: [tr('Wir hatten Hunger, aber nichts zu essen.'), tr('Ein Fischbrötchen hätte gereicht.'), tr('Kein Imbiss, kein Café, schade.')],
  strom: [tr('Kein Strom am Platz, das Bier wurde warm.'), tr('Ohne Landstrom ging der Akku leer.'), tr('Strom am Steg wäre schön gewesen.')],
  diesel: [tr('Nirgends Diesel, wir mussten weiter.'), tr('Tank leer und keine Zapfsäule.'), tr('Diesel gab es nicht.')],
  sturm: [tr('Beim Sturm lagen wir ganz ungeschützt.'), tr('Unruhige Nacht, das Boot hat ordentlich gerissen.'), tr('Draußen am Steg bei Sturm: nie wieder.')],
  stimmung: [tr('Die Stimmung im Hafen war gedrückt.'), tr('Irgendwie war nichts los.')],
  umbau: [tr('Wegen der Baustelle mussten wir früher los.'), tr('Baulärm, und dann hieß es: Platz räumen.')],
  umgelegt: [tr('Kaum fest, schon wieder Leinen los. Zweimal umgelegt!'), tr('Wir wurden hin und her geschickt wie ein Paket.')],
  unruhig: [tr('Der Wind stand voll auf unserem Platz, an Schlaf war nicht zu denken.'), tr('Die ganze Nacht Geschaukel und knarrende Leinen.'), tr('Draußen am Steg bei dem Wind: unruhig.')],
  rueckenwind: [tr('Anlegen mit dem Wind im Rücken, das war knapp.'), tr('Mit Rückenwind in die Box, da schwitzt der Skipper.')],
  schlick: [tr('Bei dem Westwind saßen wir morgens im Schlick fest.'), tr('Das Wasser lief weg, und unser Kiel steckte im Modder.'), tr('Zu flach hier bei Niedrigwasser, das Boot lag schief.')],
  windgeschuetzt: [tr('Draußen pfiff es, wir lagen ganz ruhig.'), tr('Trotz Starkwind eine ruhige Nacht, toller Platz.')],
  warten: [tr('Ewig an der Boje gewartet, dann sind wir weiter.'), tr('Niemand hat uns einen Platz gegeben.')],
  abends: [tr('Abends immer noch kein Platz, wir sind weitergefahren.'), tr('Es wurde dunkel, und wir hingen noch an der Boje.')],
  abgewiesen: [tr('Kein Platz für uns.'), tr('Voll. Vielleicht nächstes Mal.')],
  weggeschickt: [tr('Einfach weggeschickt worden. Unfreundlich.'), tr('Wir durften nicht mal fragen, schon hieß es: weiter.')],
  sehrGut: [tr('Rundum zufrieden, wir kommen wieder!'), tr('Alles da, was man braucht. Danke!'), tr('Schönster Hafen an der Küste.'), tr('Freundlich, sauber, ruhig. Perfekt.')],
  gut: [tr('Netter Hafen, gerne wieder.'), tr('Ruhige Nacht, guter Platz.'), tr('Hat gepasst.'), tr('Schöner Liegeplatz.')],
  mittel: [tr('Ganz in Ordnung.'), tr('Geht so.'), tr('Für eine Nacht reicht es.')],
  komfort: [tr('Toller Liegeplatz am Fingersteg.'), tr('Der Platz war richtig bequem.')],
  'weit:wc': [tr('Bis zum Klo war es ein halber Landgang.'), tr('Nachts so weit zum WC laufen, nein danke.')],
  'weit:dusche': [tr('Nach der Dusche waren wir auf dem Rückweg schon wieder verschwitzt.'), tr('Die Dusche war am anderen Ende des Hafens.')],
  stamm: (n) => tr('Schon unser {n}. Besuch hier.', { n }),
  teuer: [tr('Für das Geld hätten wir mehr erwartet.'), tr('Stolze Preise für das, was geboten wird.'), tr('Teuer ist es hier, und dann fehlt auch noch was.')],
  preis: [tr('Faire Preise, gerne wieder.'), tr('Günstig und nett, was will man mehr.'), tr('Für das Liegegeld bekommt man hier viel.')],
  havarie: [tr('Ohne euch wären wir noch da draußen. Danke für den Schlepp!'), tr('Hilflos vor der Einfahrt getrieben, und ihr habt uns reingeholt. Danke!'), tr('In Not aufgenommen, das vergessen wir nicht.')],
  spaet: [tr('Spät in der Nacht noch eine Box bekommen. Danke!'), tr('Im Dunkeln eingelaufen, und alles hat geklappt.'), tr('Nachts noch so freundlich aufgenommen, das merken wir uns.')],
  schoen: [tr('Schön gemacht, der Hafen. Da bleibt man gern noch einen Tag.'), tr('Ein richtig hübscher Hafen, da macht schon der Landgang Spaß.'), tr('Hübsch gemacht hier, man fühlt sich gleich wohl.')],
  stammPlatz: [tr('Und wieder an unserem alten Platz!'), tr('Unsere Box war frei, wie schön.'), tr('Der Hafenmeister kennt unseren Platz.')],
};
for (const [k, t] of Object.entries({ ...VERSORGUNG_TEXTE, ...ANGEBOT_TEXTE })) if (t.saetze) SATZ[k] ??= t.saetze;


/** Ein Satz im Gästebuch, zum Beispiel "Eine warme Dusche hätte gutgetan." */
export function satz(eintrag) {
  // Umbau und Abweisen: der Anlass zählt mehr als ein fehlender Wunsch
  const haupt = eintrag.art === 'umbau' ? 'umbau' : eintrag.art === 'abgewiesen' ? eintrag.gruende[0]?.key : hauptgrund(eintrag);
  let text;
  if (haupt && SATZ[haupt]) text = wahl(SATZ[haupt], eintrag);
  else if (eintrag.note >= 4.5) text = wahl(SATZ.sehrGut, eintrag);
  else if (eintrag.plus?.some((p) => p.key === 'komfort') && eintrag.note >= 4) text = wahl(SATZ.komfort, eintrag);
  else if (eintrag.plus?.some((p) => p.key === 'windgeschuetzt') && eintrag.note >= 4) text = wahl(SATZ.windgeschuetzt, eintrag);
  else if (eintrag.plus?.some((p) => p.key === 'preis') && eintrag.note >= 4) text = wahl(SATZ.preis, eintrag);
  else if (eintrag.plus?.some((p) => p.key === 'schoen' && p.wert >= 0.15) && eintrag.note >= 4) text = wahl(SATZ.schoen, eintrag);
  else if (eintrag.note >= 4) text = wahl(SATZ.gut, eintrag);
  else if (eintrag.gruende[0] && SATZ[eintrag.gruende[0].key]) text = wahl(SATZ[eintrag.gruende[0].key], eintrag);
  else text = wahl(SATZ.mittel, eintrag);
  if ((eintrag.boot?.besuche ?? 1) > 1 && eintrag.art === 'abreise') text += ` ${SATZ.stamm(eintrag.boot.besuche)}`;
  if (eintrag.plus?.some((p) => p.key === 'stammPlatz')) text += ` ${wahl(SATZ.stammPlatz, eintrag, 3)}`;
  // P53: Spätankömmling dankt für die Box in der Nacht, wenn sonst nichts fehlte
  if (!haupt && eintrag.note >= 4 && eintrag.plus?.some((p) => p.key === 'spaet')) text = wahl(SATZ.spaet, eintrag, 7);
  // P37: eingeschleppter Havarist dankt, wenn sonst nichts fehlte; sonst steht der Dank vor der Klage
  if (eintrag.plus?.some((p) => p.key === 'havarie')) text = haupt ? `${wahl(SATZ.havarie, eintrag, 5)} ${text}` : wahl(SATZ.havarie, eintrag, 5);
  return text;
}

/** Name für die Zeile, zum Beispiel „Möwe“ aus Kappeln. */
export function absender(eintrag) {
  const b = eintrag.boot || {};
  if (b.bootsname) return b.heimathafen ? tr('„{bootsname}“ aus {heimathafen}', { bootsname: b.bootsname, heimathafen: b.heimathafen }) : `„${b.bootsname}“`;
  return b.name ? tr('Gäste mit {name}', { name: b.name }) : tr('Ein Gast');
}

/** Kurzer Text, warum die Note so ist, zum Beispiel "kein WC (2 Nächte) · bequemer Liegeplatz +0,5". */
export function erklaerung(eintrag) {
  const teile = [];
  const komma = (x) => String(x).replace('.', ',');
  for (const g of eintrag.gruende) {
    const def = GRUND[g.key];
    if (!def) continue;
    if (WUNSCH_KEYS.includes(g.key) || g.key.startsWith('weit:')) teile.push(g.n > 1 ? tr('{text} ({n} Nächte)', { text: def.text, n: g.n }) : def.text);
    else if (['sturm', 'stimmung', 'umgelegt', 'unruhig', 'rueckenwind', 'schlick', 'teuer'].includes(g.key)) teile.push(`${def.text} −${komma(g.n)}`);
    else teile.push(def.text);
  }
  for (const p of eintrag.plus || []) teile.push(p.wert ? `${PLUS[p.key]} +${komma(p.wert)}` : PLUS[p.key]);
  return teile.join(' · ');
}
