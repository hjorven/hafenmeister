// Kreativmodus (P45, features/kreativ.js): "Gestalten", Stücke frei aufs Land setzen.
//
// Links in der Seitenleiste steht ein Chip "Gestalten" (nur in einem Kreativ-Hafen). Er klappt eine Tafel auf:
//   - acht Stücke (Bank, Baum, Blumenkübel, Laterne, Rettungsring, Alter Anker, Fischkisten, Alte Tonne),
//   - "Drehen" und "Wegnehmen" für das gewählte Stück, dazu wie viele Stücke stehen.
// Ist ein Stück gewählt, setzt ein Tipp aufs Land es dorthin (es hüpft an seinen Platz). Bänke und Rettungsringe
// schauen von selbst aufs Wasser, alles andere steht so gedreht wie das zuletzt gedrehte Stück. Ein Tipp auf ein
// gesetztes Stück wählt es aus (weißer Ring), dann drehen oder wegnehmen. Am PC zeigt ein Geisterbild unter der Maus,
// ob dort Platz ist (grün) oder nicht (rot). Wo kein Platz ist, sagt eine kurze Zeile, warum.
// Beim Öffnen fährt die Kamera nah an das Land um den Hafen (Stücke sind sonst nur wenige Pixel groß), beim
// Schließen zurück, wenn der Spieler die Kamera nicht selbst bewegt hat. Bänke ohne Wasser in der Nähe schauen
// zum nächsten Weg. Am Handy quer ist die Tafel eine flache Leiste (eine Reihe Stücke, Knöpfe als Symbol).
// Solange die Tafel offen ist, ruht der Dauerplatz-Hinweis (features/dauerlieger.js): er bittet um einen Tipp
// auf eine Box, und den nimmt die Tafel gerade nicht an.
// Die Plätze prüft render/verschoenern-bild.js (game.verschoenern.platzFrei), dort stehen auch die Modelle.
import { PIXEL, pixelSvg } from './pixel-symbole.js';
import { STUECKE, stueckDef } from '../features/kreativ.js';
import { wort } from '../core/geraet.js';

