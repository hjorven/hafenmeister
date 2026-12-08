// Wochenhafen (Roadmap P42, F42) im Browser. Regeln und Daten: data/wochenhafen.js, Beschreibung docs/wochenhafen.md.
//
// - Chip links (#hm-woche): "KW 48 · Tag 12/30", nach dem letzten Tag "KW 48 · Ergebnis". Antippen zeigt die Karte.
// - Nach dem Abend des letzten Spieltags wird das Ergebnis festgeschrieben (einmal), das Spiel hält an und die
//   Ergebniskarte erscheint: ein Bild mit dem Hafen (wie im Fotomodus aufgenommen), Name, Flagge, Woche, Regel
//   und Kennzahlen. "Bild sichern" teilt es (Handy) oder lädt es herunter (PC). Danach geht der Hafen frei weiter,
//   das Ergebnis bleibt, wie es war.
// Schnittstelle: game.wochenhafen = { an(), karte(), kartenBild() }. Ereignis: 'wochenhafen:ende' { ergebnis }.

import { regelnBereit } from './regeln-bereit.js';
import { WOCHE_TAGE, wochenhafenVon, wocheAbschliessen, kennzahlen, wochenTag, wochenName } from '../data/wochenhafen.js';
import { flaggeZeichnen, flaggeSauber, FLAGGE_B, FLAGGE_H } from '../data/hafenflagge.js';
import { regelnVon, regelnText } from '../data/herausforderungen.js';
import { wort } from '../core/geraet.js';
import { tr } from '../i18n.js';

const KARTE_B = 1080;
const KARTE_H = 1350;
const FARBE = { tinte: '#24364a', papier: '#fffaf0', mulde: '#e9dfca', meer: '#23897d', gold: '#f2c14e', grau: '#5a6a7c' };

const euro = (n) => `${Math.round(n).toLocaleString('de-DE')} €`;
const ganz = (n) => Math.round(n).toLocaleString('de-DE');

/**
 * Zeichnet die Ergebniskarte auf ctx (KARTE_B x KARTE_H). foto: Canvas oder Bild des Hafens oder null.
 * Alle Texte sind Spielerdaten (Name) oder feste Texte; Canvas-fillText zeigt sie nur als Text.
 */
