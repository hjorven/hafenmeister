// Fotomodus mit Rundflug. Siehe docs/neue-features.md.
// Blendet die Leisten aus, damit man den eigenen Hafen in Ruhe ansehen und als Bild sichern kann.
// "Rundflug" laesst die Kamera langsam ueber den Hafen gleiten (Grundlage fuer "Hafen schauen").
//
// Ereignisse: sendet 'foto:an', 'foto:aus', 'foto:bild' (fuer Ton, z. B. Ausloeser), hoert auf 'ui:cancel'.
// Taste P schaltet den Fotomodus, Escape beendet ihn (F ist Vorspulen, ui/input-pc.js).
import { einFenster } from './fenster.js';
import { haptic } from './touch-view.js';

const CSS = `
body.hm.foto .hud { display: none !important; }
#btn-foto { min-width: var(--tap, 44px); }
.hm-foto-leiste {
  position: absolute; left: 50%; transform: translateX(-50%);
  bottom: calc(16px + env(safe-area-inset-bottom, 0px));
  display: flex; gap: 8px; padding: 8px; border-radius: 14px;
  background: rgba(255, 252, 246, 0.85); box-shadow: 0 2px 10px rgba(0,0,0,.15);
  transition: opacity .4s;
}
.hm-foto-leiste button {
  min-height: var(--tap, 44px); min-width: var(--tap, 44px); padding: 0 14px;
  border: 0; border-radius: 10px; background: #283648; color: #fff;
  font: 600 15px system-ui, sans-serif; cursor: pointer; white-space: nowrap;
}
@media (max-width: 599px) { .hm-foto-leiste button { padding: 0 10px; font-size: 14px; } }
.hm-foto-leiste button[aria-pressed="true"] { background: #ee6454; }
.hm-foto-leiste.leise { opacity: 0.15; }
.hm-foto-blitz {
  position: absolute; inset: 0; background: #fff; opacity: 0; pointer-events: none;
  transition: opacity .35s ease-out;
}
.hm-foto-blitz.an { opacity: .8; transition: none; }
`;

// Rundflug (W2-14, Welle 1 foto B1/N6, tagnacht F3): die Kamera kreist langsam um die Hafenmitte, statt seitlich
// bis an den Kartenrand zu gleiten. Der Hafen (alle gebauten Plätze) bleibt immer ganz im Bild.
const FLUG_RUNDE_S = 150;      // Sekunden für eine ganze Runde
const FLUG_ANLAUF_S = 1.5;     // weich los und weich hin zum Hafen
const FLUG_NEIGUNG = 40;       // Grad, schräger Blick über den Hafen
const ZOOM_PERIODE = 40;       // Sekunden einer Zoom-Welle (± ZOOM_WELLE)
const ZOOM_WELLE = 0.08;
const NACHT_NAEHER = 0.75;     // Hafen schauen nachts: näher an Stege und Lichterketten
const RAHMEN_NEU_S = 15;       // Hafen wächst (Ausbau): Rahmen so oft neu bestimmen
const LEISTE_LEISE_NACH = 3;   // Sekunden ohne Bewegung, dann wird die Leiste fast unsichtbar

