// Meldungs-Ordnung: Es steht höchstens eine schwebende Meldung zugleich im Bild, die wichtigste zuerst.
// Die anderen warten (ausgeblendet, ihre Zeit läuft nicht ab) und kommen danach.
//
// Wer eine Meldung zeigen will, meldet einen Wunsch an und fragt in seinem Takt, ob er gerade darf:
//   game.meldungen.wunsch(id, vorrang)   Meldung möchte stehen (erneut aufrufen ändert nur den Vorrang)
//   game.meldungen.fertig(id)            Meldung ist weg
//   game.meldungen.darf(id)              true, wenn diese Meldung jetzt stehen darf
//   Ereignis 'meldungen:wechsel'         ein Wunsch kam oder ging: jetzt neu fragen
//   game.meldungen.art({ id, rang, budget })  Andockstelle (Welle 2, W2-01): jedes Modul meldet seine
//                                        Meldungsart in init selbst an, mit Grund-Vorrang rang (wie VORRANG) und
//                                        budget (wie viele Plätze des Meldungsbudgets sie braucht, Standard 1).
//                                        wunsch(id) ohne Vorrang nimmt dann rang. arten() listet alle Arten,
//                                        unbekannt() die ids, die einen Wunsch ohne angemeldete Art hatten.
// Fenster, die andere Module öffnen (Feier, Kartenwahl der Tagesziele, Tagesabschluss-Karte), zählen
// von selbst als Meldung mit ihrem Vorrang, solange sie sichtbar sind (FENSTER unten).
//
// Vorrang (höher geht vor): siehe VORRANG. Bei gleichem Vorrang bleibt, wer zuerst da war.
// Wo eine Meldung steht: Die kurzen Meldungen stehen alle an EINEM Platz, dem Meldeplatz (#hm-meldeplatz, unten).
// Tipps des Einstiegs zeigen mit Pfeil auf ihr Ziel und Fenster liegen, wo ihr Modul sie hinlegt.
//
// Meldeplatz (Jorven 14.11.: "Überall ist irgendwas, was deine Aufmerksamkeit haben will"):
//   Die Elemente in PLATZ (Ankündigung, Dauerplatz-Meldung, Morgen-Zettel, Bewertungen) werden in den
//   Meldeplatz umgehängt und sehen dort gleich aus. Es steht immer nur die vorderste, die anderen warten;
//   ein kleiner Zähler (+2) zeigt, wie viele noch kommen. Der Platz liegt unten: in der Lücke zwischen
//   Zeit, Kassieren und Bauen, wenn sie breit genug ist (PC, Tablet quer, Handy quer), sonst über den
//   Knöpfen (Handy hochkant). So bleibt die Mitte frei und die Meldung liegt beim Daumen.

