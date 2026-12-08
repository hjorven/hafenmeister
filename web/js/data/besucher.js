// Texte der seltenen Besucher (Paket P40, Roadmap F16, docs/besucher.md). Zahlen stehen in
// data/economy.js (besucher), Modelle in data/boats/besucher.js. Kein Three.js, keine Oberfläche.
//
//   titel      Name im Logbuch und in Meldungen
//   artikel    "die" / "der" für Sätze ("Die Königsyacht läuft ein")
//   namen      Schiffsnamen, einer je Besuch (fest aus Seed und Tag)
//   heimat     Heimathäfen (leer: keiner genannt)
//   kommt      Satz der Ankündigung am Morgen
//   platz      warum der Ehrenplatz (Satz in der Ankündigung und im Steckbrief)
//   fest       Satz, wenn es am Ehrenplatz liegt
//   anderswo   Satz, wenn es woanders liegt
//   chronik    Zeile im Logbuch (Hafenchronik), {name} wird ersetzt
//   hinweis    Schattenriss im Logbuch: wann und wo es kommt
import { tr } from '../i18n.js';

export const SCHIFF_TEXTE = {
  weltumsegler: {
    titel: tr('Weltumsegler'), artikel: tr('der'),
    namen: [tr('Albatros'), tr('Passatwind'), tr('Fernweh'), tr('Sturmvogel'), tr('Kap Hoorn'), tr('Südkreuz'), tr('Wanderer'), tr('Seeschwalbe')],
    heimat: [tr('Auckland'), tr('Kapstadt'), tr('Hobart'), tr('Halifax'), tr('Valparaíso'), tr('Falmouth')],
    kommt: tr('Nach drei Jahren rund um die Welt ist das Ziel fast erreicht.'),
    platz: tr('Die Crew ist müde und möchte längsseits am Stegkopf liegen, wo alle das Schiff sehen.'),
    fest: tr('Am Stegkopf erzählt die Crew von Kap Hoorn und der Südsee.'),
    anderswo: tr('Die Crew hätte gern am Stegkopf gelegen.'),
    chronik: tr('Der Weltumsegler „{name}“ hat bei uns festgemacht.'),
    hinweis: tr('Kommt ab Stufe 2, selten. Möchte längsseits am Stegkopf liegen.'),
  },
  museumsschiff: {
    titel: tr('Museumsdampfer'), artikel: tr('der'),
    namen: [tr('Seebär'), tr('Hertha'), tr('Kehrwieder'), tr('Greif'), tr('Frieda'), tr('Nordlicht')],
    heimat: [tr('Museumshafen')],
    kommt: tr('Ein Dampfer von 1908 macht seine Sommerreise, mit Kohlen und Pfeife.'),
    platz: tr('Besucher sollen an Bord kommen: Er möchte längsseits am Stegkopf liegen.'),
    fest: tr('Am Stegkopf pfeift der Dampfer, Besucher kommen an Bord.'),
    anderswo: tr('Der Kapitän hätte das Schiff gern am Stegkopf gezeigt.'),
    chronik: tr('Der Museumsdampfer „{name}“ war zu Gast, Besucher kamen an Bord.'),
    hinweis: tr('Kommt ab Stufe 3, selten. Möchte längsseits am Stegkopf liegen.'),
  },
  forschungsschiff: {
    titel: tr('Forschungskutter'), artikel: tr('der'),
    namen: [tr('Meereskunde'), tr('Seegras'), tr('Ostseeauge'), tr('Littorale'), tr('Tiefenblick')],
    heimat: [tr('Kiel'), tr('Rostock'), tr('Greifswald')],
    kommt: tr('Forscher zählen Seegras und Heringe vor unserer Küste.'),
    platz: tr('Die Geräte brauchen Strom: Er möchte längsseits am Stegkopf liegen, mit Strom und Netz.'),
    fest: tr('Am Stegkopf laden die Forscher ihre Proben aus.'),
    anderswo: tr('Die Forscher hätten gern am Stegkopf gelegen.'),
    chronik: tr('Der Forschungskutter „{name}“ war zum Messen bei uns.'),
    hinweis: tr('Kommt ab Stufe 4, selten. Möchte längsseits am Stegkopf liegen, mit Strom.'),
  },
  koenigsyacht: {
    titel: tr('Königsyacht'), artikel: tr('die'),
    namen: [tr('Nordstern'), tr('Krone des Nordens'), tr('Sommerresidenz')],
    heimat: [],
    kommt: tr('Die königliche Familie ist auf Sommerreise und besucht unseren Hafen.'),
    platz: tr('Sie möchte am Kai liegen, mit Strom und Wasser, und die Gäste wollen gut essen.'),
    fest: tr('Am Kai wehen die Standarten, der ganze Ort kommt schauen.'),
    anderswo: tr('Am Kai hätte die Königsyacht besser gelegen.'),
    chronik: tr('Die Königsyacht „{name}“ lag bei uns, der ganze Ort kam schauen.'),
    hinweis: tr('Kommt ab Stufe 5, selten. Möchte am Kai liegen.'),
  },
};

