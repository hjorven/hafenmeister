// Große Ankünfte (Paket P47, Roadmap F31, W2-12, docs/grosse-ankuenfte.md).
//
// Wenn ein großes Schiff in den Spielbereich einläuft, wird das ein kleines Ereignis:
//   Horn     das Schiff tutet einmal beim Einlaufen (Größe und Zahl der Stöße je Art, links/rechts nach Lage im Bild)
//   Meldung  "Kreuzfahrtschiff läuft ein" im Meldeplatz, mit "Mitfahren" (und "Zurück" während der Kamerafahrt);
//            liegt das Schiff schon, heißt sie "... hat festgemacht" (8x, W2-12)
//   Kamera   kurze Kamerafahrt: weich zum Schiff, ein paar Sekunden mitfahren, dann zurück an die alte Stelle.
//            Nur wenn der Spieler gerade nichts tut (keine Berührung seit IDLE_S, kein Boot gewählt, nicht im
//            Bauen, keine Karte offen, keine wichtige Meldung, nicht "Weniger Bewegung"). Jede Berührung, jedes
//            Mausrad und jede Taste beenden die Fahrt sofort, die Kamera bleibt dann, wo der Spieler sie hinschiebt.
//   Mitfahren  auf Wunsch folgt die Kamera dem Schiff bis zum Festmachen und noch MITFAHREN_NACH_S Sekunden.
//            Bei "Weniger Bewegung" heißt der Knopf "Zeigen" und springt einmal zum Schiff.
// Das Schiff steht dabei in der freien Fläche (nicht unter der Meldung, den Leisten oder am Bildrand, W2-12).
// Große Schiffe sind: Kreuzfahrtschiff, Flottenbesuch und Windjammer (render/services-besuch.js, Ereignis
// 'besuch:einlaufen') und die seltenen Besucher aus P40 (features/besucher.js, boat.besucher).
// Abschaltbar in den Einstellungen (ui/einstellungen.js, Wahl 'ankuenfte': Mit Kamera / Nur Horn / Aus).
// Das Tempo ändert sich nie von selbst.
// Schnittstelle: game.ankunft = { laeuft, modus, ansehen(key?), mitfahren(key?), zurueck(), aktuelle(), meldung(), lage(), probe(art) }.
// Zum Ausprobieren: ?ankunft=kreuzfahrt|flottenbesuch|windjammer (Stufe 6 mit ?stufe=6&services=alle).

import { VORRANG } from '../ui/meldungen.js';
import { SCHIFF_TEXTE } from '../data/besucher.js';
import { istEhrenplatz } from './besucher-regeln.js';
import { AUFTRITTE } from '../data/besuchswege.js';

export const IDLE_S = 4;            // so lange muss der Spieler nichts berührt haben, bevor die Kamera von selbst fährt
export const ABSTAND_S = 60;        // höchstens eine Kamerafahrt von selbst je Minute
export const ANFLUG_S = 1.8;        // weich hin
export const FOLGEN_S = 5;          // mitfahren
export const RUECK_S = 1.6;         // weich zurück
export const MELDUNG_S = 9;         // so lange steht die Meldung (sichtbare Zeit)
export const WICHTIG_AB = 60;       // ab diesem Vorrang einer stehenden Meldung fährt die Kamera nicht von selbst
export const VORRANG_FAHRT = 59;    // Vorrang der Meldung, solange die Kamera fährt
export const MITFAHREN_NACH_S = 3;  // "Mitfahren": nach dem Festmachen noch so lange beim Schiff bleiben
export const MITFAHREN_MAX_S = 240; // "Mitfahren" endet spätestens nach so vielen echten Sekunden
export const FUNK_WARTEN_S = 45;    // so lange wartet die Ansage eines Besuchers höchstens auf seine Funk-Anmeldung

// Dienste-Besuche (data/besuchswege.js, AUFTRITTE[id].art). Das tägliche Ausflugsschiff zählt nicht.
export const DIENST_ARTEN = {
  kreuzfahrt: {
    titel: 'Kreuzfahrtschiff läuft ein', titelFest: 'Kreuzfahrtschiff hat festgemacht', satz: 'Gleich kommen viele Tagesgäste in den Ort.',
    sym: 'schiff', horn: { groesse: 'XXL', stoesse: 1 },
  },
  flottenbesuch: {
    titel: 'Flottenbesuch läuft ein', titelFest: 'Flottenbesuch hat festgemacht', satz: 'Korvette und Minenjagdboot machen am Marineanleger fest. Zuschauer kommen an die Pier.',
    sym: 'schiff', horn: { groesse: 'XXL', stoesse: 2, kurz: true },
  },
  windjammer: {
    titel: 'Großsegler laufen ein', titelFest: 'Großsegler liegen vor der Pier', satz: 'Drei Traditionssegler kommen unter Segeln und ankern vor der Pier.',
    sym: 'kogge', horn: { groesse: 'XL', stoesse: 2, kurz: true }, breite: 220,   // drei Schiffe hintereinander
  },
  // P72 Werfthafen: ein Großsegler oder eine Großyacht kommt zur Überholung ins Dock (alle 3 bis 4 Tage)
  ueberholung: {
    titel: 'Werftkunde läuft ein', titelFest: 'Werftkunde ist eingelaufen', satz: 'Ein großes Schiff kommt zur Überholung. Der Schiffslift hebt es aus dem Wasser.',
    sym: 'schiff', horn: { groesse: 'XL', stoesse: 1 },
  },
};