const GRUND = {
  wasser: 'Hier ist Wasser. Stücke stehen an Land.',
  hang: 'Zu steil hier, der Boden muss eben sein.',
  gebaeude: 'Da steht schon ein Gebäude.',
  bauplatz: 'Das ist der Bauplatz einer Anlage.',
  weg: 'Auf dem Weg ist kein Platz, hier laufen die Leute.',
  deko: 'Hier steht schon etwas.',
  rand: 'So weit draußen geht es nicht, nur rund um den Hafen.',
};

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'onclick') e.addEventListener('click', v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const bild = (name) => el('i', { class: 'kg-bild', 'aria-hidden': 'true', style: `background-image:url("data:image/svg+xml,${encodeURIComponent(pixelSvg(PIXEL[name] ?? PIXEL.raute))}")` });

export function init(game) {
  const THREE = game.THREE;
  const an = () => !!game.kreativ?.an?.();
  stil();

  // ---------------------------------------------------------------- Chip und Tafel
  const chip = el('button', { type: 'button', class: 'hm-px hm-chip kg-chip', 'aria-expanded': 'false', 'aria-controls': 'kg-tafel' },
    el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-gestalten)' }),
    el('span', { class: 'hm-chip-text' }, 'Gestalten'));
  const tafel = el('div', { id: 'kg-tafel', class: 'hm-px hm-tafel-px kg-tafel', hidden: true, role: 'group', 'aria-label': 'Frei gestalten' });
  const box = el('div', { id: 'hm-kreativ', class: 'kg', hidden: true }, chip, tafel);
  (document.getElementById('game') ?? document.body).append(box);
  game.oberflaeche?.ordnen?.();

  let wahl = null;          // id des Stücks, das ein Tipp setzt
  let gewaehlt = -1;        // Nummer des ausgewählten gesetzten Stücks
  let zuletzt = -1;         // Nummer des zuletzt gesetzten Stücks (Drehen ohne Auswahl)
  let dreh = 0;             // Drehung für Stücke ohne Blick aufs Wasser (merkt sich das zuletzt gedrehte)
  let zeile = '';
  let zeileFehler = false;

  const offen = () => !tafel.hidden;
  function auf(soll = !offen()) {
    if (!an()) soll = false;
    if (soll === offen()) return;
    tafel.hidden = !soll;
    chip.setAttribute('aria-expanded', String(soll));
    document.body.classList.toggle('kg-aktiv', soll);
    if (soll) {
      game.bauen?.schliessen?.();
      wahl ??= STUECKE[0].id;
      zeile = '';
      zeichne();
      kameraHin();
    } else {
      gewaehlt = -1;
      zuletzt = -1;
      geistWeg();
      kameraZurueck();
    }
    zeigeAuswahl();
    game.audio?.sfx?.(soll ? 'klick' : 'abbrechen');
  }
  chip.addEventListener('click', (e) => { e.stopPropagation(); game.oberflaeche?.klappeZu?.(); auf(); });

  function zeichne() {
    if (!offen()) return;
    const n = game.kreativ.stuecke().length;
    const max = game.kreativ.zahlen.maxStuecke;
    const sel = gewaehlt >= 0 ? game.kreativ.stuecke()[gewaehlt] : null;
    tafel.replaceChildren(
      el('div', { class: 'kg-stuecke', role: 'radiogroup', 'aria-label': 'Stück zum Setzen' },
        STUECKE.map((s) => el('button', { type: 'button', role: 'radio', class: 'kg-stueck', 'data-stueck': s.id, 'aria-checked': String(wahl === s.id && !sel), title: s.name, 'aria-label': s.name,
          onclick: (e) => { e.stopPropagation(); wahl = s.id; gewaehlt = -1; zeile = ''; zeigeAuswahl(); zeichne(); game.audio?.sfx?.('auswahl'); } },
        bild(s.sym), el('span', {}, s.kurz)))),
      el('div', { class: 'kg-werkzeug' },
        el('button', { type: 'button', class: 'hm-px hm-knopf kg-drehen', disabled: !sel && zuletzt < 0, title: 'Drehen (Taste R)', 'aria-label': 'Drehen', onclick: (e) => { e.stopPropagation(); drehe(); } },
          el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-drehen)' }), el('span', { class: 'kg-wort' }, 'Drehen')),
        el('button', { type: 'button', class: 'hm-px hm-knopf kg-weg', disabled: !sel, title: 'Wegnehmen (Entf)', 'aria-label': 'Wegnehmen', onclick: (e) => { e.stopPropagation(); wegnehmen(); } },
          el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-zu)' }), el('span', { class: 'kg-wort' }, 'Weg')),
        el('button', { type: 'button', class: 'hm-px hm-knopf hm-primaer kg-fertig', title: 'Fertig (Esc)', onclick: (e) => { e.stopPropagation(); auf(false); } },
          el('i', { class: 'hm-sym kg-nur-quer', 'aria-hidden': 'true', style: '--sym: var(--px-haken, var(--px-zu))' }), el('span', { class: 'kg-wort' }, 'Fertig'))),
      el('p', { class: `kg-zeile${zeileFehler && zeile ? ' fehler' : ''}`, role: 'status' },
        zeile || (sel ? `${stueckDef(sel.a)?.name ?? 'Stück'} gewählt: drehen, wegnehmen oder woandershin ${wort('tippen', 'klicken')}.`
          : `${wort('Tippe', 'Klicke')} aufs Land: ${stueckDef(wahl)?.name ?? 'Stück'} setzen.`),
        el('span', { class: 'kg-zahl' }, `${n}/${max}`)),
    );
  }

  function sage(text, fehler = false) {
    zeile = text;
    zeileFehler = fehler;
    zeichne();
  }

  // ---------------------------------------------------------------- Kamera zum Gestalten (Welle 1, kreativ N1)
  // Ziel: die gesetzten Stücke, sonst das Hafenmeisterhaus, sonst die Mitte der Deko-Plätze der Stufe.
  // Breite nach Bildschirm: rund 9 Pixel je Meter, 55 m am Handy hochkant bis 120 m am PC. Bänke und Kübel sind dann
  // gut zu sehen und zu treffen, und man sieht noch, wo man im Hafen ist.
  const breite = () => Math.max(55, Math.min(120, (game.camera?.screenW || 600) / 9));
  let vorher = null;   // { x, z, w, nach: { x, z, w } } Blick vor dem Öffnen und Ziel der Fahrt
  function landMitte() {
    const deko = game.kreativ?.stuecke?.() ?? [];
    if (deko.length) {
      const x = deko.reduce((a, d) => a + d.x, 0) / deko.length, z = deko.reduce((a, d) => a + d.z, 0) / deko.length;
      return { x, z };
    }
    const haus = (game.buildings?.items ?? []).find((i) => i.id === 'hafenmeister' && i.mesh?.parent && i.mesh.visible !== false);
    if (haus) {
      const v = new THREE.Vector3();
      haus.mesh.getWorldPosition(v);
      return { x: v.x, z: v.z };
    }
    const plaetze = Object.values(game.verschoenern?.plaetze?.() ?? {}).flat();
    if (plaetze.length) return { x: plaetze.reduce((a, p) => a + p.x, 0) / plaetze.length, z: plaetze.reduce((a, p) => a + p.z, 0) / plaetze.length };
    return null;
  }
  function kameraHin() {
    const cam = game.camera;
    if (typeof cam?.flyTo !== 'function' || !cam.target) return;
    const ziel = landMitte();
    if (!ziel) return;
    const w = Math.min(cam.viewWidth ?? breite(), breite());
    vorher = { x: cam.target.x, z: cam.target.z, w: cam.viewWidth, nach: { x: ziel.x, z: ziel.z, w } };
    cam.flyTo(ziel.x, ziel.z, w);
  }
  function kameraZurueck() {
    const cam = game.camera;
    const v = vorher;
    vorher = null;
    if (!v || typeof cam?.flyTo !== 'function' || !cam.target) return;
    // Hat der Spieler beim Gestalten selbst geschoben oder gezoomt, bleibt sein Blick
    const n = v.nach;
    if (Math.hypot(cam.target.x - n.x, cam.target.z - n.z) > 4 || Math.abs((cam.viewWidth ?? n.w) - n.w) > 4) return;
    cam.flyTo(v.x, v.z, v.w);
  }

  // ---------------------------------------------------------------- Bodenpunkt unter dem Finger
  const ray = new THREE.Raycaster();
  const ebene = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const punkt = new THREE.Vector3();
  function boden(sx, sy) {
    const cam = game.camera;
    if (!cam?.camera || !cam.screenW) return null;
    ray.setFromCamera(new THREE.Vector2((sx / cam.screenW) * 2 - 1, -(sy / cam.screenH) * 2 + 1), cam.camera);
    // Die Ebene zweimal auf die Geländehöhe setzen: am Hang trifft der Finger sonst daneben
    let h = 0;
    for (let i = 0; i < 3; i++) {
      ebene.constant = -h;
      if (!ray.ray.intersectPlane(ebene, punkt)) return null;
      const neu = game.landschaft?.hoeheBei?.(punkt.x, punkt.z);
      if (!Number.isFinite(neu)) break;
      if (Math.abs(neu - h) < 0.05) break;
      h = Math.max(0, neu);
    }
    return { x: punkt.x, z: punkt.z };
  }

  function drehungFuer(art, x, z) {
    const def = stueckDef(art);
    if (def?.blick) {
      const w = game.verschoenern?.blickZumWasser?.(x, z);
      if (w != null) return w;
      // Ohne Wasser in der Nähe (Welle 1, kreativ C2): Bänke schauen zum nächsten Weg, wo die Leute gehen
      if (art === 'baenke') {
        const b = blickZumWeg(x, z);
        if (b != null) return b;
      }
    }
    return dreh;
  }
  /** Drehung (Modell schaut nach -z) zum nächsten Weg in 25 m, auf 15 Grad gerundet, oder null. */
  function blickZumWeg(x, z) {
    let best = null;
    let bd = 25;
    for (const w of game.landschaft?.wege ?? []) {
      if (w.typ === 'mole' || !Array.isArray(w.punkte)) continue;
      for (let i = 1; i < w.punkte.length; i++) {
        const a = w.punkte[i - 1], b = w.punkte[i];
        const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
        const t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l2)) : 0;
        const px = a.x + dx * t, pz = a.z + dz * t;
        const d = Math.hypot(px - x, pz - z);
        if (d < bd && d > 0.05) { bd = d; best = { x: px, z: pz }; }
      }
    }
    if (!best) return null;
    const w = Math.round(Math.atan2(best.x - x, best.z - z) / (Math.PI / 12)) * (Math.PI / 12);
    return Math.atan2(-Math.sin(w), -Math.cos(w));
  }

  // ---------------------------------------------------------------- Setzen, wählen, drehen, wegnehmen
  function tippe(sx, sy) {
    const p = boden(sx, sy);
    if (!p) return;
    // Auf ein gesetztes Stück: auswählen
    const i = game.kreativ.naechstes(p.x, p.z, 0.6);
    if (i >= 0) {
      gewaehlt = i === gewaehlt ? -1 : i;
      zeile = '';
      zeigeAuswahl();
      zeichne();
      game.audio?.sfx?.('auswahl');
      return;
    }
    if (gewaehlt >= 0) {
      // Ausgewähltes Stück woandershin setzen (verschieben)
      const s = game.kreativ.stuecke()[gewaehlt];
      const r = game.verschoenern?.platzFrei?.(p.x, p.z, stueckDef(s.a)?.r ?? 1, gewaehlt);
      if (!r?.ok) { blitz(p.x, p.z, false); sage(GRUND[r?.grund] ?? 'Hier ist kein Platz.', true); game.audio?.sfx?.('fehler'); return; }
      game.kreativ.verschieben(gewaehlt, p.x, p.z, stueckDef(s.a)?.blick ? drehungFuer(s.a, p.x, p.z) : null);
      blitz(p.x, p.z, true);
      game.audio?.sfx?.('bauen');
      zeile = '';
      zeigeAuswahl();
      zeichne();
      return;
    }
    const def = stueckDef(wahl);
    if (!def) return;
    const r = game.verschoenern?.platzFrei?.(p.x, p.z, def.r);
    if (!r?.ok) { blitz(p.x, p.z, false); sage(GRUND[r?.grund] ?? 'Hier ist kein Platz.', true); game.audio?.sfx?.('fehler'); return; }
    const neu = game.kreativ.setzen(def.id, p.x, p.z, drehungFuer(def.id, p.x, p.z));
    if (!neu.ok) {
      sage(neu.grund === 'voll' ? `Mehr als ${game.kreativ.zahlen.maxStuecke} Stücke gehen nicht. Nimm eins weg.` : 'Das geht gerade nicht.', true);
      game.audio?.sfx?.('fehler');
      return;
    }
    blitz(p.x, p.z, true);
    game.audio?.sfx?.('bauen');
    gewaehlt = -1;
    zuletzt = neu.index;
    zeile = '';
    zeichne();
  }
  function drehe() {
    const i = gewaehlt >= 0 ? gewaehlt : zuletzt;
    if (i < 0) return;
    const r = game.kreativ.drehen(i, Math.PI / 4);
    if (!r.ok) return;
    dreh = r.dreh;
    game.audio?.sfx?.('klick');
    zeigeAuswahl();
    zeichne();
  }
  function wegnehmen() {
    if (gewaehlt < 0) return;
    const s = game.kreativ.stuecke()[gewaehlt];
    const r = game.kreativ.entfernen(gewaehlt);
    if (!r.ok) return;
    if (s) blitz(s.x, s.z, true, true);
    gewaehlt = -1;
    zuletzt = -1;
    game.audio?.sfx?.('abbrechen');
    sage(`${stueckDef(s?.a)?.name ?? 'Stück'} weggenommen.`);
    zeigeAuswahl();
  }

  // Solange die Tafel offen ist, gehört ein Tipp aufs Land dem Gestalten: Gebäude, Mast, Schilder und Tafeln
  // öffnen dann nichts (sonst ginge beim Setzen neben dem Hafenmast das Flaggenfenster auf). Boote bleiben antippbar.
  if (typeof game.pick === 'function' && !game.pick.kreativ) {
    const pickVorher = game.pick;
    game.pick = function pickBeimGestalten(...a) {
      const r = pickVorher.apply(this, a);
      return r && offen() && an() && r.type !== 'boat' && r.type !== 'coin' ? null : r;
    };
    game.pick.kreativ = true;
  }

  // Tipp auf die Karte: nur solange die Tafel offen ist. Doppeltipp zoomt dann nicht (zwei Stücke schnell nacheinander).
  game.on('tap', (t = {}) => {
    if (!offen() || !an()) return;
    if (t.pick?.type === 'boat' || t.pick?.type === 'coin') return;
    tippe(t.x, t.y);
  });
  game.on('doubletap', (d) => { if (offen() && an() && d) d.erledigt = true; });
  game.on('bauen:offen', () => auf(false));
  game.on('ui:cancel', () => auf(false));
  document.addEventListener('keydown', (e) => {
    if (!offen()) return;
    if (e.key === 'Escape') auf(false);
    // preventDefault: ui/input-pc.js neigt sonst mit R zugleich die Kamera
    else if ((e.key === 'r' || e.key === 'R') && !e.ctrlKey && !e.metaKey) { drehe(); e.preventDefault(); }
    else if ((e.key === 'Delete' || e.key === 'Backspace') && gewaehlt >= 0) wegnehmen();
  });

  // ---------------------------------------------------------------- Bild: Auswahlring, Blitz, Geist unter der Maus
  const ringMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthTest: false, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1, 1.25, 28).rotateX(-Math.PI / 2), ringMat);
  ring.renderOrder = 14;
  ring.visible = false;
  game.scene.add(ring);
  function zeigeAuswahl() {
    const s = gewaehlt >= 0 ? game.kreativ?.stuecke?.()[gewaehlt] : null;
    ring.visible = !!s && offen();
    if (!s) return;
    ringR = (stueckDef(s.a)?.r ?? 1) + 0.4;
    const y = game.landschaft?.hoeheBei?.(s.x, s.z);
    ring.position.set(s.x, (Number.isFinite(y) ? Math.max(0, y) : 0) + 0.1, s.z);
    ringGroesse();
  }
  // Der Ring ist auf dem Schirm mindestens RING_PX groß (Halbmesser), sonst findet man ihn am Handy nicht (kreativ B5)
  const RING_PX = 14;
  let ringR = 1;
  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  function ringGroesse() {
    const cam = game.camera;
    let r = ringR;
    if (cam?.camera && cam.screenW) {
      _a.copy(ring.position).project(cam.camera);
      _b.set(1, 0, 0).applyQuaternion(cam.camera.quaternion).add(ring.position).project(cam.camera);
      const pxJeMeter = Math.hypot((_b.x - _a.x) * cam.screenW / 2, (_b.y - _a.y) * cam.screenH / 2);
      if (pxJeMeter > 0.01) r = Math.max(r, RING_PX / pxJeMeter);
    }
    ring.scale.setScalar(r);
  }

  const blitze = [];
  const blitzGeo = new THREE.RingGeometry(0.7, 1, 24).rotateX(-Math.PI / 2);
  function blitz(x, z, ok, weg = false) {
    const m = new THREE.Mesh(blitzGeo, new THREE.MeshBasicMaterial({ color: ok ? (weg ? '#f2c14e' : '#7fd17a') : '#ee6454', transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }));
    const y = game.landschaft?.hoeheBei?.(x, z);
    m.position.set(x, (Number.isFinite(y) ? Math.max(0, y) : 0) + 0.12, z);
    m.renderOrder = 15;
    game.scene.add(m);
    blitze.push({ m, t: 0 });
  }

  // Geist unter der Maus (nur Maus, am Handy gibt es kein Schweben)
  const geistGut = new THREE.MeshBasicMaterial({ color: '#7fd17a', transparent: true, opacity: 0.55, depthWrite: false });
  const geistSchlecht = new THREE.MeshBasicMaterial({ color: '#ee6454', transparent: true, opacity: 0.55, depthWrite: false });
  let geist = null;
  let geistArt = null;
  function geistWeg() {
    if (geist) { game.scene.remove(geist); geist.traverse((c) => { if (c.isMesh) c.geometry?.dispose?.(); }); }
    geist = null;
    geistArt = null;
  }
  let maus = null;
  let mausZeit = 0;
  game.canvas?.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || !offen() || e.buttons) { if (geist) geist.visible = false; return; }
    const r = game.canvas.getBoundingClientRect();
    maus = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  game.canvas?.addEventListener('pointerleave', () => { maus = null; if (geist) geist.visible = false; });
  function geistZeigen() {
    if (!maus || !offen() || gewaehlt >= 0) { if (geist) geist.visible = false; return; }
    const p = boden(maus.x, maus.y);
    const def = stueckDef(wahl);
    if (!p || !def) { if (geist) geist.visible = false; return; }
    if (geistArt !== def.id) {
      geistWeg();
      geist = game.verschoenern?.modellFuer?.(def.id, 0) ?? null;
      if (!geist) return;
      geistArt = def.id;
      geist.traverse((c) => { if (c.isMesh) { c.castShadow = false; c.renderOrder = 12; } });
      game.scene.add(geist);
    }
    const frei = game.verschoenern.platzFrei(p.x, p.z, def.r);
    const mat = frei.ok ? geistGut : geistSchlecht;
    geist.traverse((c) => { if (c.isMesh) c.material = mat; });
    const y = game.landschaft?.hoeheBei?.(p.x, p.z);
    geist.position.set(p.x, (Number.isFinite(y) ? Math.max(0, y) : 0) + 0.02, p.z);
    geist.rotation.y = drehungFuer(def.id, p.x, p.z);
    geist.visible = true;
  }

  let zeit = 0;
  let letzte = performance.now();
  game.onTick?.(() => {
    // Läuft auch in der Pause: eigene Uhr
    const jetzt = performance.now();
    const dt = Math.min(0.1, (jetzt - letzte) / 1000);
    letzte = jetzt;
    zeit += dt;
    ringMat.opacity = 0.65 + 0.3 * Math.sin(zeit * 5);
    if (ring.visible) ringGroesse();
    for (let i = blitze.length - 1; i >= 0; i--) {
      const b = blitze[i];
      b.t += dt;
      const k = b.t / 0.5;
      b.m.scale.setScalar(1 + k * 1.6);
      b.m.material.opacity = Math.max(0, 0.95 * (1 - k));
      if (k >= 1) { game.scene.remove(b.m); b.m.material.dispose(); blitze.splice(i, 1); }
    }
    if (jetzt - mausZeit > 90) { mausZeit = jetzt; if (offen()) geistZeigen(); else if (geist) geist.visible = false; }
  });

  // ---------------------------------------------------------------- Sichtbar nur im Kreativ-Hafen
  function pruefe() {
    const k = an();
    box.hidden = !k;
    if (!k) auf(false);
    game.oberflaeche?.ordnen?.();
  }
  pruefe();
  game.on('ready', () => setTimeout(pruefe, 0));
  game.on('kreativ:deko', (e = {}) => {
    // Weggenommene Stücke verschieben die Nummern dahinter (Welle 1, kreativ C1): Auswahl und "zuletzt gesetzt"
    // mitziehen; nach einem Ausbau (index -1, mehrere weg) beides vergessen, sonst dreht "Drehen" ein anderes Stück
    if (e.grund === 'weg') {
      const nach = (n) => (e.index < 0 || n === e.index ? -1 : n > e.index ? n - 1 : n);
      gewaehlt = nach(gewaehlt);
      zuletzt = nach(zuletzt);
    }
    zeigeAuswahl();
    if (offen()) zeichne();
  });

  return { auf, offen, tippe };
}

