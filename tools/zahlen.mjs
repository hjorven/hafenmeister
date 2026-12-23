#!/usr/bin/env node
// Hafenmeister: Spielzahlen prüfen und als Übersicht ausgeben. Alle Zahlen stehen in
// web/js/data/economy.js (ECONOMY, zusammengesetzt aus web/js/data/zahlen/*.js), dieses Werkzeug liest nur.
//
// Aufruf (aus dem Repo-Hauptordner):
//   node tools/zahlen.mjs --pruefen      Fehler melden (Exit-Code 1): ungelesene Felder, Ja/Nein statt
//                                         Zahl, Ausbaustufe billiger als die davor
//   node tools/zahlen.mjs --tabellen     Zahlenübersicht als Markdown (Inhalt von docs/zahlen.md)
//   node tools/zahlen.mjs --schreiben    docs/zahlen.md neu schreiben
//
// tools/balance.mjs --pruefen und tests/zahlen.test.mjs rufen die Prüfung mit auf.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ECONOMY as E } from '../web/js/data/economy.js';
import { SERVICES } from '../web/js/data/services.js';
import { EVENTS } from '../web/js/data/events.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const ZAHLEN_DATEI = path.join(ROOT, 'docs', 'zahlen.md');
const ZAHLEN_ORDNER = path.join(ROOT, 'web', 'js', 'data', 'zahlen');

// ------------------------------------------------------------------ Prüfen

// Objekte, deren Schlüssel Namen sind (Ids, Klassen, Stufen), keine Feldnamen: deren direkte
// Schlüssel werden nicht im Code gesucht, ihre Werte aber schon.
const NAMENS_LISTEN = [
  /^klassen$/, /^wuensche$/, /^wunschAnzahl$/, /^platzarten$/, /^stromAnSteg$/, /^bauwerke$/, /^services$/,
  /^ereignisse$/, /^warten\.plaetze$/, /^stufen\.\d+\.mix$/, /\.gaeste$/, /\.wetter$/, /\.hafengeld$/,
  /^ereignisse\.\w+\.wirkung\.(sizeFactor|kindFactor|satisfaction)$/, /^tagesziele\.(geld|schwere|ziele|grossAb)$/,
  /^preisstufe\.stufen$/, /^preisstufe\.stufen\.\w+\.klassen$/, /^zeit\.jahreszeiten$/,
  /\.ankunftFaktor$/, /^angebotWunsch\.wuensche$/, /^ruf\.lockt\.grosse$/, /^wind\.richtungen$/,
];
// Felder, die bewusst noch niemand liest (mit Paket, das sie anschließt oder löscht)
export const NOCH_UNGELESEN = {
};
// Felder, die Ja/Nein sein dürfen. Alles andere ist eine Zahl, ein Text, eine Liste oder ein Objekt.
const JA_NEIN = new Set(['ueberNacht', 'vorauskasse', 'strom', 'offen', 'gast', 'allePlaetze', 'nurMotor', 'seaArrivals', 'winter',
  'C', 'CS', 'D', 'K', 'A', 'B', 'nurSegel', 'krantage', 'selbst', 'geschenkt']);

function quelltexte() {
  const out = [];
  const lauf = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      // data/zahlen/ sind die Teildateien von economy.js: Zahlen, kein Spielcode, der sie liest
      if (f.isDirectory()) { if (p !== ZAHLEN_ORDNER) lauf(p); }
      else if (f.name.endsWith('.js') && !p.endsWith(path.join('data', 'economy.js'))) out.push(fs.readFileSync(p, 'utf8'));
    }
  };
  lauf(path.join(ROOT, 'web', 'js'));
  return out.join('\n');
}

/** Alle Felder von ECONOMY als [pfad, schluessel, wert, elternpfad]. */
function felder(obj, pfad = '', out = []) {
  if (Array.isArray(obj)) {
    obj.forEach((v, i) => { if (v && typeof v === 'object') felder(v, `${pfad}.${i}`.replace(/^\./, ''), out); });
    return out;
  }
  for (const [k, v] of Object.entries(obj)) {
    const p = pfad ? `${pfad}.${k}` : k;
    out.push([p, k, v, pfad]);
    if (v && typeof v === 'object') felder(v, p, out);
  }
  return out;
}

