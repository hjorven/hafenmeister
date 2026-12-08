// Namen und Sätze aller Gästewünsche an einer Stelle (Roadmap P19). Zahlen stehen in economy.js
// (wuensche, angebotWunsch). Versorgung (wc, dusche, essen, diesel) und Strom am Platz kennt die
// Oberfläche schon lange; neu sind die Wünsche an Angebote an Land (P19 C3): erfüllt, sobald der
// Service gebaut ist. Kein Three.js, keine Oberfläche: Regeln, Tests und alle Fenster lesen hier.
//
//   kurz    für Listen und Chips ("Dusche", "Café")
//   mit     im Satz "wünscht sich ..." ("eine Dusche", "ein Café")
//   fehlt   Grund im Gästebuch ("keine Dusche")
//   lang    ausführlich ("Keine Dusche frei")
//   saetze  was der Gast ins Gästebuch schreibt, wenn es fehlte (Angebote und neue Wünsche aus P31)
//   service Angebot, das den Wunsch erfüllt (nur Angebotswünsche)
import { tr } from '../i18n.js';

export const VERSORGUNG_TEXTE = {
  wc:     { kurz: 'WC',     mit: tr('ein WC'),          fehlt: tr('kein WC'),             lang: tr('Kein WC in der Nähe') },
  dusche: { kurz: tr('Dusche'), mit: tr('eine Dusche'),     fehlt: tr('keine Dusche'),        lang: tr('Keine Dusche frei') },
  essen:  { kurz: tr('Essen'),  mit: tr('etwas zu essen'),  fehlt: tr('nichts zu essen'),     lang: tr('Nichts zu essen im Hafen') },
  strom:  { kurz: tr('Strom'),  mit: tr('Strom am Platz'),  fehlt: tr('kein Strom am Platz'), lang: tr('Kein Strom am Liegeplatz') },
  diesel: { kurz: tr('Diesel'), mit: tr('Diesel'),          fehlt: tr('kein Diesel'),         lang: tr('Kein Diesel zu bekommen') },
  // Neue Wünsche (P31, docs/gaestewuensche.md), mit eigenen Sätzen fürs Gästebuch
  wasser: { kurz: tr('Wasser'), mit: tr('Frischwasser am Platz'), fehlt: tr('kein Wasser am Steg'), lang: tr('Kein Wasserhahn am Steg'),
    saetze: [tr('Den Wassertank mussten wir mit Kanistern füllen.'), tr('Kein Wasserhahn am Steg, das Deck blieb salzig.'), tr('Frischwasser am Platz hätte uns gereicht.')] },
  wlan: { kurz: 'WLAN', mit: 'WLAN', fehlt: tr('kein WLAN'), lang: tr('Kein WLAN im Hafen'),
    saetze: [tr('Kein WLAN, der Wetterbericht kam nicht durch.'), tr('Wir wollten Fotos nach Hause schicken, aber kein Netz.'), tr('WLAN gab es nicht oder es war voll.')] },
  waesche: { kurz: tr('Wäsche'), mit: tr('eine Waschmaschine'), fehlt: tr('keine Waschmaschine'), lang: tr('Keine Waschmaschine frei'),
    saetze: [tr('Nach einer Woche an Bord: keine Waschmaschine.'), tr('Die Wäsche stapelt sich, und kein Trockner da.'), tr('Eine Waschmaschine hätte uns gerettet.')] },
  absaugen: { kurz: tr('Absaugen'), mit: tr('eine Absaugstation'), fehlt: tr('keine Absaugstation'), lang: tr('Keine Absaugstation für den Fäkalientank'),
    saetze: [tr('Der Tank war voll und keine Absaugstation da.'), tr('Ohne Absaugstation mussten wir weiter.'), tr('Eine Absaugstation gehört in jeden guten Hafen.')] },
  // Seltene Besucher (P40, docs/besucher.md): längsseits am Stegkopf (Stirnplatz) oder am Kai, wo alle es sehen
  ehrenplatz: { kurz: tr('Ehrenplatz'), mit: tr('einen Ehrenplatz am Stegkopf oder Kai'), fehlt: tr('kein Ehrenplatz'), lang: tr('Nicht am Stegkopf oder Kai gelegen'),
    saetze: [tr('Wir hätten gern vorn am Stegkopf gelegen, wo uns alle sehen.'), tr('Zwischen den Booten in der Box hat uns kaum jemand bemerkt.'), tr('Ein Platz am Kopf des Stegs hätte gepasst.')] },
};