function stil() {
  if (document.getElementById('kg-stil')) return;
  const s = document.createElement('style');
  s.id = 'kg-stil';
  s.textContent = `
#hm-kreativ[hidden] { display: none !important; }
/* Kreativmodus: keine Tagesziele (features/tagesziele.js), es gibt nichts zu verdienen */
body.hm-kreativ .hm-tafel { display: none !important; }
.hm-neu .kg-chip .hm-sym { color: var(--hm-meer, #23897d); }
.hm-neu .kg-chip[aria-expanded="true"] .hm-sym { color: inherit; }
.hm-neu .kg-tafel { width: min(300px, calc(100vw - 24px)) !important; max-height: none !important; padding: 6px 8px !important; }
.kg-stuecke { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; margin: 0 0 5px; }
.kg-stueck { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-height: 44px; padding: 3px 1px; border: 2px solid transparent;
  background: var(--hm-mulde, #e9dfca); color: var(--hm-tinte, #24364a); font-family: var(--hm-pixel, inherit); font-size: 11px; line-height: 1; cursor: pointer; }
.kg-stueck[aria-checked="true"] { border-color: var(--hm-tinte, #24364a); background: #fffaf0; box-shadow: inset 0 -3px 0 var(--hm-gold, #f2c14e); }
.kg-bild { display: block; width: 24px; height: 24px; background: center / contain no-repeat; image-rendering: pixelated; }
.kg-werkzeug { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; }
.hm-neu .kg-werkzeug .hm-knopf { margin-top: 0 !important; display: flex; align-items: center; justify-content: center; gap: 4px; min-height: 40px; padding: 2px 4px; font-size: calc(var(--hm-s, 14px)); }
.hm-neu .kg-werkzeug .hm-knopf:disabled { opacity: 0.45; cursor: default; }
.kg-werkzeug .hm-sym { display: inline-block; flex: none; width: 16px; height: 16px; background: currentColor; -webkit-mask: var(--sym) center / contain no-repeat; mask: var(--sym) center / contain no-repeat; }
.kg-zeile { display: flex; gap: 8px; align-items: baseline; margin: 5px 0 0; line-height: 1.2; font-size: 0.92em; }
.kg-zeile.fehler { color: #b8473a; font-weight: 650; }
.hm-neu .kg-werkzeug .kg-nur-quer { display: none; }
/* Kreativmodus: Der Dauerplatz-Hinweis bittet um einen Tipp auf eine Box; bei offener Tafel geht das nicht (kreativ C7) */
body.kg-aktiv #dauer-hinweis { display: none !important; }
/* Handy quer (Welle 1, kreativ B4): flache Leiste, acht Stücke und drei Symbol-Knöpfe in einer Reihe, darunter die Zeile.
   So bleibt das Land unter und neben der Tafel frei. */
@media (orientation: landscape) and (max-height: 500px) {
  .hm-neu .kg-tafel { width: min(420px, calc(100vw - 24px)) !important; padding: 4px 6px !important; display: grid; grid-template-columns: 8fr 3fr; column-gap: 3px; }
  .kg-stuecke { grid-template-columns: repeat(8, 1fr); gap: 2px; margin: 0; }
  .kg-stueck { min-height: 36px; padding: 2px 0; }
  .kg-stueck span, .hm-neu .kg-werkzeug .kg-wort { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .kg-werkzeug { gap: 2px; }
  .hm-neu .kg-werkzeug .hm-knopf { min-height: 36px; padding: 2px 0; }
  .hm-neu .kg-werkzeug .kg-nur-quer { display: inline-block; }
  .kg-werkzeug .hm-sym { width: 18px; height: 18px; }
  .kg-zeile { grid-column: 1 / -1; margin-top: 3px; font-size: 0.85em; }
}
.kg-zahl { margin-left: auto; flex: none; font-size: 0.85em; opacity: 0.7; font-weight: 400; color: var(--hm-tinte, #24364a); }
`;
  document.head.append(s);
}
