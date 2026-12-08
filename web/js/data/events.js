// Ereignisse im Hafen: nur Daten, keine Logik. Die Logik steht in js/events/scheduler.js.
//
// Leitlinien (cozy, kein Scheitern):
// - Jedes Ereignis wird einen Tag vorher angekündigt, damit man sich vorbereiten kann.
// - Kein Ereignis kostet Geld oder zerstört etwas. Schlechtes Wetter bremst nur,
//   gute Ereignisse belohnen, wer vorbereitet ist.
// - Höchstens ein Ereignis gleichzeitig, danach mindestens ein ruhiger Tag.
// - Nebel und Sommertag sind kleine Wetterereignisse ab Stufe 1, damit schon der Anfang
//   Abwechslung hat. Sturm, Regatta und Hafenfest folgen dem Plan, Abschnitt 7.
//   Kreuzfahrtschiffe, Marinebesuche und Ausflugsfahrten plant das Services-Modul als
//   regelmäßige Besuche (game.services), deshalb gibt es hier keinen eigenen Kreuzfahrttag.
//
// Alle Zahlen (Stufe, Abstand, Dauer, Vorrang, Saison, Wirkung, Schutz, Ablauf, Winter) stehen in
// js/data/economy.js unter ECONOMY.ereignisse, die Länge von Saison und Winter unter ECONOMY.zeit.
// Hier stehen nur Texte, Wetterbild und Abendeffekt. EVENTS, YEAR und SCHEDULE fügen beides zusammen.
//
// Felder hier:
//   weather     Wetter für Landschaft, Ton und Effekte: wind, fog, rain, snow, sun je 0 bis 1
//   evening     optional: Abendeffekt (z. B. 'feuerwerk')
//   title, teaser, text   Texte für die Ankündigung (kurz, ohne Story)
//   revier      optional: nur in diesem Revier ('ostsee' oder 'nordsee', P89). Ohne: in beiden
//   statt       optional: Gegenstück im anderen Revier (Krabbenfest statt Mittsommer), nur zur Beschreibung
//   fassung     optional: andere Texte je Revier ({ nordsee: { title, teaser, text } }), siehe fuerRevier()
//
// Felder in EVENTS (für events/scheduler.js):
//   stage, every, duration, weight, requires, season, announceDays, mods, protect { building, factor },
//   amTag (fester Saisontag), gross (eigener Platz im Planer, lange vorher angekündigt), menschen, bauten,
//   selbst (kommt nicht von selbst, der Spieler setzt es an: Hafenfest P38), eigen (Zahlen dazu),
//   nachspiel { tage, mods, modsVorbereitet, title, text }

// Standardwerte, wenn nichts los ist. Die Sim liest diese Felder, alle sind optional.
import { ECONOMY } from './economy.js';
import { tr } from '../i18n.js';

export const DEFAULT_MODS = Object.freeze({
  arrivalFactor: 1,          // Boote pro Tag mal Faktor
  seaArrivals: true,         // false: niemand läuft von See ein (nur Boote aus dem See)
  extraNights: 0,            // Boote im Hafen bleiben so viele Nächte länger
  sizeFactor: Object.freeze({ S: 1, M: 1, L: 1, XL: 1 }),  // Gewicht je Bootsgröße bei der Ankunft
  kindFactor: Object.freeze({}),     // Gewicht je Bootsart, z. B. { segelyacht: 3 }
  visitorFactor: 1,          // Tagesbesucher an Land (Kiosk, Imbiss, Restaurant)
  serviceIncomeFactor: 1,    // Einnahmen aus Versorgung
  priceFactor: 1,            // Hafengeld mal Faktor
  satisfaction: Object.freeze({ outer: 0, all: 0 }),  // Anker Zufriedenheit dazu (negativ = weniger)
  winter: false,             // true in den Wintertagen (Boote im Winterlager)
  ratingBonus: 0,            // Anker dazu auf jede Bewertung an diesem Tag (sim.js: rateBoat)
});