export const ANGEBOT_TEXTE = {
  broetchen: { service: 'baecker', kurz: tr('Brötchen'), mit: tr('frische Brötchen'), fehlt: tr('keine Brötchen'), lang: tr('Morgens keine frischen Brötchen'),
    saetze: [tr('Morgens keine frischen Brötchen, schade.'), tr('Ein Bäcker am Hafen, das wäre was.')] },
  cafe: { service: 'hafencafe', kurz: tr('Café'), mit: tr('ein Café'), fehlt: tr('kein Café'), lang: tr('Kein Café am Hafen'),
    saetze: [tr('Ein Kaffee mit Blick aufs Wasser hat gefehlt.'), tr('Kein Café, wir saßen an Bord.')] },
  grill: { service: 'grillplatz', kurz: tr('Grillplatz'), mit: tr('einen Grillplatz'), fehlt: tr('kein Grillplatz'), lang: tr('Kein Grillplatz für den Abend'),
    saetze: [tr('Wir hätten so gern abends gegrillt.'), tr('Würstchen dabei, aber kein Grill.')] },
  fisch: { service: 'raeucherei', kurz: tr('Räucherfisch'), mit: tr('Räucherfisch'), fehlt: tr('kein Räucherfisch'), lang: tr('Kein Räucherfisch zu kaufen'),
    saetze: [tr('Am Meer und kein Räucherfisch?'), tr('Wir hatten uns auf Fisch gefreut.')] },
  segelclub: { service: 'segelclub', kurz: tr('Segelclub'), mit: tr('einen Segelclub'), fehlt: tr('kein Segelclub'), lang: tr('Kein Segelclub zum Klönen'),
    saetze: [tr('Kein Club, kein Klönschnack unter Seglern.'), tr('Ein Segelclub hätte gut gepasst.')] },
  rad: { service: 'fahrradverleih', kurz: tr('Fahrräder'), mit: tr('Leihräder'), fehlt: tr('keine Leihräder'), lang: tr('Keine Fahrräder für einen Ausflug'),
    saetze: [tr('Wir wollten radeln, aber es gab keine Räder.'), tr('Ohne Fahrrad kommt man hier nicht weit.')] },
  ausruester: { service: 'ausruester', kurz: tr('Ausrüster'), mit: tr('einen Bootsausrüster'), fehlt: tr('kein Ausrüster'), lang: tr('Kein Laden für Bootszubehör'),
    saetze: [tr('Eine Leine gerissen, und nirgends Ersatz.'), tr('Kein Bootsausrüster, wir mussten improvisieren.')] },
  kran: { service: 'mastenkran', kurz: tr('Mastenkran'), mit: tr('einen Mastenkran'), fehlt: tr('kein Mastenkran'), lang: tr('Kein Mastenkran für den Mast'),
    saetze: [tr('Wir mussten den Mast legen, aber kein Kran da.'), tr('Ohne Mastenkran ging es nicht weiter.')] },
  eis: { service: 'eisdiele', kurz: tr('Eis'), mit: tr('ein Eis'), fehlt: tr('kein Eis'), lang: tr('Keine Eisdiele'),
    saetze: [tr('Die Kinder wollten Eis. Gab es nicht.'), tr('So ein heißer Tag und keine Eisdiele.')] },
  werft: { service: 'travellift', kurz: tr('Werft'), mit: tr('eine Werft'), fehlt: tr('keine Werft'), lang: tr('Keine Werft für eine kleine Reparatur'),
    saetze: [tr('Ruder klemmte, und keine Werft weit und breit.'), tr('Für die Reparatur müssen wir woanders hin.')] },
  segelmacher: { service: 'segelmacher', kurz: tr('Segelmacher'), mit: tr('einen Segelmacher'), fehlt: tr('kein Segelmacher'), lang: tr('Kein Segelmacher für das Segel'),
    saetze: [tr('Das Segel ist eingerissen, kein Segelmacher hier.'), tr('Mit dem kaputten Segel geht es nun weiter.')] },
  // P31: Im Seehafen wollen Crews die großen Schiffe auch vom Wasser aus sehen
  barkasse: { service: 'barkasse', kurz: tr('Barkasse'), mit: tr('eine Hafenrundfahrt'), fehlt: tr('keine Hafenrundfahrt'), lang: tr('Keine Barkasse für eine Hafenrundfahrt'),
    saetze: [tr('So viele große Schiffe, aber keine Hafenrundfahrt.'), tr('Die Kinder wollten mit der Barkasse fahren.')] },
  // P70: In der Hafenstadt wollen Crews an der Promenade bummeln
  bummeln: { service: 'laeden', kurz: tr('Läden'), mit: tr('Läden zum Bummeln'), fehlt: tr('keine Läden'), lang: tr('Keine Läden an der Promenade'),
    saetze: [tr('Eine Hafenstadt ohne Läden, wir wollten bummeln.'), tr('Ein Mitbringsel hätten wir gern gekauft.')] },
  // P71: Im Fährhafen wollen Crews einen Tag mit der Fähre zur Insel, das Boot bleibt im Hafen
  insel: { service: 'faehre', kurz: tr('Inselfähre'), mit: tr('einen Inselausflug mit der Fähre'), fehlt: tr('keine Fähre zur Insel'), lang: tr('Keine Fähre für einen Inselausflug'),
    saetze: [tr('Wir wollten mit der Fähre rüber zur Insel.'), tr('Ein Tag auf der Insel, das Boot bleibt hier. Ging leider nicht.')] },
};

/** Alle Wunschtexte (Versorgung, Strom und Angebote). */
export const WUNSCH_TEXTE = { ...VERSORGUNG_TEXTE, ...ANGEBOT_TEXTE };

/** Kurzer Name eines Wunsches, auch für unbekannte Schlüssel (dann der Schlüssel selbst). */
export function wunschKurz(key) {
  return WUNSCH_TEXTE[key]?.kurz ?? key;
}

/** Ist das ein Wunsch an ein Angebot an Land? */
export function istAngebot(key) {
  return !!ANGEBOT_TEXTE[key];
}

/** Welcher Angebotswunsch gehört zu diesem Service? (Schlüssel oder null) */
export function wunschFuerService(serviceId) {
  return Object.keys(ANGEBOT_TEXTE).find((k) => ANGEBOT_TEXTE[k].service === serviceId) ?? null;
}