export function init(game) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);

  const root = document.getElementById('game') || document.body;

  // Einstieg: Knopf in der oberen Leiste, vor "Übersicht"
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'hud-btn';
  btn.id = 'btn-foto';
  btn.textContent = 'Foto';
  btn.setAttribute('aria-label', 'Fotomodus: Leisten ausblenden und Bild sichern');
  const top = document.getElementById('hud-top');
  const anchor = document.getElementById('btn-overview');
  if (top) top.insertBefore(btn, anchor && anchor.parentNode === top ? anchor : null);

  // Leiste im Fotomodus
  const leiste = document.createElement('div');
  leiste.className = 'hm-foto-leiste';
  leiste.hidden = true;
  const mk = (text, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-label', label);
    leiste.appendChild(b);
    return b;
  };
  const btnBild = mk('Bild sichern', 'Bild des Hafens als Datei sichern');
  const btnFlug = mk('Rundflug', 'Kamera langsam über den Hafen gleiten lassen');
  btnFlug.setAttribute('aria-pressed', 'false');
  const btnZurueck = mk('Zurück', 'Fotomodus beenden');
  root.appendChild(leiste);

  const blitz = document.createElement('div');
  blitz.className = 'hm-foto-blitz';
  root.appendChild(blitz);

  let aktiv = false;
  let flug = false;
  let flugZeit = 0;
  let ruhe = 0;
  let vorFlug = null;      // Ansicht vor dem ersten Rundflug dieses Fotomodus: { ansicht, seit }
  let rahmen = null;       // { x, z, r } Hafenmitte und größte Ausdehnung in Metern
  let rahmenAlter = 0;

  function setFlug(an) {
    an = !!an;
    if (an && !flug) {
      // Merken, wohin die Kamera beim Verlassen zurück soll; eine Große Ankunft schaltet den Rundflug kurz
      // aus und wieder an (features/grosse-ankunft.js), dann bleibt die erste Ansicht
      if (!vorFlug) vorFlug = { ansicht: game.camera.ansicht?.(), seit: performance.now() };
      rahmen = hafenRahmen();
      rahmenAlter = 0;
    }
    flug = an;
    btnFlug.setAttribute('aria-pressed', String(an));
    flugZeit = 0;
  }

  // Mitte und größte Ausdehnung des gebauten Hafens (Plätze aus game.stege, sonst die Startansicht)
  function hafenRahmen() {
    const pts = [];
    try {
      const ids = game.stege?.gebaut?.()?.plaetze ?? Object.keys(game.sim?.platzZustaende?.() ?? {});
      for (const id of ids) {
        const p = game.stege?.platz?.(id);
        if (p && Number.isFinite(p.x + p.z)) pts.push(p);
      }
    } catch { /* ohne Plätze */ }
    const rig = game.camera;
    if (!pts.length) {
      const s = rig._start ?? { x: rig.target.x, z: rig.target.z, w: rig.viewWidth };
      return { x: s.x, z: s.z, r: Math.max(60, s.w * 0.6) };
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const p of pts) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
    // Durchmesser über die Diagonale: beim Kreisen liegen auch die Ecken des Hafens im Bild
    return { x: (minX + maxX) / 2, z: (minZ + maxZ) / 2, r: Math.max(60, Math.hypot(maxX - minX, maxZ - minZ) * 0.9 + 30) };
  }

  // Ein Schritt des Rundflugs: dt in echten Sekunden
  function flugSchritt(dt) {
    const rig = game.camera;
    flugZeit += dt;
    rahmenAlter += dt;
    if (!rahmen || rahmenAlter > RAHMEN_NEU_S) { rahmen = hafenRahmen(); rahmenAlter = 0; }
    const anlauf = Math.min(1, flugZeit / FLUG_ANLAUF_S);
    const s = anlauf * anlauf * (3 - 2 * anlauf);
    const neigung = Math.max(FLUG_NEIGUNG * Math.PI / 180, rig.pitchMin?.() ?? 0);
    // Breite so, dass der Hafen (Durchmesser r) in jeder Drehung ganz im Bild ist: waagerecht r, senkrecht die
    // halbe Tiefe unter der Bildmitte (zur Kamera hin, die kürzere Seite) mindestens r/2
    const aspect = rig.screenW / Math.max(1, rig.screenH);
    const halbFov = 17 * Math.PI / 180;   // halber senkrechter Bildwinkel (core/camera.js FOV 34)
    const tiefe = Math.cos(neigung) - Math.sin(neigung) / Math.tan(neigung + halbFov);
    let w = rahmen.r * Math.max(1, Math.tan(halbFov) * aspect / Math.max(0.1, tiefe)) * 1.1;
    const nacht = (game.landschaft ?? game.landscape)?.licht?.zustand?.nacht ?? 0;
    if (game.hafenSchauen?.aktiv && nacht > 0.6) w *= NACHT_NAEHER;
    w *= 1 + ZOOM_WELLE * Math.sin((flugZeit / ZOOM_PERIODE) * Math.PI * 2);
    // Kleines Wandern um die Mitte, damit es lebt
    const gx = rahmen.x + rahmen.r * 0.06 * Math.sin(flugZeit * 2 * Math.PI / 53);
    const gz = rahmen.z + rahmen.r * 0.05 * Math.sin(flugZeit * 2 * Math.PI / 37);
    const a = (1 - Math.exp(-dt * 0.9)) * s;   // weich hin zum Hafen
    rig.blick({
      x: rig.target.x + (gx - rig.target.x) * a,
      z: rig.target.z + (gz - rig.target.z) * a,
      w: rig.viewWidth + (w - rig.viewWidth) * a,
      pitch: rig.pitch + (neigung - rig.pitch) * a,
      yaw: rig.yaw + s * (2 * Math.PI / FLUG_RUNDE_S) * dt,
    });
  }

  function an() {
    if (aktiv) return;
    fensterAuf();
    aktiv = true;
    document.body.classList.add('foto');
    leiste.hidden = false;
    ruhe = 0;
    game.emit('foto:an');
  }

  function aus() {
    if (!aktiv) return;
    aktiv = false;
    setFlug(false);
    // Nach einem Rundflug weich zurück zur Ansicht davor, wenn der Spieler die Kamera seitdem nicht selbst bewegt hat
    const v = vorFlug;
    vorFlug = null;
    if (v?.ansicht && !game.camera.eingriffSeit?.(v.seit)) game.camera.fahreZu?.(v.ansicht);
    document.body.classList.remove('foto');
    leiste.hidden = true;
    leiste.classList.remove('leise');
    game.emit('foto:aus');
  }

  function dateiname() {
    const d = new Date();
    const zwei = (n) => String(n).padStart(2, '0');
    return `hafenmeister-${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}-${zwei(d.getHours())}${zwei(d.getMinutes())}.png`;
  }

  function herunterladen(url, name) {
    const a = document.createElement('a');
    a.download = name;
    a.href = url;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  async function bildSichern() {
    // Direkt nach dem Rendern auslesen, sonst ist der Puffer schon leer (kein preserveDrawingBuffer)
    game.renderer.render(game.scene, game.camera.camera);
    const url = game.canvas.toDataURL('image/png');
    blitz.classList.add('an');
    requestAnimationFrame(() => requestAnimationFrame(() => blitz.classList.remove('an')));
    haptic(15);
    game.emit('foto:bild');
    const name = dateiname();
    // Auf Handy und Tablet ueber das Teilen-Menue, dann landet das Bild direkt in den Fotos
    const touch = window.matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare) {
      try {
        const blob = await (await fetch(url)).blob();
        const file = new File([blob], name, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file] });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;   // Spieler hat das Teilen abgebrochen
      }
    }
    herunterladen(url, name);
  }

  btn.addEventListener('click', an);
  btnZurueck.addEventListener('click', aus);
  btnBild.addEventListener('click', bildSichern);
  btnFlug.addEventListener('click', () => setFlug(!flug));
  game.on('ui:cancel', aus);
  const fensterAuf = einFenster(game, 'foto', aus);

  // Jede Bewegung des Spielers holt die Leiste zurueck und haelt den Rundflug an
  const wach = () => { ruhe = 0; leiste.classList.remove('leise'); };
  root.addEventListener('pointerdown', (e) => {
    wach();
    if (flug && !leiste.contains(e.target)) setFlug(false);
  });
  root.addEventListener('pointermove', wach);
  root.addEventListener('wheel', () => { wach(); if (flug) setFlug(false); }, { passive: true });

  window.addEventListener('keydown', (e) => {
    if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (e.code === 'KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey) { aktiv ? aus() : an(); }
    else if (e.key === 'Escape') aus();
  });

  // Echte Zeit statt Spielzeit: der Rundflug laeuft auch in der Pause
  let last = performance.now();
  game.onTick(() => {
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!aktiv) return;
    ruhe += dt;
    if (ruhe > LEISTE_LEISE_NACH) leiste.classList.add('leise');
    if (!flug) return;
    flugSchritt(dt);
  });

  game.foto = {
    an, aus, bildSichern,
    get aktiv() { return aktiv; },
    get rundflugAktiv() { return flug; },
    rundflug: (ein) => setFlug(!!ein),
    rahmen: () => rahmen ?? hafenRahmen(),   // für Tests: { x, z, r }
    leiste,   // andere Module (hafen-schauen.js) hängen hier eigene Knöpfe an
  };
}
