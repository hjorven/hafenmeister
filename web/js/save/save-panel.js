// Fenster "Spielstände": Speicherplätze wechseln, neu starten, umbenennen, kopieren,
// überschreiben, löschen, als Datei sichern und laden, Probe-Kopie, als App installieren.
// Dazu der Ablauf "Neues Spiel" mit Hafenname, Stegbild und Einführung.
// Aussehen im Pixel-Stil der Oberfläche (docs/ui/oberflaeche.md), mit Ersatzfarben ohne sie.
//
// Geöffnet von save/index.js (game.spielstand.oeffnen / neuesSpiel). Die Logik der Plätze
// steckt in save/plaetze.js, dieses Fenster zeigt sie nur.

import {
  exportGame, exportDatei, sammlungText, exportFileName, pickAndImport, SaveError, daysSinceExport,
} from './storage.js';
import {
  installState, promptInstall, onInstallStateChange, exportReminderDue, IOS_INSTALL_TEXT,
} from './pwa.js';
import { STEGBILDER } from '../data/stegbilder.js';
import { START_STUFEN } from '../features/kreativ.js';
import { HAFEN } from '../data/harbor.js';
import { stufenName as kuestenStufenName } from '../data/kuestennamen.js';
import { FORMEN } from '../render/landschaft/formen.js';
import { REVIERE } from '../data/regions.js';
import { REGELN, REGEL_BY_ID, regelnSauber, regelnText } from '../data/herausforderungen.js';

/** Küstenformen, die es im Revier gibt (P57 Teil 6: die Nordsee hat ihre eigene Auswahl). */
export function formenFuer(revier) {
  const nr = REVIERE[revier]?.kuesten;
  return nr ? FORMEN.filter((f) => nr.includes(f.nr)) : FORMEN;
}
import { flaggenBaukasten } from '../ui/hafenflagge.js';
import { CODE_MAX, codeAus, codeBeschreibung } from '../data/hafencode.js';
import { flaggeAusSeed } from '../data/hafenflagge.js';
import { wort } from '../core/geraet.js';
import { tr } from '../i18n.js';

const CSS = tr('\n.hm-save-backdrop{position:fixed;inset:0;background:rgba(20,34,50,.5);display:flex;\n  align-items:center;justify-content:center;z-index:1000;\n  padding:max(12px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right))\n    max(12px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left))}\n.hm-sp-start .hm-sp{max-width:400px}\n.hm-sp{--sp-tinte:var(--hm-tinte,#24364a);--sp-papier:var(--hm-papier,#fffaf0);--sp-mulde:var(--hm-mulde,#e9dfca);\n  --sp-meer:var(--hm-meer,#23897d);--sp-koralle:var(--hm-koralle,#ee6454);--sp-px:var(--hm-px,2px);\n  position:relative;display:flex;flex-direction:column;width:100%;max-width:480px;max-height:100%;\n  background:var(--sp-papier);color:var(--sp-tinte);font:500 15px/1.4 var(--hm-text,system-ui,sans-serif);\n  box-shadow:0 0 0 2px var(--sp-tinte),0 6px 0 rgba(0,0,0,.25)}\n.hm-neu .hm-sp.hm-px{box-shadow:0 6px 0 rgba(0,0,0,.25)}\n.hm-sp *{box-sizing:border-box}\n.hm-sp-kopf{display:flex;align-items:center;gap:10px;padding:12px 12px 8px 16px}\n.hm-sp h2{flex:1;margin:0;font:600 22px/1.2 var(--hm-pixel,system-ui,sans-serif)}\n.hm-sp h3{margin:16px 0 6px;font:600 16px/1.2 var(--hm-pixel,system-ui,sans-serif)}\n.hm-sp-inhalt{overflow:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;padding:0 16px 16px}\n.hm-sp p{margin:0 0 10px}\n.hm-sp .hm-sp-info{font-size:13px;color:var(--hm-tinte-2,#5a6a7c)}\n.hm-sp .hm-sp-msg{min-height:0;margin:0 0 10px;padding:8px 10px;background:#e2f2ee;font-size:14px}\n.hm-sp .hm-sp-msg.fehler{background:#fdecea;color:#b3261e}\n.hm-sp .hm-sp-msg:empty{display:none}\n.hm-sp button{font:600 15px/1.2 var(--hm-pixel,system-ui,sans-serif);color:inherit;cursor:pointer}\n.hm-sp .hm-sp-k{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:44px;\n  padding:0 12px;background:var(--sp-mulde);text-align:center}\nbody:not(.hm-neu) .hm-sp .hm-sp-k{border:0}\n.hm-neu .hm-sp .hm-sp-k.hm-px{background:none;padding:0 10px}\n.hm-sp .hm-sp-k.hm-primaer{background:var(--sp-meer);color:#fff}\n.hm-neu .hm-sp .hm-sp-k.hm-px.hm-primaer{background:none;border-image-source:var(--rahmen-meer);color:#fff}\n.hm-sp .hm-sp-k.hm-gefahr{color:#b8473a}\n.hm-neu .hm-sp .hm-sp-k.hm-px.hm-gefahr{border-image-source:var(--rahmen-hell)}\n.hm-sp .hm-sp-k:disabled{opacity:.45;cursor:default}\n.hm-sp .hm-sp-k.breit{display:flex;width:100%;margin-top:8px}\n.hm-sp .hm-sp-reihe{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}\n.hm-sp .hm-sp-reihe>.hm-sp-k{flex:1 1 auto}\n.hm-sp .hm-sp-zu{flex:none;width:44px;height:44px;border:0;background:var(--sp-mulde);font-size:0;display:grid;place-items:center}\n.hm-sp .hm-sp-zu::before{content:"";width:18px;height:18px;background:currentColor;\n  -webkit-mask:var(--px-zu,none) center/contain no-repeat;mask:var(--px-zu,none) center/contain no-repeat}\n.hm-sp .hm-sp-zu:not([data-sym])::after{content:"\\00d7";font-size:26px;line-height:1}\n.hm-sp .hm-sp-zurueck{border:0;background:none;padding:0 8px 0 0;min-height:44px;color:var(--sp-meer)}\n.hm-sp-platz{margin:0 0 8px;padding:10px 12px;background:#fff;box-shadow:inset 0 0 0 var(--sp-px) rgba(36,54,74,.22)}\n.hm-sp-platz.aktiv{background:#e2f2ee;box-shadow:inset 0 0 0 var(--sp-px) var(--sp-meer)}\n.hm-sp-platz-kopf{display:flex;align-items:center;gap:8px}\n.hm-sp-platz-text{flex:1;min-width:0}\n.hm-sp-bild{flex:none;width:72px;height:48px;object-fit:cover;image-rendering:pixelated;background:#5eb0bd;\n  box-shadow:inset 0 0 0 var(--sp-px) rgba(36,54,74,.35)}\nimg.hm-sp-bild{box-shadow:0 0 0 var(--sp-px) rgba(36,54,74,.35)}\n.hm-sp-platz.korb{background:#f6f1e6}\n@media (max-width:380px){.hm-sp-bild{width:56px;height:40px}}\n.hm-sp-name{display:block;font:600 17px/1.25 var(--hm-pixel,system-ui,sans-serif);overflow-wrap:anywhere}\n.hm-sp-zeile{display:block;font-size:13px;color:var(--hm-tinte-2,#5a6a7c)}\n.hm-sp-marke{display:inline-block;margin:0 0 4px;padding:1px 6px;background:var(--sp-meer);color:#fff;\n  font:600 12px/1.4 var(--hm-pixel,system-ui,sans-serif)}\n.hm-sp-marke.probe{background:#f2c14e;color:var(--sp-tinte)}\n.hm-sp .hm-sp-reihe>.hm-sp-mehr{flex:0 0 auto;min-width:88px}\n.hm-sp-probe{margin:8px 0 0;padding:8px 10px;background:#fff6dc;box-shadow:inset 0 0 0 var(--sp-px) #cf9a2c}\n.hm-sp-frage{margin-top:8px;padding:8px 10px;background:#fdecea}\n.hm-sp-frage p{margin:0 0 4px}\n.hm-sp input[type=text]{width:100%;min-height:44px;padding:8px 10px;border:0;border-radius:0;\n  background:#fff;color:inherit;font:600 17px/1.2 var(--hm-pixel,system-ui,sans-serif);\n  box-shadow:inset 0 0 0 var(--sp-px) var(--sp-tinte)}\n.hm-sp input[type=text]:focus{outline:3px dashed var(--hm-gold,#f2c14e);outline-offset:2px}\n.hm-sp-namezeile{display:flex;gap:6px}\n.hm-sp-namezeile input{flex:1;min-width:0}\n.hm-sp-stegbilder{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:6px}\n.hm-sp-steg{position:relative;padding:0;border:0;background:#5eb0bd;aspect-ratio:4/3;\n  box-shadow:inset 0 0 0 var(--sp-px) rgba(36,54,74,.35)}\n.hm-sp-steg canvas{display:block;width:100%;height:100%;image-rendering:pixelated;image-rendering:crisp-edges}\n.hm-sp-steg span{position:absolute;left:4px;top:3px;padding:0 4px;background:rgba(255,250,240,.9);font-size:12px}\n.hm-sp-steg.zufall{display:grid;place-items:center;background:var(--sp-mulde);font-size:15px}\n.hm-sp-steg.zufall span{position:static;background:none;font-size:15px}\n.hm-sp-steg[aria-checked=true]{outline:calc(var(--sp-px) * 2) solid var(--sp-tinte);outline-offset:2px}\n.hm-sp-steg[aria-checked=true]::after{content:"";position:absolute;right:4px;bottom:4px;width:12px;height:12px;\n  background:var(--hm-gold,#f2c14e);box-shadow:0 0 0 2px var(--sp-tinte)}\n.hm-sp-seekarte{display:block;width:100%;max-width:360px;margin:4px auto 0;background:#e9dfca;\n  box-shadow:inset 0 0 0 var(--sp-px) rgba(36,54,74,.35)}\n.hm-sp-seekarte .land{fill:#b8cf94;stroke:#8f7a55;stroke-width:.8}\n.hm-sp-seekarte .wasser{fill:#7fbcc4;stroke:none}\n.hm-sp-revier{cursor:pointer;outline:none}\n.hm-sp-revier .name{font:9px var(--hm-pixel,\'Pixelify Sans\',sans-serif);fill:#24364a;pointer-events:none}\n.hm-sp-revier .schloss{font:7px var(--hm-pixel,\'Pixelify Sans\',sans-serif);fill:#24364a;opacity:.7;pointer-events:none}\n.hm-sp-revier.zu .wasser{fill:#a9b9bb}\n.hm-sp-revier[aria-checked=true] .wasser{fill:#4fa3b0;stroke:#24364a;stroke-width:1.6}\n.hm-sp-revier[aria-checked=true] .name{fill:#fffaf0}\n.hm-sp-revier:focus-visible .wasser{stroke:#f2c14e;stroke-width:2}\n.hm-sp-kueste{display:grid;grid-template-columns:repeat(auto-fill,minmax(118px,1fr));gap:6px}\n.hm-sp-kueste .hm-sp-k{min-height:40px;font-size:14px}\n.hm-neu .hm-sp .hm-sp-kueste .hm-sp-k[aria-checked=true]{border-image-source:var(--rahmen-tinte);color:var(--sp-papier)}\nbody:not(.hm-neu) .hm-sp-kueste .hm-sp-k[aria-checked=true]{background:var(--sp-tinte);color:#fff}\n.hm-sp-codebox{margin-top:8px;padding:8px 10px;background:#fff;box-shadow:inset 0 0 0 var(--sp-px) rgba(36,54,74,.35)}\n.hm-sp-codebox p{margin:4px 0 0}\n.hm-sp .hm-sp-code{display:block;width:100%;margin:2px 0 0;padding:6px 8px;background:var(--sp-mulde);color:var(--sp-tinte);\n  font:600 17px/1.35 var(--hm-pixel,system-ui,sans-serif);letter-spacing:.06em;overflow-wrap:anywhere;user-select:all;-webkit-user-select:all}\n.hm-sp .hm-sp-code.lang{font-size:13px;max-height:7.5em;overflow:auto}\n.hm-sp input[type=text].hm-sp-code-ein{letter-spacing:.04em;text-transform:uppercase}\n.hm-sp label.hm-sp-haken{display:flex;align-items:center;gap:10px;min-height:44px;margin-top:8px;cursor:pointer}\n.hm-sp label.hm-sp-haken input{width:22px;height:22px;accent-color:var(--sp-meer)}\n.hm-banner{position:fixed;left:50%;transform:translateX(-50%);bottom:max(12px,env(safe-area-inset-bottom));\n  width:calc(100% - 32px);max-width:520px;background:#16324a;color:#fff;border-radius:12px;padding:12px 14px;\n  display:flex;gap:10px;align-items:center;z-index:999;font:15px/1.4 system-ui,sans-serif}\n.hm-banner{flex-wrap:wrap;justify-content:flex-end}\n.hm-banner span{flex:1 1 260px}\n.hm-banner button{min-height:44px;border:0;border-radius:8px;padding:0 14px;font:600 15px system-ui,sans-serif;\n  background:#f2b705;color:#16324a;cursor:pointer}\n.hm-banner button.zu{background:transparent;color:#fff}\n.hm-neu .hm-banner{border-radius:0;background:var(--hm-tinte);box-shadow:0 4px 0 rgba(0,0,0,.25);font-family:var(--hm-text)}\n.hm-neu .hm-banner button{border-radius:0;font-family:var(--hm-pixel);background:var(--hm-gold);color:var(--hm-tinte)}\n.hm-neu .hm-banner button.zu{background:transparent;color:#fff}\n.hm-neu #hm-seite .hm-probe-chip{border-image-source:var(--rahmen-gold)}\n');

