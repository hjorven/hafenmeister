// Pixel-Symbole: ein Satz für die ganze Oberfläche (Knöpfe, Wetter, Ereignisse, Haken, Pfeile).
// Kein eigenes Modul in MODULES: ui/oberflaeche.js und events/banner.js importieren von hier.
//
// Regeln, damit alles zusammenpasst:
//   - Jedes Symbol ist ein Raster aus 12 x 12 Zeichen, gezeigt in 24 px (2 x) oder 12 px.
//   - '#' ist Maske: CSS färbt (Knöpfe, Haken, Pfeile). Die Farbe kommt vom Zustand des Knopfs.
//   - Buchstaben sind feste Farben aus FARBE (Münze, Stern, Wetter, Ereignisse).
//     Farbige Bilder haben einen Umriss in Tinte (k), so wie die Pixelrahmen.
//   - Strichstärke mindestens 2 Pixel bei Bedienknöpfen, damit sie am Handy lesbar bleiben.
// Vorschau aller Symbole: tools/pixel-symbole-vorschau.mjs (schreibt ein Bild).

export const FARBE = {
  k: '#24364a',                                                 // Tinte (Umriss)
  o: '#7a5212', g: '#f2c14e', h: '#fde49a', d: '#d39b2c',      // Münze
  s: '#e0962a', y: '#ffd95a', r: '#f0a03a',                     // Stern, Sonne, Blitz
  m: '#eef2f8', n: '#aeb9cc',                                    // Mond
  w: '#f4f7fa', c: '#c3ced8',                                    // Wolke hell, Wolke Schatten
  D: '#7d8b99', S: '#5d6a78',                                    // Sturmwolke
  b: '#3f8fd0', i: '#8fb8d0', f: '#9fb0bc',                      // Regen, Schnee, Nebel
  R: '#ee6454', B: '#3b6f8f', W: '#62b4c2', p: '#fffcf6',       // Koralle, Rumpf, Welle, Papier
  H: '#9a6234', L: '#d49a5c',                                    // Holz dunkel, Holz hell
  G: '#4f8a4b', E: '#7fb069',                                    // Laub, Laub hell (Kreativmodus P45)
};