export function zeichneKarte(ctx, { name, flagge, woche, regeln, werte, fertig, foto }) {
  const schrift = (px, dick = 600) => `${dick} ${px}px "Pixelify Sans", system-ui, sans-serif`;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = FARBE.papier;
  ctx.fillRect(0, 0, KARTE_B, KARTE_H);
  // Foto oben (Ausschnitt 1080 x 640 aus der Mitte)
  const fh = 640;
  ctx.fillStyle = '#5eb0bd';
  ctx.fillRect(0, 0, KARTE_B, fh);
  if (foto && foto.width && foto.height) {
    const z = Math.max(KARTE_B / foto.width, fh / foto.height);
    const w = foto.width * z, h = foto.height * z;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, KARTE_B, fh);
    ctx.clip();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(foto, (KARTE_B - w) / 2, (fh - h) / 2, w, h);
    ctx.restore();
    ctx.imageSmoothingEnabled = false;
  }
  // Rahmen in Pixel-Art
  ctx.fillStyle = FARBE.tinte;
  ctx.fillRect(0, fh, KARTE_B, 8);
  for (const [x, y, w, h] of [[0, 0, KARTE_B, 8], [0, KARTE_H - 8, KARTE_B, 8], [0, 0, 8, KARTE_H], [KARTE_B - 8, 0, 8, KARTE_H]]) ctx.fillRect(x, y, w, h);
  // Band "Wochenhafen KW 48" über dem Foto
  ctx.fillStyle = FARBE.tinte;
  ctx.fillRect(40, 40, 520, 76);
  ctx.fillStyle = FARBE.gold;
  ctx.font = schrift(40);
  ctx.textBaseline = 'middle';
  ctx.fillText(tr('Wochenhafen {wochenName}', { wochenName: wochenName(woche) }), 60, 80, 480);
  // Flagge und Name
  const m = 7;
  const fy = fh + 48;
  ctx.fillStyle = FARBE.tinte;
  ctx.fillRect(56, fy - 6, FLAGGE_B * m + 12, FLAGGE_H * m + 12);
  flaggeZeichnen(ctx, flaggeSauber(flagge), { x: 62, y: fy, massstab: m });
  ctx.fillStyle = FARBE.tinte;
  ctx.textBaseline = 'alphabetic';
  ctx.font = schrift(64);
  ctx.fillText(name || tr('Mein Hafen'), 260, fy + 58, KARTE_B - 300);
  ctx.font = schrift(32, 500);
  ctx.fillStyle = FARBE.grau;
  const regel = regeln.length ? tr('Regel der Woche: {regelnText}', { regelnText: regelnText(regeln, true) }) : tr('Ohne Sonderregel');
  ctx.fillText(fertig ? tr('{WOCHE_TAGE} Tage gespielt · {regel}', { WOCHE_TAGE, regel }) : tr('Zwischenstand Tag {tag} von {WOCHE_TAGE} · {regel}', { tag: werte.tag, WOCHE_TAGE, regel }), 260, fy + 106, KARTE_B - 300);
  // Kennzahlen: zwei Spalten, drei Zeilen
  const felder = [
    [tr('Einnahmen'), euro(werte.einnahmen)], [tr('Gäste'), ganz(werte.gaeste)],
    [tr('Ruf'), tr('{toLocaleString2} Anker', { toLocaleString2: werte.ruf.toLocaleString('de-DE', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) })], [tr('Ausbaustufe'), String(werte.stufe)],
    [tr('Bester Tag'), euro(werte.besterTag)], [tr('Weitergeschickt'), ganz(werte.abgewiesen)],
  ];
  const y0 = fy + 160, gap = 24, bw = (KARTE_B - 112 - gap) / 2, bh = 120;
  felder.forEach(([titel, wert], i) => {
    const x = 56 + (i % 2) * (bw + gap);
    const y = y0 + Math.floor(i / 2) * (bh + gap);
    ctx.fillStyle = i === 0 ? FARBE.meer : FARBE.mulde;
    ctx.fillRect(x, y, bw, bh);
    ctx.fillStyle = i === 0 ? FARBE.papier : FARBE.grau;
    ctx.font = schrift(28, 500);
    ctx.fillText(titel, x + 22, y + 42, bw - 44);
    ctx.fillStyle = i === 0 ? '#ffffff' : FARBE.tinte;
    ctx.font = schrift(52);
    ctx.fillText(wert, x + 22, y + 98, bw - 44);
  });
  ctx.fillStyle = FARBE.grau;
  ctx.font = schrift(26, 500);
  ctx.fillText(tr('Hafenmeister · gleicher Hafen für alle in dieser Woche'), 56, KARTE_H - 40, KARTE_B - 112);
}