// Hörner der seltenen Besucher (P40)
export const BESUCHER_HORN = {
  weltumsegler: { groesse: 'M', stoesse: 1 },
  museumsschiff: { groesse: 'L', stoesse: 3, kurz: true },
  forschungsschiff: { groesse: 'L', stoesse: 1 },
  koenigsyacht: { groesse: 'XL', stoesse: 2 },
};

const gross = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);

/**
 * Titel und Satz der Meldung für einen seltenen Besucher. platz: per Funk frei gehaltener Platz (oder null),
 * ehren: ist er ein Ehrenplatz (Stegkopf, Kai)? Sonst heißt er "Box".
 */
export function besucherText(art, name = null, platz = null, ehren = true) {
  const t = SCHIFF_TEXTE[art];
  if (!t) return null;
  const n = name ? ` „${name}“` : '';
  const titel = `${gross(t.artikel)} ${t.titel}${n} läuft ein`;
  const titelFest = `${gross(t.artikel)} ${t.titel}${n} hat festgemacht`;
  const er = gross(t.artikel === 'die' ? 'sie' : 'er');
  const satz = platz ? (ehren ? `${er} fährt zum Ehrenplatz ${platz}.` : `${er} fährt zu Box ${platz}.`) : t.kommt;
  return { titel, titelFest, satz };
}

/** Titel der Meldung jetzt: liegt das Schiff schon (bei 8x oft, bevor die Kamera da ist), sagt sie das. */
export function titelJetzt(k) {
  return k.fertig?.() && k.titelFest ? k.titelFest : k.titel;
}

/**
 * Wie weit vor dem Spielbereich (Meter) ein Dienste-Besuch angesagt wird (Welle 1 gross C1). Bei 1x am Rand des
 * Spielbereichs (rund 20 s vor dem Festmachen). Beim Vorspulen dauert das ganze Einlaufen (0,12 Tag) bei 8x nur
 * rund 4 s: dann gleich, sobald das Schiff draußen losfährt, sonst liegt es schon, wenn die Kamera ankommt.
 */
export function vorlaufMeter(tempo) {
  const t = Number(tempo) || 1;
  return t <= 1 ? 0 : Infinity;
}

/**
 * Freie Stelle im Bild (W2-12, Welle 1 gross B3): p = { x, y } Bildpunkt, deckel = Rechtecke { x0, y0, x1, y1 }
 * (Meldung, Leisten, Karte), w/h Bildgröße, noetig = Mindestabstand in Pixeln zu Deckeln und Bildrand.
 * Liefert p selbst, wenn dort genug Platz ist, sonst die nächste Stelle mit genug Abstand (mit zug > 0 etwas
 * weiter in die freie Fläche), ohne solche Stelle die freieste.
 */
export function freieStelle(p, deckel, w, h, noetig, zug = 0.5, zelle = 16) {
  const abstand = (x, y) => {
    let d = Math.min(x, y, w - x, h - y);
    for (const r of deckel) {
      const dx = Math.max(r.x0 - 6 - x, 0, x - r.x1 - 6);
      const dy = Math.max(r.y0 - 6 - y, 0, y - r.y1 - 6);
      d = Math.min(d, Math.hypot(dx, dy));
      if (d <= 0) return 0;
    }
    return d;
  };
  const hier = abstand(p.x, p.y);
  if (hier >= noetig) return { x: p.x, y: p.y, frei: true, abstand: hier };
  let best = null, bestWeg = Infinity, freiest = null, maxD = -1;
  for (let y = zelle / 2; y < h; y += zelle) {
    for (let x = zelle / 2; x < w; x += zelle) {
      const d = abstand(x, y);
      if (d > maxD) { maxD = d; freiest = { x, y }; }
      if (d < noetig) continue;
      const weg = Math.hypot(x - p.x, y - p.y) - (d - noetig) * zug;
      if (weg < bestWeg) { bestWeg = weg; best = { x, y }; }
    }
  }
  const z = best ?? freiest ?? p;
  return { x: z.x, y: z.y, frei: false, abstand: best ? noetig : Math.max(0, maxD) };
}

/** Liegt der Punkt im Spielbereich (rect = game.gelaende.spielRect())? Ohne Rechteck: immer. */
export function imBereich(p, rect, rand = 0) {
  if (!p) return false;
  if (!rect) return true;
  return p.x > rect.minX - rand && p.x < rect.maxX + rand && p.z > rect.minZ - rand && p.z < rect.maxZ + rand;
}

/** Sichtbreite in Metern, in der ein Schiff der Länge L mit etwas Wasser drumherum gut zu sehen ist. */
export function zielBreite(L, minW = 15, maxW = 1000) {
  const w = Math.max(110, (L || 20) * 3);
  return Math.min(Math.max(w, minW), maxW);
}

/**
 * Darf die Kamera jetzt von selbst fahren? Liefert null (ja) oder den Grund (nein).
 * lage: { wahl, ruhig, versteckt, ruhe, gedrueckt, bauen, karte, foto, schauen, einstieg, gewaehlt, fliegt, seitLetzter, vorrang, pause }
 */