export function ensureStyle() {
  if (document.getElementById('hm-save-style')) return;
  const s = document.createElement('style');
  s.id = 'hm-save-style';
  s.textContent = CSS;
  document.head.appendChild(s);
}

function el(tag, props = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && typeof v !== 'string') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kinder.flat()) if (k !== null && k !== undefined && k !== false) e.append(k);
  return e;
}

const knopf = (text, onclick, art = '') => el('button', { type: 'button', class: `hm-px hm-sp-k ${art}`.trim(), onclick }, text);

/** Text in die Zwischenablage; ohne Clipboard-API über eine Auswahl. true, wenn es geklappt hat. */
async function textKopieren(text, anzeige = null) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* weiter mit Auswahl */ }
  try {
    const ta = el('textarea', { readonly: true, style: 'position:fixed;left:-9999px;top:0;opacity:0' });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    const ok = document.execCommand?.('copy');
    ta.remove();
    if (ok) return true;
  } catch { /* weiter */ }
  try { if (anzeige) { const r = document.createRange(); r.selectNodeContents(anzeige); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); } } catch { /* egal */ }
  return false;
}

// ---------------------------------------------------------------------------
// Texte

const OHNE_SPEICHER_TEXT = tr('Dieser Browser speichert gerade nichts (privates Fenster oder Speicher gesperrt). ')
  + tr('Wenn du die Seite schließt, ist der Hafen weg. Sichere ihn mit "Als Datei sichern".');

function datumText(iso) {
  const d = new Date(iso ?? '');
  if (Number.isNaN(d.getTime())) return '';
  return tr('am {toLocaleDateString} um {toLocaleTimeString}', { toLocaleDateString: d.toLocaleDateString('de-DE'), toLocaleTimeString: d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) });
}

/** Beschädigten Stand unverändert als Datei anbieten. */
function kaputtSichern(k) {
  const name = exportFileName(new Date(k?.zeit ?? Date.now()), `${k?.name ?? 'hafen'} beschaedigt`);
  return exportDatei(k.text, name, { merken: false });
}

function exportInfo() {
  const t = daysSinceExport();
  if (t === null) return tr('Noch nie als Datei gesichert.');
  if (t === 0) return tr('Zuletzt heute als Datei gesichert.');
  return t === 1 ? tr('Zuletzt gestern als Datei gesichert.') : tr('Zuletzt vor {t} Tagen als Datei gesichert.', { t });
}

const geld = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;

