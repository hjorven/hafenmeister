// Klemmbrett fliegt vom Hafenbüro zum Boot (W2-38, Welle-1-Idee buero A3, docs/klemmbrett.md).
//
// - "Vorschlag annehmen" (Knopf in der Bootskarte, Doppelklick oder Taste auf ein wartendes Boot): Das Büro reicht
//   dem Boot seinen Plan. Ein lila Klemmbrett fliegt im Bogen vom Hafenbüro zum Boot, landet mit kleinem Wackeln
//   und verschwindet; das Boot fährt derweil schon los.
// - Leitstelle hielt sich an den Belegungsplan (boat.leitstelleStatt, P93): Das Klemmbrett in der Ergebnisreihe über
//   dem Boot erscheint nicht plötzlich, es fliegt vom Büro dorthin und rastet ein.
//
// Nur Bild und ein leiser Klang beim Landen, keine Meldung (Meldungsbudget P94), ändert keine Regel.
// "Weniger Bewegung", Vorspulen ab 8x und der Foto- und Baumodus: kein Flug, das Zeichen steht sofort.
// Kein eigenes Modul in MODULES: ui/vorschau.js ruft initKlemmbrett() mit seiner Ebene auf.
//
// Ereignis, das andere senden können: 'ui:vorschlag-annehmen' { boot } (vor sim.autoEnter, ui/hud.js).
// Bogen wie die Münzflüge der Kasse (render/kasse-regeln.js flugPunkt), hier in Bildschirmpunkten.

export const KLEMMBRETT = {
  dauerMin: 0.55,       // Sekunden Flug, kurze Strecke
  dauerMax: 1.1,        // Sekunden Flug, quer über das Bild
  pxJeSekunde: 1400,    // dazwischen nach der Strecke auf dem Bildschirm
  bogen: [36, 150],     // Bogenhöhe in Pixeln (ein Drittel der Strecke, in diesen Grenzen)
  landen: 0.45,         // Sekunden Wackeln und Ausblenden nach der Landung (Vorschlag)
  gleichzeitig: 4,      // mehr Flüge zur Zeit: das Zeichen steht sofort
  hoehe: 1.2,           // Meter über der Symbolhöhe des Boots (wo die Wunschreihe steht)
  tempoBis: 3,          // ab schnellerem Vorspulen kein Flug
};

/** Flugdauer in Sekunden für eine Strecke von px Bildpunkten. */
export function flugDauerPx(px) {
  const d = KLEMMBRETT.dauerMin + Math.max(0, Number(px) || 0) / KLEMMBRETT.pxJeSekunde;
  return Math.min(KLEMMBRETT.dauerMax, d);
}

/** Lage im Flug (Bildschirm, y nach unten): Gerade von a nach b plus Bogen nach oben, k von 0 bis 1. */
export function flugLage(a, b, k) {
  const t = Math.min(1, Math.max(0, k));
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  const bogen = Math.min(KLEMMBRETT.bogen[1], Math.max(KLEMMBRETT.bogen[0], d / 3));
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t - bogen * 4 * t * (1 - t) };
}