export function grundGegenKamera(lage) {
  if (lage.wahl !== 'kamera') return 'einstellung';
  // "Weniger Bewegung" (game.ruhig()): wie "Nur Horn" (Welle 1 barriere B1)
  if (lage.ruhig) return 'ruhig';
  if (lage.versteckt) return 'versteckt';
  if (lage.pause) return 'pause';
  if (lage.gedrueckt) return 'beruehrt';
  if (!(lage.ruhe >= IDLE_S)) return 'beschaeftigt';
  if (lage.bauen) return 'bauen';
  if (lage.karte) return 'karte';
  if (lage.foto && !lage.schauen) return 'foto';
  if (lage.einstieg) return 'einstieg';
  if (lage.gewaehlt) return 'gewaehlt';
  if (lage.fliegt) return 'fliegt';
  if (lage.seitLetzter != null && lage.seitLetzter < ABSTAND_S) return 'abstand';
  if (lage.vorrang >= WICHTIG_AB) return 'meldung';
  return null;
}

const glatt = (u) => { const t = Math.max(0, Math.min(1, u)); return t * t * (3 - 2 * t); };

const CSS = `
#hm-ankunft { position: absolute; z-index: 25; left: 50%; transform: translateX(-50%);
  bottom: calc(var(--hm-unten, 12px) + 132px); width: min(420px, calc(100% - 32px));
  display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px 10px; color: var(--hm-tinte, #283648); line-height: 1.3; }
#hm-ankunft:not(.hm-px) { background: #fffcf6; border: 2px solid #283648; }
#hm-ankunft[hidden], #hm-ankunft.zurueck, body.building #hm-ankunft, body.card-open #hm-ankunft,
body.foto #hm-ankunft { display: none !important; }
#hm-ankunft > .hm-sym { flex: none; width: 24px; height: 24px; margin-top: 2px; }
#hm-ankunft .an-text { flex: 1; min-width: 0; }
#hm-ankunft strong { display: block; font-weight: 600; cursor: pointer; }
#hm-ankunft .an-satz { display: block; font-size: max(13px, .8125rem); }
#hm-ankunft .an-knoepfe { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
#hm-ankunft .an-knoepfe .hm-knopf { flex: 0 0 auto; min-height: 40px; padding: 4px 12px; font: 600 14px/1.1 var(--hm-text, inherit); cursor: pointer; white-space: nowrap; }
#hm-ankunft .an-knoepfe .hm-knopf:not(.hm-px) { background: #fffcf6; border: 2px solid #283648; }
@media (max-height: 500px) {
  #hm-ankunft { gap: 8px; padding: 6px 10px 7px; line-height: 1.2; }
  #hm-ankunft > .hm-sym { width: 20px; height: 20px; margin-top: 0; }
  #hm-ankunft .an-satz { font-size: 12px; }
  #hm-ankunft .an-knoepfe { margin-top: 4px; }
  #hm-ankunft .an-knoepfe .hm-knopf { min-height: 32px; padding: 2px 10px; font-size: 13px; }
}
`;