export async function init(game) {
  const api = await regelnBereit(game);
  const st = () => api.state;
  const ruf = () => { try { return game.sim.reputation(); } catch { return 0; } };

  // ------------------------------------------------------------ Chip links
  let chip = null;
  function zeigeChip() {
    const w = wochenhafenVon(st());
    if (!w || st()?.modules?.kreativ?.an) { chip?.remove(); chip = null; return; }
    if (!chip) {
      chip = document.createElement('button');
      chip.type = 'button';
      chip.id = 'hm-woche';
      chip.className = 'hm-px hm-chip hm-woche-chip';
      chip.addEventListener('click', () => karte());
    }
    const text = w.ergebnis ? tr('KW {woche} · Ergebnis', { woche: w.woche }) : tr('KW {woche} · Tag {wochenTag}/{WOCHE_TAGE}', { woche: w.woche, wochenTag: wochenTag(st()), WOCHE_TAGE });
    chip.innerHTML = '<i class="hm-sym" aria-hidden="true" style="--sym: var(--px-abschluss)"></i><span></span>';
    chip.querySelector('span').textContent = text;
    chip.title = w.ergebnis ? tr('Wochenhafen beendet: Ergebniskarte ansehen') : tr('Wochenhafen: {WOCHE_TAGE} Spieltage, dann kommt die Ergebniskarte. {wort} für den Zwischenstand.', { WOCHE_TAGE, wort: wort(tr('Antippen'), tr('Anklicken')) });
    const seite = document.getElementById('hm-seite');
    if (seite && chip.parentNode !== seite) seite.append(chip);
    else if (!seite && !chip.parentNode) document.body.append(chip);
  }

  // ------------------------------------------------------------ Karte
  /** Foto des Hafens wie im Fotomodus (3D-Bild ohne Leisten). */
  function foto() {
    try {
      game.renderer.render(game.scene, game.camera.camera);
      const c = document.createElement('canvas');
      c.width = game.canvas.width;
      c.height = game.canvas.height;
      c.getContext('2d').drawImage(game.canvas, 0, 0);
      return c;
    } catch { return null; }
  }

  function kartenBild() {
    const s = st();
    const w = wochenhafenVon(s);
    if (!w) return null;
    const c = document.createElement('canvas');
    c.width = KARTE_B;
    c.height = KARTE_H;
    zeichneKarte(c.getContext('2d'), {
      name: s.harborName, flagge: s.flagge, woche: w, regeln: regelnVon(s),
      werte: w.ergebnis ?? kennzahlen(s, ruf()), fertig: !!w.ergebnis, foto: foto(),
    });
    return c;
  }

  async function bildSichern(c, w) {
    const name = `hafenmeister-wochenhafen-${w.jahr}-kw${String(w.woche).padStart(2, '0')}.png`;
    const url = c.toDataURL('image/png');
    const touch = window.matchMedia?.('(pointer: coarse)').matches;
    if (touch && navigator.canShare) {
      try {
        const blob = await (await fetch(url)).blob();
        const file = new File([blob], name, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return 'geteilt'; }
      } catch (err) { if (err?.name === 'AbortError') return 'abgebrochen'; }
    }
    const a = document.createElement('a');
    a.download = name;
    a.href = url;
    document.body.append(a);
    a.click();
    a.remove();
    return 'geladen';
  }

  function karte() {
    const w = wochenhafenVon(st());
    if (!w) return null;
    document.querySelector('.hm-save-backdrop[data-art="wochenhafen"]')?.remove();
    game.spielstand?.stil?.();
    const warPausiert = !!game.paused;
    if (!warPausiert) game.setPaused?.(true);
    const c = kartenBild();
    const el = (tag, props = {}, ...kinder) => {
      const e = document.createElement(tag);
      for (const [k, v] of Object.entries(props)) e.setAttribute(k, v);
      e.append(...kinder.filter(Boolean));
      return e;
    };
    const backdrop = el('div', { class: 'hm-save-backdrop hm-sp-start', 'data-art': 'wochenhafen' });
    const box = el('div', { class: 'hm-sp hm-px', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'hm-woche-titel', style: 'max-width:440px' });
    const titel = el('h2', { id: 'hm-woche-titel' }, w.ergebnis ? tr('Wochenhafen {wochenName}: geschafft', { wochenName: wochenName(w) }) : tr('Wochenhafen {wochenName}', { wochenName: wochenName(w) }));
    const inhalt = el('div', { class: 'hm-sp-inhalt' });
    const bild = el('img', { id: 'hm-woche-bild', alt: tr('Ergebniskarte {wochenName}', { wochenName: wochenName(w) }), style: 'display:block;width:100%;height:auto;image-rendering:auto;box-shadow:0 0 0 2px #24364a' });
    if (c) bild.src = c.toDataURL('image/png');
    const status = el('p', { class: 'hm-sp-msg', role: 'status', style: 'margin:8px 0 0' });
    const knopf = (text, art, fn) => { const b = el('button', { type: 'button', class: `hm-px hm-sp-k ${art}`.trim() }, text); b.addEventListener('click', fn); return b; };
    const zu = () => { backdrop.remove(); document.removeEventListener('keydown', taste, true); if (!warPausiert) game.setPaused?.(false); };
    const sichern = knopf(tr('Bild sichern'), 'hm-primaer', async () => {
      if (!c) return;
      const r = await bildSichern(c, w);
      status.textContent = r === 'geladen' ? tr('Bild gespeichert.') : r === 'geteilt' ? tr('Geteilt.') : '';
    });
    sichern.id = 'hm-woche-sichern';
    const weiter = knopf(w.ergebnis ? tr('Weiterspielen') : tr('Zurück zum Hafen'), '', zu);
    weiter.id = 'hm-woche-weiter';
    inhalt.append(bild, status,
      el('div', { class: 'hm-sp-reihe' }, sichern, weiter),
      el('p', { class: 'hm-sp-info', style: 'margin-top:8px' }, w.ergebnis
        ? tr('Alle, die diese Woche einen Wochenhafen gründen, spielen denselben Hafen mit derselben Regel. Vergleicht eure Karten! Dein Hafen bleibt und geht frei weiter; das Ergebnis ändert sich nicht mehr. Nächste Woche gibt es einen neuen Wochenhafen unter Neues Spiel.')
        : tr('Nach Tag {WOCHE_TAGE} wird das Ergebnis festgehalten. Bis dahin zählt jeder Tag.', { WOCHE_TAGE })));
    box.append(el('div', { class: 'hm-sp-kopf' }, titel), inhalt);
    backdrop.append(box);
    backdrop.addEventListener('click', (e) => { if (e.target === backdrop) zu(); });
    const taste = (e) => { if (e.key === 'Escape') { e.stopPropagation(); zu(); } };
    document.addEventListener('keydown', taste, true);
    for (const t of ['keydown', 'keyup']) box.addEventListener(t, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    document.body.append(backdrop);
    weiter.focus();
    return backdrop;
  }

  // ------------------------------------------------------------ Ende der Woche
  game.on('sim:dayEnd', (e) => {
    const s = st();
    if (!wochenhafenVon(s)) return;
    const tag = Number.isFinite(e?.day) ? e.day : s.day - 1;
    const ergebnis = wocheAbschliessen(s, tag, ruf());
    zeigeChip();
    if (!ergebnis) return;
    game.logbuch?.merken?.({ a: 'text', art: 'erfolg', text: tr('Wochenhafen {wochenName} beendet: {euro} Einnahmen, {ganz} Gäste.', { wochenName: wochenName(wochenhafenVon(s)), euro: euro(ergebnis.einnahmen), ganz: ganz(ergebnis.gaeste) }) });
    game.emit('wochenhafen:ende', { ergebnis });
    if (!s.testmodus) game.spielstand?.speichern?.();
    // Erst nach dem Tagesabschluss zeigen (der hat eigene Bilder), sonst gleich
    kartePending = true;
    setTimeout(() => { if (kartePending && !game.tagesabschluss?.beschaeftigt?.()) { kartePending = false; karte(); } }, 800);
  });
  let kartePending = false;
  game.on('tagesabschluss:fertig', () => { if (kartePending) { kartePending = false; setTimeout(karte, 300); } });

  for (const ev of ['ready', 'spielstand-geladen']) game.on(ev, zeigeChip);
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') zeigeChip(); });
  game.on('sim:dayStart', zeigeChip);
  zeigeChip();

  game.wochenhafen = { an: () => !!wochenhafenVon(st()), karte, kartenBild };
}