export const PIXEL = {
  // ------------------------------------------------ Bedienung (Maske)
  pause: ['............', '..###..###..', '..###..###..', '..###..###..', '..###..###..', '..###..###..', '..###..###..', '..###..###..', '..###..###..', '..###..###..', '..###..###..', '............'],
  tempo1: ['............', '...#........', '...##.......', '...###......', '...####.....', '...#####....', '...#####....', '...####.....', '...###......', '...##.......', '...#........', '............'],
  tempo2: ['............', '.#.....#....', '.##....##...', '.###...###..', '.####..####.', '.#####.#####', '.#####.#####', '.####..####.', '.###...###..', '.##....##...', '.#.....#....', '............'],
  tempo3: ['............', '............', '#...#...#...', '##..##..##..', '###.###.###.', '############', '############', '###.###.###.', '##..##..##..', '#...#...#...', '............', '............'],
  menue: ['............', '............', '.##########.', '.##########.', '............', '.##########.', '.##########.', '............', '.##########.', '.##########.', '............', '............'],
  uebersicht: ['####....####', '##........##', '#..........#', '#..........#', '............', '.....##.....', '.....##.....', '............', '#..........#', '#..........#', '##........##', '####....####'],
  foto: ['............', '....####....', '.##########.', '.##......###', '.#..####..##', '.#.##..##.##', '.#.##..##.##', '.#..####..##', '.##......###', '.##########.', '............', '............'],
  ton: ['............', '.....#......', '....##...#..', '.####..#..#.', '.####...#.#.', '.####...#.#.', '.####...#.#.', '.####..#..#.', '....##...#..', '.....#......', '............', '............'],
  stumm: ['............', '.....#......', '....##......', '.####..#...#', '.####...#.#.', '.####....#..', '.####...#.#.', '.####..#...#', '....##......', '.....#......', '............', '............'],
  spielstand: ['............', '.#########..', '.##.####.##.', '.##.####..#.', '.##.......#.', '.#........#.', '.#.######.#.', '.#.#....#.#.', '.#.######.#.', '.##########.', '............', '............'],
  tasten: ['............', '............', '############', '#.#.#.#.#.##', '#..........#', '##.#.#.#.#.#', '#..........#', '#..######..#', '#..........#', '############', '............', '............'],
  bauen: ['............', '.########...', '.#########..', '.########...', '...##.......', '...##.......', '...##.......', '...##.......', '...##.......', '...##.......', '..####......', '............'],
  abschluss: ['............', '.........##.', '.........##.', '......##.##.', '......##.##.', '...##.##.##.', '...##.##.##.', '...##.##.##.', '...##.##.##.', '...##.##.##.', '############', '............'],
  statistik: ['............', '##..........', '##.......###', '##......####', '##.##..###..', '##.######...', '##..####....', '##...##.....', '##..........', '############', '############', '............'],
  ziele: ['............', '..#.........', '.#..#######.', '#...........', '............', '..#.........', '.#..#######.', '#...........', '............', '..#.........', '.#..#######.', '#...........'],
  flagge: ['............', '.#####......', '.#########..', '.#########..', '.#########..', '.#..######..', '.#..........', '.#..........', '.#..........', '.#..........', '.#..........', '............'],
  zu: ['............', '.##......##.', '.###....###.', '..###..###..', '...######...', '....####....', '....####....', '...######...', '..###..###..', '.###....###.', '.##......##.', '............'],
  zahnrad: ['............', '.....##.....', '..#.####.#..', '..########..', '...##..##...', '.###....###.', '.###....###.', '...##..##...', '..########..', '..#.####.#..', '.....##.....', '............'],
  haken: ['............', '............', '..........##', '.........###', '........###.', '.##....###..', '.###..###...', '..######....', '...####.....', '....##......', '............', '............'],
  kreis: ['............', '............', '....####....', '...#....#...', '..#......#..', '..#......#..', '..#......#..', '..#......#..', '...#....#...', '....####....', '............', '............'],
  pfeil: ['............', '......#.....', '......##....', '......###...', '......####..', '.##########.', '.##########.', '......####..', '......###...', '......##....', '......#.....', '............'],
  pfeilschraeg: ['............', '.##.........', '.###........', '..###.......', '...###...##.', '....###..##.', '.....###.##.', '......#####.', '.......####.', '..#########.', '..#########.', '............'],
  hilfe: ['............', '....####....', '...##..##...', '...##..##...', '.......##...', '......##....', '.....##.....', '.....##.....', '............', '.....##.....', '.....##.....', '............'],
  warnung: ['............', '.....##.....', '.....##.....', '.....##.....', '.....##.....', '.....##.....', '.....##.....', '............', '.....##.....', '.....##.....', '............', '............'],

  // ------------------------------------------------ Anzeigen (feste Farben)
  hinweis: ['kkkkkkkkkkkk', 'kkkkkggkkkkk', 'kkkkkggkkkkk', 'kkkkkggkkkkk', 'kkkkkggkkkkk', 'kkkkkggkkkkk', 'kkkkkggkkkkk', 'kkkkkkkkkkkk', 'kkkkkggkkkkk', 'kkkkkggkkkkk', 'kkkkkkkkkkkk', 'kkkkkkkkkkkk'],
  muenze: ['...oooooo...', '..ohhhhhhoo.', '.ohhggggggdo', '.ohggoooggdo', 'ohggoggggggo', 'ohgoooooggdo', 'ohggoggggggo', 'ohgoooooggdo', '.ohggoooggdo', '.oggggggggdo', '..oddddddoo.', '...oooooo...'],
  stern: ['.....oo.....', '....oyyo....', '....oyyo....', 'oooooyyooooo', 'oyyyyyyyyyyo', '.osyyyyyyso.', '..osyyyyso..', '..osyyyyso..', '.osyysssyso.', '.osso..osso.', 'oso......oso', 'oo........oo'],
  sonne: ['.....yy.....', '..y..yy..y..', '...y....y...', '....rrrr....', '.y.ryyyyr.y.', 'yy.ryyyyr.yy', 'yy.ryyyyr.yy', '.y.ryyyyr.y.', '....rrrr....', '...y....y...', '..y..yy..y..', '.....yy.....'],
  mond: ['............', '....nnnn....', '...nmmmmn...', '..nmmmmnn...', '..nmmmn.....', '..nmmmn.....', '..nmmmn.....', '..nmmmmn....', '..nmmmmmnn..', '...nmmmmmn..', '....nnnnn...', '............'],
  wolke: ['............', '............', '.....kkk....', '....kwwwk...', '..kkwwwwwk..', '.kwwwwwwwwk.', 'kwwwwwwwwwwk', 'kwwwwwwwwwwk', 'kcccccccccck', '.kkkkkkkkkk.', '............', '............'],
  regen: ['....kkk.....', '...kwwwk....', '.kkwwwwwkk..', 'kwwwwwwwwwk.', 'kwwwwwwwwwwk', 'kcccccccccck', '.kkkkkkkkkk.', '............', '..b...b...b.', '.b...b...b..', '............', '..b...b.....'],
  sturm: ['....kkk.....', '...kDDDk....', '.kkDDDDDkk..', 'kDDDDDDDDDk.', 'kDDDDyyDDDDk', 'kSSSyySSSSSk', '.kkyykkkkkk.', '...yyyyy....', '.....yy.....', '....yy......', '...y........', '............'],
  nebel: ['............', '............', '.ffffffff...', '............', '...ffffffff.', '............', 'ffffffffff..', '............', '..ffffffffff', '............', '.ffffffff...', '............'],
  schnee: ['.....ii.....', '..i..ii..i..', '...i.ii.i...', '....iiii....', '.i...ii...i.', 'iiiiiiiiiiii', 'iiiiiiiiiiii', '.i...ii...i.', '....iiii....', '...i.ii.i...', '..i..ii..i..', '.....ii.....'],
  regatta: ['.....k......', '....Rkk.....', '...RRkpk....', '..RRRkppk...', '.RRRRkpppk..', 'RRRRRkkkkkk.', '.....k......', 'kkkkkkkkkkkk', '.kBBBBBBBBk.', '..kBBBBBBk..', 'WW.WWW.WWW.W', '............'],
  fest: ['..kkk.......', '.kRRRk.kkk..', '.kRRRkkyyyk.', '.kRRRkkyyyk.', '..kRk.kyyyk.', '...k...kyk..', '...k....k...', '....k...k...', '....k..k....', '.....kk.....', '.....k......', '.....k......'],
  // Hafenbüro: orange Raute = Sonderfall für den Spieler, goldene Raute = Vorschlag des Büros
  raute: ['.....kk.....', '....kssk....', '...kssssk...', '..kssssssk..', '.kssssssssk.', 'kssssppssssk', 'kssssppssssk', '.kssssssssk.', '..kssssssk..', '...kssssk...', '....kssk....', '.....kk.....'],
  rauteGold: ['.....kk.....', '....kggk....', '...kggggk...', '..kggggggk..', '.kggggggggk.', 'kggggppggggk', 'kggggppggggk', '.kggggggggk.', '..kggggggk..', '...kggggk...', '....kggk....', '.....kk.....'],
  // Ereignisse P24: Mittsommerfeuer, Hering, Holzboot, Kogge (Hanse-Woche)
  feuer: ['......y.....', '.....yy.....', '.....ysy....', '....sysy.y..', '...syyrsys..', '...srRyrRs..', '..srRyyyRs..', '..sRyyyyRs..', '...RRyyRR...', '.kHHkkkHHk..', 'kHHHk.kHHHk.', '.kk.....kk..'],
  fisch: ['............', '............', '............', '...kkkkkk..k', '..kiiiiiikkk', '.kikiiiiiiik', 'kiiiiiiiiiik', 'kccccccccck.', '.kccccccckkk', '..kkkkkkk..k', '............', '............'],
  holzboot: ['.....k......', '.....kp.....', '.....kpp....', '.....kppp...', '.....kpppp..', '.....kkkkkk.', '.....k......', 'kkkkkkkkkkkk', 'kLLLLLLLLLLk', '.kHHHHHHHHk.', '..kkkkkkkk..', 'WW.WWW.WWW.W'],
  kogge: ['.....k......', '..kkkkkkk...', '..kpRpRpk...', '..kpRpRpk...', '..kpRpRpk...', '..kkkkkkk...', '.....k......', 'kk...k....kk', 'kHkkkkkkkkHk', 'kHHHHHHHHHHk', '.kHHHHHHHHk.', 'WW.WWW.WWW.W'],
  // Nordsee (P89): Krabbe (Krabbenfest), Krabbenkutter mit Auslegern (Kutterkorso)
  krabbe: ['............', '.k..........', '..k...kkk...', '...kkkRRRk..', '..kRRRrRRRk.', '.kRrRRRrRRk.', '.kRRRkkRRRk.', '..kkk..kRRk.', '.......kRk..', '......kRRk..', '.....kRrk...', '.....kkk....'],
  kutter: ['......k.....', '.k....kR..k.', '..k...kRRk..', '...k..k.k...', '....k.kk....', '.....kkk....', '..kkkpppk...', '..kBpBpBk...', 'kkkkkkkkkkkk', 'kRRRRRRRRRRk', '.kRRRRRRRRk.', 'WW.WWW.WWW.W'],
  // Wind (P34): Windlinien für den Wetterbericht, Welle = unruhiger Platz, Schild = geschützter Platz
  wind: ['............', '.......kk...', '......k..k..', '.........k..', '.kkkkkkkkk..', '............', 'kkkkkkkkkkk.', '..........k.', '.kkkkkk..k..', '.......kk...', '............', '............'],
  welle: ['............', '......pp....', '....kpWWp...', '...kWWWWWk..', '..kWWkkkWWk.', '.kWWk...kWk.', '.kWk.....k..', 'kWWk........', 'kWWWkk..kkk.', '.kWWWWkkWWWk', '..kkkkkkkkk.', '............'],
  windschutz: ['............', '..kkkkkkkk..', '.kWWWWWWWWk.', '.kWWWWWWWpk.', '.kWWWWWWppk.', '.kWpWWWppWk.', '.kWppWppWWk.', '..kWpppWWk..', '..kWWpWWWk..', '...kWWWWk...', '....kWWk....', '.....kk.....'],
  schiff: ['............', '......RR....', '......RR....', '...kkkkkkk..', '...kpBpBpk..', '.kkkkkkkkkk.', '.kpBpBpBpBk.', 'kkkkkkkkkkkk', 'kBBBBBBBBBBk', '.kBBBBBBBBk.', '..kkkkkkkk..', 'WW.WWW.WWW.W'],
  // Preisstufe (P35): Münzstapel für günstig, normal, gehoben
  preis1: ['............', '............', '............', '............', '............', '............', '............', '............', '..oooooooo..', '.ohhgggggho.', '.oddddddddo.', '..oooooooo..'],
  preis2: ['............', '............', '............', '............', '............', '..oooooooo..', '.ohhgggggho.', '.oddddddddo.', '..oooooooo..', '.ohhgggggho.', '.oddddddddo.', '..oooooooo..'],
  preis3: ['............', '............', '..oooooooo..', '.ohhgggggho.', '.oddddddddo.', '..oooooooo..', '.ohhgggggho.', '.oddddddddo.', '..oooooooo..', '.ohhgggggho.', '.oddddddddo.', '..oooooooo..'],
  // Kreativmodus (P45): Gestalten (Pinsel), Drehen, frei setzbare Stücke
  gestalten: ['..........##', '.........###', '........###.', '.......###..', '......###...', '.....###....', '....##......', '...####.....', '..#####.....', '.#####......', '.####.......', '.##.........'],
  drehen: ['............', '....####.#..', '...#....##..', '..#....###..', '..#.........', '..#.........', '..#.......#.', '..#.......#.', '...#.....#..', '....#####...', '............', '............'],
  bank: ['............', '............', '............', '.kkkkkkkkkk.', '.kLLLLLLLLk.', '.kkkkkkkkkk.', '............', '.kkkkkkkkkk.', '.kLLLLLLLLk.', '.kkkkkkkkkk.', '..kk....kk..', '..kk....kk..'],
  baum: ['....kkkk....', '..kkEEGGkk..', '.kEEGGGGGGk.', 'kEEGGGGGGGGk', 'kEGGGGGGGGGk', 'kGGGGGGGGGGk', '.kGGGGGGGGk.', '..kkkHHkkk..', '....kHHk....', '....kHHk....', '....kHHk....', '...kkkkkk...'],
  kuebel: ['...R..y.R...', '..RGGyGGRG..', '.kGGGGGGGGk.', '.kkkkkkkkkk.', '.kHHHHHHHHk.', '.kDDDDDDDDk.', '..kHHHHHHk..', '..kHHHHHHk..', '..kDDDDDDk..', '..kHHHHHHk..', '...kkkkkk...', '............'],
  laterne: ['.....kk.....', '....kSSk....', '...kkkkkk...', '...kyyyyk...', '...kyyyyk...', '...kkkkkk...', '.....kk.....', '.....kk.....', '.....kk.....', '.....kk.....', '....kkkk....', '...kkkkkk...'],
  rettungsring: ['............', '............', '...kkkkkk...', '..kRRwwRRk..', '.kRRkkkkRRk.', '.kwk....kwk.', '.kwk....kwk.', '.kRRkkkkRRk.', '..kRRwwRRk..', '...kkkkkk...', '............', '............'],
  anker: ['.....kk.....', '....k..k....', '.....kk.....', '...kkkkkk...', '.....kk.....', '.....kk.....', '.....kk.....', '.k...kk...k.', '.kk..kk..kk.', '..kk.kk.kk..', '...kkkkkk...', '....kkkk....'],
  fischkisten: ['............', '............', '...kkkkkk...', '...kggggk...', '...kddddk...', '.kkkkkkkkkk.', '.kBBBBkBBBk.', '.kBwBBkBwBk.', '.kBBBBkBBBk.', '.kkkkkkkkkk.', '............', '............'],
  // Münzsäckchen im Kassieren-Knopf (W2-38): wird mit dem offenen Liegegeld größer, drei Stufen
  saeckchen1: ['............', '............', '............', '.....kk.....', '....kHHk....', '.....kk.....', '....kLLk....', '...kLLLLk...', '...kLhLHk...', '...kLLHHk...', '....kkkk....', '............'],
  saeckchen2: ['............', '.....kk.....', '....kHHk....', '.....kk.....', '....kLLk....', '...kLLLLk...', '..kLLhLLHk..', '..kLLLLLHk..', '..kLLLLLHk..', '..kLLLHHHk..', '...kkkkkk...', '............'],
  saeckchen3: ['..kk....kk..', '.kgdk..kgdk.', '..kk.kk.kk..', '....kHHk....', '.....kk.....', '...kLLLLk...', '..kLLhLLLk..', '.kLLLLLLLHk.', '.kLLLLLLLHk.', '.kLLLLLHHHk.', 'kgk.kkkk.kgk', '.k........k.'],
  tonne: ['.....kk.....', '....kRRk....', '...kRRRRk...', '...kkkkkk...', '...kRRRRk...', '..kRRRRRRk..', '..kwwwwwwk..', '..kRRRRRRk..', '..kRRRRRRk..', '...kkkkkk...', 'WWWWWWWWWWWW', '.W..W..W..W.'],
};

