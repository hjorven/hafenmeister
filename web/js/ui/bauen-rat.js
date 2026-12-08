// Reine Rechenteile fuer ui/bauen.js (ohne DOM und Three.js, damit tests/bauen.test.mjs sie pruefen kann):
// Wirkung eines Services als Satz und die Wahl des naechsten sinnvollen Schritts.
import { ECONOMY } from '../data/economy.js';
import { WUNSCH_TEXTE } from '../data/wuensche-texte.js';
import { tr } from '../i18n.js';

export const euro = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;
export const num1 = (n) => n.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// Namen aller Wünsche, auch der Angebote an Land (P19), aus data/wuensche-texte.js
export const WUNSCH = Object.fromEntries(Object.entries(WUNSCH_TEXTE).map(([k, t]) => [k, t.mit]));
export const WUNSCH_KURZ = Object.fromEntries(Object.entries(WUNSCH_TEXTE).map(([k, t]) => [k, t.kurz]));
export const FREI = {
  allesKassieren: tr('Der Knopf „Kassieren“ streicht alle Münzen auf einmal ein. Bis dahin streichst du jede Münze selbst.'),
  vorschau: tr('Funk: Du siehst die nächsten drei Boote mit Größe, Ankunftszeit und Wünschen.'),
  anmeldung: tr('Morgens melden sich ein bis zwei Boote per Funk an. Hältst du ihnen eine Box frei, fahren sie direkt hinein und zahlen einen Bonus.'),
  sofortKassieren: tr('Der Automat kassiert das Liegegeld kleiner und mittlerer Boote (S, M) selbst, sobald sie festgemacht haben. Große Boote zahlen persönlich: Holst du ihre Münze ab, gibt es Trinkgeld.'),
  vorschlag: tr('Das Büro schlägt für jedes Boot die beste Box vor (goldene Raute). Ein Tipp auf „Vorschlag annehmen“ genügt.'),
  nebenkosten: tr('Das Büro rechnet Strom, Wasser und Duschen ab: Auf jedes Liegegeld kommen {round} % dazu.', { round: Math.round((ECONOMY.hafenbuero?.nebenkosten?.anteil ?? 0) * 100) }),
  automatik: tr('Das Büro weist Standardboote selbst zu, je Größe abschaltbar. Mehrrumpfboote, große Schiffe, Sondergäste und Boote, für die nur eine Box passt, bleiben bei dir: Über ihnen schwebt eine orange Raute.'),
  vorspulen3: tr('Dreifach vorspulen.'),
};

// Wirkung eines Services in einem Satz, aus den Feldern in data/economy.js
export function wirkungText(w = {}) {
  const t = [];
  if (w.proTag) t.push(tr('bringt {euro} pro Saisontag', { euro: euro(w.proTag) }));
  // Auslastung (P23 F5): je mehr Crews im Hafen, desto mehr Kunden
  if (w.kunden) t.push(w.kunden.anteil >= 1 ? tr('jede Crew im Hafen kauft für etwa {euro}', { euro: euro(Math.round(w.kunden.anteil * w.kunden.preis)) }) : tr('{round} von 100 Crews im Hafen kaufen für {euro}', { round: Math.round(w.kunden.anteil * 100), euro: euro(w.kunden.preis) }));
  if (w.dienst) t.push(tr('{round} % der passenden Gäste bleiben {x} länger und zahlen {euro}', { round: Math.round(w.dienst.anteil * 100), x: w.dienst.naechte === 1 ? tr('eine Nacht') : tr('{naechte} Nächte', { naechte: w.dienst.naechte }), euro: euro(w.dienst.preis) }));
  if (w.trailer) t.push(tr('etwa {anzahl} Trailerboote am Tag zahlen je {euro} Slipgebühr', { anzahl: w.trailer.anzahl, euro: euro(w.trailer.preis) }));
  if (w.abendgaeste) t.push(tr('abends kommen etwa {anzahl} Gäste aus dem Ort', { anzahl: w.abendgaeste.anzahl }));
  for (const [k, f] of Object.entries(w.gaeste ?? {})) if (f > 1) t.push(tr('{round} % mehr Boote der Größe {k}', { round: Math.round((f - 1) * 100), k }));
  if (w.hafengeld?.segel > 1) t.push(tr('Segelboote zahlen {round} % mehr Hafengeld', { round: Math.round((w.hafengeld.segel - 1) * 100) }));
  if (w.winter?.proTag) t.push(tr('im Winter {euro} pro Tag', { euro: euro(w.winter.proTag) }));
  // Tagesgaeste bekommen bewusst keine eigene Zahl (Entscheidung Jorven 2026-11-11)
  if (w.tagesgaeste) t.push(tr('verdient mit, wenn große Schiffe Tagesgäste bringen'));
  if (w.sturmschutz) t.push(tr('hilft bei Sturm, der Ruf leidet nicht'));
  if (w.regatta) t.push(tr('macht Regatten möglich'));
  // Jugendtraining (P39): Optis und Jollen segeln an festen Tagen aus, wenn auch die Slipanlage steht
  if (w.jugend && ECONOMY.jugendtraining) t.push(tr('mit Slipanlage segelt jeden {alle}. Tag die Jugend mit {jugend} Booten aus dem Hafen', { alle: ECONOMY.jugendtraining.alle, jugend: w.jugend }));
  if (!t.length) return '';
  const s = t.join(', ');
  return s[0].toUpperCase() + s.slice(1) + '.';
}

