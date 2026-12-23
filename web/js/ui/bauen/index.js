// Bauen mit Vorschau: Baumodus, Umrisse, Geisterbild, Bestaetigen und der Hinweis "Als Naechstes".
//
// Ablauf (docs/bauen.md):
//   1. #btn-build oeffnet den Baumodus: Zeit haelt an, die Kamera zeigt den ganzen Hafen, alle
//      freien Bauplaetze tragen ein Preisschild. Versorgung ohne Gebaeude bekommt einen Umriss an Land.
//   2. Die Bauliste hat vier Reiter: Liegeplaetze, Versorgung, Angebote, Hafen.
//   3. Eintrag oder Bauplatz antippen: Kamera faehrt hin, das Bauwerk steht als Geisterbild da, die
//      Karte zeigt Preis, Nutzen und was die Gaeste zuletzt vermisst haben. Erst "Bauen fuer ..." kauft.
//   4. Ueber dem Bauen-Knopf steht immer genau ein naechster sinnvoller Schritt.
//
// Schnittstelle:
//   game.bauen.oeffnen(reiter?)   Baumodus mit Liste
//   game.bauen.vorschau(key)      Vorschau eines Eintrags, key z. B. 'steg:a-haken', 'versorgung:wc',
//                                 'angebot:bootsverleih', 'hafen:buero', 'hafen:stufe'
//   game.bauen.schliessen()
//   game.bauen.eintraege()        alle Eintraege der aktuellen Lage (auch gesperrte der naechsten Stufe)
//   game.bauen.naechsterSchritt() { text, ziel, leistbar } oder null
//   game.bauen.bedarf()           was die Gaeste zuletzt vermisst haben { weg, offen: { wc: 3 }, belegt, plaetze }
//   game.bauen.anbieten(fn, { rang })  Andockstelle (Welle 2, W2-01): ein Feature meldet seine Einträge
//                                 selbst an. fn(hilfe) gibt eine Liste von Einträgen zurück (Form wie unten),
//                                 hilfe = { stufe, bedarf(), plaetzeOrt(ids), gastPlaetze() }. rang ordnet
//                                 die Gruppe in die Liste ein (RANG unten, ohne Angabe vor der Ausbaustufe).
//                                 Gibt eine Funktion zum Abmelden zurück.
// Ereignisse: bauen:offen, bauen:zu, bauen:vorschau { key }, bauen:gebaut { key, name, kosten, ort }
//
// Ein Eintrag: { key, art ('steg'|'versorgung'|'angebot'|'hafen'|'deko'), id, name, kosten, gesperrt,
//   kurz, nutzen: [Sätze], ort?: () => { x, z, y?, breite, plaetze?, gebaeude?, neu? }, geist?: () => Object3D,
//   bedarf?: () => Satz|null, kaufen: () => { ok, geldFehlt? }, ohneSchild?, keinRat?, endgueltig?, knopf?,
//   warnung?, fertigTitel?, fertigText?, auswahl?, wunsch?, stufeNeu?, plaetzeNeu?, hebtNote?, vermisst? }
//
// Dateien (Welle 2: die frühere Datei ui/bauen.js geteilt, W2-01):
//   index.js      Einstieg, Zustand, Andockstelle anbieten, Bedarf, Sparziel, Hinweis "Als Nächstes",
//                 Öffnen und Schließen, Geschenk, Ereignisse, Takt                       (W2-16)
//   eintraege.js  Einträge des Kerns und Sammeln der angemeldeten Einträge                (W2-16)
//   liste.js      Karte mit Reitern und Liste, Layout, Schalter der Leitstelle           (W2-15)
//   stil.js       Stil der Baukarte                                                      (W2-15)
//   vorschau.js   Vorschau, Geist, Umrisse, Bestätigen, Rückgängig, Effekte              (W2-16)
//   ort.js        Kamera und Ort beim Bauen, Preisschilder über den Bauplätzen           (W2-16)
//   ausbau.js     Ausbau in Bauabschnitten, Baustelle                                    (W2-16)
//   hilfen.js     el(), U
// Die Teile teilen sich den Zustand über das Objekt bau (offen, reiter, aktiv, meldung, fertig,
// tippZiel, gefuehrt, suedGrenze) und rufen sich über bau.<funktion>() auf.
//
// Gekauft wird nur ueber die Spielregeln (game.sim) und Services (game.services.bauen), die Preise
// kommen aus data/economy.js. Dieses Modul rechnet keine Zahlen selbst.

