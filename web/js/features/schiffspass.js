// Schiffe aus Helling im Spiel (P149, Paket B aus Issue 610, docs/schiffspass.md).
//
// - Eingang: Link ?schiff=HL-… (nach dem Start aus der Adresse genommen, wie ?code=) und das Feld
//   „Schiffspass“ an der Pinnwand im Gästebuch (ui/gaestepost.js holt es über game.helling.feld()).
// - Regeln in features/helling-regeln.js (Ankunft am Morgen danach, eine Nacht, Gruß-Code, Grenzen).
// - Bild: Das Schiff ist ein normales Boot mit Modell je Typ; Bootskarte „Gebaut in Helling, …“ über
//   game.stammgaeste.hinweise (boat.hellingZeile, gesetzt von den Regeln). Container und Gastanker grüßen draußen mit dem Horn.
// - Werfthafen (Stufe 9, P150): Schild „Helling“ am Werftgelände; die Karte der Werft schreiben die Regeln von
//   Gretes Geschichte (features/hin-und-her-regeln.js, nr 'lift').
// - Logbuch: Festmachen, Vorbeifahrt und Kreuzfahrtbesuch stehen in der Chronik.
// Fremde Eingabe (Name aus dem Pass) nur über textContent.
//
// Schnittstelle: game.helling = { einreichen(text) -> { ok, text }, feld(), karte(k), paesse() }

import { regelnBereit } from './regeln-bereit.js';
import * as R from './helling-regeln.js';
import { PASS_TEXTE as T, CHRONIK } from '../data/helling-schiffe.js';
import { HELLING_SCHILD } from '../data/hin-und-her.js';

// Schild „Helling“ am Werftgelände (Stufe 9, P150): Planeinheiten wie data/harbor.js, zwischen Werfthalle und
// Schiffslift auf dem Kai (render/landschaft/gelaende.js WERFT9, LIFT9).
const WERFT_SCHILD = { x: 431, y: 126 };
const U = 0.62;

const STIL = `
.hm-hp-feld { margin: 10px 0 4px; display: grid; gap: 6px; }
.hm-hp-feld label { font-weight: bold; }
.hm-hp-zeile { display: flex; gap: 6px; flex-wrap: wrap; }
.hm-hp-zeile input { flex: 1 1 12em; min-width: 0; font: inherit; padding: 6px 8px; border: 2px solid currentColor; background: #fff; color: #1b2a33; }
.hm-hp-zeile button, .hm-hp-gruss button { font: inherit; padding: 6px 10px; border: 2px solid currentColor; background: #f4e7c4; color: #1b2a33; cursor: pointer; min-height: 36px; }
.hm-hp-antwort { margin: 0; min-height: 1.2em; }
.hm-hp-antwort.fehler { color: #a33a2a; }
.hm-hp-gruss { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 4px; }
.hm-hp-gruss code { font-family: inherit; letter-spacing: 0.06em; background: #fff; padding: 2px 6px; border: 1px dashed #6a7d88; user-select: all; }
.hm-post-karte[data-art="helling"] { border-left: 4px solid #2f6f8f; }
.hm-post-hl { margin: 4px 0 0; font-style: italic; }
`;

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);   // Strings werden Textknoten
  return e;
}