export function initKlemmbrett(game, { ebene }) {
  if (typeof document === 'undefined' || !ebene) return null;
  const THREE = game.THREE;
  const v = THREE ? new THREE.Vector3() : null;
  const box = THREE ? new THREE.Box3() : null;
  const fluege = [];
  let taktAus = null;

  const ruhig = () => !!game.ruhig?.();
  const fliegtNicht = () => ruhig() || (game.speed ?? 1) > KLEMMBRETT.tempoBis || document.body.classList.contains('foto') || document.body.classList.contains('building');

  // Weltpunkt -> Punkt in der Ebene (Pixel). null hinter der Kamera.
  function insBild(x, y, z) {
    const cam = game.camera?.camera;
    const canvas = game.renderer?.domElement ?? game.canvas;
    if (!cam || !canvas || !v) return null;
    v.set(x, y, z).project(cam);
    if (v.z > 1 || v.z < -1) return null;
    const rc = canvas.getBoundingClientRect();
    const rr = ebene.getBoundingClientRect();
    return { x: rc.left - rr.left + (v.x + 1) / 2 * rc.width, y: rc.top - rr.top + (1 - v.y) / 2 * rc.height };
  }

  // Wo das Büro steht: Dach des Hafenbüros, sonst die Bude des Hafenmeisters, sonst die Kasse
  function bueroWelt() {
    const items = game.buildings?.items ?? [];
    for (const id of ['hafenbuero', 'hafenmeister']) {
      const it = items.find((i) => i.id === id);
      if (!it?.mesh?.parent || !box) continue;
      box.setFromObject(it.mesh);
      if (box.isEmpty()) continue;
      return { x: (box.min.x + box.max.x) / 2, y: box.max.y + 0.6, z: (box.min.z + box.max.z) / 2 };
    }
    const k = game.kasse?.ort?.();
    return k ? { x: k.x, y: (k.y ?? 0) + 2.5, z: k.z } : null;
  }

  function bootPunkt(id) {
    const a = game.boatView?.boot?.(id);
    const m = a?.model ?? a?.group;
    if (!m) return null;
    const h = (m.userData?.iconHeight ?? (a.info?.length ?? 6) * 0.35) + KLEMMBRETT.hoehe;
    return insBild(m.position.x, m.position.y + h, m.position.z);
  }

  function elementPunkt(e) {
    if (!e?.isConnected) return null;
    // Reihe gerade nicht im Bild (Boot draußen, unter einem Knopf): dann kein Flug
    if (e.closest('.hm-wunsch-reihe')?.style.visibility === 'hidden') return null;
    const r = e.getBoundingClientRect();
    if (!r.width) return null;
    const rr = ebene.getBoundingClientRect();
    return { x: r.left - rr.left + r.width / 2, y: r.top - rr.top + r.height / 2 };
  }

  /**
   * Startet einen Flug. nach(): Zielpunkt in der Ebene (jedes Bild neu, das Boot fährt ja), null = Ziel weg.
   * zeichen: Element, das erst bei der Landung sichtbar wird (statt das fliegende Brett auszublenden).
   */
  function starte({ nach, zeichen = null, art }) {
    if (fliegtNicht() || fluege.length >= KLEMMBRETT.gleichzeitig) return false;
    const welt = bueroWelt();
    const ziel = nach();
    if (!ziel) return false;
    // Ziel außerhalb des Bildes (Boot an einer fernen Boje): niemand sieht den Flug
    const er = ebene.getBoundingClientRect();
    if (ziel.x < 0 || ziel.y < 0 || ziel.x > er.width || ziel.y > er.height) return false;
    // Büro außerhalb des Bildes (oder dahinter): das Brett kommt vom oberen Rand über dem Ziel
    let von = welt ? insBild(welt.x, welt.y, welt.z) : null;
    if (!von || von.x < -200 || von.y < -200 || von.x > er.width + 200 || von.y > er.height + 200) von = { x: ziel.x, y: -30 };
    const node = document.createElement('i');
    node.className = 'hm-wunsch hm-plan hm-klemmbrett-flug';
    node.dataset.w = 'plan';
    node.style.opacity = '0';
    ebene.append(node);
    if (zeichen) zeichen.classList.add('hm-klemmbrett-wartet');
    fluege.push({ node, von, nach, zeichen, art, t: 0, dauer: flugDauerPx(Math.hypot(ziel.x - von.x, ziel.y - von.y)), gelandet: -1, letzt: ziel });
    if (!taktAus) taktAus = game.uiTakt ? game.uiTakt((dt) => schritt(dt)) : null;
    return true;
  }

  function lande(f) {
    f.gelandet = 0;
    game.audio?.sfx?.('auswahl', { volume: 0.45 });
    if (f.zeichen) {
      f.zeichen.classList.remove('hm-klemmbrett-wartet');
      f.zeichen.classList.add('hm-klemmbrett-rastet');
      f.node.remove();
      f.gelandet = KLEMMBRETT.landen;     // fertig
    } else f.node.classList.add('hm-klemmbrett-landet');
  }

  function schritt(dt) {
    const d = Math.min(0.1, dt || 0.016);
    for (let i = fluege.length - 1; i >= 0; i--) {
      const f = fluege[i];
      if (f.gelandet >= 0) {
        f.gelandet += d;
        const ziel = f.nach() ?? f.letzt;
        f.letzt = ziel;
        f.node.style.transform = `translate(${Math.round(ziel.x)}px, ${Math.round(ziel.y)}px) translate(-50%, -50%)`;
        f.node.style.opacity = String(Math.max(0, 1 - f.gelandet / KLEMMBRETT.landen));
        if (f.gelandet >= KLEMMBRETT.landen) { f.node.remove(); fluege.splice(i, 1); }
        continue;
      }
      f.t += d;
      const ziel = f.nach();
      // Ziel verschwunden (Reihe weg, Boot fort): Zeichen nicht verstecken, Flug abbrechen
      if (!ziel) { f.zeichen?.classList.remove('hm-klemmbrett-wartet'); f.node.remove(); fluege.splice(i, 1); continue; }
      f.letzt = ziel;
      const k = Math.min(1, f.t / f.dauer);
      const p = flugLage(f.von, ziel, k);
      // Das Brett dreht sich im Flug ein wenig und wird beim Anflug größer
      const dreh = Math.round(Math.sin(k * Math.PI * 2) * 12);
      const gross = (0.9 + 0.45 * Math.sin(k * Math.PI) + 0.1 * k).toFixed(2);
      f.node.style.transform = `translate(${Math.round(p.x)}px, ${Math.round(p.y)}px) translate(-50%, -50%) rotate(${dreh}deg) scale(${gross})`;
      f.node.style.opacity = '1';
      if (k >= 1) lande(f);
    }
    if (!fluege.length && taktAus) { taktAus(); taktAus = null; }
  }

  function alleWeg() {
    for (const f of fluege) { f.node.remove(); f.zeichen?.classList.remove('hm-klemmbrett-wartet'); }
    fluege.length = 0;
    if (taktAus) { taktAus(); taktAus = null; }
  }
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') alleWeg(); });
  game.on('foto', () => alleWeg());

  // ------------------------------------------------------------ Vorschlag annehmen
  const bootId = (d = {}) => {
    const b = d.boot ?? d.boat ?? d.boatId;
    if (b != null && typeof b === 'object') return b.id ?? b.boatId ?? null;
    return b ?? game.sim?.selected ?? null;
  };
  function vorschlag(id) {
    const s = game.sim;
    const boot = s?.state?.boats?.[id];
    if (!boot || boot.status !== 'waiting') return null;
    if ((s.state.office ?? 0) < (s.ctx?.rules?.office?.propose ?? Infinity)) return null;
    return s.vorschlag?.(id) ?? null;
  }
  let zuletzt = { id: null, t: 0 };
  function vorschlagFlug(id) {
    if (id == null || !vorschlag(id)) return;
    // Knopf und Ereignis kommen für dasselbe Boot nicht doppelt
    const jetzt = performance.now();
    if (zuletzt.id === id && jetzt - zuletzt.t < 600) return;
    zuletzt = { id, t: jetzt };
    starte({ nach: () => bootPunkt(id), art: 'vorschlag' });
  }
  game.on('ui:vorschlag-annehmen', (d) => vorschlagFlug(bootId(d)));
  // Doppelklick und Taste gehen über 'ui:auto-einfahren' (bridge.js weist zu): vorher hören, solange der Vorschlag noch gilt
  game.on('ui:auto-einfahren', (d) => vorschlagFlug(bootId(d)), { rang: 10 });

  // ------------------------------------------------------------ Leitstelle (Zeichen in der Ergebnisreihe)
  /** ui/vorschau.js ruft das, wenn eine frische Ergebnisreihe ein Klemmbrett-Zeichen hat. */
  function zumZeichen(zeichen) {
    if (!zeichen) return false;
    return starte({ nach: () => elementPunkt(zeichen), zeichen, art: 'leitstelle' });
  }

  const api = { zumZeichen, vorschlagFlug, fluege: () => fluege.length, alleWeg };
  game.klemmbrett = api;
  return api;
}