export const VORRANG = {
  feier: 100,          // features/aufstieg.js, #hm-feier
  kartenwahl: 90,      // features/tagesziele.js, Kartenwahl am Morgen
  statistik: 85,       // ui/statistik.js, vom Spieler geöffnet: Tagesabschluss und Winterpause warten dahinter
  abschluss: 80,       // ui/tagesabschluss.js, Karte
  winter: 75,          // features/winter.js, Winterpause und Frühlingsgruß
  zettel: 70,          // ui/tagesabschluss.js, Morgen-Zettel
  auszeichnung: 60,    // features/auszeichnung.js, Karte nach dem Tagesabschluss (neue oder verlorene Auszeichnung)
  dauerWartet: 65,     // features/dauerlieger.js, Dauerlieger früher zurück (hat eine Frist bis zum Abend)
  ereignis: 60,        // events/vorbereiten-ui.js, Sturm und Regatta vorbereiten, Ergebnis am Abend
  besucher: 58,        // features/besucher.js, seltener Besuch meldet sich an, liegt am Ehrenplatz, Tiere (P40)
  havarie: 62,         // ui/havarie-meldung.js, Havarist treibt vor der Einfahrt (Box geben? hat eine Frist)
  funk: 57,            // ui/funk-anmeldung.js, Boot meldet sich per Funk an (Box freihalten?)
  jugend: 58,          // ui/jugend-meldung.js, Jugendtraining: Box fürs Trainerboot, Auslaufen, Zurück
  ankunft: 53,         // features/grosse-ankunft.js, großes Schiff läuft ein (kurz, P47)
  hafensignal: 54,     // features/hafensignal.js, Hafensignal und Reede (P91): vom Spieler geöffnet oder beim ersten Rot
  spaet: 52,           // features/spaetankoemmling.js, Spätankömmling läuft im Dunkeln ein (kurz, P53)
  einstieg: 50,        // features/einstieg.js, Schritte des Einstiegs
  ankuendigung: 55,    // events/banner.js, Ereignisse und Saison ("Heute: Sommertag", "Morgen: Regatta")
  tipp: 45,            // features/einstieg.js, Tipps beim ersten Mal (kurz, gehen den Dauerplatz-Meldungen vor)
  dauer: 40,           // features/dauerlieger.js, andere Meldungen
  erfolg: 30,          // features/erfolge.js, neuer Erfolg (kurz)
  fotoauftrag: 26,     // features/fotoauftraege.js, Fotoauftrag des Postkartenverlags, Erinnerung bei passendem Licht (P43)
  logbuch: 22,         // ui/logbuch.js, neues Bootsmodell im Logbuch (kurz)
  wissen: 21,          // features/hafenwissen.js, neu im Hafenwissen: Signalflagge, Seezeichen, Licht, Knoten (kurz, P49)
  gaestebuch: 20,      // ui/gaestebuch.js, Bewertung eines Boots außerhalb des Bildes (kurz)
  bautipp: 10,         // ui/bauen/, "Als Nächstes" (hält dieses Modul selbst, solange #bau-tipp nicht hidden ist)
};

/**
 * Meldungsbudget (P94, Spielidee Abschnitt 6, docs/meldungen.md): Es gibt höchstens BUDGET_ARTEN Arten von Meldungen.
 * Seit Welle 2 (W2-01) meldet jedes Modul seine Art selbst an (game.meldungen.art, statt einer Liste hier). Die
 * Prüfung zählt die Arten zur Laufzeit (tests/specs/meldungsbudget.spec.mjs) und im Code (tests/meldungen.test.mjs):
 * jede id, die wunsch oder anmelden nutzt, braucht eine angemeldete Art, und zusammen nicht mehr als BUDGET_ARTEN.
 * Eine neue Art kommt nur dazu, wenn eine alte dafür zusammengelegt wird. Dauerlieger-, Stammgast- und
 * Gästepost-Hinweise stehen seit P94 abends in der Abendzeile des Tagesabschlusses (ui/abendzeile.js).
 * Stand 14.12.2026: 28. P94 hat 'post' in die Abendzeile gelegt, P91 (parallel gebaut) hat dafür 'hafensignal' bekommen.
 * Nicht erhöhen: neue Art nur gegen eine alte.
 */
export const BUDGET_ARTEN = 28;

/** Fenster anderer Module, die als Meldung zählen, solange sie sichtbar sind. */
export const FENSTER = [
  { id: 'feier', sel: '#hm-feier', vorrang: VORRANG.feier },
  // Begrüßung der Stufe 0 (features/anfang.js, W2-19): alles andere wartet, bis "Los geht's" gedrückt ist. Sie zählt
  // wie die Feier (gleiche id), damit keine neue Meldungsart dazukommt (Meldungsbudget, BUDGET_ARTEN).
  { id: 'feier', sel: '.hm-af-gruss', vorrang: VORRANG.feier },
  { id: 'kartenwahl', sel: '.hm-tafel > ul.tz-wahl', vorrang: VORRANG.kartenwahl },
  { id: 'statistik', sel: '#hm-statistik', vorrang: VORRANG.statistik },
  { id: 'abschluss', sel: '#hm-tagesabschluss', vorrang: VORRANG.abschluss },
];