export function pruefeZahlen() {
  const fehler = [];
  const code = quelltexte();
  const gesucht = new Map();
  for (const [p, k, v, eltern] of felder(E)) {
    const namensListe = NAMENS_LISTEN.some((re) => re.test(eltern));
    // 1. Ungelesene Felder: Der Feldname kommt im Spielcode (web/js ohne economy.js) nicht vor
    if (!namensListe && !/^\d+$/.test(k) && !NOCH_UNGELESEN[k]) {
      if (!gesucht.has(k)) gesucht.set(k, new RegExp(`\\b${k}\\b`).test(code));
      if (!gesucht.get(k)) fehler.push(`${p}: Feld "${k}" liest kein Spielcode (löschen oder anschließen)`);
    }
    // 2. Ja/Nein, wo eine Zahl hingehört
    if (typeof v === 'boolean' && !JA_NEIN.has(k)) fehler.push(`${p}: ist ${v}, erwartet wird eine Zahl`);
  }
  // 3. Ausbaustufen: jede Stufe kostet mehr als die davor
  const steigend = (name, liste) => liste.forEach((st, i) => {
    if (i > 0 && !(st.kosten > liste[i - 1].kosten)) fehler.push(`${name}: Stufe ${i + 1} (${st.kosten} €) ist nicht teurer als Stufe ${i} (${liste[i - 1].kosten} €)`);
  });
  for (const [k, s] of Object.entries(E.services)) steigend(`services.${k}`, s.stufen);
  for (const [k, b] of Object.entries(E.bauwerke)) steigend(`bauwerke.${k}`, b.stufen);
  steigend('hafenbuero', E.hafenbuero.stufen);
  steigend('Hafenausbau', E.stufen.filter((s) => s.ausbau).map((s) => s.ausbau));
  // 4. Sturmschutz ist ein Anteil
  for (const [k, s] of Object.entries(E.services)) s.stufen.forEach((st, i) => {
    const w = st.wirkung?.sturmschutz;
    if (w != null && !(w >= 0 && w <= 1)) fehler.push(`services.${k}[${i}].wirkung.sturmschutz: ${w} liegt nicht zwischen 0 und 1`);
  });
  return fehler;
}

// ------------------------------------------------------------------ Übersicht
const euro = (n) => `${Number(n).toLocaleString('de-DE')} €`;
const zahl = (n) => String(n).replace('.', ',');
const tabelle = (kopf, zeilen) => [`| ${kopf.join(' | ')} |`, `|${kopf.map(() => '---').join('|')}|`, ...zeilen.map((z) => `| ${z.join(' | ')} |`)].join('\n');
const wirkungText = (w = {}) => Object.entries(w).filter(([k]) => k !== 'besuch').map(([k, v]) =>
  `${k} ${typeof v === 'object' ? JSON.stringify(v).replace(/"/g, '').replace(/,/g, ', ') : zahl(v)}`).join('; ');

