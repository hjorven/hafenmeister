// Einstieg für den Modul-Lader in js/main.js (Eintrag './save/index.js').
// Startet Service Worker und Installation, richtet die Speicherplätze ein und hängt
// game.spielstand an. Ein Speicherweg für das ganze Spiel (docs/speichern.md).
//
// Andere Module nutzen:
//   game.spielstand.speichern(zustand)  -> true/false (aktiver Platz, ohne Argument game.state)
//   game.spielstand.laden()             -> { game, savedAt, ausSicherung } oder null (streng geprüft;
//                                          ein beschädigter Stand wird aufgehoben und gemeldet)
//   game.spielstand.vorhanden()         -> true, wenn der aktive Platz einen Stand hat
//   game.spielstand.oeffnen()           -> Fenster "Spielstände" (Menüknopf, Taste L)
//   game.spielstand.neuesSpiel()        -> Fenster direkt bei "Neues Spiel"
//   game.spielstand.probeKopie()        -> Probe-Kopie anlegen und dorthin wechseln
//   game.spielstand.platz()             -> { id, name, probeVon? } des laufenden Hafens
//   game.spielstand.plaetze()           -> Verzeichnis aller Plätze
//
// Wechsel, Neues Spiel und Probe laden die Seite neu, damit jedes Modul sauber neu startet.

import { hasSave, loadGame, rohText, SAVE_VERSION, requestPersistentStorage, storageAvailable, speicherFehler } from './storage.js';
import { mitnehmen, appFrageFaellig, zeigeAppFrage, zeigeTabFremd, warnSchild } from './mitnehmen.js';
import { startPwa } from './pwa.js';
import {
  openSavePanel, openStart, ensureStyle, showExportReminderIfDue, showUpdateBanner, showKaputtMeldung, showOhneSpeicherMeldung,
  formenFuer, formenFuerNeu,
} from './save-panel.js';
import * as plaetze from './plaetze.js';
import { neuerSeed } from '../render/landschaft/formen.js';
import { createState, deserialize } from '../state.js';
import { flaggeSauber } from '../data/hafenflagge.js';
import * as reviere from './reviere.js';
import { kreativStart } from '../features/kreativ.js';
import { starteStufe0, stufe0Standard } from '../features/anfang-regeln.js';
import { RULES } from '../data/rules.js';
import { speicher } from './storage.js';
import { codeLesen, codeVonStand, codeAus, weltSetzen, ausbauSetzen } from '../data/hafencode.js';
import { isoWoche, wochenWelt, wochenhafenSetzen } from '../data/wochenhafen.js';
import { regelnSetzen } from '../data/herausforderungen.js';
import { wort } from '../core/geraet.js';

// ?stufe=n in der Adresse (Testmodus): Nur ganze Zahlen 1 bis zur letzten Stufe gelten, größere werden zur
// letzten Stufe, alles andere fällt weg (W2-33, Welle 1 tests C1: ?stufe=-3 warf in der Landschaft einen Fehler).
// Läuft beim Import dieses Moduls, also bevor ein Modul seine init() ausführt und die Adresse liest (main.js).
export function teststufeSaeubern(adresse = globalThis.location, verlauf = globalThis.history, max = RULES.maxStage) {
  try {
    if (!adresse?.search) return null;
    const q = new URLSearchParams(adresse.search);
    if (!q.has('stufe')) return null;
    const roh = q.get('stufe');
    const n = Number(roh);
    const neu = Number.isFinite(n) && n >= 1 ? String(Math.min(max, Math.floor(n))) : null;
    if (neu === roh) return neu;
    if (neu) q.set('stufe', neu); else q.delete('stufe');
    const rest = q.toString();
    verlauf?.replaceState?.(verlauf.state, '', `${adresse.pathname}${rest ? `?${rest}` : ''}${adresse.hash ?? ''}`);
    return neu;
  } catch { return null; }
}
teststufeSaeubern();

