// Kreativmodus (P45, features/kreativ.js): "Gestalten", Stücke frei aufs Land setzen.
//
// Links in der Seitenleiste steht ein Chip "Gestalten" (nur in einem Kreativ-Hafen). Er klappt eine Tafel auf:
//   - acht Stücke (Bank, Baum, Blumenkübel, Laterne, Rettungsring, Alter Anker, Fischkisten, Alte Tonne),
//   - "Drehen" und "Wegnehmen" für das gewählte Stück, dazu wie viele Stücke stehen.
// Ist ein Stück gewählt, setzt ein Tipp aufs Land es dorthin (es hüpft an seinen Platz). Bänke und Rettungsringe
// schauen von selbst aufs Wasser, alles andere steht so gedreht wie das zuletzt gedrehte Stück. Ein Tipp auf ein
// gesetztes Stück wählt es aus (weißer Ring), dann drehen oder wegnehmen. Am PC zeigt ein Geisterbild unter der Maus,
// ob dort Platz ist (grün) oder nicht (rot). Wo kein Platz ist, sagt eine kurze Zeile, warum.
// Die Plätze prüft render/verschoenern-bild.js (game.verschoenern.platzFrei), dort stehen auch die Modelle.
import { PIXEL, pixelSvg } from './pixel-symbole.js';
import { STUECKE, stueckDef } from '../features/kreativ.js';
import { wort } from '../core/geraet.js';
import { tr } from '../i18n.js';

const GRUND = {
  wasser: tr('Hier ist Wasser. Stücke stehen an Land.'),
  hang: tr('Zu steil hier, der Boden muss eben sein.'),
  gebaeude: tr('Da steht schon ein Gebäude.'),
  bauplatz: tr('Das ist der Bauplatz einer Anlage.'),
  weg: tr('Auf dem Weg ist kein Platz, hier laufen die Leute.'),
  deko: tr('Hier steht schon etwas.'),
  rand: tr('So weit draußen geht es nicht, nur rund um den Hafen.'),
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
  const st = () => game.sim?.state;
  const an = () => !!game.kreativ?.an?.();
  stil();

  // ---------------------------------------------------------------- Chip und Tafel
  const chip = el('button', { type: 'button', class: 'hm-px hm-chip kg-chip', 'aria-expanded': 'false', 'aria-controls': 'kg-tafel' },
    el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-gestalten)' }),
    el('span', { class: 'hm-chip-text' }, tr('Gestalten')));
  const tafel = el('div', { id: 'kg-tafel', class: 'hm-px hm-tafel-px kg-tafel', hidden: true, role: 'group', 'aria-label': tr('Frei gestalten') });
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
    } else {
      gewaehlt = -1;
      geistWeg();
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
      el('div', { class: 'kg-stuecke', role: 'radiogroup', 'aria-label': tr('Stück zum Setzen') },
        STUECKE.map((s) => el('button', { type: 'button', role: 'radio', class: 'kg-stueck', 'data-stueck': s.id, 'aria-checked': String(wahl === s.id && !sel), title: s.name, 'aria-label': s.name,
          onclick: (e) => { e.stopPropagation(); wahl = s.id; gewaehlt = -1; zeile = ''; zeigeAuswahl(); zeichne(); game.audio?.sfx?.('auswahl'); } },
        bild(s.sym), el('span', {}, s.kurz)))),
      el('div', { class: 'kg-werkzeug' },
        el('button', { type: 'button', class: 'hm-px hm-knopf kg-drehen', disabled: !sel && zuletzt < 0, title: tr('Drehen (Taste R)'), onclick: (e) => { e.stopPropagation(); drehe(); } },
          el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: '--sym: var(--px-drehen)' }), tr('Drehen')),
        el('button', { type: 'button', class: 'hm-px hm-knopf kg-weg', disabled: !sel, title: tr('Wegnehmen (Entf)'), onclick: (e) => { e.stopPropagation(); wegnehmen(); } },
          el('i', { class: 'hm-sym', 'aria-hidden': 'true', style: tr('--sym: var(--px-zu)') }), tr('Weg')),
        el('button', { type: 'button', class: 'hm-px hm-knopf hm-primaer kg-fertig', onclick: (e) => { e.stopPropagation(); auf(false); } }, tr('Fertig'))),
      el('p', { class: `kg-zeile${zeileFehler && zeile ? ' fehler' : ''}`, role: 'status' },
        zeile || (sel ? tr('{x} gewählt: drehen, wegnehmen oder woandershin {wort}.', { x: stueckDef(sel.a)?.name ?? tr('Stück'), wort: wort('tippen', 'klicken') })
          : `${wort(tr('Tippe'), tr('Klicke'))} aufs Land: ${stueckDef(wahl)?.name ?? tr('Stück')} setzen.`),
        el('span', { class: 'kg-zahl' }, `${n}/${max}`)),
    );
  }

  function sage(text, fehler = false) {
    zeile = text;
    zeileFehler = fehler;
    zeichne();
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
    }
    return dreh;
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
      if (!r?.ok) { blitz(p.x, p.z, false); sage(GRUND[r?.grund] ?? tr('Hier ist kein Platz.'), true); game.audio?.sfx?.('fehler'); return; }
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
    if (!r?.ok) { blitz(p.x, p.z, false); sage(GRUND[r?.grund] ?? tr('Hier ist kein Platz.'), true); game.audio?.sfx?.('fehler'); return; }
    const neu = game.kreativ.setzen(def.id, p.x, p.z, drehungFuer(def.id, p.x, p.z));
    if (!neu.ok) {
      sage(neu.grund === 'voll' ? tr('Mehr als {maxStuecke} Stücke gehen nicht. Nimm eins weg.', { maxStuecke: game.kreativ.zahlen.maxStuecke }) : tr('Das geht gerade nicht.'), true);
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
    sage(`${stueckDef(s?.a)?.name ?? tr('Stück')} weggenommen.`);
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
    const r = (stueckDef(s.a)?.r ?? 1) + 0.4;
    const y = game.landschaft?.hoeheBei?.(s.x, s.z);
    ring.position.set(s.x, (Number.isFinite(y) ? Math.max(0, y) : 0) + 0.1, s.z);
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
  for (const ev of ['ready', 'spielstand-geladen']) game.on(ev, () => setTimeout(pruefe, 0));
  game.on('kreativ:deko', () => { zeigeAuswahl(); if (offen()) zeichne(); });

  return { auf, offen, tippe };
}