/** Kurze Meldungen, die im Meldeplatz stehen: Element und id ihres Wunschs */
export const PLATZ = [
  { sel: '#event-banner', id: 'ankuendigung' },
  { sel: '#dauer-hinweis', id: 'dauer' },
  { sel: '#hm-ta-zettel', id: 'zettel' },
  { sel: '#hm-gb-meldungen', id: 'gaestebuch' },
  { sel: '#hm-lb-meldung', id: 'logbuch' },
  // passiv: das Modul kennt die Meldungs-Ordnung nicht; der Platz meldet den Wunsch selbst an
  // (solange das Element nicht hidden ist) und blendet es mit .zurueck aus, wenn es warten muss
  { sel: '#bau-tipp', id: 'bautipp', passiv: VORRANG.bautipp },
];

/**
 * Kleine Neuigkeiten (Prüfwelle Überladung, 29.11.2026): Neu im Logbuch, Neu im Hafenwissen, Bewertungen außerhalb
 * des Bildes (Post eines Stammgasts steht seit P94 in der Abendzeile). Sie kamen im laufenden Spiel bis zu 15-mal am Tag und lösten einander im
 * Sekundentakt ab. Nach jeder, die gestanden hat, ist eine Atempause von RUHE_MS; was in der Zeit dazukommt, wartet
 * und wird in der Meldung des Moduls zusammengezählt ("3 neu im Logbuch"). Wichtigere Meldungen sind nicht betroffen.
 */
export const RUHE_BIS_VORRANG = 24;   // Vorrang bis einschließlich: logbuch, wissen, gaestebuch (Post: Abendzeile, P94)
export const RUHE_MS = 20000;
export const ruhig = (w) => w.vorrang > 0 && w.vorrang <= RUHE_BIS_VORRANG;

/**
 * Anzeigezeit und Tempo (Prüfwelle Überladung, 29.11.2026): Meldungen zählen ihre Zeit in echten Sekunden, ein Spieltag
 * dauert bei 3x aber nur 100 s. Dort war der Meldeplatz über 90 % der Zeit belegt. Beim Vorspulen läuft die Uhr der
 * längeren Meldungen darum schneller, um die Wurzel des Tempos (3x: 1,7-mal, 8x: 2,8-mal), aber nie unter LESEN_S
 * Sekunden Anzeige. Funk, Besucher und alle Entscheidungen bleiben sichtbar, nur kürzer. Bei 1x ändert sich nichts.
 */
export const LESEN_S = 6;
export function tempoFaktor(speed, gesamtSek) {
  if (!(speed > 1) || !(gesamtSek > LESEN_S)) return 1;
  return Math.max(1, Math.min(Math.sqrt(speed), gesamtSek / LESEN_S));
}

/**
 * Welche Meldung darf stehen? wuensche: [{ id, vorrang, seit }]. Gibt die id zurück (oder null).
 * Höchster Vorrang gewinnt, bei Gleichstand der ältere Wunsch.
 */
export function waehle(wuensche) {
  let best = null;
  for (const w of wuensche) {
    if (!best || w.vorrang > best.vorrang || (w.vorrang === best.vorrang && w.seit < best.seit)) best = w;
  }
  return best ? best.id : null;
}