// Raster -> SVG-Text. '#' wird schwarz (für Masken), Buchstaben bekommen ihre Farbe.
export function pixelSvg(raster) {
  const h = raster.length;
  const w = raster[0].length;
  let r = '';
  raster.forEach((zeile, y) => {
    [...zeile].forEach((c, x) => {
      if (c === '.' || c === ' ') return;
      r += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${c === '#' ? 'black' : FARBE[c] ?? 'black'}"/>`;
    });
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">${r}</svg>`;
}

// Fertiges <svg>-Element zum Einhängen (z. B. Wetterschild), ohne innerHTML.
export function pixelBild(name, groesse = 24) {
  const NS = 'http://www.w3.org/2000/svg';
  const raster = PIXEL[name] ?? PIXEL.wolke;
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${raster[0].length} ${raster.length}`);
  svg.setAttribute('width', String(groesse));
  svg.setAttribute('height', String(groesse));
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('hm-pixelbild');
  raster.forEach((zeile, y) => [...zeile].forEach((c, x) => {
    if (c === '.' || c === ' ') return;
    const r = document.createElementNS(NS, 'rect');
    r.setAttribute('x', x); r.setAttribute('y', y);
    r.setAttribute('width', '1.02'); r.setAttribute('height', '1.02');
    r.setAttribute('fill', c === '#' ? 'currentColor' : FARBE[c] ?? 'currentColor');
    svg.append(r);
  }));
  return svg;
}