/** Pass aus der Adresse nehmen (?schiff=…), damit ein Neuladen nicht noch einmal einreicht. */
function passAusAdresse() {
  try {
    const q = new URLSearchParams(location.search);
    const pass = q.get('schiff');
    if (!pass) return null;
    q.delete('schiff');
    const rest = q.toString();
    history.replaceState(history.state, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
    return pass;
  } catch { return null; }
}

export async function init(game) {
  if (typeof document === 'undefined') return;
  const ausAdresse = passAusAdresse();
  document.head.append(el('style', { id: 'hm-hp-stil' }, STIL));
  const st = () => game.sim?.state;
  const ctx = () => game.sim?.ctx;
  let letzteAntwort = null;     // { text, ok } für das Feld nach dem Neuzeichnen der Pinnwand

  function einreichen(text) {
    const s = st(), c = ctx();
    if (!s || !c) return { ok: false, text: 'Das Spiel lädt noch.' };
    const r = R.einreichen(s, c, text);
    letzteAntwort = { ok: r.ok, text: r.text };
    if (r.ok) {
      game.emit('sim:postNeu', { art: 'helling', nummer: r.pass.nummer, bootsname: r.pass.name });
    }
    return { ok: r.ok, text: r.text };
  }

  /** Feld „Schiffspass“ für die Pinnwand. */
  function feld() {
    if (!st() || !R.aktiv(st())) return null;
    const input = el('input', { type: 'text', id: 'hm-hp-eingabe', inputmode: 'text', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'HL-…', 'aria-label': T.feld });
    const antwort = el('p', { class: `hm-hp-antwort${letzteAntwort && !letzteAntwort.ok ? ' fehler' : ''}`, role: 'status', 'aria-live': 'polite' });
    antwort.textContent = letzteAntwort?.text ?? T.feldHilfe;
    const los = () => {
      const r = einreichen(input.value);
      antwort.textContent = r.text;
      antwort.classList.toggle('fehler', !r.ok);
      if (r.ok) { input.value = ''; setTimeout(() => game.gaestepost?.oeffnen?.(), 0); }   // neu zeichnen: die Karte erscheint
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); los(); } e.stopPropagation(); });
    return el('div', { class: 'hm-hp-feld' },
      el('label', { for: 'hm-hp-eingabe', text: T.feld }),
      el('div', { class: 'hm-hp-zeile' }, input, el('button', { type: 'button', class: 'hm-hp-los', onclick: los, text: T.knopf })),
      antwort);
  }

  /** Text, Stand und Gruß einer Karte der Art 'helling'. */
  function karte(k) {
    const s = st();
    const p = s ? R.passZu(s, k) : null;
    if (!p) return null;
    const text = R.passText(p, s, ctx());
    let gruss = null;
    if (p.gruss) {
      const code = el('code', { text: p.gruss });
      const knopf = el('button', { type: 'button', text: T.kopieren });
      knopf.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(p.gruss); knopf.textContent = T.kopiert; } catch { getSelection?.()?.selectAllChildren?.(code); }
      });
      gruss = el('div', { class: 'hm-hp-gruss' }, code, knopf);
    }
    const stand = { angemeldet: 'kommt', wartet: 'wartet', pier: 'kommt', unterwegs: 'läuft ein', da: 'ist da', abgereist: 'Gruß', vorbei: p.tag != null ? 'Gruß' : 'kommt', hin: p.gruss ? 'Gruß' : 'kommt' }[p.stand] ?? '';
    return { text, stand, gruss };
  }

  // ---------------------------------------------------------------- Regeln und Bild
  await regelnBereit(game);
  R.haengeEin(game.sim.addHook);

  const chronik = (text) => { try { game.logbuch?.merken?.({ a: 'text', art: 'besucher', text }); } catch { /* ohne Logbuch */ } };
  // Festmachen
  game.on('boat:moored', (d) => {
    const b = st()?.boats?.[d?.id];
    if (b?.helling == null) return;
    const p = R.hellingState(st()).paesse.find((x) => x.nummer === b.helling);
    if (p && !p.chronik) { p.chronik = true; chronik(CHRONIK.fest(p.name)); }
  });
  // Morgens: Vorbeifahrt (Horn) und Kreuzfahrtbesuch in der Chronik
  let gesehenTag = null;
  game.uiTakt(() => {
    const s = st();
    if (!s || s.day === gesehenTag || s.phase !== 'day') return;
    gesehenTag = s.day;
    const h = R.hellingState(s);
    for (const p of h.paesse) {
      if (p.chronik || p.tag !== s.day) continue;
      if (p.stand === 'vorbei') {
        p.chronik = true;
        chronik(CHRONIK.vorbei(p.name));
        setTimeout(() => game.emit('horn', { groesse: 'XXL', stoesse: 3, pan: 0 }), 4000);
      } else if (p.stand === 'da' && !p.boatId) {
        p.chronik = true;
        chronik(CHRONIK.fest(p.name));
      }
    }
  }, { alle: 1 });

  // ---------------------------------------------------------------- Schild „Helling“ am Werftgelände (Stufe 9)
  const { THREE } = game;
  let werftSchild = null;
  function baueSchild() {
    const g = new THREE.Group();
    g.name = 'helling-schild';
    const holz = new THREE.MeshLambertMaterial({ color: 0x6b4a2f });
    for (const dx of [-0.75, 0.75]) {
      const pf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 2.1, 0.12), holz);
      pf.position.set(dx, 1.05, 0);
      g.add(pf);
    }
    const c = document.createElement('canvas');
    c.width = 96; c.height = 32;
    const x = c.getContext('2d');
    x.fillStyle = '#fffaf0'; x.fillRect(0, 0, 96, 32);
    x.fillStyle = '#2f6f8f'; x.fillRect(0, 0, 96, 3); x.fillRect(0, 29, 96, 3); x.fillRect(0, 0, 3, 32); x.fillRect(93, 0, 3, 32);
    x.fillStyle = '#24364a'; x.font = 'bold 20px "Pixelify Sans", system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(HELLING_SCHILD, 48, 17);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    const tafel = new THREE.Mesh(new THREE.PlaneGeometry(2.1, 0.7), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    tafel.position.y = 1.75;
    g.add(tafel);
    g.scale.setScalar(2.6);   // Firmenschild in Werftgröße: neben der Halle gut lesbar
    g.userData.pick = { type: 'hellingSchild' };
    return g;
  }
  const schildPos = new THREE.Vector3();
  game.onTick(() => {
    const s = st();
    const an = !!s && (s.stage ?? 0) >= 9;
    if (!an) { if (werftSchild) werftSchild.visible = false; return; }
    if (!werftSchild) {
      werftSchild = baueSchild();
      const wx = WERFT_SCHILD.x * U, wz = -WERFT_SCHILD.y * U;
      werftSchild.position.set(wx, game.landscape?.hoeheBei?.(wx, wz) ?? 1, wz);
      game.scene.add(werftSchild);
    }
    werftSchild.visible = true;
    // Zur Kamera gedreht, nur um die Hochachse
    const cam = game.camera?.camera;
    if (cam) { werftSchild.getWorldPosition(schildPos); werftSchild.rotation.y = Math.atan2(cam.position.x - schildPos.x, cam.position.z - schildPos.z); }
  });
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') { werftSchild?.removeFromParent(); werftSchild = null; } });

  game.helling = { einreichen, feld, karte, paesse: () => (st() ? R.hellingState(st()).paesse : []) };

  // Link ?schiff=: nach dem Start einreichen und die Pinnwand mit der Antwort zeigen
  if (ausAdresse) {
    let erledigt = false;
    const los = () => {
      if (erledigt || !st()) return;
      erledigt = true;
      einreichen(ausAdresse);
      setTimeout(() => game.gaestepost?.oeffnen?.(), 900);
    };
    game.on('ready', () => setTimeout(los, 300));
    if (game.time > 0 && st()) setTimeout(los, 300);
  }
}
