// Fotoaufträge und Postkarten (P43, docs/fotoauftraege.md): Texte der Motive. Zahlen in data/economy.js
// (ECONOMY.fotoauftraege), Regeln in features/fotoauftraege-regeln.js.
//
// Jedes Motiv: titel (Postkarte und Knopf), auftrag (Satz der Meldung), hinweis (wann und wie es gelingt),
// fehlt (kurzer Grund im Fotomodus, wenn es gerade nicht klappt), sym (Pixel-Symbol aus ui/pixel-symbole.js),
// art 'regel' (wechselnde Aufträge) oder 'sonder' (nur an einem besonderen Tag),
// abStufe, nurWinter, ereignisse (ids aus data/events.js, an deren Tagen das Motiv geht).
import { tr } from '../i18n.js';

export const MOTIVE = {
  abendrot: {
    titel: tr('Sonnenuntergang'), art: 'regel', sym: 'sonne',
    auftrag: tr('Der Hafen im Abendrot, mit Booten am Steg.'),
    hinweis: tr('Abends zwischen 18:30 und 21:30, mindestens drei Boote im Bild.'),
  },
  morgen: {
    titel: tr('Morgenstimmung'), art: 'regel', sym: 'sonne',
    auftrag: tr('Der Hafen am frühen Morgen, bevor die ersten Gäste kommen.'),
    hinweis: tr('Morgens bis 8:30, mindestens drei Boote im Bild.'),
  },
  anlegen: {
    titel: tr('Anleger'), art: 'regel', sym: 'schiff',
    auftrag: tr('Ein Boot, das gerade an seinem Platz anlegt.'),
    hinweis: tr('Ein Boot auf den letzten Metern vor seiner Box oder seinem Platz am Steg, groß im Bild.'),
  },
  'voller-steg': {
    titel: tr('Voller Steg'), art: 'regel', sym: 'raute',
    auftrag: tr('Ein ganzer Steg, an dem jeder Platz belegt ist.'),
    hinweis: tr('Ein Steg mit mindestens vier Plätzen, alle belegt, ganz im Bild.'),
  },
  'ganzer-hafen': {
    titel: tr('Der ganze Hafen'), art: 'regel', sym: 'uebersicht',
    auftrag: tr('Der ganze Hafen auf einer Karte, mit allen Stegen.'),
    hinweis: tr('Fast alle Liegeplätze im Bild und mindestens vier Boote im Hafen.'),
  },
  winter: {
    titel: tr('Hafen im Schnee'), art: 'regel', sym: 'schnee', nurWinter: true,
    auftrag: tr('Der Hafen im Schnee, für die Weihnachtskarten.'),
    hinweis: tr('Nur in den Wintertagen nach der Saison, mit den Stegen im Bild.'),
  },
  besucher: {
    titel: tr('Hoher Besuch'), art: 'sonder', sym: 'stern', abStufe: 2,
    auftrag: tr('Das besondere Schiff, das heute in den Hafen kommt.'),
    hinweis: tr('Wenn ein seltener Besucher im Hafen ist: das Schiff groß im Bild.'),
  },
  grossschiff: {
    titel: tr('Großes Schiff'), art: 'sonder', sym: 'schiff', abStufe: 6,
    auftrag: tr('Das große Schiff an der Pier, solange es da ist.'),
    hinweis: tr('Kreuzfahrtschiff, Flottenbesuch oder Großsegler im Seehafen, groß im Bild.'),
  },
  nebel: {
    titel: tr('Hafen im Nebel'), art: 'sonder', sym: 'nebel', ereignisse: ['nebel'],
    auftrag: tr('Der Hafen im Nebel, Boote nur schemenhaft.'),
    hinweis: tr('An einem Nebeltag, mindestens drei Boote im Bild.'),
  },
  sommertag: {
    titel: tr('Sommertag'), art: 'sonder', sym: 'sonne', ereignisse: ['sommertag'],
    auftrag: tr('Der volle Hafen an einem heißen Sommertag.'),
    hinweis: tr('An einem Sommertag, mindestens vier Boote im Bild.'),
  },
  regatta: {
    titel: tr('Regatta'), art: 'sonder', sym: 'regatta', abStufe: 3, ereignisse: ['regatta'],
    auftrag: tr('Die Regattabahn draußen vor dem Hafen.'),
    hinweis: tr('Am Regattatag: zwei gelbe Tonnen der Bahn und Boote im Bild.'),
  },
  fest: {
    titel: tr('Festtag'), art: 'sonder', sym: 'fest', abStufe: 2,
    ereignisse: ['hafenfest', 'mittsommer', 'heringstage', 'holzboote', 'hansewoche', 'krabbenfest', 'matjestage', 'kutterkorso'],
    auftrag: tr('Der Hafen an einem Festtag, voller Boote.'),
    hinweis: tr('An einem Festtag (Hafenfest, Holzboot-Treffen und die Feste des Reviers), mindestens vier Boote im Bild.'),
  },
};

export const MOTIV_IDS = Object.keys(MOTIVE);

/** Gründe im Fotomodus, warum das Bild gerade nicht zur Postkarte reicht (kurz, eine Zeile). */
export const FEHLT = {
  zeit: tr('Noch nicht die richtige Uhrzeit'),
  regen: tr('Bei Regen geht keine Sonne auf oder unter. Warte, bis es aufklart'),
  boote: tr('Zu wenige Boote im Bild'),
  anlegen: tr('Gerade legt kein Boot im Bild an'),
  klein: tr('Näher heran'),
  rand: tr('Motiv in die Mitte holen'),
  steg: tr('Kein voller Steg ganz im Bild'),
  hafen: tr('Nicht alle Stege im Bild'),
  fehlt: tr('Das Motiv ist gerade nicht im Hafen'),
  tonnen: tr('Die Regattabahn ist nicht im Bild'),
  vorbei: tr('Heute nicht mehr'),
};