function mb(bytes) {
  if (bytes < 100 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1048576).toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })} MB`;
}

function stufenName(n, revier) {
  return kuestenStufenName(n, revier);
}

export const REVIER_NAME = { ostsee: tr('Ostsee'), nordsee: tr('Nordsee') };

export function infoText(info) {
  if (!info) return tr('Noch nicht gespielt');
  const r = info.region === 'nordsee' ? 'nordsee' : 'ostsee';
  // Das Revier nur nennen, wenn es nicht die Ostsee ist (alle alten Spielstände liegen an der Ostsee)
  const vorne = r === 'nordsee' ? `${REVIER_NAME[r]} · ` : '';
  // Kreativ-Häfen (P45): ohne Geld, dafür als Kreativ erkennbar
  if (info.kreativ) return tr('Kreativ · {vorne}Stufe {stufe} {stufenName} · Tag {tag}', { vorne, stufe: info.stufe, stufenName: stufenName(info.stufe, r), tag: info.tag });
  // Herausforderung (P42): Sonderregeln vorne nennen
  const hf = Number.isInteger(info.woche) && info.woche >= 1 && info.woche <= 53 ? tr('Wochenhafen KW {woche} · ', { woche: info.woche })
    : Array.isArray(info.hf) && regelnText(info.hf) ? tr('Herausforderung ({regelnText}) · ', { regelnText: regelnText(info.hf) }) : '';
  return tr('{hf}{vorne}Stufe {stufe} {stufenName} · Tag {tag} · {geld}', { hf, vorne, stufe: info.stufe, stufenName: stufenName(info.stufe, r), tag: info.tag, geld: geld(info.geld) });
}

// Seekarte (P57 Teil 5): Nord- und Ostsee als kleine Pixelkarte, Deutschland unten, Jütland in der Mitte.
// Ein Revier antippen wählt es; ein gesperrtes zeigt, wann es frei wird.
const SEEKARTE_LAND = '0,100 0,74 22,70 40,72 52,64 56,40 60,22 68,14 76,20 74,40 70,56 80,62 96,66 110,62 128,60 146,66 160,62 160,100';
const SEEKARTE_INSELN = ['84,58 90,54 94,58 88,62', '100,50 108,46 112,52 104,56', '18,64 24,62 26,66 20,67', '30,62 36,61 37,64 31,65'];
export function seekarte({ wahl, frei, beiWahl }) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 160 100');
  svg.setAttribute('class', 'hm-sp-seekarte');
  svg.setAttribute('role', 'radiogroup');
  svg.setAttribute('aria-label', tr('Seekarte: Revier wählen'));
  svg.setAttribute('shape-rendering', 'crispEdges');
  const neu = (tag, attrs, text) => {
    const e = document.createElementNS(ns, tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    if (text) e.textContent = text;
    return e;
  };
  const meer = {
    nordsee: '0,0 68,0 68,14 60,22 56,40 52,64 40,72 22,70 0,74',
    ostsee: '68,0 160,0 160,62 146,66 128,60 110,62 96,66 80,62 70,56 74,40 76,20 68,14',
  };
  const knoepfe = {};
  for (const [id, pts] of Object.entries(meer)) {
    const g = neu('g', { role: 'radio', tabindex: '0', class: `hm-sp-revier${frei[id] ? '' : tr(' zu')}`, 'data-revier': id,
      'aria-checked': String(wahl === id), 'aria-label': `${REVIER_NAME[id]}${frei[id] ? '' : tr(', noch gesperrt')}` });
    g.append(neu('polygon', { points: pts, class: 'wasser' }));
    const x = id === 'nordsee' ? 28 : 118, y = id === 'nordsee' ? 34 : 30;
    g.append(neu('text', { x, y, 'text-anchor': 'middle', class: 'name' }, REVIER_NAME[id]));
    if (!frei[id]) g.append(neu('text', { x, y: y + 12, 'text-anchor': 'middle', class: 'schloss' }, 'gesperrt'));
    const waehlen = () => beiWahl(id);
    g.addEventListener('click', waehlen);
    g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); waehlen(); } });
    knoepfe[id] = g;
    svg.append(g);
  }
  svg.append(neu('polygon', { points: SEEKARTE_LAND, class: 'land' }));
  for (const p of SEEKARTE_INSELN) svg.append(neu('polygon', { points: p, class: 'land' }));
  const markieren = (w) => { for (const [id, g] of Object.entries(knoepfe)) g.setAttribute('aria-checked', String(w === id)); };
  return { element: svg, markieren };
}

export function zuletzt(iso, now = Date.now()) {
  const t = Date.parse(iso || '');
  if (Number.isNaN(t)) return '';
  const min = Math.floor((now - t) / 60000);
  if (min < 2) return 'gerade eben gespielt';
  if (min < 60) return `vor ${min} Minuten gespielt`;
  const tage = Math.floor((new Date(now).setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  if (tage <= 0) return tr('heute gespielt');
  if (tage === 1) return 'gestern gespielt';
  return `vor ${tage} Tagen gespielt`;
}

// ---------------------------------------------------------------------------
// Stegbild als kleines Pixelbild: Stege und Boxen des fertigen Hafens (Stufe 5)

const VARIIERT = new Set(STEGBILDER.stege);

function zeichneStegbild(canvas, nr) {
  const v = STEGBILDER.varianten[nr - 1];
  if (!v) return;
  const stufe = v.stufen['5'] ?? v.stufen[String(Math.max(...Object.keys(v.stufen).map(Number)))];
  const fest = (HAFEN.stufen['5']?.stege ?? []).filter((l) => !VARIIERT.has(l.steg) && l.punkte?.length);
  const linien = [...stufe.stege.map((l) => ({ ...l, fest: false })), ...fest.map((l) => ({ ...l, fest: true }))];
  const boxen = [];
  for (const p of HAFEN.plaetze) {
    const lage = VARIIERT.has(p.steg) ? stufe.lage[p.id] : p.lage?.['5'];
    if (lage) boxen.push({ x: lage[0], y: lage[1], r: lage[2], l: p.laenge ?? 8, b: p.breite ?? 4, fest: !VARIIERT.has(p.steg) });
  }
  // Ausschnitt: die variierten Stege mit Rand, damit die Unterschiede groß zu sehen sind
  const xs = []; const ys = [];
  for (const l of stufe.stege) for (const [x, y] of l.punkte) { xs.push(x); ys.push(y); }
  for (const b of boxen) if (!b.fest) { xs.push(b.x); ys.push(b.y); }
  let minX = Math.min(...xs) - 10; let maxX = Math.max(...xs) + 10;
  let minY = Math.min(...ys) - 10; let maxY = Math.max(...ys) + 10;
  const W = canvas.width; const H = canvas.height;
  const s = Math.min(W / (maxX - minX), H / (maxY - minY));
  const ox = (W - (maxX - minX) * s) / 2; const oy = (H - (maxY - minY) * s) / 2;
  const px = (x) => ox + (x - minX) * s;
  const py = (y) => oy + (maxY - y) * s;
  const c = canvas.getContext('2d');
  c.imageSmoothingEnabled = false;
  c.fillStyle = '#5eb0bd';
  c.fillRect(0, 0, W, H);
  // Boxen als helle Rechtecke (Bug zeigt in Richtung r)
  for (const b of boxen) {
    c.save();
    c.translate(px(b.x), py(b.y));
    c.rotate(-b.r * Math.PI / 180);
    c.fillStyle = b.fest ? 'rgba(255,255,255,.25)' : 'rgba(255,255,255,.55)';
    c.fillRect(-b.l * s / 2, -b.b * s / 2 + 0.5, b.l * s, Math.max(1, b.b * s - 1));
    c.restore();
  }
  // Stege
  c.lineCap = 'square';
  c.lineJoin = 'miter';
  for (const l of linien) {
    c.strokeStyle = l.fest ? '#8e9aa3' : '#7a5530';
    c.lineWidth = Math.max(2, (l.breite ?? 2.4) * s);
    c.beginPath();
    l.punkte.forEach(([x, y], i) => (i ? c.lineTo(px(x), py(y)) : c.moveTo(px(x), py(y))));
    c.stroke();
  }
}

// ---------------------------------------------------------------------------
// Fenster

/**
 * Öffnet das Fenster. opts kommt aus save/index.js:
 *   start: 'liste' | 'neu', getGame, testmodus(), speichern(), plaetze (Modul save/plaetze.js),
 *   namensVorschlag(), stegbildAnzahl(), neuesSpiel({ name, stegbild, einstieg }), wechseln(id),
 *   probeKopie(), probeVerwerfen(), probeUebernehmen() -> name, umbenannt(name)
 * Gibt eine Funktion zum Schließen zurück.
 */
export function openSavePanel(opts) {
  ensureStyle();
  document.querySelector('.hm-save-backdrop')?.remove();
  const P = opts.plaetze;
  const backdrop = el('div', { class: 'hm-save-backdrop' });
  const box = el('div', { class: 'hm-sp hm-px', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hm-save-title' });
  const titel = el('h2', { id: 'hm-save-title' }, tr('Spielstände'));
  const zuKnopf = el('button', { type: 'button', class: 'hm-sp-zu', 'aria-label': tr('Schließen'), onclick: () => close() });
  if (getComputedStyle(document.documentElement).getPropertyValue(tr('--px-zu'))) zuKnopf.dataset.sym = '1';
  const kopf = el('div', { class: 'hm-sp-kopf' }, titel, zuKnopf);
  const inhalt = el('div', { class: 'hm-sp-inhalt' });
  const msg = el('p', { class: 'hm-sp-msg', role: 'status' });
  box.append(kopf, inhalt);
  backdrop.append(box);
  document.body.append(backdrop);

  const say = (text, fehler = false) => {
    msg.textContent = text;
    msg.classList.toggle('fehler', fehler);
  };
  const fehlerText = (err, ersatz) => (err instanceof SaveError || err?.message ? err.message : ersatz);
  /** Führt fn aus und zeigt Fehler im Fenster statt sie zu verschlucken. */
  const sicher = (fn, ersatz = tr('Das hat nicht geklappt.')) => async (...a) => {
    try { return await fn(...a); } catch (err) {
      if (err instanceof SaveError && err.code === 'abgebrochen') return undefined;
      say(fehlerText(err, ersatz), true);
      return undefined;
    }
  };

  let ansicht = opts.start === 'neu' ? 'neu' : 'liste';
  let offenId = null;     // bei welchem Platz die weiteren Aktionen offen sind
  let frage = null;       // { id, art: 'loeschen' | 'ueberschreiben' | 'verwerfen' }
  let umbenennenId = null;
  let unsubInstall = () => {};
  let korbOffen = false;

  function zeichne() {
    unsubInstall();
    unsubInstall = () => {};
    inhalt.replaceChildren();
    if (ansicht === 'neu') zeichneNeu();
    else zeichneListe();
  }

  // ------------------------------------------------------------- Liste
  function zeichneListe() {
    titel.textContent = tr('Spielstände');
    const v = P.verzeichnis();
    const test = opts.testmodus();
    const aktiv = v.plaetze.find((p) => p.id === v.aktiv);
    const andere = v.plaetze.filter((p) => p.id !== v.aktiv);
    const voll = v.plaetze.length >= P.MAX_PLAETZE;
    // aktuelle Kurzinfo aus dem laufenden Spiel
    const st = opts.getGame();
    if (aktiv && st && !test) aktiv.info = P.infoAus(st);

    inhalt.append(msg);
    if (test) inhalt.append(el('p', { class: 'hm-sp-msg' }, tr('Testansicht: Dieser Hafen wird nicht gespeichert. Ein Wechsel öffnet das normale Spiel.')));
    const ohneSpeicher = !test && opts.speichernGeht && !opts.speichernGeht();
    if (ohneSpeicher) inhalt.append(el('p', { class: 'hm-sp-msg fehler', 'data-art': 'ohne-speicher' }, OHNE_SPEICHER_TEXT));
    const kaputt = P.kaputtLesen?.();
    if (kaputt) inhalt.append(kaputtKarte(kaputt));

    if (aktiv) inhalt.append(platzKarte(aktiv, { laeuft: true, test, voll, v }));
    if (andere.length) {
      inhalt.append(el('h3', {}, tr('Weitere Häfen')));
      for (const p of andere) inhalt.append(platzKarte(p, { laeuft: false, test, voll, v }));
    }

    inhalt.append(
      knopf(tr('Neues Spiel'), () => { ansicht = 'neu'; say(''); zeichne(); }, `hm-primaer breit${voll ? '' : ''}`),
      el('p', { class: 'hm-sp-info', style: 'margin-top:6px' },
        voll ? tr('Alle {MAX_PLAETZE} Plätze sind belegt. Lösche einen Hafen, um einen neuen anzufangen.', { MAX_PLAETZE: P.MAX_PLAETZE })
          : tr('{length} von {MAX_PLAETZE} Plätzen belegt.', { length: v.plaetze.length, MAX_PLAETZE: P.MAX_PLAETZE })),
    );
    if (voll) inhalt.lastElementChild.previousElementSibling.disabled = true;

    const laden = knopf(tr('Aus Datei laden'), sicher(async () => {
      const liste = await pickAndImport();
      const frei = P.MAX_PLAETZE - P.verzeichnis().plaetze.length;
      const namen = [];
      for (const { spiel } of liste) opts.pruefeStand?.(spiel); // erst alles prüfen, dann übernehmen
      for (const { name, spiel } of liste.slice(0, frei)) {
        const id = P.importieren(spiel, name);
        namen.push(P.verzeichnis().plaetze.find((p) => p.id === id)?.name ?? tr('Hafen'));
      }
      offenId = null;
      zeichne();
      const rest = liste.length - namen.length;
      say(namen.length === 1
        ? tr('"{x}" ist jetzt unter Weitere Häfen. {wort} auf Spielen, um ihn zu öffnen.', { x: namen[0], wort: wort(tr('Tippe'), tr('Klicke')) })
        : tr('{length} Häfen geladen, sie stehen unter Weitere Häfen.{x}', { length: namen.length, x: rest > 0 ? tr(' {rest} passten nicht mehr hinein (höchstens {MAX_PLAETZE}).', { rest, MAX_PLAETZE: P.MAX_PLAETZE }) : '' }));
    }, tr('Die Datei konnte nicht gelesen werden.')));
    laden.disabled = voll;
    const alle = knopf(tr('Alle als Datei sichern'), sicher(async () => {
      opts.speichern();
      const liste = P.alleStaende();
      const r = await exportDatei(sammlungText(liste), exportFileName(new Date(), tr('alle-haefen')));
      if (r !== 'abgebrochen') { zeichne(); say(`${liste.length} ${liste.length === 1 ? tr('Hafen') : tr('Häfen')} in einer Datei gesichert.`); }
    }, tr('Sichern hat nicht geklappt.')));
    alle.disabled = v.plaetze.length < 2;
    inhalt.append(el('div', { class: 'hm-sp-reihe' }, laden, alle));

    // Papierkorb
    const korb = v.papierkorb ?? [];
    if (korb.length) {
      const offen = korbOffen;
      const kopfK = knopf(tr('Papierkorb ({length}) {x}', { length: korb.length, x: offen ? 'zuklappen' : 'zeigen' }), () => { korbOffen = !korbOffen; zeichne(); }, 'breit');
      kopfK.setAttribute('aria-expanded', String(offen));
      inhalt.append(kopfK);
      if (offen) {
        for (const p of korb) {
          const wieder = knopf(tr('Zurückholen'), sicher(() => { const n = P.wiederherstellen(p.id); zeichne(); say(tr('"{n}" ist wieder da.', { n })); }), 'hm-primaer');
          wieder.disabled = voll;
          inhalt.append(el('div', { class: 'hm-sp-platz korb' },
            el('div', { class: 'hm-sp-platz-kopf' },
              el('div', { class: 'hm-sp-platz-text' },
                el('span', { class: 'hm-sp-name' }, p.name),
                el('span', { class: 'hm-sp-zeile' }, infoText(p.info)),
                el('span', { class: 'hm-sp-zeile' }, zuletzt(p.geloescht).replace('gespielt', tr('gelöscht'))))),
            el('div', { class: 'hm-sp-reihe' }, wieder,
              knopf(tr('Endgültig löschen'), sicher(() => { P.endgueltigLoeschen(p.id); zeichne(); say(tr('"{name}" ist endgültig gelöscht.', { name: p.name })); }), 'hm-gefahr'))));
        }
        inhalt.append(el('p', { class: 'hm-sp-info' }, tr('Im Papierkorb bleiben die letzten {PAPIERKORB_MAX} gelöschten Häfen, bis der Speicher gebraucht wird.', { PAPIERKORB_MAX: P.PAPIERKORB_MAX })));
      }
    }

    // Installieren
    const btnInstall = knopf(tr('Als App installieren'), sicher(async () => {
      if (await promptInstall() === 'angenommen') say(tr('Installiert. Du findest das Spiel jetzt bei deinen Apps.'));
    }), 'breit');
    const installHint = el('p', { class: 'hm-sp-info', style: 'margin-top:8px' });
    const renderInstall = (state) => {
      btnInstall.hidden = state !== 'bereit';
      installHint.hidden = state !== 'ios-anleitung';
      installHint.textContent = state === 'ios-anleitung' ? IOS_INSTALL_TEXT : '';
    };
    renderInstall(installState());
    unsubInstall = onInstallStateChange(renderInstall);
    inhalt.append(btnInstall, installHint,
      el('p', { class: 'hm-sp-info', style: 'margin-top:10px' },
        ohneSpeicher ? tr('Solange der Browser das Speichern sperrt, sichert nur "Als Datei sichern" deinen Hafen. ')
          : tr('Alles wird automatisch gespeichert, aber nur in diesem Browser auf diesem Gerät. '),
        tr('Ein anderes Gerät oder ein anderer Browser sieht deine Häfen nicht, und wer die Website-Daten löscht, löscht sie mit. '),
        exportInfo(), tr(' Sichere deine Häfen ab und zu als Datei, dann geht nichts verloren.')),
      speicherInfo());
  }

  function platzKarte(p, { laeuft, test, voll, v }) {
    const karte = el('div', { class: `hm-sp-platz${laeuft ? ' aktiv' : ''}`, 'data-platz': p.id });
    const original = p.probeVon ? v.plaetze.find((x) => x.id === p.probeVon) : null;

    // Kopf: Name oder Eingabe beim Umbenennen
    let kopfText;
    if (umbenennenId === p.id) {
      const input = el('input', { type: 'text', value: p.name, maxlength: String(P.NAME_MAX), 'aria-label': tr('Name des Hafens') });
      const ok = sicher(() => {
        const name = P.umbenennen(p.id, input.value);
        if (laeuft) opts.umbenannt(name);
        umbenennenId = null;
        zeichne();
      });
      input.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok(); if (e.key === 'Escape') { e.stopPropagation(); umbenennenId = null; zeichne(); } });
      kopfText = el('div', { class: 'hm-sp-platz-text' }, input,
        el('div', { class: 'hm-sp-reihe' }, knopf(tr('Speichern'), ok, 'hm-primaer'), knopf(tr('Abbrechen'), () => { umbenennenId = null; zeichne(); })));
      setTimeout(() => { input.focus(); input.select(); }, 0);
      karte.append(kopfText);
      return karte;
    }
    kopfText = el('div', { class: 'hm-sp-platz-text' },
      laeuft ? el('span', { class: 'hm-sp-marke' }, test ? tr('Gespeichert') : tr('Läuft gerade')) : null,
      p.probeVon ? el('span', { class: 'hm-sp-marke probe', style: laeuft ? 'margin-left:4px' : '' }, tr('Probe-Kopie')) : null,
      el('span', { class: 'hm-sp-name' }, p.name),
      el('span', { class: 'hm-sp-zeile' }, infoText(p.info)),
      !laeuft && p.gespielt ? el('span', { class: 'hm-sp-zeile' }, zuletzt(p.gespielt)) : null,
    );
    const bild = P.bildLesen(p.id);
    const kopfZeile = el('div', { class: 'hm-sp-platz-kopf' },
      bild ? el('img', { class: 'hm-sp-bild', src: bild, alt: '' }) : el('span', { class: 'hm-sp-bild leer', 'aria-hidden': 'true' }),
      kopfText);
    karte.append(kopfZeile);
    if (!laeuft) {
      const mehr = knopf(offenId === p.id ? tr('Weniger') : tr('Mehr'), () => { offenId = offenId === p.id ? null : p.id; frage = null; zeichne(); }, tr('hm-sp-mehr'));
      mehr.setAttribute('aria-expanded', String(offenId === p.id));
      karte.append(el('div', { class: 'hm-sp-reihe' }, knopf(tr('Spielen'), sicher(() => opts.wechseln(p.id)), 'hm-primaer'), mehr));
    }

    // Probe-Kopie läuft: übernehmen oder verwerfen
    if (laeuft && p.probeVon && !test) {
      const probe = el('div', { class: 'hm-sp-probe' },
        el('p', {}, original
          ? tr('Probe von "{name}". Gefällt dir, was du gebaut hast? Übernehmen ersetzt das Original, Verwerfen bringt dich zurück zum Original.', { name: original.name })
          : tr('Das Original dieser Probe gibt es nicht mehr. Übernehmen macht die Probe zu einem normalen Hafen.')));
      if (frage?.id === p.id && frage.art === 'verwerfen') {
        probe.append(frageBox(tr('Probe löschen und zu "{x}" zurückkehren?', { x: original?.name }), tr('Ja, verwerfen'), sicher(() => opts.probeVerwerfen())));
      } else {
        probe.append(el('div', { class: 'hm-sp-reihe' },
          knopf(tr('Übernehmen'), sicher(() => { const n = opts.probeUebernehmen(); zeichne(); say(tr('Übernommen. Du spielst jetzt "{n}".', { n })); }), 'hm-primaer'),
          original ? knopf(tr('Verwerfen'), () => { frage = { id: p.id, art: 'verwerfen' }; zeichne(); }, 'hm-gefahr') : null));
      }
      karte.append(probe);
    }

    // Aktionen
    if (laeuft) {
      const reihe = el('div', { class: 'hm-sp-reihe' },
        knopf(tr('Umbenennen'), () => { umbenennenId = p.id; zeichne(); }),
        knopf(tr('Als Datei sichern'), sicher(async () => {
          opts.speichern();
          const r = await exportGame(opts.getGame(), { hafenName: p.name });
          if (r !== 'abgebrochen') { zeichne(); say(tr('Gesichert. Die Datei kannst du auf jedem Gerät wieder laden.')); }
        }, tr('Sichern hat nicht geklappt.'))),
      );
      if (!test && !p.probeVon) {
        const probeK = knopf(tr('Probe-Kopie'), sicher(() => opts.probeKopie()));
        probeK.title = tr('Kopie anlegen und dort einen teuren Ausbau ausprobieren');
        probeK.disabled = voll;
        reihe.append(probeK);
      }
      if (test) reihe.firstElementChild.disabled = true;
      // Hafen als Code (P42, F41): Ort, Welt und Ausbau zum Weitergeben
      if (opts.hafencode) {
        const teilen = knopf(codeOffen ? tr('Code zuklappen') : tr('Als Code teilen'), () => { codeOffen = !codeOffen; zeichne(); });
        teilen.id = 'hm-code-teilen';
        teilen.setAttribute('aria-expanded', String(codeOffen));
        reihe.append(teilen);
      }
      karte.append(reihe);
      if (opts.hafencode && codeOffen) karte.append(codeBox());
      if (!test && !p.probeVon) {
        karte.append(el('p', { class: 'hm-sp-info', style: 'margin:6px 0 0' },
          tr('Probe-Kopie: Probiere einen teuren Ausbau in einer Kopie aus. Gefällt er nicht, gehst du zurück zum Original.')));
      }
    } else if (offenId === p.id) {
      if (frage?.id === p.id) {
        const texte = {
          loeschen: [tr('"{name}" löschen? Er kommt in den Papierkorb und lässt sich dort zurückholen.', { name: p.name }), tr('Ja, löschen'), sicher(() => { P.loeschen(p.id); offenId = null; frage = null; zeichne(); say(tr('"{name}" liegt im Papierkorb.', { name: p.name })); })],
          ueberschreiben: [tr('"{name}" durch eine Kopie des laufenden Hafens ersetzen? Der bisherige Stand kommt in den Papierkorb.', { name: p.name }), tr('Ja, ersetzen'),
            sicher(() => { opts.speichern(); P.ueberschreiben(p.id, JSON.parse(JSON.stringify(opts.getGame()))); offenId = null; frage = null; zeichne(); say(tr('Überschrieben.')); })],
        }[frage.art];
        karte.append(frageBox(...texte));
      } else {
        const kopie = knopf(tr('Kopieren'), sicher(() => { P.kopieren(p.id); zeichne(); say(tr('Kopie von "{name}" angelegt.', { name: p.name })); }));
        kopie.disabled = voll;
        const ueber = knopf(tr('Mit laufendem Hafen überschreiben'), () => { frage = { id: p.id, art: 'ueberschreiben' }; zeichne(); });
        ueber.disabled = test;
        karte.append(el('div', { class: 'hm-sp-reihe' },
          knopf(tr('Umbenennen'), () => { umbenennenId = p.id; zeichne(); }),
          kopie,
          knopf(tr('Als Datei sichern'), sicher(async () => {
            const r = P.platzLesen(p.id);
            if (!r) throw new SaveError('ungueltig', tr('Dieser Platz ist leer oder beschädigt.'));
            if (await exportGame(r.game, { hafenName: p.name }) !== 'abgebrochen') { zeichne(); say(`"${p.name}" als Datei gesichert.`); }
          })),
          ueber,
          knopf(tr('Löschen'), () => { frage = { id: p.id, art: 'loeschen' }; zeichne(); }, 'hm-gefahr'),
        ));
      }
    }
    return karte;
  }

  // Hafen als Code (P42, F41): Code des laufenden Hafens, Kopieren und Teilen
  let codeOffen = false;
  let codeMitDeko = false;
  function codeBox() {
    const box = el('div', { class: 'hm-sp-codebox', id: 'hm-codebox' });
    const dekoZahl = opts.hafencode.dekoZahl();
    if (!dekoZahl) codeMitDeko = false;
    let code;
    try { code = opts.hafencode.vomLaufenden({ mitDeko: codeMitDeko }); } catch {
      box.append(el('p', { class: 'hm-sp-msg fehler' }, tr('Für diesen Hafen lässt sich gerade kein Code bilden.')));
      return box;
    }
    const link = opts.hafencode.link(code);
    const zeile = el('output', { class: `hm-sp-code${code.length > 80 ? ' lang' : ''}`, id: 'hm-code-text', 'aria-label': tr('Hafen-Code') }, code);
    const status = el('p', { class: 'hm-sp-msg', id: 'hm-code-status', role: 'status', style: 'margin:8px 0 0' });
    const melde = (ok, gut) => {
      status.textContent = ok ? gut : tr('Kopieren ging nicht. Halte den Code gedrückt und kopiere ihn von Hand.');
      status.classList.toggle('fehler', !ok);
    };
    const kopieren = knopf(tr('Kopieren'), async () => melde(await textKopieren(code, zeile), tr('Code kopiert. Schick ihn weiter, zum Beispiel per Nachricht.')), 'hm-primaer');
    kopieren.id = 'hm-code-kopieren';
    const reihe = el('div', { class: 'hm-sp-reihe' }, kopieren);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      reihe.append(knopf(tr('Teilen'), async () => {
        try { await navigator.share({ title: tr('Hafenmeister'), text: tr('Mein Hafen als Code: {code}', { code }), url: link }); } catch { /* abgebrochen */ }
      }));
    }
    reihe.append(knopf(tr('Link kopieren'), async () => melde(await textKopieren(link, zeile), tr('Link kopiert. Wer ihn öffnet, landet direkt bei "Neues Spiel" mit deinem Hafen.'))));
    box.append(el('strong', {}, tr('Hafen-Code')), zeile, reihe, status,
      el('p', { class: 'hm-sp-info' }, tr('Darin stehen Küste, Stegbild, Startwert, Flagge und dein Ausbau, aber keine Boote, kein Geld und keine Gäste. '),
        tr('Wer den Code unter Neues Spiel eingibt, bekommt dieselbe Welt als neuen Hafen oder sieht deinen Ausbau im Kreativmodus an.')));
    if (dekoZahl) {
      const haken = el('input', { type: 'checkbox', checked: codeMitDeko, id: 'hm-code-deko' });
      haken.addEventListener('change', () => { codeMitDeko = haken.checked; zeichne(); });
      box.append(el('label', { class: 'hm-sp-haken' }, haken, tr('Mit Deko ({dekoZahl} {x}, der Code wird länger)', { dekoZahl, x: dekoZahl === 1 ? tr('Stück') : tr('Stücke') })));
    }
    return box;
  }

  // Ein Spielstand ließ sich nicht laden: als Datei sichern oder verwerfen
  function kaputtKarte(k) {
    const karte = el('div', { class: 'hm-sp-platz hm-sp-kaputt', 'data-art': 'kaputt' });
    const wann = datumText(k.zeit);
    karte.append(el('div', { class: 'hm-sp-platz-text' },
      el('strong', {}, k.name ? tr('"{name}" ließ sich nicht laden', { name: k.name }) : tr('Ein Hafen ließ sich nicht laden')),
      el('p', { class: 'hm-sp-info', style: 'margin:4px 0 8px' },
        tr('Der Spielstand war beschädigt{x}. Sichere ihn als Datei, bevor du ihn wegwirfst. Vielleicht lässt er sich später noch retten.', { x: wann ? ` (bemerkt ${wann})` : '' }))));
    if (frage?.art === 'kaputt') {
      karte.append(frageBox(tr('Beschädigten Spielstand endgültig wegwerfen?'), tr('Ja, wegwerfen'),
        () => { P.kaputtVerwerfen(); frage = null; zeichne(); say(tr('Weggeworfen.')); }));
    } else {
      karte.append(el('div', { class: 'hm-sp-reihe' },
        knopf(tr('Als Datei sichern'), sicher(async () => {
          const r = await kaputtSichern(k);
          if (r !== 'abgebrochen') say(tr('Gesichert. Die Datei enthält den beschädigten Stand, so wie er war.'));
        }, tr('Sichern hat nicht geklappt.')), 'hm-primaer'),
        knopf(tr('Wegwerfen'), () => { frage = { art: 'kaputt' }; zeichne(); })));
    }
    return karte;
  }

  function speicherInfo() {
    const n = P.belegt();
    if (n === null) return null;
    return el('p', { class: 'hm-sp-info' },
      tr('Deine Häfen belegen etwa {mb}. Browser erlauben meist etwa 5 MB, das reicht für alle {MAX_PLAETZE} Plätze.', { mb: mb(n), MAX_PLAETZE: P.MAX_PLAETZE }));
  }

  function frageBox(text, jaText, ja) {
    return el('div', { class: 'hm-sp-frage', role: 'alertdialog' },
      el('p', {}, text),
      el('div', { class: 'hm-sp-reihe' },
        knopf(jaText, ja, 'hm-gefahr'),
        knopf(tr('Abbrechen'), () => { frage = null; zeichne(); })));
  }

  // ------------------------------------------------------------- Neues Spiel
  let neuName = null;
  let neuStegbild = 0; // 0 = Zufall
  let neuGelaende = 0; // 0 = Zufall
  let neuEinstieg = null;
  let neuFlagge = null; // eigene Flagge (P44), Start: gewürfelt
  let neuRevier = 'ostsee'; // P57 Teil 5: Revier des neuen Hafens (Seekarte)
  let neuKreativ = false;   // P45: Spielart Kreativ (frei bauen, ohne Geld und Zeitdruck)
  let neuStartStufe = 1;    // P45: Startstufe im Kreativmodus
  let kuesteNeu = null; // zeichnet die Küsten des gewählten Reviers neu
  let neuWoche = false;     // P42 F42: Spielart Wochenhafen (fester Hafen der Kalenderwoche, 30 Tage)
  let neuRegeln = [];       // P42 F21: Sonderregeln einer Herausforderung (data/herausforderungen.js)
  let neuCode = null;       // P42 F41: gelesener Hafen-Code { code, hafen } oder null
  let codeEingabe = '';     // was im Feld "Hafen aus Code" steht
  let codeFeldOffen = false;
  let codeFehler = '';
  /** Code übernehmen: setzt Revier, Flagge und Startstufe aus dem Code. true, wenn er gültig war. */
  function codeUebernehmen(text) {
    const r = opts.hafencode?.lesen(text);
    if (!r?.ok) { codeFehler = r?.text ?? tr('Das ist kein Hafen-Code.'); return false; }
    neuCode = { code: codeAus(r.hafen), hafen: r.hafen };
    codeFehler = '';
    codeFeldOffen = false;
    neuRevier = r.hafen.revier;
    neuFlagge = { ...r.hafen.flagge, farben: [...r.hafen.flagge.farben] };
    neuStartStufe = r.hafen.stufe;
    neuRegeln = [...r.hafen.regeln];
    if (neuRegeln.length) neuKreativ = false;
    return true;
  }
  if (opts.startCode) { codeEingabe = String(opts.startCode).slice(0, CODE_MAX + 400); if (!codeUebernehmen(codeEingabe)) codeFeldOffen = true; }

  function zeichneNeu() {
    titel.textContent = tr('Neues Spiel');
    const v = P.verzeichnis();
    const voll = v.plaetze.length >= P.MAX_PLAETZE;
    if (neuName === null) neuName = opts.namensVorschlag();
    // Einführung vorbelegt, solange kein echter Hafen weiter gespielt ist. Kreativ-Häfen zählen nicht:
    // Wer zuerst Stufe 7 im Kreativmodus anschaut, hat das Einweisen und Kassieren noch nie gemacht.
    if (neuEinstieg === null) neuEinstieg = !v.plaetze.some((p) => !p.info?.kreativ && ((p.info?.tag ?? 1) >= 3 || (p.info?.stufe ?? 1) >= 2));

    const zurueck = el('button', { type: 'button', class: 'hm-sp-zurueck', onclick: () => { ansicht = 'liste'; say(''); zeichne(); } }, tr('< Zurück zu den Spielständen'));
    inhalt.append(zurueck, msg);
    if (voll) say(tr('Alle {MAX_PLAETZE} Plätze sind belegt. Lösche zuerst einen Hafen.', { MAX_PLAETZE: P.MAX_PLAETZE }), true);
    if (opts.hafencode && !neuWoche) inhalt.append(codeTeil());

    // Spielart (P45): normales Spiel oder Kreativmodus. Wechseln zeichnet das Fenster neu (Revier, Stufe, Einführung)
    const radioReihe = (label, id, optionen, wert, beiWahl) => {
      const reihe = el('div', { class: 'hm-sp-kueste', role: 'radiogroup', 'aria-labelledby': id });
      for (const o of optionen) {
        const b = knopf(o.name, () => beiWahl(o.wert));
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(wert === o.wert));
        b.dataset.wert = String(o.wert);
        reihe.append(b);
      }
      return [el('h3', { id }, label), reihe];
    };
    const arten = [{ name: tr('Hafenmeister'), wert: false }, { name: tr('Kreativ'), wert: true }];
    if (opts.wochenhafen && !neuCode) arten.push({ name: tr('Wochenhafen'), wert: 'woche' });
    if (neuCode) neuWoche = false;
    inhalt.append(...radioReihe(tr('Spielart'), 'hm-neu-spielart', arten, neuWoche ? 'woche' : neuKreativ,
      (w) => { const k = w === true, wo = w === 'woche'; if (k !== neuKreativ || wo !== neuWoche) { neuKreativ = k; neuWoche = wo; const oben = [box.scrollTop, inhalt.scrollTop]; zeichne(); [box.scrollTop, inhalt.scrollTop] = oben; } }),
    el('p', { class: 'hm-sp-info', id: 'hm-neu-spielart-info', style: 'margin-top:6px' }, neuWoche
      ? tr('Der Hafen dieser Kalenderwoche: für alle gleich, 30 Spieltage, dann kommt deine Ergebniskarte als Bild.')
      : neuKreativ
        ? tr('Frei bauen und gestalten: Alles ist kostenlos, Ausbaustufen gehen jederzeit, Bänke, Bäume und mehr setzt du selbst. Erfolge zählen hier nicht.')
        : tr('Vom alten Steg zum Seehafen: Gäste einweisen, Liegegeld kassieren, sparen und ausbauen.')));
    if (neuWoche) inhalt.append(wocheTeil());
    if (neuKreativ && !neuCode) {
      const stufen = START_STUFEN.map((n) => ({ name: `${n} ${stufenName(n, neuRevier)}`, wert: n }));   // bis Stufe 7 (P70)
      const [kopf, reihe] = radioReihe(tr('Startstufe'), 'hm-neu-startstufe', stufen, neuStartStufe, (n) => {
        neuStartStufe = n;
        for (const k of reihe.children) k.setAttribute('aria-checked', String(k.dataset.wert === String(n)));
      });
      reihe.id = 'hm-neu-stufen';
      inhalt.append(kopf, reihe, el('p', { class: 'hm-sp-info', style: 'margin-top:6px' }, tr('Alles bis zu dieser Stufe steht schon. Weiter ausbauen kannst du jederzeit im Baumenü.')));
    }
    if (!neuKreativ && !neuWoche) inhalt.append(regelTeil());

    // Revier (P57 Teil 5): Seekarte mit Ostsee und Nordsee. Die Nordsee wird frei, sobald ein Hafen an der
    // Ostsee die Stufe reviere.abStufe hat; ihr Startgeld kommt aus dem Ruf (save/reviere.js).
    const rvRoh = opts.reviere?.();
    // Im Kreativmodus sind beide Reviere frei (nichts muss erspielt werden)
    const rv = rvRoh && neuKreativ ? { ...rvRoh, frei: { ostsee: true, nordsee: true } } : rvRoh;
    // Mit Code steht das Revier fest; die Nordsee braucht im normalen Spiel trotzdem die Freischaltung
    const codeGesperrt = !!neuCode && neuCode.hafen.revier === 'nordsee' && !neuKreativ && rv && !rv.frei.nordsee;
    if (codeGesperrt) say(tr('Dieser Hafen liegt an der Nordsee. Die wird im normalen Spiel frei, sobald einer deiner Häfen an der Ostsee Stufe {abStufe} erreicht. Als Kreativ-Ansicht kannst du ihn sofort öffnen.', { abStufe: rv.abStufe }), true);
    if (rv && !neuCode && !neuWoche) {
      if (!rv.frei[neuRevier]) neuRevier = 'ostsee';
      const hinweis = el('p', { class: 'hm-sp-info', id: 'hm-neu-revier-info', style: 'margin-top:6px' });
      const zeigeHinweis = (gesperrt = null) => {
        if (gesperrt === 'nordsee') {
          hinweis.textContent = tr('Die Nordsee wird frei, sobald einer deiner Häfen an der Ostsee Stufe {abStufe} erreicht (bisher Stufe {x}).', { abStufe: rv.abStufe, x: rv.besteStufe || 1 });
        } else if (neuRevier === 'nordsee') {
          hinweis.textContent = neuKreativ ? tr('Ebbe und Flut, Watt und Kutter.') : tr('Ebbe und Flut, Watt und Kutter. Dein Ruf von der Ostsee bringt {geld} Startgeld mit.', { geld: geld(rv.startgeld) });
        } else {
          hinweis.textContent = tr('Ruhiges Wasser ohne Tide, Strand und Schären. Der Hafen beginnt mit einem alten Steg.');
        }
      };
      const karte = seekarte({ wahl: neuRevier, frei: rv.frei, beiWahl: (id) => {
        if (!rv.frei[id]) { zeigeHinweis(id); return; }
        neuRevier = id;
        karte.markieren(id);
        zeigeHinweis();
        kuesteNeu?.();
        // Stufennamen hängen am Revier (Kreativ: Startstufe)
        for (const k of document.querySelectorAll('#hm-neu-stufen .hm-sp-k')) k.textContent = `${k.dataset.wert} ${stufenName(Number(k.dataset.wert), neuRevier)}`;
      } });
      zeigeHinweis();
      inhalt.append(el('h3', { id: 'hm-neu-revier' }, tr('Revier')), karte.element, hinweis);
    }

    // Name
    const input = el('input', { type: 'text', id: 'hm-neu-name', value: neuName, maxlength: String(P.NAME_MAX), autocomplete: 'off' });
    input.addEventListener('input', () => { neuName = input.value; });
    const wuerfel = knopf(tr('Anderer Name'), () => { neuName = opts.namensVorschlag(); input.value = neuName; });
    inhalt.append(el('h3', {}, el('label', { for: 'hm-neu-name' }, tr('Name des Hafens'))),
      el('div', { class: 'hm-sp-namezeile' }, input, wuerfel));

    // Flagge (P44): weht später am Hafenmast und am Schild an der Einfahrt
    if (!neuFlagge) neuFlagge = flaggeAusSeed(Math.floor(Math.random() * 2 ** 32));
    const baukasten = flaggenBaukasten({ flagge: neuFlagge, beiAenderung: (f) => { neuFlagge = f; } });
    inhalt.append(el('h3', {}, tr('Flagge')), baukasten.element);

    // Stegbild
    const anzahl = Math.min(opts.stegbildAnzahl() || STEGBILDER.varianten.length, STEGBILDER.varianten.length);
    if (anzahl > 0 && !neuCode && !neuWoche) {
      inhalt.append(el('h3', { id: 'hm-neu-steg' }, tr('Stegbild')),
        el('p', { class: 'hm-sp-info' }, tr('So liegen die Stege, wenn der Hafen fertig ausgebaut ist. Am Anfang baust du nur einen kleinen Teil davon.')));
      const raster = el('div', { class: 'hm-sp-stegbilder', role: 'radiogroup', 'aria-labelledby': 'hm-neu-steg' });
      const kachel = (nr) => {
        const b = el('button', { type: 'button', class: `hm-sp-steg${nr === 0 ? ' zufall' : ''}`, role: 'radio', 'aria-checked': String(neuStegbild === nr), 'data-stegbild': String(nr) });
        if (nr === 0) b.append(el('span', {}, tr('Zufall')));
        else {
          const c = el('canvas', { width: 96, height: 72 });
          b.append(c, el('span', {}, String(nr)));
          b.setAttribute('aria-label', tr('Stegbild {nr}', { nr }));
          try { zeichneStegbild(c, nr); } catch { /* ohne Bild */ }
        }
        b.addEventListener('click', () => {
          neuStegbild = nr;
          for (const k of raster.children) k.setAttribute('aria-checked', String(k === b));
        });
        return b;
      };
      raster.append(kachel(0));
      for (let i = 1; i <= anzahl; i++) raster.append(kachel(i));
      inhalt.append(raster);
    }

    // Küste (Geländeform), je Revier eigene Auswahl; wechselt das Revier, wird die Reihe neu gezeichnet
    const kuesteBox = el('div', { id: 'hm-neu-kuesten' });
    const zeichneKueste = () => {
      const formen = formenFuer(neuRevier);
      if (neuGelaende && !formen.some((f) => f.nr === neuGelaende)) neuGelaende = 0;
      kuesteBox.replaceChildren();
      if (formen.length <= 1) return;
      kuesteBox.append(el('h3', { id: 'hm-neu-kueste' }, tr('Küste')));
      const idee = el('p', { class: 'hm-sp-info', style: 'margin-top:6px' });
      const zeigeIdee = () => {
        const f = formen.find((x) => x.nr === neuGelaende);
        idee.textContent = f ? f.idee : tr('Eine der Küstenformen wird ausgewürfelt.');
      };
      const reihe = el('div', { class: 'hm-sp-kueste', role: 'radiogroup', 'aria-labelledby': 'hm-neu-kueste' });
      for (const f of [{ nr: 0, name: tr('Zufall') }, ...formen]) {
        const b = knopf(f.name, () => {
          neuGelaende = f.nr;
          for (const k of reihe.children) k.setAttribute('aria-checked', String(k === b));
          zeigeIdee();
        });
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', String(neuGelaende === f.nr));
        b.dataset.gelaende = String(f.nr);
        reihe.append(b);
      }
      zeigeIdee();
      kuesteBox.append(reihe, idee);
    };
    if (!neuCode && !neuWoche) {
      zeichneKueste();
      kuesteNeu = zeichneKueste;
      inhalt.append(kuesteBox);
    } else kuesteNeu = null;

    // Einführung (nicht im Kreativmodus: dort gibt es nichts zu verdienen)
    if (!neuKreativ) {
      const haken = el('input', { type: 'checkbox', checked: neuEinstieg });
      haken.addEventListener('change', () => { neuEinstieg = haken.checked; });
      inhalt.append(el('label', { class: 'hm-sp-haken' }, haken, tr('Einführung zeigen')));
    }

    const aktiv = v.plaetze.find((p) => p.id === v.aktiv);
    if (aktiv && !opts.testmodus()) {
      inhalt.append(el('p', { class: 'hm-sp-info', style: 'margin-top:8px' },
        tr('"{name}" bleibt gespeichert. Du findest ihn hier unter Weitere Häfen.', { name: aktiv.name })));
    }
    const los = knopf(tr('Hafen gründen'), sicher(() => {
      const anz = Math.max(1, anzahl);
      const nr = neuStegbild || (anzahl ? 1 + Math.floor(Math.random() * anz) : 0);
      const auswahl = formenFuer(neuRevier);
      const form = neuGelaende || auswahl[Math.floor(Math.random() * auswahl.length)]?.nr || 1;
      opts.neuesSpiel({ name: P.nameSauber(neuName), stegbild: nr, gelaende: form, einstieg: neuKreativ ? false : neuEinstieg, flagge: neuFlagge, revier: neuRevier,
        ...(neuKreativ ? { kreativ: true, startStufe: neuStartStufe } : {}), ...(neuCode ? { code: neuCode.code } : {}), regeln: neuKreativ ? [] : neuRegeln,
        ...(neuWoche ? { woche: opts.wochenhafen.jetzt(), kreativ: false } : {}) });
    }, tr('Das neue Spiel konnte nicht angelegt werden.')), 'hm-primaer breit');
    los.id = 'hm-neu-los';
    los.disabled = voll || codeGesperrt;
    inhalt.append(los);
  }

  // Wochenhafen (P42, F42): was diese Woche gespielt wird
  function wocheTeil() {
    const w = opts.wochenhafen.jetzt();
    const kueste = formenFuer('ostsee').find((f) => f.nr === w.form)?.name ?? tr('Küste {form}', { form: w.form });
    return el('div', { class: 'hm-sp-codebox', id: 'hm-neu-woche' },
      el('strong', {}, tr('Wochenhafen KW {woche} · {jahr}', { woche: w.woche, jahr: w.jahr })),
      el('p', { class: 'hm-sp-info', id: 'hm-neu-woche-info' }, tr('Ostsee · {kueste} · Stegbild {stegbild} · {x}', { kueste, stegbild: w.stegbild, x: w.regeln.length ? tr('Regel der Woche: {regelnText}', { regelnText: regelnText(w.regeln, true) }) : 'ohne Sonderregel' })),
      el('p', { class: 'hm-sp-info' }, tr('{x}Nach 30 Spieltagen hältst du deine Ergebniskarte in der Hand. Nächste Woche gibt es einen neuen Hafen.', { x: w.regeln.length ? `${w.regeln.map((id) => REGEL_BY_ID.get(id).text).join(' ')} ` : '' })));
  }

  // Herausforderung (P42, F21): Sonderregeln zum Ankreuzen; mit Code stehen sie fest
  function regelTeil() {
    const teil = el('div', { id: 'hm-neu-hf' });
    const fest = !!neuCode;
    const info = el('p', { class: 'hm-sp-info', id: 'hm-neu-hf-info', style: 'margin-top:6px' });
    const zeigeInfo = () => {
      info.textContent = fest
        ? (neuRegeln.length ? tr('Die Regeln kommen aus dem Code: {regelnText}.', { regelnText: regelnText(neuRegeln, true) }) : tr('Der Code hat keine Sonderregeln.'))
        : neuRegeln.length
          ? tr('{join} Gilt für diesen Hafen bis zum Schluss, Erfolge werden als Herausforderung markiert.', { join: neuRegeln.map((id) => REGEL_BY_ID.get(id).text).join(' ') })
          : tr('Wähle Sonderregeln für ein schwereres Spiel, oder spiel ohne.');
    };
    const reihe = el('div', { class: 'hm-sp-kueste', role: 'group', 'aria-labelledby': 'hm-neu-hf-titel' });
    for (const r of REGELN) {
      const b = knopf(r.name, () => {
        neuRegeln = neuRegeln.includes(r.id) ? neuRegeln.filter((x) => x !== r.id) : regelnSauber([...neuRegeln, r.id]);
        b.setAttribute('aria-checked', String(neuRegeln.includes(r.id)));
        zeigeInfo();
      });
      b.setAttribute('role', 'checkbox');
      b.setAttribute('aria-checked', String(neuRegeln.includes(r.id)));
      b.dataset.regel = r.id;
      b.title = r.text;
      if (fest) b.disabled = true;
      reihe.append(b);
    }
    zeigeInfo();
    teil.append(el('h3', { id: 'hm-neu-hf-titel' }, tr('Herausforderung')), reihe, info);
    return teil;
  }

  // Hafen aus Code (P42, F41): Feld zum Eingeben oder der übernommene Code mit Beschreibung
  function codeTeil() {
    const teil = el('div', { id: 'hm-neu-code' });
    const neuZeichnen = () => { const oben = [box.scrollTop, inhalt.scrollTop]; zeichne(); [box.scrollTop, inhalt.scrollTop] = oben; };
    if (neuCode) {
      const h = neuCode.hafen;
      const besch = codeBeschreibung(h, { kuesteName: (nr) => formenFuer(h.revier).find((f) => f.nr === nr)?.name ?? null, stufenName });
      const erklaerung = neuKreativ
        ? tr('Ansicht im Kreativmodus: Der Hafen steht so ausgebaut wie im Code (Stufe {stufe}){x}. Alles kostenlos, du kannst weiterbauen.', { stufe: h.stufe, x: h.deko.length ? tr(', mit seiner Deko') : '' })
        : tr('Dieselbe Küste, dasselbe Stegbild und dieselben Boote wie im Code. Du fängst wie immer mit dem alten Steg an.{x}', { x: h.stufe > 1 || h.ausbau ? tr(' Den Ausbau aus dem Code (Stufe {stufe}) siehst du mit Spielart Kreativ.', { stufe: h.stufe }) : '' });
      teil.append(el('div', { class: 'hm-sp-codebox' },
        el('strong', {}, tr('Hafen aus Code')),
        el('output', { class: `hm-sp-code${neuCode.code.length > 80 ? ' lang' : ''}`, id: 'hm-neu-code-text' }, neuCode.code),
        el('p', { class: 'hm-sp-info', id: 'hm-neu-code-info' }, besch),
        el('p', { class: 'hm-sp-info' }, erklaerung),
        el('div', { class: 'hm-sp-reihe' }, knopf(tr('Ohne Code gründen'), () => { neuCode = null; codeEingabe = ''; neuZeichnen(); }))));
      return teil;
    }
    if (!codeFeldOffen) {
      const auf = knopf(tr('Hafen aus Code'), () => { codeFeldOffen = true; neuZeichnen(); setTimeout(() => document.getElementById('hm-neu-code-ein')?.focus(), 0); }, 'breit');
      auf.id = tr('hm-neu-code-auf');
      teil.append(auf);
      return teil;
    }
    const input = el('input', { type: 'text', id: 'hm-neu-code-ein', class: 'hm-sp-code-ein', value: codeEingabe, maxlength: String(CODE_MAX + 400),
      autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'HM-...', 'aria-label': tr('Hafen-Code') });
    const pruefen = () => { codeEingabe = input.value; codeUebernehmen(codeEingabe); neuZeichnen(); };
    input.addEventListener('input', () => { codeEingabe = input.value; });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') pruefen(); });
    const ok = knopf(tr('Öffnen'), pruefen, 'hm-primaer');
    ok.id = 'hm-neu-code-ok';
    teil.append(el('h3', {}, el('label', { for: tr('hm-neu-code-ein') }, tr('Hafen aus Code'))),
      el('div', { class: 'hm-sp-namezeile' }, input, ok),
      codeFehler ? el('p', { class: 'hm-sp-msg fehler', id: 'hm-neu-code-fehler', role: 'alert', style: 'margin-top:6px' }, codeFehler)
        : el('p', { class: 'hm-sp-info', style: 'margin-top:6px' }, tr('Einen Code bekommst du von jemandem, der seinen Hafen teilt (Spielstände, Als Code teilen). Er beginnt mit HM.')),
      el('div', { class: 'hm-sp-reihe' }, knopf(tr('Abbrechen'), () => { codeFeldOffen = false; codeFehler = ''; neuZeichnen(); })));
    return teil;
  }

  // ------------------------------------------------------------- Schließen
  const onKey = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    if (ansicht === 'neu' && opts.start !== 'neu') { ansicht = 'liste'; zeichne(); } else close();
  };
  function close() {
    unsubInstall();
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
  }
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) close(); });
  // Tasten und Tipps im Fenster nicht ans Spiel weitergeben (L, Leertaste, P ...)
  for (const t of ['keydown', 'keyup']) box.addEventListener(t, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  document.addEventListener('keydown', onKey, true);
  zeichne();
  zuKnopf.focus();
  return close;
}

// ---------------------------------------------------------------------------
// Start mit "Weiter" (nur wenn es mehrere Häfen gibt)

/** Kleine Karte beim Start: Weiter mit dem letzten Hafen, anderen wählen oder neu anfangen. */
export function openStart({ eintrag, info, bild, anzahl, weiter, andere, neu }) {
  ensureStyle();
  document.querySelector('.hm-save-backdrop')?.remove();
  const backdrop = el('div', { class: 'hm-save-backdrop hm-sp-start' });
  const zu = (fn) => () => { backdrop.remove(); document.removeEventListener('keydown', onKey, true); fn(); };
  const onKey = (e) => { if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); zu(weiter)(); } };
  const los = knopf(tr('Weiter'), zu(weiter), 'hm-primaer breit');
  los.id = 'hm-start-weiter';
  const box = el('div', { class: 'hm-sp hm-px', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hm-start-titel' },
    el('div', { class: 'hm-sp-kopf' }, el('h2', { id: 'hm-start-titel' }, tr('Willkommen zurück'))),
    el('div', { class: 'hm-sp-inhalt' },
      el('div', { class: 'hm-sp-platz aktiv' },
        el('div', { class: 'hm-sp-platz-kopf' },
          bild ? el('img', { class: 'hm-sp-bild', src: bild, alt: '' }) : el('span', { class: 'hm-sp-bild leer', 'aria-hidden': 'true' }),
          el('div', { class: 'hm-sp-platz-text' },
            el('span', { class: 'hm-sp-name' }, eintrag?.name ?? tr('Mein Hafen')),
            el('span', { class: 'hm-sp-zeile' }, infoText(info))))),
      los,
      el('div', { class: 'hm-sp-reihe' },
        knopf(tr('Anderer Hafen ({x})', { x: anzahl - 1 }), zu(andere)),
        knopf(tr('Neues Spiel'), zu(neu)))));
  backdrop.append(box);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) zu(weiter)(); });
  document.addEventListener('keydown', onKey, true);
  document.body.append(backdrop);
  los.focus();
}

// ---------------------------------------------------------------------------
// Hinweise unten

/**
 * Zeigt auf iPhone/iPad im Safari-Tab einen Hinweis, wenn länger nicht als Datei
 * gesichert wurde. Safari löscht Daten nach 7 Tagen ohne Besuch.
 * Gibt true zurück, wenn der Hinweis angezeigt wird.
 */
export function showExportReminderIfDue({ getGame, nachTagen = 5 }) {
  if (!exportReminderDue({ nachTagen })) return false;
  ensureStyle();
  const bar = el('div', { class: 'hm-banner', role: 'status' });
  const text = el('span', {}, tr('Safari löscht Spielstände nach 7 Tagen ohne Besuch. Jetzt als Datei sichern?'));
  const ok = el('button', { type: 'button' }, tr('Sichern'));
  const zu = el('button', { type: 'button', class: 'zu', 'aria-label': tr('Hinweis schließen') }, tr('Später'));
  ok.addEventListener('click', async () => {
    try {
      if (await exportGame(getGame()) !== 'abgebrochen') bar.remove();
    } catch { /* Fenster bleibt offen */ }
  });
  zu.addEventListener('click', () => bar.remove());
  bar.append(text, ok, zu);
  document.body.appendChild(bar);
  return true;
}

/**
 * Hinweis "Neue Version verfügbar". apply() speichert und lädt neu.
 * Wer klickt "Später", bekommt die neue Version beim nächsten Start.
 */
export function showUpdateBanner(apply) {
  if (document.querySelector('.hm-banner[data-art="update"]')) return;
  ensureStyle();
  const bar = el('div', { class: 'hm-banner', role: 'status' });
  bar.dataset.art = 'update';
  const ok = el('button', { type: 'button' }, tr('Neu laden'));
  const zu = el('button', { type: 'button', class: 'zu' }, tr('Später'));
  ok.addEventListener('click', () => { bar.remove(); apply(); });
  zu.addEventListener('click', () => bar.remove());
  bar.append(el('span', {}, tr('Eine neue Version des Spiels ist da.')), ok, zu);
  document.body.appendChild(bar);
}

/**
 * Kleines Fenster für eine wichtige Meldung (beschädigter Stand, kein Speicher). Es liegt über allem,
 * auch über der Einführung, damit nichts verdeckt wird; pause()/weiter() halten das Spiel so lange an.
 * knoepfe: [{ text, fn, primaer }]; fn darf async sein. Liefert fn false, bleibt das Fenster offen;
 * liefert fn einen Text, bleibt es ebenfalls offen und zeigt den Text als Bestätigung.
 */
function openHinweis({ art, titel, text, knoepfe, pause, weiter }) {
  if (document.querySelector(`.hm-save-backdrop[data-art="${art}"]`)) return;
  ensureStyle();
  pause?.();
  const backdrop = el('div', { class: 'hm-save-backdrop hm-sp-start', 'data-art': art });
  const zu = () => { backdrop.remove(); document.removeEventListener('keydown', onKey, true); weiter?.(); };
  const onKey = (e) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); zu(); } };
  const reihe = el('div', { class: 'hm-sp-reihe' });
  const msg = el('p', { class: 'hm-sp-msg', role: 'status' });
  for (const k of knoepfe) {
    reihe.append(knopf(k.text, async () => {
      let r;
      try { r = await k.fn?.(); } catch { r = false; msg.textContent = tr('Das hat nicht geklappt. Versuche es noch einmal.'); msg.classList.add('fehler'); }
      if (typeof r === 'string') { msg.textContent = r; msg.classList.remove('fehler'); return; }
      if (r !== false) zu();
    }, k.primaer ? 'hm-primaer' : ''));
  }
  const box = el('div', { class: 'hm-sp hm-px', role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': `hm-hinweis-${art}` },
    el('div', { class: 'hm-sp-kopf' }, el('h2', { id: `hm-hinweis-${art}` }, titel)),
    el('div', { class: 'hm-sp-inhalt' }, el('p', {}, text), msg, reihe));
  backdrop.append(box);
  document.addEventListener('keydown', onKey, true);
  // Liegt schon ein anderes Fenster (Spielstände) offen, kommt dieses darüber
  document.body.append(backdrop);
  reihe.querySelector('button')?.focus();
}

/**
 * Meldung nach dem Start, wenn der gespeicherte Hafen beschädigt war.
 * art 'verloren': es läuft ein neues Spiel; 'sicherung': der vorige Stand wurde geladen;
 * 'zu-neu': der Stand stammt aus einer neueren Version des Spiels.
 * Der beschädigte Text liegt in plaetze.kaputtLesen() und lässt sich als Datei sichern.
 */
export function showKaputtMeldung({ art, name, savedAt, kaputt, pause, weiter }) {
  const wann = datumText(savedAt);
  const hafen = name ? tr('Dein Hafen "{name}"', { name }) : tr('Dein gespeicherter Hafen');
  const folge = savedAt ? tr('Geladen ist der Stand davor{x}.', { x: wann ? ` (${wann})` : '' }) : tr('Es läuft ein neues Spiel.');
  const text = art === 'zu-neu'
    ? tr('{hafen} stammt aus einer neueren Version des Spiels. {folge} Lade die Seite neu, dann ist er wieder da. Zur Sicherheit kannst du ihn als Datei sichern.', { hafen, folge })
    : art === 'verloren'
      ? tr('{hafen} ist beschädigt und ließ sich nicht laden. Es läuft ein neues Spiel. Sichere den alten Stand als Datei, dann geht er nicht verloren.', { hafen })
      : tr('Der letzte Spielstand war beschädigt. {folge} Den beschädigten kannst du als Datei sichern.', { folge });
  openHinweis({
    art: 'kaputt',
    titel: art === 'zu-neu' ? tr('Neuere Version') : tr('Spielstand beschädigt'),
    text,
    pause,
    weiter,
    knoepfe: [
      { text: tr('Als Datei sichern'), primaer: true, fn: async () => {
        const k = kaputt?.();
        if (!k) return true;
        if ((await kaputtSichern(k)) === 'abgebrochen') return false;
        return tr('Gesichert. Die Datei enthält den beschädigten Stand, so wie er war. Im Fenster "Spielstände" kannst du ihn danach wegwerfen.');
      } },
      // "Schließen": der Stand bleibt im Fenster "Spielstände", bis er gesichert oder weggeworfen ist
      { text: tr('Schließen'), fn: () => true },
    ],
  });
}

/** Meldung, wenn der Browser nichts speichern lässt (privates Fenster, gesperrt, voll). */
export function showOhneSpeicherMeldung({ getGame, pause, weiter }) {
  openHinweis({
    art: 'ohne-speicher',
    titel: tr('Kein Speichern möglich'),
    text: OHNE_SPEICHER_TEXT,
    pause,
    weiter,
    knoepfe: [
      { text: tr('Als Datei sichern'), primaer: true, fn: async () => ((await exportGame(getGame())) === 'abgebrochen' ? false
        : tr('Gesichert. Gespeichert wird trotzdem weiter nichts: Sichere vor dem Schließen noch einmal als Datei.')) },
      { text: tr('Verstanden'), fn: () => true },
    ],
  });
}