const TEXTE = [
  {
    id: 'nebel',
    title: tr('Nebel'),
    teaser: tr('Morgen Nebel über dem Wasser'),
    text: tr('Es laufen weniger Boote ein. Wer schon da ist, bleibt gern eine Nacht länger.'),
    weather: { wind: 0.1, fog: 1, rain: 0, sun: 0.2 },
  },
  {
    id: 'sommertag',
    title: tr('Sommertag'),
    teaser: tr('Morgen wird es heiß'),
    text: tr('Viele kleine Boote und Badegäste. Der Kiosk hat gut zu tun.'),
    weather: { wind: 0.2, fog: 0, rain: 0, sun: 1 },
  },
  {
    id: 'sturm',
    title: tr('Sturm'),
    teaser: tr('Morgen zieht ein Sturm auf'),
    text: tr('Von See läuft niemand ein, Gäste bleiben eine Nacht länger. Wer offen am Stegkopf liegt, bewertet schlechter.'),
    weather: { wind: 1, fog: 0.2, rain: 1, sun: 0 },
    // An der Nordsee drückt der Sturm das Wasser in die Bucht (Windstau, features/gezeiten.js zeigt es am Pegel)
    fassung: {
      nordsee: {
        title: tr('Sturm mit Windstau'),
        teaser: tr('Morgen Sturm aus Nordwest, das Wasser steigt'),
        text: tr('Windstau, Sieltor zu: Niemand läuft ein, Gäste bleiben eine Nacht länger. Offene Stegköpfe bewerten schlechter.'),
      },
    },
  },
  {
    id: 'regatta',
    title: tr('Regatta'),
    teaser: tr('Übermorgen beginnt die Regatta'),
    text: tr('Zwei Tage lang doppelt so viele Segelboote. Plätze freihalten lohnt sich.'),
    weather: { wind: 0.6, fog: 0, rain: 0, sun: 0.8 },
  },
  {
    id: 'hafenfest',
    title: tr('Hafenfest'),
    teaser: tr('Morgen ist dein Hafenfest'),
    text: tr('Dein Hafenfest: Boote kommen von überall, viele Besucher an Land. Der Hafen wird voll.'),
    weather: { wind: 0.3, fog: 0, rain: 0, sun: 0.9 },
    evening: 'feuerwerk',
  },
  // Neue Ereignisse (P24, F17). Was ein gebauter Service dazu beiträgt, steht in economy.js (bauten).
  {
    id: 'mittsommer',
    revier: 'ostsee',
    title: tr('Mittsommer'),
    teaser: tr('Morgen ist Mittsommer'),
    text: tr('Die hellste Nacht des Jahres. Viele Gäste am Strand, Crews bleiben eine Nacht länger.'),
    weather: { wind: 0.15, fog: 0, rain: 0, sun: 1 },
    evening: 'mittsommerfeuer',
  },
  {
    id: 'heringstage',
    revier: 'ostsee',
    title: tr('Heringstage'),
    teaser: tr('Morgen beginnen die Heringstage'),
    text: tr('Zwei Tage Frühjahrsfang. Viele Besucher kommen für Räucherfisch an den Hafen.'),
    weather: { wind: 0.35, fog: 0.1, rain: 0, sun: 0.6 },
  },
  {
    id: 'holzboote',
    title: tr('Holzboot-Treffen'),
    teaser: tr('Morgen kommen die Holzboote'),
    text: tr('Zwei Tage lang Klassiker aus Holz und Ruderboote. Gäste bewerten etwas besser.'),
    weather: { wind: 0.3, fog: 0, rain: 0, sun: 0.85 },
  },
  {
    id: 'hansewoche',
    revier: 'ostsee',
    title: tr('Hanse-Woche'),
    teaser: tr('In zehn Tagen beginnt die Hanse-Woche'),
    text: tr('Zwei Tage Fest: Traditionssegler, große Schiffe und viele Besucher. Abends Feuerwerk.'),
    weather: { wind: 0.35, fog: 0, rain: 0, sun: 0.9 },
    evening: 'feuerwerk',
  },
  // Nordsee (P89): eigene Feste statt Mittsommer, Heringstage und Hanse-Woche. Vorbilder: Krabbenkutter-Regatta
  // und Kutterkorso in Greetsiel, Neuharlingersiel und Büsum, Matjestage in Emden und Glückstadt.
  // Die Zahlen sind die ihres Gegenstücks (economy.js), das Balancing bleibt gleich.
  {
    id: 'krabbenfest',
    revier: 'nordsee',
    statt: 'mittsommer',
    title: tr('Krabbenfest'),
    teaser: tr('Morgen ist Krabbenfest'),
    text: tr('Am Kai wird um die Wette gepult, die Kutter sind geschmückt. Viele Besucher, Crews bleiben eine Nacht länger.'),
    weather: { wind: 0.3, fog: 0, rain: 0, sun: 0.9 },
    evening: 'laternen',
  },
  {
    id: 'matjestage',
    revier: 'nordsee',
    statt: 'heringstage',
    title: tr('Matjestage'),
    teaser: tr('Morgen beginnen die Matjestage'),
    text: tr('Der erste Matjes der Saison. Viele Besucher kommen für Matjesbrötchen an den Hafen.'),
    weather: { wind: 0.4, fog: 0.1, rain: 0, sun: 0.6 },
  },
  {
    id: 'kutterkorso',
    revier: 'nordsee',
    statt: 'hansewoche',
    title: tr('Kutterkorso'),
    teaser: tr('In zehn Tagen ist Kutterkorso'),
    text: tr('Zwei Tage Fest: Geschmückte Kutter fahren in Reihe hinaus, Gastschiffe und Besucher kommen, abends Feuerwerk.'),
    weather: { wind: 0.35, fog: 0, rain: 0, sun: 0.85 },
    evening: 'feuerwerk',
  },
];