export const TIER_TEXTE = {
  // revier (P89): nur in diesem Revier. Schwäne gibt es im Süßwasser der Ostsee-Bodden und -Häfen, an der
  // Nordsee liegen stattdessen Seehunde bei Ebbe auf der Sandbank.
  schwaene: {
    titel: tr('Schwanenfamilie'), artikel: tr('die'), revier: 'ostsee',
    kommt: tr('Eine Schwanenfamilie schwimmt durch den Hafen.'),
    chronik: tr('Eine Schwanenfamilie schwamm durch den Hafen.'),
    hinweis: tr('Im Frühling und Sommer, an manchen Tagen.'),
  },
  seehunde: {
    titel: tr('Seehunde'), artikel: tr('die'), revier: 'nordsee',
    kommt: tr('Seehunde liegen auf der Sandbank vor dem Hafen.'),
    chronik: tr('Auf der Sandbank vor dem Hafen lagen Seehunde.'),
    hinweis: tr('An der Nordsee, an manchen Tagen. Bei Ebbe liegen sie auf der Sandbank, bei Flut schauen nur die Köpfe heraus.'),
  },
  schweinswal: {
    titel: tr('Schweinswal'), artikel: tr('der'),
    kommt: tr('Ein Schweinswal taucht vor der Einfahrt auf.'),
    chronik: tr('Vor der Einfahrt tauchte ein Schweinswal auf.'),
    hinweis: tr('Ab Stufe 3, wenn der Hafen zur See offen ist. Selten.'),
  },
};

// Hafentiere (Paket P51, Roadmap F38, docs/hafentiere.md): wohnen im Hafen und sind jeden Tag da,
// man muss sie nur finden (heranzoomen). Grafik und Verhalten: render/hafentiere.js.
//   stufe   ab welcher Ausbaustufe es da ist
export const HAFENTIER_TEXTE = {
  katze: {
    titel: tr('Hafenkatze'), artikel: tr('die'), stufe: 1,
    kommt: tr('Wohnt am Hafenbüro, schaut morgens bei den Booten vorbei und schläft mittags in der Sonne. Nachts leuchten ihre Augen.'),
    chronik: tr('Im Hafen entdeckt: die Hafenkatze. Sie wohnt am Hafenbüro.'),
    hinweis: tr('Wohnt am Hafenbüro. Heranzoomen, sie ist klein.'),
  },
  hund: {
    titel: tr('Hafenhund'), artikel: tr('der'), stufe: 2,
    kommt: tr('Begrüßt jedes Boot, das festmacht, und geht abends mit dem Hafenmeister über die Stege.'),
    chronik: tr('Im Hafen entdeckt: der Hafenhund. Er begrüßt jedes Boot.'),
    hinweis: tr('Ab Stufe 2. Ist dort, wo gerade ein Boot festmacht.'),
  },
  reiher: {
    titel: tr('Graureiher'), artikel: tr('der'), stufe: 1,
    kommt: tr('Steht reglos im flachen Wasser am Ufer und fischt. Kommt ein Boot zu nah, fliegt er auf.'),
    chronik: tr('Im Hafen entdeckt: ein Graureiher, er fischt am Ufer.'),
    hinweis: tr('Tagsüber im flachen Wasser am Ufer. Fliegt auf, wenn Boote zu nah kommen.'),
  },
};
export const HAFENTIERE = Object.keys(HAFENTIER_TEXTE);

/** Reihenfolge im Logbuch: erst die Schiffe nach Stufe, dann die Tiere. Nur seltene Besucher (Fotoalbum). */
export const MOTIVE = ['weltumsegler', 'museumsschiff', 'forschungsschiff', 'koenigsyacht', 'schwaene', 'seehunde', 'schweinswal'];
/** Alle Fotomotive mit Eintrag im Spielstand (seltene Besucher und Hafentiere). */
export const ALLE_MOTIVE = [...MOTIVE, ...HAFENTIERE];

export const istTier = (art) => art in TIER_TEXTE;
/** Gibt es dieses Motiv im Revier? (P89: Schwäne nur an der Ostsee, Seehunde nur an der Nordsee) */
export const imRevier = (art, revier) => {
  const r = TIER_TEXTE[art]?.revier;
  return !r || r === (revier === 'nordsee' ? 'nordsee' : 'ostsee');
};
/** Seltene Besucher (Fotoalbum) eines Reviers, in der Reihenfolge von MOTIVE */
export const motiveIm = (revier) => MOTIVE.filter((a) => imRevier(a, revier));
export const istHafentier = (art) => art in HAFENTIER_TEXTE;
export const texteVon = (art) => SCHIFF_TEXTE[art] ?? TIER_TEXTE[art] ?? HAFENTIER_TEXTE[art] ?? null;