function stil() {
  if (document.getElementById('kg-stil')) return;
  const s = document.createElement('style');
  s.id = 'kg-stil';
  s.textContent = tr('\n#hm-kreativ[hidden] { display: none !important; }\n/* Kreativmodus: keine Tagesziele (features/tagesziele.js), es gibt nichts zu verdienen */\nbody.hm-kreativ .hm-tafel { display: none !important; }\n.hm-neu .kg-chip .hm-sym { color: var(--hm-meer, #23897d); }\n.hm-neu .kg-chip[aria-expanded="true"] .hm-sym { color: inherit; }\n.hm-neu .kg-tafel { width: min(300px, calc(100vw - 24px)) !important; max-height: none !important; padding: 6px 8px !important; }\n.kg-stuecke { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3px; margin: 0 0 5px; }\n.kg-stueck { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; min-height: 44px; padding: 3px 1px; border: 2px solid transparent;\n  background: var(--hm-mulde, #e9dfca); color: var(--hm-tinte, #24364a); font-family: var(--hm-pixel, inherit); font-size: 11px; line-height: 1; cursor: pointer; }\n.kg-stueck[aria-checked="true"] { border-color: var(--hm-tinte, #24364a); background: #fffaf0; box-shadow: inset 0 -3px 0 var(--hm-gold, #f2c14e); }\n.kg-bild { display: block; width: 24px; height: 24px; background: center / contain no-repeat; image-rendering: pixelated; }\n.kg-werkzeug { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 4px; }\n.hm-neu .kg-werkzeug .hm-knopf { margin-top: 0 !important; display: flex; align-items: center; justify-content: center; gap: 4px; min-height: 40px; padding: 2px 4px; font-size: calc(var(--hm-s, 14px)); }\n.hm-neu .kg-werkzeug .hm-knopf:disabled { opacity: 0.45; cursor: default; }\n.kg-werkzeug .hm-sym { display: inline-block; flex: none; width: 16px; height: 16px; background: currentColor; -webkit-mask: var(--sym) center / contain no-repeat; mask: var(--sym) center / contain no-repeat; }\n.kg-zeile { display: flex; gap: 8px; align-items: baseline; margin: 5px 0 0; line-height: 1.2; font-size: 0.92em; }\n.kg-zeile.fehler { color: #b8473a; font-weight: 650; }\n.kg-zahl { margin-left: auto; flex: none; font-size: 0.85em; opacity: 0.7; font-weight: 400; color: var(--hm-tinte, #24364a); }\n');
  document.head.append(s);
}