export function init(game) {
  const wuensche = new Map();   // id -> { id, vorrang, seit }
  const arten = new Map();      // id -> { id, rang, budget } (game.meldungen.art)
  const unbekannt = new Set();  // ids mit Wunsch, aber ohne angemeldete Art
  let zaehler = 0;
  let ruheBis = 0;               // bis wann (performance.now) kleine Neuigkeiten pausieren
  const uhr = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
  // Wer darf überhaupt gewählt werden: in der Atempause keine kleinen Neuigkeiten (passive Räte wie "Als Nächstes" schon)
  const waehlbar = (liste) => (uhr() < ruheBis ? liste.filter((w) => !ruhig(w) || passivId(w.id)) : liste);
  let passivId = () => false;

  const sichtbar = (e) => {
    if (!e || e.hidden || e.closest('[hidden]')) return false;
    const c = getComputedStyle(e);
    if (c.display === 'none' || c.visibility === 'hidden') return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  // Nimmt Platz ein, auch wenn gerade unsichtbar (visibility: hidden)
  const liegt = (e) => {
    if (!e || e.hidden || e.closest('[hidden]') || getComputedStyle(e).display === 'none') return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  function alle() {
    const liste = [...wuensche.values()];
    if (typeof document !== 'undefined') {
      for (const f of FENSTER) {
        if (wuensche.has(f.id)) continue;
        if ([...document.querySelectorAll(f.sel)].some(sichtbar)) liste.push({ id: f.id, vorrang: f.vorrang, seit: -1 });
      }
    }
    return liste;
  }

  // Sofort Bescheid geben, nicht erst im nächsten Bild: nach langem Vorspulen kommen Bilder oft verspätet
  const wechsel = () => game.emit?.('meldungen:wechsel', {});

  // Fenster mit kleinerem Vorrang warten ausgeblendet, solange ein wichtigeres steht (z. B. die Kartenwahl
  // der Tagesziele hinter der Feier). Dafür trägt body das Merkmal data-hm-meldung mit der stehenden Meldung.
  if (typeof document !== 'undefined') {
    const regeln = FENSTER.map((f) => {
      const hoeher = FENSTER.filter((g) => g.vorrang > f.vorrang).map((g) => `body[data-hm-meldung="${g.id}"] ${f.sel}`);
      return hoeher.length ? `${hoeher.join(',\n')} { visibility: hidden !important; pointer-events: none !important; }` : '';
    }).filter(Boolean);
    // Das Wetter- und Ereignisschild oben (events/banner.js) legte sich über die Winterpause-Karte
    // (Feature-Test 14.11.): es tritt zurück, solange eine Karte steht, und kommt danach nicht wieder.
    regeln.push(`${['winter', 'abschluss', 'statistik', 'kartenwahl', 'feier'].map((id) => `body[data-hm-meldung="${id}"] #event-banner`).join(',\n')} { visibility: hidden !important; pointer-events: none !important; }`);
    const style = document.createElement('style');
    style.textContent = regeln.join('\n');
    document.head.append(style);
    const merke = () => {
      const steht = waehle(waehlbar(alle())) || '';
      if ((document.body.dataset.hmMeldung || '') !== steht) {
        if (steht) document.body.dataset.hmMeldung = steht; else delete document.body.dataset.hmMeldung;
      }
    };
    game.uiTakt?.(() => merke(), { alle: 0.25 });
    for (const name of ['meldungen:wechsel', 'feier:auf', 'feier:zu']) game.on?.(name, merke);
  }

  // ---------------------------------------------------------------- Meldeplatz
  let platz = null;
  let zahl = null;
  if (typeof document !== 'undefined') {
    platz = document.createElement('div');
    platz.id = 'hm-meldeplatz';
    platz.setAttribute('role', 'region');
    platz.setAttribute('aria-label', 'Meldungen');
    zahl = document.createElement('span');
    zahl.className = 'hm-meldeplatz-zahl';
    zahl.hidden = true;
    zahl.setAttribute('aria-hidden', 'true');
    platz.append(zahl);
    (document.getElementById('game') ?? document.body).append(platz);
  }
  const ids = new Set(PLATZ.map((p) => p.id));
  const passiv = new Set(PLATZ.filter((p) => p.passiv).map((p) => p.id));
  passivId = (id) => passiv.has(id);
  function umhaengen() {
    for (const p of PLATZ) {
      const e = document.querySelector(p.sel);
      if (e && e.parentNode !== platz) platz.insertBefore(e, zahl);
      if (!p.passiv) continue;
      if (e && !e.hidden) game.meldungen.wunsch(p.id, p.passiv); else game.meldungen.fertig(p.id);
      if (e) e.classList.toggle('zurueck', !e.hidden && !game.meldungen.darf(p.id));
    }
  }
  const rechteck = (sel) => [...document.querySelectorAll(sel)].filter(sichtbar).map((e) => e.getBoundingClientRect());
  // Lage: oben in der Lücke zwischen linker Spalte und rechten Meldungen, wenn sie breit genug ist,
  // sonst unten über den Knöpfen (Handy hochkant).
  function lege() {
    if (!platz) return;
    umhaengen();
    const h = platz.parentNode.getBoundingClientRect();
    const rand = 8;
    const wurzel = document.documentElement.style;
    // 1. Unten in der Lücke zwischen den Knöpfen (Zeit | Kassieren | Bauen), wenn sie breit genug ist:
    //    PC, Tablet quer, Handy quer. Die Meldung steht dann wie ein Untertitel auf Höhe der Knöpfe.
    // Auch die gerade versteckte Zeitsteuerung zählt (offene Tafel links, ui-phone.css): sie kommt beim Schließen
    // sofort zurück, und die Meldung darf dann nicht bis zum nächsten Takt auf Pause und Tempo liegen (Schichttest F6).
    const knoepfe = [...document.querySelectorAll('#hm-zeit, #btn-build, #btn-collect')]
      .filter((e) => (e.id === 'hm-zeit' ? liegt(e) : sichtbar(e))).map((e) => e.getBoundingClientRect())
      .sort((x, y) => x.left - y.left);
    // Oberkante der unteren Knöpfe für andere Tafeln (Bootskarte am Tablet hochkant steht darüber, oberflaeche/*.css)
    if (knoepfe.length) document.documentElement.style.setProperty('--hm-knopfkante', `${Math.round(h.bottom - Math.min(...knoepfe.map((r) => r.top)))}px`);
    let luecke = null;
    for (let i = 0; i + 1 < knoepfe.length; i++) {
      const l = knoepfe[i].right - h.left + rand;
      const r = knoepfe[i + 1].left - h.left - rand;
      if (r - l >= 320 && (!luecke || r - l > luecke.r - luecke.l)) luecke = { l, r };
    }
    // 2. sonst oben zwischen linker Spalte und rechtem Rand (selten), 3. sonst über den Knöpfen (Handy hochkant)
    const links = Math.max(0, ...rechteck('#hm-seite > *').map((r) => r.right - h.left));
    const oben = Math.max(0, ...rechteck('#hud-top .hm-status, #hud-top .hm-werkzeuge').map((r) => r.bottom - h.top));
    const breiteOben = Math.min(440, h.width - 2 * (links + rand));
    // Niedrige Querformate (Handy quer, unter 500 px): immer oben zwischen den Spalten. Über den Knöpfen
    // stünde eine Karte mitten im Hafen, sobald Kassieren die Lücke unten schließt (Schichttest F8), und ein
    // Wechsel zwischen unten und oben je nach Kassieren-Knopf wäre unruhig.
    // Dort ist die Lücke zwischen linker Spalte und Funk-Liste rechts (ui/vorschau.js) nicht mittig: Mitte und Breite
    // aus beiden Kanten, nicht spiegelbildlich zur linken Spalte.
    const niedrig = h.height < 500 && h.width > h.height;
    const rechtsKante = Math.min(h.width, ...rechteck('#hm-funk').map((r) => r.left - h.left));
    const obenL = links + rand;
    const obenR = rechtsKante - rand;
    const breiteNiedrig = Math.min(440, obenR - obenL);
    const art = niedrig && breiteNiedrig >= 300 ? 'oben' : luecke ? 'luecke' : breiteOben >= 300 && h.height >= 700 ? 'oben' : 'unten';
    platz.classList.toggle('unten', art !== 'oben');
    // Auch für die Tipps des Einstiegs (features/einstieg.js), die dann an derselben Stelle stehen
    const merk = art === 'oben' ? 'oben' : 'unten';
    if ((document.body.dataset.hmMeldeplatz || '') !== merk) document.body.dataset.hmMeldeplatz = merk;
    if (art === 'luecke') {
      const boden = Math.max(...knoepfe.map((r) => r.bottom));
      wurzel.setProperty('--hm-mp-unten', `${Math.round(h.bottom - boden)}px`);
      wurzel.setProperty('--hm-mp-breite', `${Math.round(Math.min(440, luecke.r - luecke.l))}px`);
      wurzel.setProperty('--hm-mp-mitte', `${Math.round((luecke.l + luecke.r) / 2)}px`);
    } else if (art === 'unten') {
      const kante = knoepfe.length ? Math.min(...knoepfe.map((r) => r.top)) : h.bottom;
      wurzel.setProperty('--hm-mp-unten', `${Math.round(h.bottom - kante + rand)}px`);
      wurzel.setProperty('--hm-mp-breite', `${Math.round(Math.min(440, h.width - 2 * 12))}px`);
      wurzel.setProperty('--hm-mp-mitte', '50%');
    } else if (niedrig) {
      wurzel.setProperty('--hm-mp-oben', `${Math.round(oben + rand)}px`);
      wurzel.setProperty('--hm-mp-breite', `${Math.round(breiteNiedrig)}px`);
      wurzel.setProperty('--hm-mp-mitte', `${Math.round((obenL + obenR) / 2)}px`);
    } else {
      wurzel.setProperty('--hm-mp-oben', `${Math.round(oben + rand)}px`);
      wurzel.setProperty('--hm-mp-breite', `${Math.round(breiteOben)}px`);
      wurzel.setProperty('--hm-mp-mitte', '50%');
    }
    // Zähler: wie viele kurze Meldungen außer der stehenden noch warten
    const liste = alle();
    const steht = waehle(waehlbar(liste));
    // "Als Nächstes" (passiv) ist ein stehender Rat, keine wartende Meldung: zählt nicht mit
    // Kleine Neuigkeiten (ruhig) zählen nicht mit: sonst stand fast immer ein "+5" am Rand (Prüfwelle Überladung)
    const n = liste.filter((w) => ids.has(w.id) && w.id !== steht && !passiv.has(w.id) && !ruhig(w)).length;
    // Nur an einer sichtbaren Meldung (eine offene Karte blendet die stehende Meldung aus, dann kein einsamer Zähler)
    const zeigt = ids.has(steht) && n > 0 && [...platz.children].some((c) => c !== zahl && sichtbar(c));
    zahl.hidden = !zeigt;
    if (zeigt && zahl.textContent !== `+${n}`) zahl.textContent = `+${n}`;
    platz.dataset.steht = ids.has(steht) ? steht : '';
  }
  if (platz) {
    game.uiTakt?.(() => lege(), { alle: 0.25 });
    game.on?.('meldungen:wechsel', () => requestAnimationFrame(lege));
    window.addEventListener('resize', lege);
    game.on?.('ready', lege);
  }

  /** Meldungsart anmelden (siehe Kopf). Zweimal dieselbe id ist erlaubt (Fenster und Modul); gilt die erste. */
  function art({ id, rang, budget = 1 } = {}) {
    if (typeof id !== 'string' || !id) throw new Error('game.meldungen.art: id fehlt');
    if (!Number.isFinite(rang)) throw new Error(`game.meldungen.art: rang für ${id} fehlt`);
    if (!arten.has(id)) arten.set(id, { id, rang, budget });
    return arten.get(id).rang;
  }
  // Die Arten dieses Moduls: Fenster anderer Module und Meldungen im Meldeplatz
  for (const f of FENSTER) art({ id: f.id, rang: f.vorrang });
  for (const p of PLATZ) art({ id: p.id, rang: p.passiv ?? VORRANG[p.id] ?? 0 });

  game.meldungen = {
    art,
    /** Alle angemeldeten Arten [{ id, rang, budget }] */
    arten: () => [...arten.values()],
    /** ids, die einen Wunsch hatten, ohne dass ihre Art angemeldet war */
    unbekannt: () => [...unbekannt],
    BUDGET_ARTEN,
    /** Der gemeinsame Meldeplatz (oder null ohne DOM) */
    platz: () => platz,
    VORRANG,
    imPlatz: (e) => !!platz && !!e && e.parentNode === platz,
    /**
     * Ein Modul hängt seine kurze Meldung in den Meldeplatz: anmelden('#mein-schild', 'meine-id').
     * Es bleibt bei wunsch/darf/fertig mit dieser id und blendet sein Element aus, solange darf() nein sagt
     * (hidden oder Klasse .zurueck). Lage und Breite bestimmt der Platz; eigene Lage-Rechnung kann entfallen
     * (game.meldungen.imPlatz(el) ist dann true). passiv: Vorrang, wenn der Platz den Wunsch selbst führen soll.
     */
    anmelden(sel, id, { passiv: p } = {}) {
      if (PLATZ.some((x) => x.sel === sel)) return;
      PLATZ.push({ sel, id, passiv: p });
      ids.add(id);
      if (p != null) passiv.add(id);
      if (platz) lege();
    },
    wunsch(id, vorrang) {
      if (!arten.has(id) && !unbekannt.has(id)) {
        unbekannt.add(id);
        console.warn(`Meldung "${id}" ohne Meldungsart: im Modul in init game.meldungen.art mit dieser id und einem rang aufrufen`);
      }
      if (vorrang == null) vorrang = arten.get(id)?.rang ?? 0;
      const alt = wuensche.get(id);
      if (alt) { if (alt.vorrang !== vorrang) { alt.vorrang = vorrang; wechsel(); } return; }
      wuensche.set(id, { id, vorrang, seit: ++zaehler });
      wechsel();
    },
    fertig(id) {
      const w = wuensche.get(id);
      if (!w) return;
      // Hat eine kleine Neuigkeit gestanden, kommt die nächste erst nach der Atempause
      if (ruhig(w) && !passiv.has(id) && waehle(waehlbar(alle())) === id) {
        ruheBis = uhr() + RUHE_MS;
        if (typeof setTimeout !== 'undefined') setTimeout(wechsel, RUHE_MS + 20)?.unref?.();   // unref: Node-Tests warten nicht
      }
      wuensche.delete(id);
      wechsel();
    },
    darf(id) { return waehle(waehlbar(alle())) === id; },
    /** Echte Sekunden dt einer Meldung mit gesamtSek Anzeigezeit, beim Vorspulen schneller (tempoFaktor) */
    uhr(dt, gesamtSek) { return dt * tempoFaktor(game.speed, gesamtSek); },
    /** Anzeigezeit (Sekunden), wenn eine Meldung beim Zeigen einmal ihre Zeit festlegt (setTimeout) */
    dauer(gesamtSek) { return gesamtSek / tempoFaktor(game.speed, gesamtSek); },
    /** Wer steht (mit Vorrang) und wer wartet; vorrang ist -Infinity, wenn nichts steht */
    stand() {
      const liste = alle();
      const steht = waehle(waehlbar(liste));
      return { steht, vorrang: steht ? liste.find((w) => w.id === steht).vorrang : -Infinity, wartet: liste.map((w) => w.id) };
    },
  };
}