export const leer = () => ({ weg: 0, offen: {}, belegt: 0, plaetze: 0, abend: false });

/**
 * Naechster sinnvoller Schritt aus der Lage. Reine Funktion, damit sie ohne Browser testbar ist.
 * lage = { geld, eintraege, bedarf, stufe: { goal, ok, guests, reputation, missing } }
 * Liefert { text, ziel, leistbar } oder null.
 */
export function waehleSchritt({ geld, eintraege, bedarf, stufe, region = null, geschenk = null }) {
  // keinRat: nie als naechsten Schritt vorschlagen (Rueckbau einer Doppelbox, P59)
  const offen = eintraege.filter((e) => !e.gesperrt && !e.keinRat);
  // geschenk: Schluessel des ersten Bauwerks, dessen Geld beim Oeffnen des Baumenues geschenkt wird
  // (ui/bauen.js startGeschenk, Roadmap J4). Es gilt als leistbar, sonst raet die Tafel zum Sparen.
  const leistbar = (e) => e.key === geschenk || e.kosten <= geld;
  const guenstigste = (liste) => [...liste].sort((a, b) => (leistbar(b) - leistbar(a)) || a.kosten - b.kosten)[0];
  // Bei Platzmangel: von dem, was sich leisten laesst, das mit den meisten Plaetzen
  const meistePlaetze = (liste) => [...liste].sort((a, b) => (leistbar(b) - leistbar(a)) || (leistbar(a) ? b.plaetzeNeu - a.plaetzeNeu : 0) || a.kosten - b.kosten)[0];
  const mit = (e, text) => ({
    text: e.key === geschenk ? tr('{text} Das erste Bauwerk ist geschenkt.', { text }) : leistbar(e) ? text : tr('{text} Noch {euro} sparen.', { text, euro: euro(e.kosten - geld) }),
    ziel: e.key, leistbar: leistbar(e),
  });

  // 1. Ausbaustufe bereit (bei Bauabschnitten reicht das Geld fuer den naechsten Abschnitt)
  const ausbau = eintraege.find((x) => x.key === 'hafen:stufe');
  const zielErreicht = stufe?.ok || ausbau?.begonnen || (ausbau?.gesamt && (stufe?.missing ?? []).every((m) => m === 'money'));
  if (ausbau && !ausbau.gesperrt && zielErreicht && leistbar(ausbau)) {
    return { text: tr('Alles bereit: {x} bauen.', { x: ausbau.gesamt ? ausbau.name : stufe?.goal?.name ?? tr('nächste Ausbaustufe') }), ziel: ausbau.key, leistbar: true };
  }
  // Geschenktes erstes Bauwerk geht allem anderen vor (kostet nichts, Gäste wünschen es sich; Einzeltest 14.11.)
  const g = geschenk && offen.find((e) => e.key === geschenk);
  if (g) return { text: tr('{name} bauen. Das erste Bauwerk ist geschenkt.', { name: g.name }), ziel: g.key, leistbar: true };
  // 2a. Zu flach (P29): Boote fuhren weiter, obwohl an einem ausgebaggerten Steg ein Platz frei gewesen waere
  const tief = offen.filter((e) => e.baggern && (e.vermisst ?? 0) >= 2).sort((a, b) => b.vermisst - a.vermisst || a.kosten - b.kosten)[0];
  if (tief && (tief.vermisst >= 3 || leistbar(tief))) {
    return mit(tief, tr('Zuletzt {vermisst} Boote mit zu viel Tiefgang weitergefahren. {name} hilft.', { vermisst: tief.vermisst, name: tief.name }));
  }
  // 2. Kein Platz: Boote weggeschickt oder Hafen fast voll
  // Bojenfeld (P36, ueberlauf) nur, wenn es keinen Steg mehr zu bauen gibt
  const stegeAlle = offen.filter((e) => e.art === 'steg' && !e.nachruesten);
  const stege = stegeAlle.some((e) => !e.ueberlauf) ? stegeAlle.filter((e) => !e.ueberlauf) : stegeAlle;
  const voll = bedarf.plaetze > 0 && bedarf.belegt / bedarf.plaetze >= 0.85;
  if (stege.length && (bedarf.weg >= 2 || voll)) {
    const e = meistePlaetze(stege);
    const grund = bedarf.weg >= 2 ? tr('Zuletzt {weg} Boote weitergefahren.', { weg: bedarf.weg }) : tr('Abends {belegt} von {plaetze} Plätzen belegt.', { belegt: bedarf.belegt, plaetze: bedarf.plaetze });
    return mit(e, tr('{grund} {name} bringt {x}.', { grund, name: e.name, x: e.plaetzeNeu === 1 ? tr('einen Platz') : tr('{plaetzeNeu} Plätze', { plaetzeNeu: e.plaetzeNeu }) }));
  }
  // 3. Wuensche der Gaeste offen
  const wuensche = Object.entries(bedarf.offen).filter(([, n]) => n >= 2).sort((a, b) => b[1] - a[1]);
  for (const [w, n] of wuensche) {
    const e = offen.find((x) => x.wunsch === w);
    if (e) return mit(e, tr('{n} Gäste wollten {x}. {name} hilft.', { n, x: WUNSCH[w] ?? w, name: e.name }));
  }
  // 4. Grundversorgung fehlt ganz
  const basis = offen.find((e) => e.art === 'versorgung' && e.stufeNeu === 1 && e.wunsch !== 'strom');
  if (basis) return mit(basis, tr('Gäste wünschen sich {x}. {name} bauen.', { x: WUNSCH[basis.wunsch] ?? basis.name, name: basis.name }));
  // 5. Ziel der Ausbaustufe
  if (stufe?.goal) {
    const e = eintraege.find((x) => x.key === 'hafen:stufe');
    const name = stufe.goal.name ?? tr('nächsten Ausbaustufe');
    if (e?.gesperrt?.startsWith('Baustelle')) return { text: tr('Baustelle: {name} wird über Nacht gebaut.', { name: e.name }), ziel: e.key, leistbar: false };
    if (e?.begonnen) return { text: tr('Noch {euro} sparen für {name}.', { euro: euro(e.kosten - geld), name: e.name }), ziel: e.key, leistbar: false };
    if (stufe.missing.includes('guests')) return { text: tr('Noch {x} zufriedene Gäste bis zum {name}.', { x: stufe.goal.guests - stufe.guests, name }), ziel: e?.key ?? null, leistbar: false };
    if (stufe.missing.includes('reputation')) {
      const w = wuensche[0];
      // Ohne offenen Wunsch hilft ein nachgeruesteter Steg (P30), wenn er sich leisten laesst
      const nr = w ? null : offen.filter((x) => x.hebtNote && leistbar(x)).sort((a, b) => a.kosten - b.kosten)[0];
      if (nr) return { text: tr('Ruf {num1} nötig für {name}. {name2} heben die Bewertungen.', { num1: num1(stufe.goal.reputation), name, name2: nr.name }), ziel: nr.key, leistbar: true };
      const tipp = w ? tr(' Gäste vermissen {x}.', { x: WUNSCH[w[0]] }) : tr(' Wünsche der Gäste erfüllen hilft.');
      return { text: tr('Ruf {num1} nötig für {name}.{tipp}', { num1: num1(stufe.goal.reputation), name, tipp }), ziel: e?.key ?? null, leistbar: false };
    }
    if (e?.gesamt && zielErreicht) return { text: tr('Noch {euro} sparen für {name}.', { euro: euro(e.kosten - geld), name: e.name }), ziel: e.key, leistbar: false };
    if (stufe.missing.includes('money')) return { text: tr('Noch {euro} sparen für {name}.', { euro: euro(stufe.goal.cost - geld), name }), ziel: e?.key ?? null, leistbar: false };
  }
  // Letzte Stufe: das Abschlussziel der Region geht Kleinkram vor
  // (geschafft: kein Hinweis hier, damit Neues wie die Läden der Hafenstadt noch vorgeschlagen wird;
  // ui/bauen.js zeigt "fertig ausgebaut" nur, wenn es sonst nichts gibt)
  const rs = region?.done || region?.ok ? null : regionsSchritt(region);
  if (rs) return rs;
  // 6. Etwas Neues, das sich leisten laesst
  const neu = offen.filter((e) => leistbar(e)).sort((a, b) => a.kosten - b.kosten)[0];
  if (neu) return { text: neu.key === geschenk ? tr('{name} bauen. Das erste Bauwerk ist geschenkt.', { name: neu.name }) : tr('Neu im Bauplan: {name} für {euro}.', { name: neu.name, euro: euro(neu.kosten) }), ziel: neu.key, leistbar: true };
  const spar = guenstigste(offen);
  if (spar) return mit(spar, tr('Als Nächstes: {name}.', { name: spar.name }));
  return null;
}