export function tabellen() {
  const t = [];
  t.push('# Spielzahlen', '');
  t.push('Erzeugt aus `web/js/data/economy.js` mit `node tools/zahlen.mjs --schreiben`. Nicht von Hand ändern:',
    'Zahlen in der Teildatei `web/js/data/zahlen/<abschnitt>.js` ändern und die Datei neu schreiben. `tests/zahlen.test.mjs` meldet, wenn sie veraltet ist.', '');
  const z = E.zeit;
  t.push('## Zeit', '', tabelle(['Was', 'Wert'], [
    ['Tag / Abend', `${z.tagSekunden} s / ${z.abendSekunden} s`],
    ['Saison / Winter', `${z.saisonTage} / ${z.winterTage} Tage`],
    ['Ankünfte', `${zahl(z.ankunftVon)} bis ${zahl(z.ankunftBis)} des Tages, Abstand ${zahl(z.ankunftAbstand)} bis ${zahl(z.ankunftAbstandMax)} s, an vollen Tagen ${zahl(z.ankunftDichte)} s im Mittel`],
    ['Abreise', `${zahl(z.abreiseVon)} bis ${zahl(z.abreiseBis)} des Tages`],
    ['Erstes Boot', `nach ${z.erstesBootNach} s`],
    ['Geduld an der Boje', `${E.warten.geduld} s, selbst einfahren nach ${E.warten.selbstEinfahrenNach} s`],
  ]), '');
  t.push('## Ausbaustufen', '', tabelle(['Stufe', 'Name', 'Ankünfte/Tag', 'Mix', 'Ziel', 'Ausbau'], E.stufen.map((s) => [
    s.stufe, s.name, s.ankuenfte, Object.entries(s.mix).map(([k, v]) => `${k} ${zahl(v)}`).join(', '),
    !s.ziel ? 'Saisonziele' : s.ziel.gaeste != null ? `${s.ziel.gaeste} Gäste, Ruf ${zahl(s.ziel.ruf)}` : `${s.ziel.grossschiffBesuche} Großschiffbesuche, Ruf ${zahl(s.ziel.ruf)}${s.ziel.allePlaetze ? ', alle Plätze' : ''}`,
    s.ausbau ? `${s.ausbau.name}, ${euro(s.ausbau.kosten)}` : '-',
  ])), '');
  t.push('## Liegegeld je Klasse', '', tabelle(['Klasse', 'je Meter', 'Grundpreis', 'Nächte', 'Wünsche'], Object.entries(E.klassen).map(([k, v]) => [
    k, v.proMeter ? `${String(v.proMeter).replace('.', ',')} €` : '-', euro(v.grundpreis), v.naechte.join(' bis '), (E.wunschAnzahl[k] ?? [0, 0]).join(' bis '),
  ])), '', `Liegegeld je angefangenem Meter Bootslänge (B10); der Grundpreis ist der Schnitt der Klasse und gilt für Boote ohne Länge. Je erfülltem Wunsch +${Math.round(E.wunschBonus * 100)} %.`, '');
  t.push('## Stegprojekte', '', tabelle(['Projekt', 'ab Stufe', 'Kosten', 'Plätze'], E.stegprojekte.map((p) => [p.name, p.stufe, euro(p.kosten), p.plaetze.length])), '');
  t.push('## Versorgung', '', tabelle(['Bauwerk', 'Stufe', 'Name', 'ab Hafenstufe', 'Kosten', 'versorgt'], Object.entries(E.bauwerke).flatMap(([k, b]) =>
    b.stufen.map((st, i) => [i === 0 ? b.name : '', i + 1, st.name, st.abStufe, euro(st.kosten), st.versorgt ?? '-']))), '');
  t.push('## Hafenbüro', '', tabelle(['Stufe', 'Name', 'ab Hafenstufe', 'Kosten', 'schaltet frei'], E.hafenbuero.stufen.map((st, i) => [
    i + 1, st.name, st.abStufe, euro(st.kosten), (st.schaltetFrei ?? []).join(', ')])), '');
  {
    const hb = E.hafenbuero;
    const pz = (x) => `${Math.round((x ?? 0) * 100)} %`;
    t.push(`Trinkgeld beim Selbst-Abholen (${(hb.trinkgeld?.klassen ?? []).join(', ')}): ${pz(hb.trinkgeld?.anteil)} des Liegegelds. `
      + `Nebenkosten ab der Stufe mit nebenkosten: ${pz(hb.nebenkosten?.anteil)} auf jedes kassierte Liegegeld. `
      + `Von Hand eingewiesen: +${String(hb.vonHandBonus ?? 0).replace('.', ',')} Anker. `
      + `Sonderfälle fahren nach ${hb.sonderfaelle?.selbstEinfahrenNach ?? '-'} s selbst ein.`, '');
  }
  if (E.wind) {
    const w = E.wind;
    const k = (x) => String(x).replace('.', ',');
    t.push('## Wind', '', tabelle(['Was', 'Wert'], [
      ['Starkwind', `ab Windstärke ${k(w.stark)}, Windlage zählt ab Stufe ${w.abStufe} (nicht am Sturmtag)`],
      ['Windlage', `offen ab ${w.offenAb} m Wellenweg (−${k(w.unruhig)} Anker), geschützt bis ${w.geschuetztBis} m (+${k(w.geschuetzt)} Anker), Schwimmsteg dämpft auf ${Math.round(w.stegDaempfung * 100)} %`],
      ['Große Boote', `${w.grosse.join(', ')}: Wind von achtern (Kosinus unter ${k(w.rueckenwindAb)}) −${k(w.rueckenwind)} Anker, Anlegen mit ${Math.round(w.anlegenTempo * 100)} % Tempo`],
      ['Richtungen', `${Object.entries(w.richtungen).map(([r, a]) => `${r} ${Math.round(a * 100)} %`).join(', ')}; Wetterlage ${w.wetterlageTage} Tage, ±${w.streuung} Grad je Tag, Sturm aus ${w.sturmAus.join(', ')}`],
    ]), '');
  }
  if (E.baggern) {
    const b = E.baggern;
    const nw = b.niedrigwasser;
    t.push('## Baggern', '', tabelle(['Was', 'Wert'], [
      ['ab Hafenstufe', b.abStufe],
      ['Zieltiefe je Platzgröße', Object.entries(b.ziel).map(([g, m]) => `${g} ${zahl(m)} m`).join(', ')],
      ['Platzarten', b.arten.join(', ')],
      ['Kosten je Steg', `${euro(b.grund)} plus je flachem Platz und Meter Tiefe: ${Object.entries(b.jeMeter).map(([g, e]) => `${g} ${euro(e)}`).join(', ')}`],
      ...(nw ? [['Niedrigwasser', `Stufe ${nw.abStufe} bis ${nw.bisStufe ?? 6}, Wind aus ${nw.richtungen.join(', ')} ab Stärke ${zahl(nw.ab)}: Pegel ${zahl(nw.tiefe[0])} bis ${zahl(nw.tiefe[1])} m tiefer; wer auf Grund sitzt −${zahl(nw.anker)} Anker`]] : []),
    ]), '');
  }
  if (E.nordsee) {
    const n = E.nordsee;
    const g = n.gezeiten;
    t.push('## Nordsee (Ebbe und Flut)', '', tabelle(['Was', 'Wert'], [
      ['Revierfaktoren', `Hafengeld mal ${zahl(n.hafengeld)}, Ankünfte mal ${zahl(n.ankuenfte)}; Bootsarten mal ${Object.entries(n.arten).map(([a, f]) => `${a} ${zahl(f)}`).join(', ')}`],
      ['Tide', `Hub ${zahl(g.hub)} m, Periode ${zahl(g.periodeStunden)} h, erstes Hochwasser ${zahl(g.hochwasserTag1)} Uhr, Spring und Nipp alle ${zahl(g.springNippTage)} Tage (±${Math.round(g.springFaktor * 100)} %)`],
      ['Zufahrt bei Niedrigwasser', Object.entries(n.zufahrt).map(([s, m]) => `Stufe ${s}: ${zahl(m)} m`).join(', ')],
      ['Skipper planen', `${Math.round(n.planen * 100)} % der Boote, die bei Ebbe kämen, legen ihre Ankunft ins Tidenfenster`],
      ...(n.start ? [
        ['Nordsee freischalten und Startgeld', `frei ab Ostsee-Stufe ${n.start.abStufe}; Startgeld ${zahl(n.start.geldJeAnker)} € je Anker Ruf, ${zahl(n.start.geldMin)} bis ${zahl(n.start.geldMax)} €`],
      ] : []),
      ...(n.schleuse ? [
        ['Schleuse (Ausbau zu Stufe 3, Küsten mit Durchstich)', `ab Stufe ${n.schleuse.abStufe}, Tor alle ${zahl(n.schleuse.takt)} s Spielzeit ${zahl(n.schleuse.offen)} s offen`],
      ] : []),
      ...(n.trockenfallen ? [
        ['Trockenfallplätze (Bojenfeld im Watt)', `Plate ${zahl(n.trockenfallen.platte)} m unter dem mittleren Wasser, Ort mit mindestens ${zahl(n.trockenfallen.suche)} m Wasser, Schwoikreis ${zahl(n.trockenfallen.kreisM)} m`],
        ['Trockenfallen dürfen', n.trockenfallen.arten.join(', ')],
        ['Bonus auf der Plate', Object.entries(n.trockenfallen.bonus).map(([a, b]) => `${a} +${zahl(b)} Anker`).join(', ')],
      ] : []),
    ]), '');
  }
  if (E.flottillen) {
    const f = E.flottillen;
    t.push('## Flottillen', '', tabelle(['Was', 'Wert'], [
      ['ab Hafenstufe', f.abStufe],
      ['Tage mit Flottille', Object.entries(f.anteil).map(([k, v]) => `Stufe ${k}: ${Math.round(v * 100)} %`).join(', ')],
      ['Ankunft', `${zahl(f.fruehestens)} bis ${zahl(f.spaetestens)} des Tages, im Konvoi alle ${zahl(f.abstand)} s`],
      ['Bewertung je Crew', `alle an einem Steg +${zahl(f.zusammen)} Anker, aufgeteilt −${zahl(f.getrennt)} Anker`],
    ]), '');
  }
  if (E.havarie) {
    const h = E.havarie;
    t.push('## Havaristen', '', tabelle(['Was', 'Wert'], [
      ['ab Hafenstufe', h.abStufe],
      ['Tage mit Havarist', `${Object.entries(h.anteil).map(([k, v]) => `Stufe ${k}: ${Math.round(v * 100)} %`).join(', ')}; mindestens ${h.pause} Tage Pause`],
      ['Notruf', `${zahl(h.fruehestens)} bis ${zahl(h.spaetestens)} des Tages, ${h.frist} s Zeit für die Antwort`],
      ['Belohnung', `+${zahl(h.anker)} Anker, Schlepplohn ${Object.entries(h.schlepplohn).map(([k, v]) => `${k} ${euro(v)}`).join(', ')}, sofort Stammgast`],
    ]), '');
  }
  if (E.preisstufe) {
    const ps = E.preisstufe;
    const pz = (f) => (f === 1 ? '-' : `${f > 1 ? '+' : '−'}${Math.round(Math.abs(f - 1) * 100)} %`);
    const ak = (n) => (n ? `${n > 0 ? '+' : '−'}${zahl(Math.abs(n))}` : '-');
    t.push('## Preisstufe', '', `Am Hafenbüro ab Hafenbüro-Stufe ${ps.abBuero}, eine Wahl je Saison (im Winter für die kommende) und nach jedem Ausbau, Start: ${ps.start}.`, '',
      tabelle(['Stufe', 'Liegegeld', 'Ankünfte', 'Klassen', 'Anker', 'Anspruch'], Object.entries(ps.stufen).map(([id, l]) => [
        id, pz(l.liegegeld), pz(l.ankuenfte), Object.entries(l.klassen ?? {}).map(([k, f]) => `${k} ${pz(f)}`).join(', ') || '-', ak(l.ruf),
        l.anspruch > 0 ? `bis −${zahl(l.anspruch)} Anker, wenn kein Wunsch erfüllt` : l.anspruch < 0 ? `Nachsicht bis +${zahl(-l.anspruch)} Anker, wenn kein Wunsch erfüllt` : '-',
      ])), '');
  }
  if (E.seltenerBesuch) {
    const b = E.seltenerBesuch;
    const pz = (v) => `${Math.round(v * 100)} %`;
    t.push('## Seltene Besucher', '', tabelle(['Was', 'Wert'], [
      ['Tage mit Besuch', `${Object.entries(b.anteil).map(([k, v]) => `Stufe ${k}: ${pz(v)}`).join(', ')}; mindestens ${b.pause} Tage Abstand, nie am ersten Tag, nie im Winter`],
      ['Noch nie gesehen', `${zahl(b.neuGewicht)}-faches Gewicht bei der Wahl`],
      ['Ankunft', `${zahl(b.ankunft[0])} bis ${zahl(b.ankunft[1])} des Tages`],
      ...Object.entries(b.schiffe).map(([art, d]) => [art, `ab Stufe ${d.abStufe}, ${d.naechte} ${d.naechte === 1 ? 'Nacht' : 'Nächte'}, Gewicht ${zahl(d.gewicht)}, Wünsche ${d.wuensche.join(', ')}${d.tagesgaeste ? `, ${d.tagesgaeste} Tagesgäste` : ''}`]),
      ['Schaulustige am Ehrenplatz', `je Abend ${b.zuschauer.geld.map((g, i) => `Stufe ${i + 1}: ${euro(g)}`).join(', ')}; ${Object.entries(b.zuschauer.faktor).map(([a, f]) => `${a} ×${zahl(f)}`).join(', ')}; ${b.zuschauer.leute} Leute`],
      ...Object.entries(b.tiere).map(([art, d]) => [art, `ab Stufe ${d.abStufe}, an ${pz(d.anteil)} der Tage, Saisontag ${d.saison[0]} bis ${d.saison[1]}, ${zahl(d.zeit[0])} bis ${zahl(d.zeit[1])} des Tages, ${d.dauer} s im Bild`]),
      ['Foto', `Motiv mindestens ${pz(b.foto.mindestGroesse)} der kürzeren Bildseite, ${pz(b.foto.rand)} Rand frei`],
    ]), '');
  }
  if (E.naturecke) {
    const n = E.naturecke;
    t.push('## Naturecke am Schilf', '', `Ab Hafenstufe ${n.abStufe}, eine Wahl, nicht umkehrbar (docs/naturecke.md).`, '', tabelle(['Wahl', 'Kosten', 'Wirkung'], [
      ['schützen', euro(n.schuetzen.kosten), `+${zahl(n.schuetzen.anker)} Anker für jeden Gast, der einen Abend in der Saison im Hafen lag`],
      ['bebauen', euro(n.bebauen.kosten), `je Abend in der Saison ${n.bebauen.grund.map((g, i) => [i, g]).filter(([i]) => i >= n.abStufe).map(([i, g]) => `Stufe ${i}: ${euro(g)}`).join(', ')}, plus ${euro(n.bebauen.jeGast)} je Gastboot im Hafen`],
    ]), '');
  }
  t.push('## Services', '', tabelle(['Service', 'Stufe', 'Name', 'ab Hafenstufe', 'Kosten', 'Mindestruf', 'Wirkung'], SERVICES.flatMap((s) =>
    s.stufen.map((st, i) => [i === 0 ? s.name : '', i + 1, st.name, st.abStufe ?? s.abStufe, euro(st.kosten), st.ruf != null ? zahl(st.ruf) : '-',
      wirkungText(st.wirkung) + (st.wirkung.besuch ? `; Besuch alle ${st.wirkung.besuch.alleTage} Tage, ${euro(st.wirkung.besuch.einnahme)}` : '')]))), '');
  if (E.jugendtraining) {
    const j = E.jugendtraining;
    t.push('## Jugendtraining', '', tabelle(['Was', 'Wert'], [
      ['braucht', Object.keys(j.braucht).map((k) => SERVICES.find((s) => s.id === k)?.name ?? k).join(' und ')],
      ['Trainingstage', `jeden ${j.alle}. Saisontag ab dem ${j.ersterTag}.; nicht bei Sturm, Starkwind oder Regatta`],
      ['Zeit', `ins Wasser bei ${zahl(j.beginn)} des Tages, ohne Bild ${zahl(j.dauer)} des Tages draußen`],
      ['Trainerboot', `${j.trainerboot.modell}, ${zahl(j.trainerboot.laenge)} m, braucht eine Box für den Tag`],
      ['Belohnung', `+${zahl(j.ruf)} Anker für jeden Gast im Hafen, Beitrag ${j.gruppe.map((g) => euro(g.beitrag)).join(' / ')}`],
      ['Gruppe je Ausbau', j.gruppe.map((g, i) => `${i + 1}: ${g.optis} Optis${g.jollen ? ` und ${g.jollen} Jollen` : ''}`).join('; ')],
    ]), '');
  }
  t.push('## Ereignisse', '', tabelle(['Ereignis', 'ab Stufe', 'alle Tage', 'Dauer', 'Saison', 'Wirkung'], EVENTS.map((e) => [
    e.title, e.stage, e.every, e.duration, e.season.join(' bis '), wirkungText(e.mods)])), '');
  return t.join('\n');
}

// ------------------------------------------------------------------ Aufruf
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes('--tabellen')) console.log(tabellen());
  else if (args.includes('--schreiben')) { fs.writeFileSync(ZAHLEN_DATEI, tabellen() + '\n'); console.log(`geschrieben: ${path.relative(ROOT, ZAHLEN_DATEI)}`); }
  else {
    const f = pruefeZahlen();
    if (f.length) { console.error('Zahlenfehler:\n- ' + f.join('\n- ')); process.exit(1); }
    console.log('Zahlen in Ordnung.');
  }
}