import { euro, leer, waehleSchritt, regionsSchritt } from '../bauen-rat.js';
import { einFenster } from '../fenster.js';
import { el, RANG } from './hilfen.js';
import { stil } from './stil.js';
import { eintraegeTeil } from './eintraege.js';
import { vorschauTeil } from './vorschau.js';
import { ortTeil } from './ort.js';
import { ausbauTeil } from './ausbau.js';
import { listeTeil } from './liste.js';

export function init(game) {
  const card = document.getElementById('card');
  const buildBtn = document.getElementById('btn-build');
  const root = document.getElementById('game') ?? document.body;
  if (!card || !buildBtn) return;
  const THREE = game.THREE;
  stil();
  // Kreativmodus (P45, features/kreativ.js): alles kostenlos, Ausbau ohne Ziele und ohne Bauabschnitte
  const kreativ = () => game.sim?.state?.modules?.kreativ?.an === true;
  const kasseText = (geld) => (kreativ() ? 'Kreativ: alles frei' : `Kasse ${euro(geld)}`);
  const preisText = (k) => (kreativ() ? 'frei' : euro(k));
  // ------------------------------------------------------------------ Bedarf der letzten Tage (Speicher)
  // Liegt im Spielstand unter modules.bauen, damit ein geladener Hafen weiss, was fehlte.
  const speicher = () => {
    const st = game.sim?.state;
    if (!st) return null;
    st.modules ||= {};
    st.modules.bauen ||= { heute: leer(), gestern: leer() };
    st.modules.bauen.heute ||= leer();
    st.modules.bauen.gestern ||= leer();
    return st.modules.bauen;
  };

  // Gemeinsamer Zustand der Teile (siehe Kopf)
  const bau = {
    game, card, buildBtn, root, THREE, rig: game.camera, welt: null, kreativ, kasseText, preisText, speicher,
    offen: false, reiter: 'steg', aktiv: null, meldung: '', fertig: null, tippZiel: null, gefuehrt: null, suedGrenze: null,
  };
  // 3D-Gruppe für Geist, Umrisse, Baustelle und Effekte
  bau.welt = new THREE.Group();
  bau.welt.name = 'bauen';
  game.scene.add(bau.welt);

  // ------------------------------------------------------------------ Andockstelle: Einträge anmelden
  const angebote = [];
  function anbieten(fn, { rang = RANG.neu } = {}) {
    const a = { fn, rang, nr: angebote.length };
    angebote.push(a);
    angebote.sort((x, y) => x.rang - y.rang || x.nr - y.nr);
    return () => { const i = angebote.indexOf(a); if (i >= 0) angebote.splice(i, 1); };
  }
  bau.angebote = angebote;
  // ------------------------------------------------------------------ Bedarf der letzten Tage
  // Liegt im Spielstand unter modules.bauen, damit ein geladener Hafen weiss, was fehlte.
  function bedarf() {
    const s = speicher();
    if (!s) return leer();
    // Abends gilt schon der heutige Tag, tagsueber der gestrige (plus was heute schon weiterfuhr)
    const b = s.heute.abend ? s.heute : s.gestern;
    // Wuensche werden beim Anlegen und jeden Morgen geprueft (sim.js chargeFee): heute zaehlt mit
    const offen = { ...b.offen };
    for (const [w, n] of Object.entries(s.heute.offen)) offen[w] = Math.max(offen[w] ?? 0, n);
    const wegGr = { ...(b.wegGr ?? {}) };
    for (const [k, n] of Object.entries(s.heute.wegGr ?? {})) wegGr[k] = Math.max(wegGr[k] ?? 0, n);
    return { ...b, weg: Math.max(b.weg, s.heute.weg), offen, wegGr };
  }
  // Größe der weggefahrenen Boote (W2-15, Rat "Als Nächstes" empfiehlt Plätze für diese Größe):
  // Beim Wegfahren ist das Boot schon aus dem Spielstand, darum die Größe bei der Ankunft merken.
  const ankunftGroesse = new Map();
  game.on('sim:arrived', (e) => {
    const b = game.sim?.state?.boats?.[e?.boatId];
    if (b?.size) ankunftGroesse.set(e.boatId, b.size);
    if (ankunftGroesse.size > 400) ankunftGroesse.delete(ankunftGroesse.keys().next().value);
  });
  game.on('sim:turnedAway', (e) => {
    const s = speicher();
    if (!s || e?.reason === 'dismissed' || e?.reason === 'winter' || e?.reason === 'spaet') return;
    s.heute.weg++;
    const gr = e.guest?.size ?? ankunftGroesse.get(e.boatId);
    if (gr) { s.heute.wegGr ||= {}; s.heute.wegGr[gr] = (s.heute.wegGr[gr] ?? 0) + 1; }
    ankunftGroesse.delete(e.boatId);
  });
  game.on('sim:feeReady', (e) => {
    const s = speicher();
    const boot = game.sim?.state?.boats?.[e?.boatId];
    if (!s || !boot?.wishes) return;
    // Je Boot und Tag nur einmal zählen (W2-16, Welle 1 speichern C9: nach dem Neuladen meldete ein Boot sein
    // Hafengeld noch einmal, der Zähler offener Wünsche stieg ohne Spielzeit)
    s.heute.gezaehlt ||= [];
    if (s.heute.gezaehlt.includes(boot.id)) return;
    s.heute.gezaehlt.push(boot.id);
    const erfuellt = new Set(e.wishesMet ?? []);
    for (const w of boot.wishes) if (!erfuellt.has(w)) s.heute.offen[w] = (s.heute.offen[w] ?? 0) + 1;
  });
  game.on('sim:evening', () => {
    const s = speicher();
    const sim = game.sim;
    if (!s || !sim) return;
    s.heute.abend = true;
    s.heute.belegt = sim.mooredBoats().filter((b) => !b.stationed).length;
    s.heute.plaetze = bau.gastPlaetze().length;
  });
  game.on('day:start', () => {
    const s = speicher();
    if (!s) return;
    s.gestern = s.heute;
    s.heute = leer();
  });


  eintraegeTeil(bau);
  vorschauTeil(bau);
  ausbauTeil(bau);
  ortTeil(bau);
  listeTeil(bau);
  const rig = bau.rig;

  // Erstes Bauwerk geschenkt (siehe startGeschenk)
  const GESCHENK_KEY = 'versorgung:wc';
  function naechsterSchritt() {
    const sim = game.sim;
    if (!sim?.state || kreativ()) return null;   // Kreativmodus: kein Rat zum Sparen und Ausbauen
    const adv = sim.canAdvanceStage();
    const spar = sparSchritt(sparziel(), sim.state.money);
    if (spar) return spar;
    const region = sim.regionGoal?.();
    const r = waehleSchritt({ geld: sim.state.money, eintraege: bau.eintraege(), bedarf: bedarf(), stufe: adv.goal ? adv : null, region, geschenk: geschenkOffen() ? GESCHENK_KEY : null });
    return r ?? regionsSchritt(region);
  }

  // ------------------------------------------------------------------ Sparziel (P18, D7)
  // Was man sich noch nicht leisten kann, laesst sich anheften: Balken am Geld, Schild am Bauplatz,
  // "Als Naechstes" zeigt den Stand. Gebaut oder nicht mehr im Bauplan: das Sparziel faellt weg.
  function sparziel() {
    const key = speicher()?.sparziel;
    if (!key) return null;
    const e = bau.eintraege().find((x) => x.key === key);
    if (!e) { speicher().sparziel = null; return null; }
    return e;
  }
  function setzeSparziel(key) {
    const s = speicher();
    if (!s) return;
    s.sparziel = s.sparziel === key ? null : key;
    game.audio?.sfx?.(s.sparziel ? 'auswahl' : 'abbrechen');
    game.emit('bauen:sparziel', { key: s.sparziel });
    zeigeSparziel();
    bau.zeichne();
    setzeTipp();
  }
  function sparSchritt(e, geld) {
    if (!e || e.gesperrt) return null;
    if (e.kosten <= geld) return { text: `Sparziel erreicht: ${e.name} bauen.`, ziel: e.key, leistbar: true };
    const pct = Math.floor((geld / e.kosten) * 100);
    return { text: `Sparziel ${e.name}: noch ${euro(e.kosten - geld)} (${pct} %).`, ziel: e.key, leistbar: false };
  }
  const sparBalken = el('span', { class: 'bau-sparbalken', hidden: true, 'aria-hidden': 'true' }, el('span'));
  const sparSchild = el('button', { type: 'button', class: 'bau-schild bau-sparschild', hidden: true, tabindex: '-1',
    onclick: (ev) => { ev.stopPropagation(); const k = speicher()?.sparziel; if (k) bau.vorschau(k); } });
  root.append(sparSchild);
  let sparErreicht = false;
  function zeigeSparziel() {
    const e = sparziel();
    const geld = game.sim?.state?.money ?? 0;
    const status = document.getElementById('money')?.closest('.hm-status') ?? document.getElementById('money')?.parentElement;
    if (status && sparBalken.parentElement !== status) status.append(sparBalken);
    sparBalken.hidden = !e;
    sparSchild.hidden = !e;
    if (!e) { sparErreicht = false; return; }
    const anteil = Math.min(1, geld / e.kosten);
    sparBalken.firstChild.style.width = `${Math.round(anteil * 100)}%`;
    sparBalken.classList.toggle('voll', anteil >= 1);
    sparBalken.title = `Sparziel ${e.name}: ${euro(Math.min(geld, e.kosten))} von ${euro(e.kosten)}`;
    sparSchild.replaceChildren(el('span', { class: 'bau-schild-name' }, `Sparziel: ${e.name}`), el('span', { class: 'bau-schild-preis' }, `${euro(Math.min(geld, e.kosten))} von ${euro(e.kosten)}`));
    sparSchild.classList.toggle('empfohlen', anteil >= 1);
    if (anteil >= 1 && !sparErreicht && !e.gesperrt) game.audio?.sfx?.('fertig');
    sparErreicht = anteil >= 1;
  }

  // ------------------------------------------------------------------ Hinweis "Als Naechstes"
  const tipp = el('button', { type: 'button', class: 'bau-tipp', id: 'bau-tipp', hidden: true });
  root.append(tipp);
  tipp.addEventListener('click', () => {
    if (bau.tippZiel) bau.vorschau(bau.tippZiel); else oeffnen();
  });
  function setzeTipp() {
    const n = naechsterSchritt();
    bau.tippZiel = n?.ziel ?? null;
    buildBtn.classList.toggle('bau-punkt', !!n?.leistbar);
    const imEinstieg = !!game.einstieg?.schritt?.();
    const aus = !n || bau.offen || buildBtn.hidden || document.body.classList.contains('card-open') || imEinstieg || document.body.classList.contains('foto') || !!game.winter?.offen?.();
    // Jorven 14.11.: Der Hinweis verdeckte zu viel. Er ist eine Zeile und steht nur kurz, wenn ein neues
    // Ziel dran ist (tippZiel wechselt); danach erinnert nur der Punkt am Bauen-Knopf (bau-punkt).
    const schluessel = n?.ziel ?? n?.text ?? '';
    if (schluessel !== tippSchluessel) {
      tippSchluessel = schluessel;
      tippTimer?.();
      tippTimer = null;
      tippAbgelaufen = false;
    }
    tipp.hidden = aus || tippAbgelaufen;
    if (tipp.hidden) return;
    // Die Zeit läuft erst, wenn der Hinweis wirklich zu sehen ist
    // (wartet er am Meldeplatz hinter einer anderen Meldung, Klasse .zurueck, läuft sie nicht: sonst war
    // er nach dem ersten Bauwerk hinter dem Erfolg "Grundstein" schon abgelaufen, bevor man ihn sah)
    if (!tippTimer) {
      let rest = TIPP_DAUER;
      tippTimer = game.uiTakt((dt) => {
        if (tipp.hidden || tipp.classList.contains('zurueck')) return;
        rest -= dt * 1000;
        if (rest > 0) return;
        tippTimer?.();
        tippTimer = () => {};   // abgelaufen: kein neuer Takt, bis ein neues Ziel dran ist
        tippAbgelaufen = true;
        tipp.hidden = true;
      }, { alle: 0.25 });
    }
    tipp.replaceChildren(el('span', { class: 'bau-tipp-titel' }, 'Als Nächstes'), el('span', { class: 'bau-tipp-text' }, n.text));
    tipp.title = `Als Nächstes: ${n.text}`;
    platziereTipp();
  }
  const TIPP_DAUER = 8000;
  let tippSchluessel = null;
  let tippTimer = null;   // abmelden des UI-Takts (game.uiTakt), solange der Hinweis läuft
  let tippAbgelaufen = false;
  function platziereTipp() {
    if (tipp.hidden) return;
    const b = buildBtn.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    // Pfeil zeigt auf den Knopf: Knopf rechts (PC) oder links (Handy, Daumen)
    const links = b.left + b.width / 2 < r.left + r.width / 2;
    tipp.classList.toggle('links', links);
    tipp.style.left = links ? `${Math.max(8, Math.round(b.left - r.left))}px` : '';
    tipp.style.right = links ? '' : `${Math.max(8, Math.round(r.right - b.right))}px`;
    tipp.style.bottom = `${Math.round(r.bottom - b.top + 10)}px`;
    // Nicht auf andere Felder der unteren Leiste legen (Zeit am Handy): sonst darueber
    const t = tipp.getBoundingClientRect();
    let oben = b.top;
    for (const e of document.querySelectorAll('#hud-bottom .hm-px, #hud-bottom button')) {
      if (e === buildBtn || buildBtn.contains(e) || !e.offsetParent) continue;
      const o = e.getBoundingClientRect();
      if (o.width && o.left < t.right && o.right > t.left) oben = Math.min(oben, o.top);
    }
    if (oben < b.top) tipp.style.bottom = `${Math.round(r.bottom - oben + 10)}px`;
  }

  let warPausiert = false;
  // Zeit steht im Baumenü (W2-16, Welle 1 pc C5): Leertaste, F oder die Zeitknöpfe lassen sie nicht mehr
  // hinter der Vorschau laufen (Rückgängig und "Kasse danach" rechnen damit). Der Wunsch wird gemerkt:
  // Nach dem Schließen läuft die Zeit, ein kurzer Hinweis sagt das.
  let zeitWunsch = false;
  let zeitSperre = false;
  const zeitSchild = el('div', { class: 'bau-tipp bau-zeitschild', role: 'status', style: 'display:none' });
  root.append(zeitSchild);
  let zeitSchildAus = null;
  function zeigeZeitSchild() {
    const z = document.getElementById('hm-zeit')?.getBoundingClientRect() ?? buildBtn.getBoundingClientRect();
    const r = root.getBoundingClientRect();
    zeitSchild.textContent = 'Im Baumenü steht die Zeit. Sie läuft weiter, sobald du fertig bist.';
    zeitSchild.style.cssText = `display:grid;left:${Math.max(8, Math.round(z.left - r.left))}px;bottom:${Math.round(r.bottom - z.top + 8)}px;pointer-events:none`;
    zeitSchildAus?.();
    let rest = 3;
    zeitSchildAus = game.uiTakt((dt) => { rest -= dt; if (rest <= 0) { zeitSchild.style.display = 'none'; zeitSchildAus?.(); zeitSchildAus = null; } }, { alle: 0.25 });
  }
  game.on('pause', (p) => {
    if (!bau.offen || p || zeitSperre) return;
    zeitWunsch = true;
    zeitSperre = true;
    game.setPaused?.(true);
    zeitSperre = false;
    zeigeZeitSchild();
  });
  // Bewertungsblasen (ui/gaestebuch.js) im Baumodus aus, sie lagen über den Preisschildern (Welle 1 zr C4)
  const blasen = (an) => { const b = document.getElementById('hm-gb-blasen'); if (b) b.style.visibility = an ? '' : 'hidden'; };
  function oeffnen(r) {
    if (!game.sim?.state) return;
    if (game.sim.selected != null) game.sim.select(null);
    // "Jetzt ausbauen" (Zielbrett) und "Im Baumenü ansehen" öffnen mit Reiter 'hafen': gleich die Vorschau des
    // Ausbaus, ohne Umweg über das Geschenk (W2-16, Welle 1 s01 F7)
    const ausbauDirekt = r === 'hafen' && !bau.offen && bau.eintraege().some((x) => x.key === 'hafen:stufe');
    if (!bau.offen) {
      fensterAuf();
      bau.offen = true;
      warPausiert = game.paused;
      zeitWunsch = false;
      bau.ansichtMerken();
      blasen(false);
      zeitSperre = true;
      if (!game.paused) game.setPaused?.(true);
      zeitSperre = false;
      document.body.classList.add('building');
      buildBtn.setAttribute('aria-pressed', 'true');
      // Die Karte deckt am Handy den Sueden ab: Kamera darf im Baumodus weiter nach Sueden, damit
      // Bauplaetze am Ufer ueber der Karte liegen koennen (beim Schliessen zurueck)
      if (rig?.bounds && bau.suedGrenze == null) { bau.suedGrenze = rig.bounds.maxZ; rig.bounds.maxZ += 140; }
      game.audio?.sfx?.('auswahl');
      game.emit('bauen:offen');
      if (ausbauDirekt) { bau.vorschau('hafen:stufe'); return; }
      // Erstes Bauwerk (Roadmap J4, Ü15): Das Toilettenhaeuschen ist geschenkt, die Vorschau steht gleich offen.
      // Nur über den Bauen-Knopf (ohne Reiter), nicht über "Jetzt ausbauen" und andere Wege mit Reiter.
      if (!r && startGeschenk()) return;
      // Erst wenn die Karte eingefahren ist (Handy: Bottom Sheet mit Uebergang), stimmt ihr Rahmen
      setTimeout(() => { if (bau.offen && !bau.aktiv) bau.uebersicht(); }, 380);
    }
    if (r) bau.reiter = r;
    bau.aktiv = null;
    bau.fertig = null;
    bau.meldung = '';
    bau.entferneGeist();
    bau.zeichne();
  }

  // ------------------------------------------------------------------ Erstes Bauwerk geschenkt
  // Weicher Start (Roadmap Ü15, J4): Wer in Stufe 1 noch keine Toilette hat und das erste Mal baut,
  // bekommt das Geld fuer das Toilettenhaeuschen geschenkt (einmal pro Spielstand, auch nach
  // "Einstieg beenden"). Die Vorschau geht gleich auf, der Knopf "Bauen fuer ..." leuchtet.
  // Gekauft wird trotzdem wie immer: Vorschau ansehen, dann bestaetigen.
  // Gibt es das Geschenk noch? (Rat "Als Naechstes" rechnet damit, damit er nicht zum Sparen raet)
  function geschenkOffen() {
    const s = speicher();
    const st = game.sim?.state;
    if (!s || !st || kreativ() || s.geschenk || st.stage !== 1 || (st.facilities?.wc || 0) > 0) return false;
    const e = bau.eintraege().find((x) => x.key === GESCHENK_KEY);
    return !!e && !e.gesperrt;
  }
  function startGeschenk() {
    if (!geschenkOffen()) return false;
    const s = speicher();
    const st = game.sim.state;
    const e = bau.eintraege().find((x) => x.key === GESCHENK_KEY);
    s.geschenk = e.kosten;
    // Im Tagesabschluss unter "Sonstiges" sichtbar, zaehlt aber nicht als verdientes Geld
    // (Aufstieg, bester Tag und Tagesziele rechnen mit stats.dayIncome und totalIncome)
    game.sim.addIncome(e.kosten, 'sonstiges', 'startgeschenk');
    if (st.stats) {
      st.stats.dayIncome = Math.max(0, (st.stats.dayIncome || 0) - e.kosten);
      st.stats.totalIncome = Math.max(0, (st.stats.totalIncome || 0) - e.kosten);
    }
    bau.gefuehrt = GESCHENK_KEY;
    game.emit('bauen:geschenk', { key: GESCHENK_KEY, betrag: e.kosten });
    bau.vorschau(GESCHENK_KEY);
    return true;
  }

  function schliessen() {
    if (!bau.offen) return;
    bau.gefuehrt = null;
    bau.offen = false;
    bau.aktiv = null;
    bau.fertig = null;
    bau.entferneGeist();
    bau.entferneUmrisse();
    bau.schilderLeeren();
    document.body.classList.remove('building');
    buildBtn.setAttribute('aria-pressed', 'false');
    bau.ansichtZurueck();
    bau.grenzeZurueck();
    blasen(true);
    if (card.classList.contains('bau-karte')) {
      card.classList.remove('bau-karte');
      card.hidden = true;
      card.replaceChildren();
      document.body.classList.remove('card-open');
    }
    if (!warPausiert || zeitWunsch) game.setPaused?.(false);
    zeitWunsch = false;
    zeitSchild.style.display = 'none';
    game.emit('bauen:zu');
    setzeTipp();
  }

  // ------------------------------------------------------------------ Ereignisse
  // Der Bauen-Knopf gehoert jetzt diesem Modul (hud.js ueberlaesst ihn, sobald game.bauen da ist)
  buildBtn.addEventListener('click', () => (bau.offen ? schliessen() : oeffnen()));
  game.on('tap', (e) => {
    const pick = e?.pick;
    if (bau.offen && pick?.type === 'buildsite' && String(pick.id).includes(':')) bau.vorschau(pick.id);
  });
  game.on('ui:cancel', () => { if (bau.offen) schliessen(); });
  const fensterAuf = einFenster(game, 'bauen', () => { if (bau.offen) schliessen(); });
  game.on('sim:select', ({ boatId } = {}) => { if (bau.offen && boatId != null) { bau.offen = false; bau.aktiv = null; bau.entferneGeist(); bau.entferneUmrisse(); bau.schilderLeeren(); card.classList.remove('bau-karte'); document.body.classList.remove('building'); bau.selbstBewegt = true; bau.ansichtZurueck(); bau.grenzeZurueck(); blasen(true); buildBtn.setAttribute('aria-pressed', 'false'); if (!warPausiert || zeitWunsch) game.setPaused?.(false); zeitWunsch = false; } });
  game.on('services:karte', () => { if (bau.offen) schliessen(); });
  let geplant = false;
  game.on('sim:change', () => {
    if (geplant) return;
    geplant = true;
    requestAnimationFrame(() => { geplant = false; if (bau.offen) bau.zeichne(); setzeTipp(); zeigeSparziel(); });
  });
  // Gerät gedreht mit offenem Baumenü (W2-16, Welle 1 code B2): Die Karte wechselt von unten nach rechts,
  // Ausschnitt neu setzen, sobald sie umgezogen ist (Übergang der Karte)
  let drehTimer = 0;
  let altGroesse = '';
  game.on('resize', (g) => {
    platziereTipp();
    if (!bau.offen) return;
    const groesse = `${g?.width}x${g?.height}`;
    const gedreht = altGroesse && groesse !== altGroesse;
    altGroesse = groesse;
    const neu = () => {
      if (!bau.offen) return;
      if (bau.aktiv) bau.zeigeOrt(bau.eintraege().find((x) => x.key === bau.aktiv)?.ort?.());
      else if (!bau.fertig && gedreht) bau.uebersicht();
    };
    neu();
    clearTimeout(drehTimer);
    drehTimer = setTimeout(neu, 420);
  });
  game.on('bauen:offen', () => { altGroesse = `${rig?.screenW}x${rig?.screenH}`; });
  game.on('ready', setzeTipp);
  game.on('einstieg:ende', setzeTipp);   // Hinweis gleich zeigen, sobald der Einstieg vorbei ist
  game.on('winter:karte', setzeTipp);    // Winterpause (features/winter.js) verdeckt sonst den Hinweis
  new MutationObserver(() => setzeTipp()).observe(document.body, { attributes: true, attributeFilter: ['class'] });

  // Animationen laufen auch in der Pause (Baumodus pausiert die Spielzeit)
  let letzte = performance.now();
  game.onTick(() => {
    const jetzt = performance.now();
    const dt = Math.min(0.1, (jetzt - letzte) / 1000);
    letzte = jetzt;
    bau.kameraTakt(dt);
    bau.effekteTakt(dt, jetzt);
    if (bau.offen) bau.setzeSchilder();
    bau.setzeSparSchild();
    // Der Knopf rutscht mit der Leiste (Karte zu), der Hinweis folgt ihm
    if (!tipp.hidden) platziereTipp();
  });

  Object.assign(bau, { bedarf, naechsterSchritt, sparziel, setzeSparziel, zeigeSparziel, setzeTipp, platziereTipp,
    oeffnen, schliessen, geschenkOffen, startGeschenk, tipp, sparSchild });

  const api = {
    oeffnen, schliessen, vorschau: (key) => bau.vorschau(key), eintraege: () => bau.eintraege(), naechsterSchritt, bedarf, anbieten, get offen() { return bau.offen; },
    // Ausbau in Abschnitten: { name, n, fertig, imBau, teile, preis } (preis = naechster Abschnitt) oder null
    ausbau: () => { const a = bau.ausbauStand(); return a ? { name: a.name, n: a.n, fertig: a.fertig, imBau: a.imBau, teile: a.teile, preis: a.teile[Math.min(a.n - 1, a.fertig)] } : null; },
    sparziel: () => speicher()?.sparziel ?? null,
    setzeSparziel: (key) => { if ((speicher()?.sparziel ?? null) !== (key ?? null)) setzeSparziel(key ?? speicher()?.sparziel); },
  };
  game.bauen = api;
  setzeTipp();
  return api;
}