// Für den Fall, dass index.html die Zeilen noch nicht hat. Doppelt schadet nicht.
function ensureHeadLinks() {
  const add = (sel, tag, attrs) => {
    if (document.head.querySelector(sel)) return;
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    document.head.appendChild(e);
  };
  add('link[rel="manifest"]', 'link', { rel: 'manifest', href: 'manifest.webmanifest' });
  add('link[rel="apple-touch-icon"]', 'link', { rel: 'apple-touch-icon', href: 'icons/apple-touch-icon.png' });
  add('link[rel="icon"]', 'link', { rel: 'icon', href: 'icons/icon.svg', type: 'image/svg+xml' });
  add('meta[name="apple-mobile-web-app-title"]', 'meta', { name: 'apple-mobile-web-app-title', content: 'Hafenmeister' });
}

// Namen für neue Häfen (erfunden, klingen nach Ostsee und Nordsee)
const VORNE = ['Möwen', 'Dünen', 'Schilf', 'Bernstein', 'Sturm', 'Leucht', 'Haff', 'Kranich', 'Seeschwalben', 'Strandhafer', 'Kliff', 'Reet', 'Hering', 'Muschel', 'Nehrungs', 'Brise'];
const HINTEN = ['hafen', 'hafen', 'hafen', 'ort', 'wiek', 'bucht', 'sund', 'deich', 'grund'];
export function namensVorschlag(zufall = Math.random) {
  const v = VORNE[Math.floor(zufall() * VORNE.length)];
  const h = HINTEN[Math.floor(zufall() * HINTEN.length)];
  return `${v}${h}`;
}

/** Seite ohne Testzusätze (?stufe=, ?einstieg=1 ...) neu laden. */
function neuStarten() {
  // Nach Wechsel oder Neuem Spiel nicht noch einmal "Weiter" fragen
  try { sessionStorage.setItem('hafenmeister.direkt', '1'); } catch { /* egal */ }
  try { location.replace(location.pathname); } catch { location.reload(); }
}

function direktGestartet() {
  try {
    const d = sessionStorage.getItem('hafenmeister.direkt');
    sessionStorage.removeItem('hafenmeister.direkt');
    return d === '1';
  } catch { return false; }
}