export function init(game) {
  // Meldungsart anmelden (Meldungsbudget, ui/meldungen.js game.meldungen.art)
  game.meldungen?.art?.({ id: 'ankunft', rang: VORRANG.ankunft ?? 53 });
  if (typeof document === 'undefined') return;
  const params = new URLSearchParams(location.search);
  const cam = () => game.camera;
  const wahl = () => game.einstellungen?.wert?.('ankuenfte') ?? 'kamera';
  // "Weniger Bewegung": keine Fahrt von selbst, "Mitfahren" wird zu "Zeigen" (ein Sprung, Welle 1 barriere B1)
  const ruhig = () => { try { return !!game.ruhig?.(); } catch { return false; } };

  // ------------------------------------------------------------------ Eingaben des Spielers
  let letzteEingabe = performance.now();
  const zeiger = new Set();
  const inMeldung = (e) => !!e?.target?.closest?.('#hm-ankunft');
  const eingabe = (e) => {
    if (inMeldung(e)) return;
    letzteEingabe = performance.now();
    // auch die Rückfahrt: sonst zieht die Kamera den Spieler 1,6 s lang zurück (W2-14, Welle 1 kamera B2)
    if (fahrt) abbrechen();
  };
  addEventListener('pointerdown', (e) => { zeiger.add(e.pointerId); eingabe(e); }, true);
  addEventListener('pointerup', (e) => zeiger.delete(e.pointerId), true);
  addEventListener('pointercancel', (e) => zeiger.delete(e.pointerId), true);
  addEventListener('wheel', eingabe, { capture: true, passive: true });
  addEventListener('keydown', (e) => { if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) eingabe(e); }, true);
  addEventListener('blur', () => zeiger.clear());

  // ------------------------------------------------------------------ Meldung
  const stil = document.createElement('style');
  stil.textContent = CSS;
  document.head.append(stil);
  const host = document.getElementById('game') ?? document.body;
  const box = document.createElement('div');
  box.id = 'hm-ankunft';
  box.className = 'hm-px';
  box.setAttribute('role', 'status');
  box.hidden = true;
  host.append(box);
  game.meldungen?.anmelden?.('#hm-ankunft', 'ankunft');

  let gewuenscht = false;
  function wuensche(an) {
    if (an === gewuenscht) return;
    gewuenscht = an;
    if (an) game.meldungen?.wunsch('ankunft', VORRANG.ankunft ?? 53);
    else game.meldungen?.fertig('ankunft');
  }
  const knopf = (text, fn, primaer = false) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `hm-knopf hm-px${primaer ? ' hm-primaer' : ''}`;
    b.textContent = text;
    b.addEventListener('click', (e) => { e.stopPropagation(); fn(); });
    return b;
  };

  let meldung = null;   // { k (Kandidat), sichtbar }
  let zeichen = '';
  function zeichne() {
    if (!meldung) return;
    const k = meldung.k;
    const faehrt = !!fahrt && fahrt.k === k;
    const modus = faehrt ? fahrt.modus : '';
    const fertig = k.fertig();
    const still = ruhig();
    const titelText = titelJetzt(k);
    const sig = `${k.key}|${modus}|${titelText}|${k.satz}|${fertig}|${still}`;
    if (sig === zeichen) return;
    zeichen = sig;
    const sym = document.createElement('i');
    sym.className = 'hm-sym';
    sym.setAttribute('aria-hidden', 'true');
    sym.style.setProperty('--sym', `var(--px-${k.sym ?? 'schiff'}, var(--px-schiff))`);
    const text = document.createElement('div');
    text.className = 'an-text';
    const titel = document.createElement('strong');
    titel.textContent = titelText;
    titel.addEventListener('click', (e) => { e.stopPropagation(); if (!faehrt) (fertig ? ansehen(k) : mitfahren(k)); });
    const satz = document.createElement('span');
    satz.className = 'an-satz';
    satz.textContent = k.satz ?? '';
    const knoepfe = document.createElement('div');
    knoepfe.className = 'an-knoepfe';
    if (faehrt) {
      // Kurze Fahrt von selbst: "Mitfahren" verlängert sie bis zum Festmachen
      if (modus === 'kurz' && !fertig && !fahrt.zurueck) knoepfe.append(knopf('Mitfahren', () => mitfahren(k), true));
      knoepfe.append(knopf('Zurück', () => zurueck()));
    } else if (k.pos()) {
      if (still) knoepfe.append(knopf('Zeigen', () => zeigen(k), true));
      else if (fertig) knoepfe.append(knopf('Ansehen', () => ansehen(k), true));
      else knoepfe.append(knopf('Mitfahren', () => mitfahren(k), true));
    }
    text.append(titel, satz);
    if (knoepfe.childElementCount) text.append(knoepfe);
    box.replaceChildren(sym, text);
  }
  function zeigeMeldung(k) {
    meldung = { k, sichtbar: 0 };
    zeichen = '';
    box.hidden = false;
    wuensche(true);
    zeichne();
  }
  function schliesseMeldung() {
    meldung = null;
    box.hidden = true;
    wuensche(false);
  }

  // ------------------------------------------------------------------ Kandidaten
  // { key, titel, titelFest, satz, sym, horn, laenge, pos() -> {x,z}|null, fertig() -> bool, bereit()?, text()?, angesagt, seit }
  const kandidaten = new Map();
  const angesagt = new Set();   // Schlüssel, die heute schon tuteten (Tag:key)
  const tagKey = (key) => `${game.state?.tag ?? game.sim?.state?.day ?? 0}:${key}`;

  game.on('besuch:einlaufen', (b) => {
    const art = DIENST_ARTEN[b?.art];
    if (!art || !b.gruppe) return;
    // Ein Besuch mit mehreren Schiffen (Flotte, Windjammer) zählt als eine Ankunft: das erste Schiff führt
    const key = `dienst:${b.id}`;
    if (kandidaten.has(key) || angesagt.has(tagKey(key))) return;
    kandidaten.set(key, {
      key, ...art, laenge: b.laenge ?? 60,
      pos: () => (b.gruppe.visible ? { x: b.gruppe.position.x, z: b.gruppe.position.z } : null),
      fertig: () => !b.gruppe.visible || !!b.amPlatz?.(),
      // Liegeplatz des ersten Schiffs (data/besuchswege.js), dort liegt es nach dem Einlaufen
      ziel: () => platzLage(AUFTRITTE[b.id]?.schiffe?.[0]?.platz),
      seit: performance.now(),
    });
  });

  // Funk-Anmeldung eines Besuchers (features/besucher.js, Meldung typ 'anmeldung'): steht sie noch aus oder gerade
  // im Meldeplatz, wartet die Ansage "läuft ein" (Welle 1 gross C2). Gesehen ist sie, sobald sie einmal vorn war.
  const funkGesehen = new Set();
  function funkOffen(id) {
    const b = game.sim?.state?.boats?.[id];
    if (!b?.funk) return false;
    const m = game.besucher?.meldung?.();
    if (m && m.typ === 'anmeldung' && m.boatId === id) { funkGesehen.add(id); return true; }
    if (funkGesehen.has(id)) return false;
    const h = game.besucher?.heute?.();
    return h?.boatId === id && h.phase === 'angemeldet' && b.status === 'expected' && game.sim?.state?.phase === 'day';
  }

  game.on('boot-kommt', (info) => {
    if (info?.id == null) return;
    const boot = game.sim?.state?.boats?.[info.id];
    const art = boot?.besucher;
    if (!art || !SCHIFF_TEXTE[art]) return;
    const key = `besucher:${info.id}`;
    if (kandidaten.has(key) || angesagt.has(tagKey(key))) return;
    // Text erst bei der Ansage: der Platz steht oft erst fest, wenn der Spieler auf den Funk geantwortet hat
    const text = () => {
      const b = game.sim?.state?.boats?.[info.id] ?? boot;
      const h = game.besucher?.heute?.();
      const meiner = h?.boatId === info.id;
      const platz = meiner && h?.ehrenplatz !== false ? b.funk?.platz ?? null : null;
      const ehren = platz ? istEhrenplatz(game.sim?.ctx?.berthById?.[platz]) : true;
      return besucherText(art, (meiner ? h.name : null) ?? b.bootsname ?? null, platz, ehren);
    };
    let wartetSeit = null;   // seit wann das Boot ansagebereit ist, aber noch auf den Funk wartet
    kandidaten.set(key, {
      key, ...text(), text, sym: 'schiff', horn: BESUCHER_HORN[art] ?? { groesse: 'L', stoesse: 1 },
      laenge: boot.length ?? 14,
      // Solange das Boot draußen auf seinen Start wartet, ist es unsichtbar: dann keine Lage
      pos: () => { const a = game.boatView?.boot?.(info.id); return a && a.model?.visible !== false ? { x: a.x, z: a.z } : null; },
      // Fertig, sobald es an der Boje oder in der Box fest ist (oder nicht mehr da)
      fertig: () => { const a = game.boatView?.boot?.(info.id); return !a || !!a.moored || !game.sim?.state?.boats?.[info.id]; },
      ziel: () => { const x = game.sim?.state?.boats?.[info.id]; return platzLage(x?.berthId ?? x?.funk?.platz); },
      seit: performance.now(),
      // Ein Gastboot reist lange über See an: angesagt wird es an der Einfahrt ins Revier ('boat:im-revier')
      // oder sobald es im Bild ist, nicht schon draußen am Rand des Spielbereichs. Erst nach seinem Funk.
      bereit: () => {
        let da = imRevier.has(info.id);
        if (!da) {
          const a = game.boatView?.boot?.(info.id);
          da = !!a && a.model?.visible !== false && !!game.boatAnim?.imBild?.(a.x, a.z, (a.info?.length ?? 14) / 2);
        }
        if (!da) return false;
        if (!funkOffen(info.id)) return true;
        wartetSeit ??= performance.now();
        return performance.now() - wartetSeit > FUNK_WARTEN_S * 1000;
      },
    });
  });
  const imRevier = new Set();
  function platzLage(id) {
    if (!id) return null;
    try { const p = game.stege?.platz?.(id); return p && Number.isFinite(p.x) && Number.isFinite(p.z) ? { x: p.x, z: p.z } : null; } catch { return null; }
  }
  game.on('boat:im-revier', (d) => { if (d?.id != null && kandidaten.has(`besucher:${d.id}`)) imRevier.add(d.id); });

  const neu = () => { kandidaten.clear(); angesagt.clear(); imRevier.clear(); funkGesehen.clear(); abbrechen(); schliesseMeldung(); };
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') neu(); });

  function bildX(p) {
    try {
      const v = new game.THREE.Vector3(p.x, 0, p.z).project(cam().camera);
      return Math.max(-1, Math.min(1, v.x));
    } catch { return 0; }
  }

  let letzterGrund = null;   // warum die letzte Ansage ohne Kamerafahrt blieb (null: sie fuhr)
  function ansagen(k) {
    k.angesagt = true;
    angesagt.add(tagKey(k.key));
    if (k.text) Object.assign(k, k.text() ?? {});
    zeigeMeldung(k);
    if (wahl() !== 'aus') {
      const p = k.pos();
      game.emit('horn', { ...k.horn, pan: p ? bildX(p) * 0.6 : 0 });
      const grund = grundGegenKamera(lage());
      letzterGrund = grund;
      if (!grund) starte(k, true);
    }
    game.emit('ankunft:angesagt', { key: k.key, titel: k.titel, kamera: !!fahrt });
  }

  function lage() {
    const b = document.body.classList;
    const st = game.meldungen?.stand?.();
    return {
      wahl: wahl(), ruhig: ruhig(), versteckt: document.hidden, pause: !!game.paused, gedrueckt: zeiger.size > 0,
      ruhe: (performance.now() - letzteEingabe) / 1000,
      bauen: b.contains('building'), karte: b.contains('card-open'), foto: b.contains('foto'),
      schauen: !!game.hafenSchauen?.aktiv, einstieg: !!game.einstieg?.schritt?.(),
      gewaehlt: game.sim?.selected != null, fliegt: !!cam()?._fly,
      seitLetzter: letzteFahrt == null ? null : (performance.now() - letzteFahrt) / 1000,
      vorrang: st && st.steht !== 'ankunft' ? st.vorrang : -Infinity,
    };
  }

  // ------------------------------------------------------------------ Freie Fläche (W2-12, Welle 1 gross B2/B3)
  // Was über dem Bild liegt (Leisten, Meldeplatz mit dieser Meldung, Bootskarte), als Rechtecke relativ zur
  // Leinwand; wie ui/input-touch.js beim gewählten Boot.
  const DECKEL = ['card', 'hm-funk', 'hm-funk-anmeldung', 'btn-kompass', 'hm-werkzeuge'];
  const GRUPPEN = ['hud-top', 'hud-bottom', 'hm-seite', 'hm-zielbrett', 'hm-zeit', 'hm-meldeplatz'];
  function deckel(ohneMeldung = false) {
    const el = game.canvas;
    const c = el?.getBoundingClientRect?.() ?? { left: 0, top: 0, width: innerWidth, height: innerHeight };
    const liste = [];
    const nimm = (e) => {
      if (!e || e.hidden) return;
      const r = e.getBoundingClientRect();
      if (r.width < 4 || r.height < 4) return;
      const cs = getComputedStyle(e);
      if (cs.visibility === 'hidden' || cs.display === 'none') return;
      liste.push({ x0: r.left - c.left, y0: r.top - c.top, x1: r.right - c.left, y1: r.bottom - c.top });
    };
    for (const id of DECKEL) nimm(document.getElementById(id));
    for (const id of GRUPPEN) {
      for (const e of document.getElementById(id)?.children ?? []) if (!GRUPPEN.includes(e.id) && !(ohneMeldung && e === box)) nimm(e);
    }
    return { liste, w: c.width || 1, h: c.height || 1 };
  }
  // Mindestabstand des Schiffsmittelpunkts zu Deckeln und Rand: halbe Schiffslänge im Bild, gedeckelt
  // (knapp: nur für die Rückfahrt, die alte Ansicht soll so wenig wie möglich rücken)
  const noetigPx = (laenge, breiteM, w, h, knapp = false) => {
    const halb = (laenge || 60) / 2 * w / Math.max(1, breiteM);
    return knapp ? Math.max(24, Math.min(halb + 8, 0.2 * Math.min(w, h))) : Math.max(36, Math.min(halb + 12, 0.3 * Math.min(w, h)));
  };
  // Weltvektor vom Punkt unter dem Bildpunkt a (CSS-Pixel der Leinwand) zum Blickpunkt
  function versatz(a, w, h) {
    const c = cam();
    const sx = c.screenW / w, sy = c.screenH / h;
    const m = c.screenToWorld(c.screenW / 2, c.screenH / 2);
    const p = c.screenToWorld(a.x * sx, a.y * sy);
    if (!m || !p) return { x: 0, z: 0 };
    return { x: m.x - p.x, z: m.z - p.z };
  }
  // Sichtbreite der Fahrt: am Handy quer ist das Bild flach, dann weiter weg, damit das Schiff ganz hineinpasst
  function fahrtBreite(k) {
    const c = cam();
    const { w, h } = deckel();
    const quer = h < 500 && w > h ? Math.max(1, (w / h) * 0.75) : 1;
    return k.breite ?? zielBreite(k.laenge * quer, c.minWidth, Math.max(c.maxWidth, c._homeWidth || 0));
  }
  // Wohin im Bild das Schiff während der Fahrt kommt: Bildmitte, wenn dort frei, sonst die nächste freie Stelle
  function anker(f) {
    const { liste, w, h } = deckel();
    const s = freieStelle({ x: w / 2, y: h / 2 }, liste, w, h, noetigPx(f.k.laenge, f.breite, w, h));
    return { x: s.x, y: s.y, w, h };
  }
  // Rückfahrt: liegt das Schiff in der alten Ansicht unter einer Leiste oder am Rand (aber im Bild oder knapp
  // daneben), rückt die alte Ansicht so wenig wie nötig, bis es frei liegt. Sonst bleibt die alte Ansicht.
  // Gemessen wird am Liegeplatz, dort liegt es gleich (Kreuzfahrt an P01 liegt hochkant oben am Rand), sonst
  // an seiner Lage. Diese Meldung zählt dabei nicht, sie geht nach ein paar Sekunden.
  function rueckZiel(f) {
    const c = cam();
    const p = f.k.ziel?.() ?? f.k.pos();
    if (!p || !(f.von.w > 0)) return f.von;
    // Die alte Ansicht kurz einstellen (ohne Bild), dort messen, dann die jetzige wiederherstellen
    const jetzt = { x: c.target.x, z: c.target.z, w: c.viewWidth, yaw: c.yaw, pitch: c.pitch };
    const onChange = c.onChange;
    c.onChange = null;
    try {
      const { liste, w, h } = deckel(true);
      c.target.x = f.von.x; c.target.z = f.von.z; c.viewWidth = f.von.w;
      c._apply();
      const q = new game.THREE.Vector3(p.x, 0, p.z).project(c.camera);
      if (q.z > 1) return f.von;
      const pt = { x: (q.x + 1) / 2 * w, y: (1 - q.y) / 2 * h };
      if (pt.x < -0.25 * w || pt.x > 1.25 * w || pt.y < -0.25 * h || pt.y > 1.25 * h) return f.von;
      const z = freieStelle(pt, liste, w, h, noetigPx(f.k.laenge, f.von.w, w, h, true), 0);
      if (z.frei) return f.von;
      const sx = c.screenW / w, sy = c.screenH / h;
      const a = c.screenToWorld(pt.x * sx, pt.y * sy), b = c.screenToWorld(z.x * sx, z.y * sy);
      if (!a || !b) return f.von;
      return { x: f.von.x + (a.x - b.x), z: f.von.z + (a.z - b.z), w: f.von.w };
    } catch { return f.von; } finally {
      c.target.x = jetzt.x; c.target.z = jetzt.z; c.viewWidth = jetzt.w; c.yaw = jetzt.yaw; c.pitch = jetzt.pitch;
      c._apply();
      c.onChange = onChange;
    }
  }

  // ------------------------------------------------------------------ Kamerafahrt
  // { k, t0, modus ('kurz' | 'mit'), auto, schauen, rundflug, von: {x,z,w}, breite, zurueck, tz, ab, ziel,
  //   anker, ankerT, lauf (echte Sekunden ohne Pause), festSeit }
  let fahrt = null;
  let letzteFahrt = null;
  let letztesRueckZiel = null;   // wohin die letzte Rückfahrt ging (Tests)

  function starte(k, auto, modus = 'kurz') {
    const c = cam();
    if (!c?.flyTo || !k.pos()) return false;
    if (fahrt) beende(false);
    const schauen = !!game.hafenSchauen?.aktiv;
    const rundflug = schauen && !!game.foto?.rundflugAktiv;
    if (rundflug) game.foto.rundflug(false);
    fahrt = {
      k, t0: performance.now(), auto, modus, schauen, rundflug,
      von: { x: c.target.x, z: c.target.z, w: c.viewWidth },
      breite: fahrtBreite(k),
      zurueck: false, anker: null, ankerT: 0, lauf: 0, festSeit: null,
    };
    if (auto) letzteFahrt = performance.now();
    zeichen = '';
    zeichne();
    game.emit('ankunft:kamera', { key: k.key, an: true, auto, modus });
    return true;
  }
  function zoomAuf(w) {
    const c = cam();
    if (!(w > 0) || !(c.viewWidth > 0) || Math.abs(w - c.viewWidth) < 0.05) return;
    c.zoomAt(c.viewWidth / w);
  }
  // Ende der Fahrt. zurueckFliegen: Kamera fährt an die alte Stelle (nur wenn der Spieler nichts angefasst hat)
  function beende(zurueckFliegen) {
    if (!fahrt) return;
    if (zurueckFliegen && fahrt.auto && !fahrt.zurueck) {
      fahrt.zurueck = true;
      fahrt.tz = performance.now();
      fahrt.ab = { x: cam().target.x, z: cam().target.z, w: cam().viewWidth };
      fahrt.ziel = rueckZiel(fahrt);
      letztesRueckZiel = { ...fahrt.ziel };
      zeichen = '';
      zeichne();
      return;
    }
    const f = fahrt;
    fahrt = null;
    if (f.rundflug && game.hafenSchauen?.aktiv) game.foto?.rundflug?.(true);
    zeichen = '';
    zeichne();
    game.emit('ankunft:kamera', { key: f.k.key, an: false });
  }
  // Spieler fasst an: sofort aus, nicht zurückfliegen, Blick bleibt
  function abbrechen() {
    if (!fahrt) return;
    cam()?.stopFahrt?.();
    fahrt.zurueck = false;
    fahrt.auto = false;
    beende(false);
  }

  function fahrtTick(echt) {
    if (!fahrt) return;
    const c = cam();
    const jetzt = performance.now();
    const b = document.body.classList;
    if (b.contains('building') || b.contains('card-open') || (b.contains('foto') && !fahrt.schauen) || game.sim?.selected != null) { abbrechen(); return; }
    // Kamera selbst bewegt (Tasten, Gesten anderer Module): Fahrt aus (W2-14 rig.eingriffSeit)
    if (c.eingriffSeit?.(fahrt.t0)) { abbrechen(); return; }
    if (fahrt.zurueck) {
      const u = glatt((jetzt - fahrt.tz) / 1000 / RUECK_S);
      const { ab, ziel } = fahrt;
      c.flyTo(ab.x + (ziel.x - ab.x) * u, ab.z + (ziel.z - ab.z) * u);
      zoomAuf(ab.w + (ziel.w - ab.w) * u);
      if (u >= 1) { fahrt.auto = false; beende(false); }
      return;
    }
    if (!game.paused) fahrt.lauf += echt;
    const s = (jetzt - fahrt.t0) / 1000;
    const p = fahrt.k.pos();
    if (!p) { beende(true); return; }
    // Freie Stelle für das Schiff: alle 0,3 s neu messen (die Meldung kommt erst nach dem Start in den Platz)
    if (!fahrt.anker || jetzt - fahrt.ankerT > 300) { fahrt.anker = anker(fahrt); fahrt.ankerT = jetzt; }
    const off = versatz(fahrt.anker, fahrt.anker.w, fahrt.anker.h);
    const u = glatt(s / ANFLUG_S);
    const { von } = fahrt;
    const zx = p.x + off.x, zz = p.z + off.z;
    c.flyTo(von.x + (zx - von.x) * u, von.z + (zz - von.z) * u);
    zoomAuf(von.w + (fahrt.breite - von.w) * u);
    const fertig = fahrt.k.fertig();
    if (fahrt.modus === 'mit') {
      // Mitfahren: bis zum Festmachen und noch MITFAHREN_NACH_S, dann bleibt die Kamera beim Schiff
      if (fertig) fahrt.festSeit ??= jetzt;
      else fahrt.festSeit = null;
      if ((fahrt.festSeit != null && jetzt - fahrt.festSeit >= MITFAHREN_NACH_S * 1000) || fahrt.lauf >= MITFAHREN_MAX_S) beende(true);
      return;
    }
    const ende = ANFLUG_S + FOLGEN_S;
    if (s >= ende || (s >= ANFLUG_S + 1.5 && fertig)) beende(true);
  }

  // Kurz hinsehen (ohne Rückfahrt), z. B. wenn das Schiff schon liegt
  function ansehen(k = meldung?.k) {
    if (!k || !k.pos()) return false;
    if (ruhig()) return zeigen(k);
    letzteEingabe = performance.now();
    return starte(k, false, 'kurz');
  }
  // Mitfahren bis zum Festmachen; während der kurzen Fahrt von selbst verlängert es diese
  function mitfahren(k = meldung?.k) {
    if (!k || !k.pos()) return false;
    if (ruhig()) return zeigen(k);
    letzteEingabe = performance.now();
    if (fahrt && fahrt.k === k && !fahrt.zurueck) {
      fahrt.modus = 'mit';
      fahrt.auto = false;
      zeichen = '';
      zeichne();
      game.emit('ankunft:kamera', { key: k.key, an: true, auto: false, modus: 'mit' });
      return true;
    }
    return starte(k, false, 'mit');
  }
  // Weniger Bewegung: einmal zum Schiff springen (camera.flyTo springt dann), keine Fahrt, kein Folgen
  function zeigen(k = meldung?.k) {
    const c = cam();
    const p = k?.pos();
    if (!c?.flyTo || !p) return false;
    if (fahrt) abbrechen();
    letzteEingabe = performance.now();
    const breite = fahrtBreite(k);
    c.flyTo(p.x, p.z, breite);
    if (!c._fly) {
      // Angekommen (gesprungen): jetzt in die freie Fläche rücken
      const a = anker({ k, breite });
      const off = versatz(a, a.w, a.h);
      c.flyTo(p.x + off.x, p.z + off.z);
    }
    game.emit('ankunft:kamera', { key: k.key, an: true, auto: false, modus: 'zeigen' });
    game.emit('ankunft:kamera', { key: k.key, an: false });
    return true;
  }
  function zurueck() {
    if (!fahrt) return;
    const f = fahrt;
    f.auto = true;   // Zurück-Knopf: an die alte Stelle, auch nach "Mitfahren"
    f.zurueck = false;
    beende(true);
  }

  // ------------------------------------------------------------------ Takt
  let pruefZeit = 0;
  let letzteEcht = performance.now();
  game.onTick(() => {
    const jetzt = performance.now();
    const echt = Math.min(1, (jetzt - letzteEcht) / 1000);
    letzteEcht = jetzt;
    fahrtTick(echt);
    // Meldung: Zeit zählt nur sichtbar und nicht angehalten; während der Kamerafahrt bleibt sie stehen
    if (meldung) {
      // Während der Kamerafahrt geht die Meldung kurz vor (Ankündigungen, Funk): man sieht, warum die Kamera fährt,
      // und hat "Zurück" zur Hand. Wichtige Meldungen (ab WICHTIG_AB) bleiben vorn.
      if (gewuenscht) game.meldungen?.wunsch('ankunft', fahrt && fahrt.k === meldung.k ? VORRANG_FAHRT : (VORRANG.ankunft ?? 53));
      const darf = game.meldungen ? game.meldungen.darf('ankunft') : true;
      box.classList.toggle('zurueck', !darf);
      const b = document.body.classList;
      const steht = darf && !b.contains('building') && !b.contains('card-open') && !b.contains('foto');
      if (steht && !game.paused && !(fahrt && fahrt.k === meldung.k)) meldung.sichtbar += echt;
      // Wer zu lange wartet, kommt nicht mehr: das Schiff liegt dann längst
      if (!steht && meldung.k.fertig() && jetzt - meldung.k.seit > 30000) schliesseMeldung();
      else if (meldung.sichtbar >= MELDUNG_S) schliesseMeldung();
      else zeichne();
    }
    pruefZeit += echt;
    if (pruefZeit < 0.2) return;
    pruefZeit = 0;
    let rect = null;
    try { rect = game.gelaende?.spielRect?.() ?? null; } catch { rect = null; }
    // Beim Vorspulen früher ansagen, sonst liegt das Schiff schon, wenn die Kamera ankommt (Welle 1 gross C1)
    const vorlauf = vorlaufMeter(game.speed);
    for (const [key, k] of kandidaten) {
      if (k.angesagt) { if (k.fertig() && !(fahrt?.k === k) && meldung?.k !== k) kandidaten.delete(key); continue; }
      if (k.fertig()) { kandidaten.delete(key); if (key.startsWith('besucher:')) imRevier.delete(Number(key.slice(9))); continue; }
      if (game.paused) continue;
      if (k.bereit ? k.bereit() : imBereich(k.pos(), rect, vorlauf)) ansagen(k);
    }
  });

  game.on('einstellungen', (d) => {
    if (d?.name === 'ankuenfte' && d.an !== 'kamera' && fahrt?.auto) abbrechen();
    if (d?.name === 'ruhig' && d.an && fahrt) abbrechen();
    zeichen = '';
    zeichne();
  });

  // Zum Ausprobieren: ?ankunft=kreuzfahrt|flottenbesuch|windjammer plant den Besuch für heute
  const ID_VON = { kreuzfahrt: 'kreuzfahrtterminal', flottenbesuch: 'marineanleger', windjammer: 'museumshafen' };
  function probe(art) {
    const id = ID_VON[art];
    if (!id || !game.services?.planeBesuch) return false;
    const ok = game.services.planeBesuch(id, game.state?.tag ?? 1);
    game.emit('services:gebaut');
    return ok;
  }
  const probeArt = params.get('ankunft');
  if (probeArt) {
    const t = setInterval(() => { if (game.services?.planeBesuch && game.state) { clearInterval(t); probe(probeArt); } }, 200);
    setTimeout(() => clearInterval(t), 30000);
  }

  game.ankunft = {
    get laeuft() { return !!fahrt; },
    get modus() { return fahrt ? (fahrt.zurueck ? 'zurueck' : fahrt.modus) : null; },
    ansehen: (key) => ansehen(key ? kandidaten.get(key) : undefined),
    mitfahren: (key) => mitfahren(key ? kandidaten.get(key) : undefined),
    zurueck,
    aktuelle: () => [...kandidaten.values()].map((k) => ({ key: k.key, titel: titelJetzt(k), angesagt: !!k.angesagt, fertig: k.fertig(), pos: k.pos() })),
    meldung: () => (meldung ? { key: meldung.k.key, titel: titelJetzt(meldung.k), satz: meldung.k.satz ?? '' } : null),
    lage: () => ({ ...lage(), grund: grundGegenKamera(lage()) }),
    get letzterGrund() { return letzterGrund; },
    get rueckZiel() { return letztesRueckZiel; },
    probe,
  };
}

export default init;