// Nachspiel (G3): kurze Texte für die Tage nach einem Ereignis (Zahlen in ECONOMY.ereignisse.nachspiel)
// vorab: derselbe Satz für die Ergebnis-Karte am Abend davor (events/vorbereiten-ui.js). Steht er dort,
// kommt am Morgen keine eigene Nachspiel-Karte mehr (Prüfwelle Überladung: eine Karte weniger je Ereignis).
export const NACHSPIEL_TEXTE = {
  sturm: { title: tr('Nach dem Sturm'), text: tr('Wer draußen gewartet hat, läuft heute ein.'), vorab: tr('Morgen läuft ein, wer draußen gewartet hat.') },
  regatta: { title: tr('Nach der Regatta'), text: tr('Nachzügler der Regatta suchen heute einen Platz.'), vorab: tr('Morgen suchen Nachzügler der Regatta einen Platz.') },
  hafenfest: { title: tr('Nach dem Hafenfest'), text: tr('Das Fest hat sich herumgesprochen: mehr Besucher.'), vorab: tr('Das Fest spricht sich herum: in den nächsten Tagen mehr Besucher.') },
  hansewoche: { title: tr('Nach der Hanse-Woche'), text: tr('Noch zwei Tage mehr Besucher und Traditionssegler.'), vorab: tr('Noch zwei Tage mehr Besucher und Traditionssegler.') },
  kutterkorso: { title: tr('Nach dem Kutterkorso'), text: tr('Noch zwei Tage mehr Besucher und Gastschiffe.'), vorab: tr('Noch zwei Tage mehr Besucher und Gastschiffe.') },
};

/** Revier eines Spielstands oder Planers: 'nordsee' oder 'ostsee' (alles andere zählt als Ostsee). */
export const revierVon = (r) => (r === 'nordsee' ? 'nordsee' : 'ostsee');

/** Gibt es dieses Ereignis im Revier? (def.revier fehlt: in beiden) */
export const imRevier = (def, revier) => !def?.revier || def.revier === revierVon(revier);

/**
 * Ereignis mit den Texten seines Reviers (def.fassung[revier]), sonst unverändert. Für Ankündigung,
 * Wetterbericht und Meldungen; Zahlen und id bleiben gleich.
 */
export function fuerRevier(def, revier) {
  const f = def?.fassung?.[revierVon(revier)];
  return f ? { ...def, ...f } : def;
}

// Jahreslauf: Saison und Winter aus ECONOMY.zeit. Im Winter gibt es keine Ereignisse,
// die Boote stehen im Winterlager.
const Z = ECONOMY.zeit;
const E = ECONOMY.ereignisse;

export const YEAR = {
  seasonDays: Z.saisonTage,
  winterDays: Z.winterTage,
  parts: Object.entries(Z.jahreszeiten).map(([id, [from, to]]) => ({ id, from, to })),
  winterMods: E.winter.wirkung,
  // Wind je Jahreszeit (P20 G5), Zuschlag auf das Alltagswetter
  wind: Object.fromEntries(Object.entries(Z.jahreszeitWirkung || {}).map(([id, w]) => [id, w.wind ?? 0])),
  winterWeather: { wind: 0.3, fog: 0.2, rain: 0, snow: 1, sun: 0.3 },
  // Windrichtung je Tag (P34, world/wind.js windRichtung)
  windRichtung: ECONOMY.wind ?? null,
};

// Abstände und Zufall
export const SCHEDULE = {
  minGapDays: E.ablauf.ruhigeTage,   // ruhige Tage zwischen zwei Ereignissen
  firstDay: E.ablauf.ersterTag,      // vor diesem Tag passiert nichts (Ankommen im Spiel)
  jitter: E.ablauf.streuung,         // Streuung des Abstands
};

/** Texte und Zahlen zusammenfügen. Ein Ereignis ohne Zahlen in ECONOMY.ereignisse kommt nicht vor. */
export function mitZahlen(texte, zahlen) {
  return texte.filter((t) => zahlen?.[t.id]).map((t) => {
    const z = zahlen[t.id];
    const def = {
      ...t,
      stage: z.abStufe,
      every: z.alleTage,
      duration: z.dauer,
      weight: z.vorrang ?? 1,
      season: z.saison,
      mods: z.wirkung ?? {},
    };
    if (z.braucht) def.requires = z.braucht;
    if (z.ankuendigen != null) def.announceDays = z.ankuendigen;
    if (z.schutz) def.protect = { building: z.schutz.durch, factor: z.schutz.faktor };
    // Lange vorher angekündigt (fünf Tage und mehr): eigener Platz im Planer (scheduler.js, Hanse-Woche)
    if ((z.ankuendigen ?? 1) >= 5) def.gross = true;
    if (z.amTag) def.amTag = z.amTag;
    if (z.menschen) def.menschen = z.menschen;
    if (z.bauten) def.bauten = z.bauten;
    // Eigenes Fest (P38): plant sich nicht selbst, der Spieler setzt es an (features/hafenfest.js)
    if (z.selbst) def.selbst = true;
    if (z.eigen) def.eigen = z.eigen;
    const n = zahlen.nachspiel?.[t.id];
    if (n) def.nachspiel = { tage: n.tage, mods: n.wirkung ?? {}, modsVorbereitet: n.wirkungVorbereitet ?? null, ...(NACHSPIEL_TEXTE[t.id] ?? {}) };
    return def;
  });
}

export const EVENT_TEXTE = TEXTE;
export const EVENTS = mitZahlen(TEXTE, E);