export function init(game) {
  ensureHeadLinks();

  plaetze.einrichten({ namensVorschlag });
  // Tab-Sperre (W2-33): Ein echtes Spiel (kein ?stufe=n) übernimmt den Speicher, ältere Tabs speichern dann nicht mehr
  const testAdresse = Number(new URLSearchParams(location.search).get('stufe')) >= 1;
  if (!testAdresse) plaetze.tabAnmelden();

  const aktuell = () => game.state;
  // Testmodus ?stufe=n (state.testmodus, js/bridge.js) überschreibt den echten Spielstand nicht
  const testmodus = () => !!aktuell()?.testmodus;
  // Spiel anhalten, solange eine Meldung offen ist, danach wie vorher weiter (wie der Pause-Knopf)
  function anhalten() {
    let warPausiert = true;
    return {
      pause: () => { warPausiert = !!game.paused; if (!warPausiert) game.setPaused?.(true); },
      weiter: () => { if (!warPausiert) game.setPaused?.(false); },
    };
  }

  // Merkt sich, ob das letzte Speichern geklappt hat (Privatmodus, Speicher voll oder gesperrt).
  // W2-33: Der Grund zählt (speicherFehler: 'voll' bekommt einen eigenen Text); je Grund einmal je Sitzung eine
  // Meldung, danach bleibt das Schild "Nicht gespeichert" stehen, bis wieder gespeichert wurde.
  let speichernGeht = storageAvailable();
  let grundJetzt = storageAvailable() ? null : 'kein-speicher';
  const gemeldet = new Set();
  let ohneSpeicherGemeldet = false;
  let zuletztGesichert = 0;   // performance.now() des letzten geglückten Speicherns
  let geaendert = false;      // seit dem letzten Speichern hat sich etwas getan (sim:change)
  const speichern = (zustand = aktuell()) => {
    if (!zustand || zustand.testmodus) return false;
    if (!plaetze.diesesTabAktiv()) { schild.zeigen(); return false; } // anderer Tab spielt: kein Fehler, aber Schild
    const ok = plaetze.speichernAktiv(zustand);
    speichernGeht = ok;
    grundJetzt = ok ? null : (speicherFehler() ?? 'gesperrt');
    if (ok) { zuletztGesichert = performance.now(); geaendert = false; game.emit('spielstand:gesichert', {}); }
    schild.zeigen();
    // P57 Teil 5: besten Ostsee-Stand merken; wird die Nordsee dadurch frei, einmal Bescheid sagen
    try {
      if (reviere.merken(speicher(), zustand, game.sim?.reputation?.() ?? 0, plaetze.verzeichnis())) game.emit('revier:frei', { revier: 'nordsee' });
    } catch { /* ohne Speicher: Verzeichnis zählt */ }
    if (!ok && !gemeldet.has(grundJetzt) && document.readyState !== 'loading') {
      gemeldet.add(grundJetzt);
      ohneSpeicherGemeldet = true;
      showOhneSpeicherMeldung({ getGame: aktuell, grund: grundJetzt, oeffnen: () => panel('liste'), ...anhalten() });
    }
    return ok;
  };

  // Schild links unter den Schildern, solange nicht gespeichert wird (Speicher voll, gesperrt, anderer Tab).
  // Ein Tipp öffnet die Spielstände oder, bei einem anderen Tab, die Frage "Hier weiterspielen".
  const schild = warnSchild({
    zustand: () => {
      if (testmodus()) return null;
      if (plaetze.tabFremd()) return 'tab';
      return speichernGeht ? null : grundJetzt ?? 'gesperrt';
    },
    tippen: (art) => (art === 'tab' ? tabFrage() : panel('liste')),
  });

  // Ein anderer Tab hat diesen Hafen übernommen: anhalten und fragen (W2-33, speichern B2)
  function tabFrage() {
    zeigeTabFremd({
      ...anhalten(),
      hierWeiter: () => { plaetze.tabAnmelden(); neuStarten(); },
    });
    schild.zeigen();
  }
  window.addEventListener('storage', (e) => {
    if (e.key !== plaetze.KEY_TAB || testmodus() || !plaetze.tabFremd()) return;
    tabFrage();
  });

  // Speichertakt (W2-33, speichern B1): Kassieren, Zuweisen und Umlegen speicherten bisher erst abends.
  // Jetzt nach 30 s Spielzeit mit Änderungen, aber höchstens alle 10 s echter Zeit (bei 8x nicht öfter).
  let spielzeit = 0;
  game.on('sim:change', () => { geaendert = true; });
  game.onTick?.((dt) => {
    spielzeit += dt;
    if (spielzeit < TAKT_SPIELZEIT || !geaendert || testmodus()) return;
    if (performance.now() - zuletztGesichert < TAKT_ECHTZEIT_MS) return;
    spielzeit = 0;
    speichern();
  });

  // Laden mit derselben strengen Prüfung wie state.js. Ließ sich der Stand nicht laden,
  // wird sein Text aufgehoben und der Spieler bekommt nach dem Start eine Meldung.
  let ladeMeldung = null; // { art: 'verloren' | 'sicherung', name, savedAt }
  function laden() {
    const roh = rohText();
    const r = loadGame({ pruefen: (spiel) => deserialize(JSON.stringify(spiel)) });
    if (roh !== null && (!r || r.ausSicherung)) {
      // Name nur, wenn er sicher zu diesem Stand gehört (Verzeichnis kannte ihn), sonst aus dem Text
      const e = plaetze.aktiverPlatz();
      const ausText = /"harborName":"((?:[^"\\]|\\.){1,64})"/.exec(roh)?.[1];
      const name = e?.info ? e.name : (ausText ? plaetze.nameSauber(ausText.replace(/\\(.)/g, '$1')) : null);
      plaetze.kaputtMerken(roh, name);
      let version = 0;
      try { version = JSON.parse(roh)?.version; } catch { /* Müll */ }
      const zuNeu = Number.isInteger(version) && version > SAVE_VERSION;
      // Stand aus einer neueren Version (anderer Tab mit neuem Spiel): hier nichts überschreiben,
      // nach dem Neuladen lädt die neue Version ihn wieder
      if (zuNeu) plaetze.sperren();
      ladeMeldung = { art: zuNeu ? 'zu-neu' : r ? 'sicherung' : 'verloren', name, savedAt: r?.savedAt ?? null };
    }
    return r;
  }

  // Ersetzen beim Import (C6): der geladene Hafen ist der laufende. Neuer Platz, dorthin wechseln, der bisherige
  // Stand kommt in den Papierkorb, dann neu starten.
  function ersetzenLaufend(spiel) {
    pruefeStand(spiel);
    const alt = plaetze.aktiverPlatz();
    if (!alt) throw new Error('Der laufende Hafen fehlt im Verzeichnis.');
    const id = plaetze.importieren({ ...spiel }, alt.name);
    if (testmodus()) plaetze.tabAnmelden();
    plaetze.wechseln(id, testmodus() ? null : aktuell());
    plaetze.loeschen(alt.id);
    plaetze.umbenennen(id, alt.name);
    neuStarten();
  }

  // Vorschaubild des laufenden Hafens: kleines JPEG aus dem 3D-Bild
  function bildMachen() {
    try {
      if (testmodus() || !game.renderer || !game.canvas || !plaetze.diesesTabAktiv()) return;
      game.renderer.render(game.scene, game.camera.camera);
      const src = game.canvas;
      if (!src.width || !src.height) return;
      const c = document.createElement('canvas');
      c.width = 144; c.height = 96;
      const ctx = c.getContext('2d');
      const z = Math.min(src.width / 3, src.height / 2); // Ausschnitt 3:2 aus der Mitte
      ctx.drawImage(src, (src.width - 3 * z) / 2, (src.height - 2 * z) / 2, 3 * z, 2 * z, 0, 0, 144, 96);
      const e = plaetze.aktiverPlatz();
      if (e) plaetze.bildSpeichern(e.id, c.toDataURL('image/jpeg', 0.7));
    } catch { /* ohne Bild */ }
  }

  /** Prüft einen Stand so streng wie beim Laden (state.js), bevor er übernommen wird. */
  function pruefeStand(spiel) {
    try { deserialize(JSON.stringify(spiel)); } catch (err) {
      throw new Error(`Dieser Hafen lässt sich nicht laden (${String(err?.message ?? err).replace(/^Spielstand /, '')}).`, { cause: err });
    }
  }

  /**
   * Neuen Hafen anlegen und starten. stegbild: 1 bis n, gelaende: Küstenform 1 bis 10, einstieg: Einführung zeigen.
   * code (P42, F41): Hafen-Code als Text (data/hafencode.js). Dann kommen Seed, Revier, Küste und
   * Stegbild aus dem Code; im Kreativmodus steht der Hafen auf der Stufe und mit dem Ausbau des Codes (Ansicht).
   */
  function neuesSpielAnlegen({ name, stegbild, gelaende, einstieg = true, stufe0 = stufe0Standard(), flagge = null, revier = 'ostsee', kreativ = false, startStufe = 1, code = null, regeln = [], woche = null }) {
    // Wochenhafen (P42, F42): Welt und Regel der Kalenderwoche, ohne Code und ohne Kreativmodus
    if (woche) {
      const w = wochenWelt(woche.jahr, woche.woche);
      code = codeAus({ ...w, stufe: 1, ausbau: null, deko: [] });
      kreativ = false;
    }
    if (code != null) {
      // Der Code kommt von außen (Link, Eingabe): hier noch einmal streng lesen
      const r = codeLesen(code);
      if (!r.ok) throw new Error(r.text);
      code = r.hafen;
      if (code.revier === 'nordsee' && !kreativ && !reviere.nordseeFrei(speicher(), plaetze.verzeichnis())) {
        throw new Error('Die Nordsee ist im normalen Spiel noch nicht frei. Als Kreativ-Ansicht geht es sofort.');
      }
      revier = code.revier;
      startStufe = code.stufe;
      regeln = code.regeln;   // Herausforderung aus dem Code gilt, wie sie ist
    }
    const st = createState(code ? { seed: code.seed } : {});
    // Revier (P57 Teil 5): Nordsee nur, wenn sie frei ist; Startgeld aus dem Ruf des besten Ostsee-Hafens.
    // Im Kreativmodus (P45) ist jedes Revier frei und die Kasse immer voll.
    if (revier === 'nordsee' && (kreativ || reviere.nordseeFrei(speicher(), plaetze.verzeichnis()))) {
      st.region = 'nordsee';
      st.money = reviere.startgeldGemerkt(speicher());
    }
    if (kreativ) kreativStart(st, RULES, startStufe);
    if (code) {
      weltSetzen(st, code);
      if (kreativ) ausbauSetzen(st, code);
    }
    // Herausforderung (P42, F21): Sonderregeln gehören fest zum Hafen; im Kreativmodus gibt es keine
    if (!kreativ) regelnSetzen(st, regeln);
    if (woche) wochenhafenSetzen(st, woche.jahr, woche.woche);
    st.harborName = plaetze.nameSauber(name);
    // Eigene Flagge aus dem Fenster (P44), sonst die Flagge zum Seed aus createState
    if (flagge) st.flagge = flaggeSauber(flagge, st.seed);
    st.modules = st.modules ?? {};
    if (!code) {
      if (Number.isInteger(stegbild) && stegbild >= 1) st.modules.stegbild = { nr: stegbild };
      // Küste: gewählte Form oder eine zufällige, immer mit eigenem Seed (sonst erbte das neue Spiel die alte Küste).
      // Der Zufall wählt nur unter Küsten, die nicht vorübergehend gesperrt sind (P90, data/kuesten-sperre.js);
      // eine ausdrücklich übergebene Küste gilt weiter (Tests, alte Aufrufe)
      const auswahl = formenFuer(st.region), frei = formenFuerNeu(st.region);
      const form = Number.isInteger(gelaende) && auswahl.some((f) => f.nr === gelaende) ? gelaende : frei[Math.floor(Math.random() * frei.length)].nr;
      st.modules.gelaende = { nr: form, seed: neuerSeed(Math.random, form) };
    }
    if (!einstieg && !kreativ) st.modules.einstieg = { fertig: true, erledigt: [] };
    // Stufe 0 "Ein Poller am Strand" (P98): neue Ostsee-Häfen beginnen am Strand. Mit Hafen-Code nur, wenn der
    // geteilte Hafen selbst am Strand begann (Teil "strand" im Code, W2-33, Welle 1 kreativ B3)
    if ((code ? code.strand : stufe0) && !kreativ) starteStufe0(st);
    const id = plaetze.platzAnlegen(st, { name });
    bildMachen();
    if (testmodus()) plaetze.tabAnmelden();
    try { plaetze.wechseln(id, testmodus() ? null : aktuell()); } catch (err) {
      plaetze.loeschen(id);
      plaetze.endgueltigLoeschen(id);
      throw err;
    }
    neuStarten();
  }

  // Hafen als Code (P42, F41): für das Fenster Spielstände
  const hafencode = {
    lesen: (text) => codeLesen(text),
    vomLaufenden: ({ mitDeko = false } = {}) => codeVonStand(aktuell(), { mitDeko }),
    dekoZahl: () => (aktuell()?.modules?.kreativ?.an ? (aktuell().modules.kreativ.deko?.length ?? 0) : 0),
    link: (code) => `${location.origin}${location.pathname}?code=${encodeURIComponent(code)}`,
  };

  const TAKT_SPIELZEIT = 30;       // Sekunden Spielzeit
  const TAKT_ECHTZEIT_MS = 10000;  // höchstens so oft (echte Zeit)
  const panel = (start, extra = {}) => openSavePanel({
    start,
    hafencode,
    wochenhafen: { jetzt: () => { const k = isoWoche(new Date()); return wochenWelt(k.jahr, k.woche); } },
    ...extra,
    getGame: aktuell,
    testmodus,
    speichern,
    speichernGeht: () => speichernGeht && storageAvailable(),
    plaetze,
    namensVorschlag,
    stegbildAnzahl: () => game.stegbild?.anzahl ?? 0,
    neuesSpiel: neuesSpielAnlegen,
    reviere: () => {
      const v = plaetze.verzeichnis();
      return {
        frei: { ostsee: true, nordsee: reviere.nordseeFrei(speicher(), v) },
        abStufe: reviere.abStufe(),
        besteStufe: reviere.besteOstseeStufe(speicher(), v),
        startgeld: reviere.startgeldGemerkt(speicher()),
      };
    },
    wechseln: (id) => {
      const r = plaetze.platzLesen(id);
      if (!r) throw new Error('Dieser Hafen ist leer oder beschädigt.');
      pruefeStand(r.game);
      bildMachen();
      if (testmodus()) plaetze.tabAnmelden();
      plaetze.wechseln(id, testmodus() ? null : aktuell());
      neuStarten();
    },
    ersetzenLaufend,
    speicherGrund: () => grundJetzt,
    mitnehmen: (st) => mitnehmen(st),
    pruefeStand,
    probeKopie: () => probeKopie(),
    probeVerwerfen: () => { plaetze.probeVerwerfen(); neuStarten(); },
    probeUebernehmen: () => {
      const name = plaetze.probeUebernehmen(testmodus() ? null : aktuell());
      zeigeProbe();
      return name;
    },
    umbenannt: (name) => {
      const st = aktuell();
      if (st && !st.testmodus) { st.harborName = name; speichern(st); }
      game.emit('spielstand-name', name);
    },
  });

  function probeKopie() {
    if (testmodus()) throw new Error('Im Testmodus gibt es keine Probe-Kopie.');
    speichern();
    bildMachen();
    const v = plaetze.verzeichnis();
    const id = plaetze.kopieren(v.aktiv, { probe: true });
    plaetze.wechseln(id, null);
    neuStarten();
  }

  // P57 Teil 5: Nordsee frei (erster Ostsee-Hafen auf Stufe reviere.abStufe)
  game.on('revier:frei', () => {
    setTimeout(() => game.banner?.zeige?.('welle', 'Die Nordsee ist frei',
      'Unter Spielstände, Neues Spiel: ein Hafen an der Nordsee mit Ebbe, Flut und Watt. Dein Ruf bringt Startgeld mit.', 12), 1500);
  });

  game.spielstand = {
    speichern,
    laden,
    vorhanden: hasSave,
    oeffnen: () => panel('liste'),
    neuesSpiel: () => panel('neu'),
    /** Fenster "Neues Spiel" mit einem Hafen-Code öffnen (P42, F41). */
    ausCode: (code) => panel('neu', { startCode: code }),
    probeKopie,
    platz: () => { const e = plaetze.aktiverPlatz(); return e ? { ...e } : null; },
    /** Stil der Spielstand-Fenster (für andere Fenster im selben Aussehen, z. B. ui/hafenflagge.js). */
    stil: () => ensureStyle(),
    /**
     * Hafen umbenennen (P44): Verzeichnis, Spielstand und Fenstertitel. Gibt den gespeicherten Namen
     * zurück (sauber, und eindeutig unter den Plätzen). Im Testmodus nur für diese Sitzung.
     */
    umbenennen(name) {
      const st = aktuell();
      const e = plaetze.aktiverPlatz();
      let n;
      if (st && !st.testmodus && e) {
        n = plaetze.umbenennen(e.id, name);
        st.harborName = n;
        speichern(st);
      } else {
        n = plaetze.nameSauber(name, st?.harborName || 'Mein Hafen');
        if (st) st.harborName = n;
      }
      game.emit('spielstand-name', n);
      return n;
    },
    /** Eigene Flagge setzen (P44). Gibt die geprüfte Flagge zurück. */
    flaggeSetzen(flagge) {
      const st = aktuell();
      if (!st) return null;
      st.flagge = flaggeSauber(flagge, st.seed);
      if (!st.testmodus) speichern(st);
      game.emit('hafenflagge', st.flagge);
      return st.flagge;
    },
    plaetze: () => plaetze.verzeichnis(),
  };

  // Beim Verlassen oder Sperren des Handys sichern, falls es schon einen Zustand gibt.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { speichern(); bildMachen(); }
  });
  // Nach jedem Kauf und jedem Stufenaufstieg sofort sichern (nicht erst abends)
  let sichernGeplant = false;
  const baldSichern = () => {
    if (sichernGeplant) return;
    sichernGeplant = true;
    setTimeout(() => { sichernGeplant = false; speichern(); }, 0);
  };
  game.on('sim:built', baldSichern);
  game.on('sim:stageUp', () => { baldSichern(); setTimeout(bildMachen, 3000); });
  game.on('sim:change', (d) => { if (d?.reason === 'spend') baldSichern(); });
  // Abends ein frisches Vorschaubild
  game.on('phase', (p) => { if (p === 'abend') setTimeout(bildMachen, 1500); });
  window.addEventListener('pagehide', () => speichern());

  startPwa({
    onUpdate: (apply) => showUpdateBanner(() => { speichern(); apply(); }),
  });
  requestPersistentStorage();

  // Schild "Probe" links, solange eine Probe-Kopie läuft: ein Tipp öffnet die Spielstände
  let probeSchild = null;
  function zeigeProbe() {
    const e = plaetze.aktiverPlatz();
    const seite = document.getElementById('hm-seite');
    const soll = !!e?.probeVon && !testmodus();
    if (!soll) { probeSchild?.remove(); probeSchild = null; return; }
    if (!probeSchild) {
      probeSchild = document.createElement('button');
      probeSchild.type = 'button';
      probeSchild.id = 'hm-probe';
      probeSchild.className = 'hm-px hm-chip hm-probe-chip';
      probeSchild.innerHTML = '<i class="hm-sym" aria-hidden="true" style="--sym: var(--px-spielstand)"></i><span>Probe-Kopie</span>';
      probeSchild.title = `Du spielst eine Probe-Kopie. ${wort('Tippen', 'Klicken')} zum Übernehmen oder Verwerfen.`;
      probeSchild.addEventListener('click', () => panel('liste'));
    }
    if (seite && probeSchild.parentNode !== seite) seite.append(probeSchild);
    else if (!seite && !probeSchild.parentNode) document.body.append(probeSchild);
  }

  // Nach dem Laden: Name in den Spielstand, Fenstertitel, Probe-Schild, Erinnerung (einmal).
  // state.js lädt asynchron, darum auf 'ready' und auf das erste 'sim:change' (load) hören.
  let erinnert = false;
  function nachLaden() {
    const st = aktuell();
    if (!st) return;
    if (!st.testmodus) {
      const e = plaetze.aktiverPlatz();
      if (e && st.harborName !== e.name) st.harborName = e.name;
      if (e?.name) document.title = `${e.name} · Hafenmeister`;
    }
    zeigeProbe();
    schild.zeigen();
    if (erinnert) return;
    erinnert = true;
    // Beim Laden mussten Gäste umziehen oder abreisen (Box fehlt, Bauwerk beschädigt): sagen statt still (C2)
    const rep = st.testmodus ? null : game.sim?.reparatur?.();
    if (rep && (rep.umgezogen + rep.abgereist) > 0) {
      const teile = [];
      if (rep.umgezogen) teile.push(`${rep.umgezogen} ${rep.umgezogen === 1 ? 'Boot ist' : 'Boote sind'} in eine andere Box umgezogen`);
      if (rep.abgereist) teile.push(`${rep.abgereist} ${rep.abgereist === 1 ? 'Gast ist' : 'Gäste sind'} ohne Rechnung abgereist, weil keine Box mehr passte`);
      setTimeout(() => game.banner?.zeige?.('welle', 'Spielstand geprüft', `Beim Laden: ${teile.join(', ')}.`, 10), 1200);
    }
    // Beschädigter Stand oder Browser ohne Speicher geht vor jeder anderen Frage
    if (ladeMeldung && !st.testmodus) {
      showKaputtMeldung({ ...ladeMeldung, kaputt: plaetze.kaputtLesen, ...anhalten() });
      return;
    }
    if (!storageAvailable() && !st.testmodus && !ohneSpeicherGemeldet) {
      ohneSpeicherGemeldet = true;
      gemeldet.add('kein-speicher');
      showOhneSpeicherMeldung({ getGame: aktuell, ...anhalten() });
      return;
    }
    // App vom Home-Bildschirm, erster Start ohne eigenen Hafen: Hafen aus Safari holen (W2-33, speichern A1)
    if (!st.testmodus && appFrageFaellig({ verzeichnis: plaetze.verzeichnis(), state: st })) {
      zeigeAppFrage({ ...anhalten(), einfuegen: () => panel('liste', { einfuegen: true }) });
      return;
    }
    // Safari-Erinnerung erst, wenn es den Hafen schon ein paar Tage gibt (nicht beim ersten Start)
    const seit = Date.parse(plaetze.aktiverPlatz()?.erstellt ?? '');
    const alt = !Number.isNaN(seit) && Date.now() - seit > 3 * 86400000;
    if (!(alt && showExportReminderIfDue({ getGame: aktuell }))) startFrage(st);
    if (!plaetze.bildLesen(plaetze.aktiverPlatz()?.id ?? '')) setTimeout(bildMachen, 4000);
  }
  // Start mit "Weiter": nur wenn es mehrere Häfen gibt und die Seite normal geöffnet wurde
  const direkt = direktGestartet();
  function startFrage(st) {
    if (direkt || st.testmodus || navigator.webdriver || location.search || startCode) return;
    const v = plaetze.verzeichnis();
    if (v.plaetze.length < 2) return;
    // Spiel pausieren wie mit dem Pause-Knopf (Anzeige stimmt), danach wie vorher weiter
    const warPausiert = !!game.paused;
    if (!warPausiert) game.setPaused?.(true);
    const weiter = () => { if (!warPausiert) game.setPaused?.(false); };
    openStart({
      eintrag: plaetze.aktiverPlatz(),
      info: plaetze.infoAus(st),
      bild: plaetze.bildLesen(v.aktiv),
      anzahl: v.plaetze.length,
      weiter,
      andere: () => { weiter(); panel('liste'); },
      neu: () => { weiter(); panel('neu'); },
    });
  }

  // Link mit ?code=... (Hafen geteilt, P42 F41): nach dem Start gleich "Neues Spiel" mit dem Code zeigen.
  // Den Code aus der Adresse nehmen, damit ein Neuladen nicht wieder fragt.
  let startCode = null;
  try {
    const q = new URLSearchParams(location.search);
    startCode = q.get('code');
    if (startCode) {
      q.delete('code');
      const rest = q.toString();
      history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
    }
  } catch { /* ohne Adresse */ }
  if (startCode) {
    let gezeigt = false;
    const zeigeCode = () => { if (gezeigt) return; gezeigt = true; setTimeout(() => panel('neu', { startCode }), 600); };
    game.on('ready', zeigeCode);
  }

  game.on('ready', nachLaden);
  game.on('sim:change', (d) => { if (d?.reason === 'load') nachLaden(); });
  game.on('spielstand-name', (name) => { document.title = `${name} · Hafenmeister`; });
}