// Letzte Stufe, nichts mehr zu bauen: das Abschlussziel der Region (sim.regionGoal) als Hinweis
export function regionsSchritt(rg) {
  if (!rg?.active) return null;
  if (rg.done || rg.ok) return { text: tr('Dein Hafen ist fertig ausgebaut. Genieß den Trubel.'), ziel: null, leistbar: false };
  const g = rg.goal ?? {};
  if (rg.missing.includes('berths')) return { text: tr('Noch {openBerths} {x} bauen, dann ist der Hafen komplett.', { openBerths: rg.openBerths, x: rg.openBerths === 1 ? tr('Platz') : tr('Plätze') }), ziel: null, leistbar: false };
  if (rg.missing.includes('bigVisits')) {
    const n = (g.bigVisits || 0) - (rg.visits || 0);
    return { text: tr('Noch {n} {x} großer Schiffe bis zum Abschluss. Kreuzfahrtschiffe und Flottenbesuche zählen.', { n, x: n === 1 ? tr('Besuch') : tr('Besuche') }), ziel: null, leistbar: false };
  }
  if (rg.missing.includes('reputation')) return { text: tr('Ruf {num1} erreichen: Wünsche der Gäste erfüllen.', { num1: num1(g.reputation) }), ziel: null, leistbar: false };
  return null;
}

// Hinweis im Baumenü vor dem Stufenausbau (Roadmap D4): was mit Booten auf umgebauten Plätzen passiert
export function umbauText(p) {
  if (!p) return null;
  const gone = p.gone?.length || 0;
  const gaeste = p.guests?.length || 0;
  const fest = p.fixed?.length || 0;
  const umlegen = p.moving?.length || 0;
  if (!gone && !umlegen) return null;
  const t = [];
  if (gone) t.push(tr('Beim Umbau fallen {x} weg.', { x: gone === 1 ? tr('ein Platz') : tr('{gone} Plätze', { gone }) }));
  if (gaeste) t.push(tr('{x} vorher ab und {x2} noch.', { x: gaeste === 1 ? tr('Ein Gast reist') : tr('{gaeste} Gäste reisen', { gaeste }), x2: gaeste === 1 ? 'zahlt' : 'zahlen' }));
  if (fest) t.push(tr('{x} auf einen freien Platz um.', { x: fest === 1 ? tr('Ein Dauerlieger zieht') : tr('{fest} feste Boote ziehen', { fest }) }));
  if (umlegen) t.push(tr('{x} in eine passende Box um.', { x: umlegen === 1 ? tr('Ein Boot legt') : tr('{umlegen} Boote legen', { umlegen }) }));
  if (gone && !gaeste && !fest && !umlegen) t.push(tr('Gerade liegt dort niemand.'));
  return t.join(' ');
}
