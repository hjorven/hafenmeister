// Bauen-Menü (ui/bauen/): Kamera und Ort beim Bauen. Hinfahren zur Vorschau, Übersicht über alle
// Bauplätze, Preisschilder über den Bauplätzen, Lage des Sparziel-Schilds, Südgrenze im Baumodus.
// Gehört in Welle 2 dem Paket W2-16 (Bauen zeigt, was entsteht).

import { el } from './hilfen.js';

export function ortTeil(bau) {
  const { game, card, root, THREE, rig, preisText } = bau;
  // ------------------------------------------------------------------ Kamera
  let fahrt = null;
  function fahre(x, z, breite) {
    if (!rig) return;
    fahrt = { x, z, w: Math.max(rig.minWidth ?? 15, Math.min(rig.maxWidth ?? 420, breite)) };
  }
  // Freie Bildfläche neben bzw. über der Karte: Mitte (fx, fy) und Größe (Pixel). Handy quer auch über der
  // Zeitleiste unten links und unter der oberen Leiste (W2-16, Welle 1 bauen C5: Ring lag unter der Zeitleiste).
  function freieFlaeche() {
    const sw = rig.screenW, sh = rig.screenH;
    const r = card.hidden ? null : card.getBoundingClientRect();
    const c = game.canvas.getBoundingClientRect();
    const obenLeiste = Math.max(0, (document.getElementById('hud-top')?.getBoundingClientRect().bottom ?? 0) - c.top + 4);
    let l = 0, t = 0, rr = sw, b = sh;
    if (r && r.width < sw * 0.6) {
      rr = r.left - c.left - 8;                                              // Karte rechts (PC, Tablet quer, Handy quer)
      if (sh < 500) {
        t = obenLeiste;
        const zeit = document.getElementById('hm-zeit')?.getBoundingClientRect();
        if (zeit?.height) b = Math.min(b, zeit.top - c.top - 6);
      }
    } else if (r) {
      t = obenLeiste;
      b = r.top - c.top;                                                     // Karte unten (Handy hochkant)
    }
    const w = Math.max(80, rr - l), h = Math.max(80, b - t);
    return { fx: l + w / 2, fy: t + h / 2, w, h };
  }
  // Stelle so anfahren, dass sie mitten im freien Bereich neben bzw. ueber der Karte liegt.
  // ort.sicht (Meter, optional): so viel soll ins Bild (Stufenausbau, W2-16); ort.mitte: Bildmitte dafür.
  function zeigeOrt(ort) {
    if (!rig?.screenToWorld || !ort) return;
    const sw = rig.screenW, sh = rig.screenH;
    const fl = freieFlaeche();
    let w = Math.max(ort.nah ? 36 : 80, Math.min(160, (ort.breite ?? 20) * 2.6));   // nah: Anstrich (P60), Wände sehen
    // Was im freien Teil stehen soll, braucht im ganzen Bild entsprechend mehr Breite
    if (ort.sicht) w = Math.max(w, ort.sicht * Math.max(sw / fl.w, (sh / fl.h) * Math.sin(rig.pitch || 0.873) * (sw / sh)));
    w = Math.min(rig.maxWidth ?? 420, w);
    const m = ort.mitte ?? ort;
    const a = rig.screenToWorld(sw / 2, sh / 2), b = rig.screenToWorld(fl.fx, fl.fy);
    const k = w / rig.viewWidth;
    fahre(m.x + (a.x - b.x) * k, m.z + (a.z - b.z) * k, w);
  }
  // Rechteck um alle freien Bauplaetze (Stege, Angebote, Versorgung), um es ins Bild zu holen
  function bauplatzRahmen() {
    const pkt = [];
    for (const e of bau.eintraege()) {
      if (e.gesperrt || !e.ort) continue;
      // Nachruesten bekommt kein eigenes Schild und weitet den Rahmen nicht auf den ganzen Hafen
      // (sonst steht der Hafen voller Schilder), ausser es ist gerade der empfohlene naechste Schritt
      if (e.ohneSchild && e.key !== bau.tippZiel) continue;
      const o = e.ort();
      if (o) pkt.push(o);
    }
    if (!pkt.length) return null;
    const xs = pkt.map((o) => o.x), zs = pkt.map((o) => o.z);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0 + 30, t: z1 - z0 + 30 };
  }

  function uebersicht() {
    if (!rig?.reset) return;
    const alt = { x: rig.target.x, z: rig.target.z, w: rig.viewWidth, yaw: rig.yaw };
    // Den Hafen in den Bereich neben bzw. ueber der Karte einpassen
    const ins = { ...(rig.insets ?? { top: 0, bottom: 0 }) }, rechts = rig.insetRight ?? 0;
    const r = card.hidden ? null : card.getBoundingClientRect();
    const c = game.canvas.getBoundingClientRect();
    // Handy hochkant: Die Liste ist kompakt (eine Zeile je Eintrag), darueber liegt der Hafen.
    // Statt des ganzen Hafens (der waere winzig) nur die Bauplaetze einpassen.
    if (r && r.width >= rig.screenW * 0.6) {
      const ziel = bauplatzRahmen();
      if (ziel) {
        const freiH = Math.max(80, r.top - c.top - (ins.top || 0) - 16);
        // Sichtbare Tiefe = freie Hoehe in Metern / sin(Neigung 50 Grad)
        const breite = Math.max(ziel.b * 1.15, ziel.t * 1.15 * Math.sin(0.873) * rig.screenW / freiH, 60);
        rig.yaw = alt.yaw;
        const fy = (ins.top || 0) + freiH / 2 + 8;
        const a = rig.screenToWorld(rig.screenW / 2, rig.screenH / 2), b = rig.screenToWorld(rig.screenW / 2, fy);
        const k = breite / rig.viewWidth;
        fahrt = { x: ziel.x + (a.x - b.x) * k, z: ziel.z + (a.z - b.z) * k, w: Math.min(rig.maxWidth ?? 420, breite) };
        return;
      }
    }
    // Handy quer: wenig Hoehe, die Karte rechts. Auch hier nur die Bauplaetze einpassen, links neben der
    // Karte und ueber der Zeitleiste.
    if (r && r.width < rig.screenW * 0.6 && rig.screenH < 500) {
      const ziel = bauplatzRahmen();
      const zeitR = document.getElementById('hm-zeit')?.getBoundingClientRect();
      if (ziel) {
        const links = 8;
        const oben = Math.max(ins.top || 0, (document.getElementById('hud-top')?.getBoundingClientRect().bottom ?? 0) - c.top + 4);
        const unten = zeitR?.height ? zeitR.top - c.top - 6 : rig.screenH - 8;
        const freiW = Math.max(120, r.left - c.left - links - 12);
        const freiH = Math.max(80, unten - oben);
        const breite = Math.max(ziel.b * 1.2 * rig.screenW / freiW, ziel.t * 1.2 * Math.sin(0.873) * rig.screenW / freiH, 60);
        rig.yaw = alt.yaw;
        const fx = links + freiW / 2, fy = oben + freiH / 2;
        const a = rig.screenToWorld(rig.screenW / 2, rig.screenH / 2), b = rig.screenToWorld(fx, fy);
        const k = breite / rig.viewWidth;
        fahrt = { x: ziel.x + (a.x - b.x) * k, z: ziel.z + (a.z - b.z) * k, w: Math.min(rig.maxWidth ?? 420, breite) };
        return;
      }
    }
    if (r && r.width < rig.screenW * 0.6) rig.insetRight = Math.max(rechts, c.right - r.left + 8);
    else if (r) rig.insets = { top: ins.top, bottom: Math.max(ins.bottom, c.bottom - r.top + 8) };
    // rig.reset() setzt die Standardneigung; eine eigene steile Neigung (ab 35 Grad) bleibt (W2-16, Welle 1 kamera C3)
    const altPitch = rig.pitch;
    rig.reset();
    rig.insets = ins;
    rig.insetRight = rechts;
    const ziel = { x: rig.target.x, z: rig.target.z, w: rig.viewWidth };
    rig.yaw = alt.yaw;
    if (altPitch >= STEIL) rig.pitch = altPitch;
    rig.target.x = alt.x; rig.target.z = alt.z; rig.viewWidth = alt.w;
    rig._apply?.();
    fahrt = ziel;
  }
  // Selbst bewegt (Finger, Maus, Rad): die Fahrt endet, und beim Schließen bleibt die Kamera, wo sie ist
  game.canvas.addEventListener('pointerdown', () => { fahrt = null; if (bau.offen) bau.selbstBewegt = true; }, { passive: true });
  game.canvas.addEventListener('wheel', () => { fahrt = null; if (bau.offen) bau.selbstBewegt = true; }, { passive: true });

  // ------------------------------------------------------------------ Eigene Ansicht merken (W2-16)
  // Welle 1 kamera C3, pc C9, s45 C1: Bauen schob die Kamera weit heraus und flach Gestelltes auf 50 Grad,
  // nach dem Schließen blieb sie dort. Jetzt: beim Öffnen die Ansicht merken; ist sie flacher als STEIL, im
  // Baumodus auf die Standardneigung (Bauplätze von oben), sonst die eigene Neigung behalten. Beim Schließen
  // ohne Bau und ohne eigenes Bewegen weich zurück; nach einem Bau bleibt die Kamera beim Neuen.
  const STEIL = 35 * Math.PI / 180;
  let gemerkt = null;
  function ansichtMerken() {
    if (!rig) return;
    gemerkt = { x: rig.target.x, z: rig.target.z, w: rig.viewWidth, yaw: rig.yaw, pitch: rig.pitch };
    bau.selbstBewegt = false;
    bau.gebautSeitOffen = false;
    if (rig.pitch < STEIL && rig.setPitch) rig.setPitch(Math.max(rig.pitchStandard ?? 0.873, STEIL) * 180 / Math.PI);
  }
  function ansichtZurueck() {
    const g = gemerkt;
    gemerkt = null;
    if (!g || !rig || bau.selbstBewegt || bau.gebautSeitOffen) return;
    fahrt = { x: g.x, z: g.z, w: g.w };
    if (rig.setPitch && Math.abs(rig.pitch - g.pitch) > 0.01) rig.setPitch(g.pitch * 180 / Math.PI);
  }

  // ------------------------------------------------------------------ Preisschilder ueber Bauplaetzen
  const schilder = el('div', { class: 'bau-schilder', 'aria-hidden': 'true' });
  root.append(schilder);
  let schildListe = [];
  // Nur Schilder des offenen Reiters (W2-16, Welle 1 bauen I2/C6, quer C6): ab Stufe 6 lagen sonst 15 bis 20
  // Preisschilder übereinander. Was "Als Nächstes" empfiehlt, steht immer da.
  function zeigeSchilder(liste) {
    schilder.replaceChildren();
    schildListe = [];
    const geld = game.sim?.state?.money ?? 0;
    for (const e of liste) {
      if (e.gesperrt || !e.ort) continue;
      if (e.art !== bau.reiter && e.key !== bau.tippZiel) continue;
      // Nachruesten bekommt kein eigenes Schild und weitet den Rahmen nicht auf den ganzen Hafen
      // (sonst steht der Hafen voller Schilder), ausser es ist gerade der empfohlene naechste Schritt
      if (e.ohneSchild && e.key !== bau.tippZiel) continue;
      const o = e.ort();
      if (!o) continue;
      const s = el('button', { type: 'button', class: `bau-schild${e.kosten > geld ? ' teuer' : ''}${e.key === bau.tippZiel ? ' empfohlen' : ''}`, tabindex: '-1', title: `${e.name}, ${preisText(e.kosten)}`,
        onclick: (ev) => { ev.stopPropagation(); bau.vorschau(e.key); } },
        el('span', { class: 'bau-schild-name' }, e.name), el('span', { class: 'bau-schild-preis' }, preisText(e.kosten)));
      schilder.append(s);
      schildListe.push({ s, p: new THREE.Vector3(o.x, (o.y ?? 0) + 3, o.z), prio: e.key === bau.tippZiel ? 1 : 0 });
    }
  }
  const _v = new THREE.Vector3();
  // Freier Bildbereich (ohne Karte und obere Leiste) und Knoepfe, denen Schilder ausweichen
  function freierBereich(c) {
    const f = { l: 8, t: 8, r: c.width - 8, b: c.height - 8 };
    const top = document.getElementById('hud-top')?.getBoundingClientRect();
    if (top && top.height) f.t = Math.max(f.t, top.bottom - c.top + 6);
    if (!card.hidden) {
      const k = card.getBoundingClientRect();
      if (k.width < c.width * 0.6) f.r = Math.min(f.r, k.left - c.left - 8);
      else f.b = Math.min(f.b, k.top - c.top - 8);
    }
    // Untere Leiste mit Hintergrund (PC): Schilder bleiben darueber
    const unten = document.getElementById('hud-bottom');
    const ur = unten?.getBoundingClientRect();
    if (ur && ur.height && ur.width > c.width * 0.6 && getComputedStyle(unten).backgroundColor !== 'rgba(0, 0, 0, 0)') f.b = Math.min(f.b, ur.top - c.top - 6);
    const hindernisse = [...root.querySelectorAll('button, .stat, .hm-tafel, .hm-px, .hm-tipp')]
      .filter((e) => !card.contains(e) && !schilder.contains(e) && e !== bau.tipp && e !== bau.sparSchild && e.offsetParent)
      .map((e) => { const r = e.getBoundingClientRect(); return { l: r.left - c.left - 4, t: r.top - c.top - 4, r: r.right - c.left + 4, b: r.bottom - c.top + 4 }; })
      .filter((r) => r.r > r.l);
    return { f, hindernisse };
  }

  const WEIT = 90;
  const schneidet = (a, o) => a.l < o.r && a.r > o.l && a.t < o.b && a.b > o.t;

  // Ein Schild in einer Groesse (voll, klein = nur Preis, punkt) setzen; null, wenn kein Platz frei ist
  function platziereSchild(x, art, f, hindernisse, belegt) {
    const { sx, sy, pfeil } = x.bild;
    const [w, h] = x.groesse[art];
    // Höchstens WEIT Pixel vom Bauplatz (W2-16, Welle 1 s7 B2: "Kopf an Steg E" stand 250 bis 400 px daneben,
    // nahe Steg C); sonst lieber kleiner oder als Punkt. Schilder am Rand (Pfeil) dürfen weiter weg.
    const nah = (bx) => pfeil || Math.hypot(Math.max(bx.l - sx, 0, sx - bx.r), Math.max(bx.t - sy, 0, sy - bx.b)) <= WEIT;
    const frei = (bx) => bx.l >= f.l - 1 && bx.r <= f.r + 1 && bx.t >= f.t - 1 && bx.b <= f.b + 1
      && nah(bx) && !hindernisse.some((o) => schneidet(bx, o)) && !belegt.some((o) => schneidet(bx, o));
    let l = sx - w / 2, t = art === 'punkt' ? sy - h / 2 : sy - h;
    l = Math.max(f.l, Math.min(f.r - w, l));
    t = Math.max(f.t, Math.min(f.b - h, t));
    // Runden Knoepfen seitlich ausweichen
    for (const o of hindernisse) {
      const box = { l, t, r: l + w, b: t + h };
      if (!schneidet(box, o)) continue;
      const links = o.l - w, rechts = o.r;
      l = (sx < (o.l + o.r) / 2 && links >= f.l) || rechts + w > f.r ? links : rechts;
    }
    const kandidaten = [{ l, t }];
    if (art === 'punkt') {
      // Punkte duerfen ein Stueck neben ihren Bauplatz ruecken
      for (const r of [16, 28]) for (let i = 0; i < 8; i++) kandidaten.push({ l: l + Math.cos(i * Math.PI / 4) * r, t: t + Math.sin(i * Math.PI / 4) * r });
    } else {
      // Liegt schon ein Schild dort: daneben (links, rechts) oder unter den Bauplatz ausweichen
      for (const o of belegt) kandidaten.push({ l: o.l - w - 4, t }, { l: o.r + 4, t });
      kandidaten.push({ l, t: Math.min(f.b - h, sy + 6) });
    }
    const wahl = kandidaten.map((k) => ({ l: k.l, t: k.t, r: k.l + w, b: k.t + h })).find(frei);
    return wahl ? { ...wahl, art, w, pfeil } : null;
  }

  function setzeSchilder() {
    if (!schildListe.length || schilder.hidden) return;
    const cam = rig.camera;
    const c = game.canvas.getBoundingClientRect();
    const { f, hindernisse } = freierBereich(c);
    const sortiert = [...schildListe].sort((a, b) => b.prio - a.prio);
    for (const x of sortiert) {
      _v.copy(x.p).project(cam);
      const sx = (_v.x + 1) / 2 * c.width, sy = (1 - _v.y) / 2 * c.height;
      // Ausserhalb des freien Bereichs: Schild an den Rand, ein Pfeil zeigt die Richtung
      let pfeil = '';
      if (sx < f.l) pfeil = '←'; else if (sx > f.r) pfeil = '→';
      if (sy < f.t) pfeil = '↑' + pfeil; else if (sy > f.b) pfeil = '↓' + pfeil;
      x.bild = { sx, sy, pfeil };
      // Groessen einmal messen: ganzes Schild, nur Preis, Punkt
      if (!x.groesse) {
        x.s.style.display = '';
        x.groesse = {};
        for (const art of ['voll', 'klein', 'punkt']) {
          x.s.classList.toggle('klein', art === 'klein');
          x.s.classList.toggle('punkt', art === 'punkt');
          x.groesse[art] = [x.s.offsetWidth || 90, x.s.offsetHeight || 30];
        }
      }
    }
    // Erst alle ganz versuchen. Passt das nicht, bekommt jeder Bauplatz zuerst einen Punkt, danach werden
    // so viele wie moeglich wieder groesser (ganz, sonst nur Preis), ohne einen Punkt zu verdecken.
    // Antippen oeffnet in jeder Groesse die Vorschau.
    let bestes = { fehlt: 0, lage: new Map() };
    {
      const belegt = [];
      for (const x of sortiert) {
        const p = platziereSchild(x, 'voll', f, hindernisse, belegt) ?? platziereSchild(x, 'klein', f, hindernisse, belegt);
        if (p) { belegt.push(p); bestes.lage.set(x, p); } else bestes.fehlt++;
      }
    }
    if (bestes.fehlt) {
      const lage = new Map();
      const belegt = [];
      for (const x of sortiert) {
        const p = x.bild.pfeil ? platziereSchild(x, 'klein', f, hindernisse, belegt) : platziereSchild(x, 'punkt', f, hindernisse, belegt);
        if (p) { belegt.push(p); lage.set(x, p); }
      }
      for (const x of sortiert) {
        const alt = lage.get(x);
        if (alt?.art === 'klein') continue;
        const andere = [...lage.values()].filter((p) => p !== alt);
        const p = platziereSchild(x, 'voll', f, hindernisse, andere) ?? platziereSchild(x, 'klein', f, hindernisse, andere);
        if (p) lage.set(x, p);
      }
      const fehlt = sortiert.length - lage.size;
      if (fehlt < bestes.fehlt || fehlt === 0) bestes = { fehlt, lage };
    }
    for (const x of sortiert) {
      const p = bestes.lage.get(x);
      if (!p) { x.s.style.display = 'none'; continue; }
      x.s.style.display = '';
      x.s.classList.toggle('klein', p.art === 'klein');
      x.s.classList.toggle('punkt', p.art === 'punkt');
      x.s.classList.toggle('unten', !p.pfeil && p.art !== 'punkt' && p.t > x.bild.sy);
      x.s.classList.toggle('rand', !!p.pfeil);
      x.s.dataset.pfeil = p.pfeil;
      x.s.style.transform = `translate(${Math.round(p.l)}px, ${Math.round(p.t)}px)`;
      // Zeiger zeigt auf den Bauplatz, auch wenn das Schild seitlich ausgewichen ist
      x.s.style.setProperty('--zeiger-x', `${Math.round(Math.max(10, Math.min(p.w - 10, x.bild.sx - p.l)))}px`);
    }
  }

  function setzeSparSchild() {
    if (bau.sparSchild.hidden) return;
    const e = bau.sparziel();
    const o = e?.ort?.();
    const aus = bau.offen || !o || document.body.classList.contains('card-open') || document.body.classList.contains('foto');
    bau.sparSchild.style.display = aus ? 'none' : '';
    if (aus) return;
    const c = game.canvas.getBoundingClientRect();
    _v.set(o.x, (o.y ?? 0) + 3, o.z).project(rig.camera);
    const sx = (_v.x + 1) / 2 * c.width, sy = (1 - _v.y) / 2 * c.height;
    const { f, hindernisse } = freierBereich(c);
    const w = bau.sparSchild.offsetWidth || 120, h = bau.sparSchild.offsetHeight || 34;
    const box = { l: sx - w / 2, t: sy - h, r: sx + w / 2, b: sy };
    const sichtbar = box.l >= f.l && box.r <= f.r && box.t >= f.t && box.b <= f.b && !hindernisse.some((x) => schneidet(box, x)) && !schneidet(box, bau.tipp.hidden ? {} : rechteck(bau.tipp, c));
    bau.sparSchild.style.visibility = sichtbar ? '' : 'hidden';
    bau.sparSchild.style.transform = `translate(${Math.round(box.l)}px, ${Math.round(box.t)}px)`;
    bau.sparSchild.style.setProperty('--zeiger-x', `${Math.round(w / 2)}px`);
  }
  const rechteck = (elem, c) => { const r = elem.getBoundingClientRect(); return { l: r.left - c.left, t: r.top - c.top, r: r.right - c.left, b: r.bottom - c.top }; };

  function grenzeZurueck() {
    if (bau.suedGrenze == null || !rig?.bounds) return;
    rig.bounds.maxZ = bau.suedGrenze;
    bau.suedGrenze = null;
    if (fahrt) fahrt.z = Math.min(fahrt.z, rig.bounds.maxZ);
    else if (rig.target.z > rig.bounds.maxZ) fahrt = { x: rig.target.x, z: rig.bounds.maxZ, w: rig.viewWidth };
  }
  // Takt (index.js): Kamerafahrt zum Ziel, auch in der Pause
  function kameraTakt(dt) {
    if (fahrt && rig) {
      const k = 1 - Math.exp(-dt * 6);
      rig.target.x += (fahrt.x - rig.target.x) * k;
      rig.target.z += (fahrt.z - rig.target.z) * k;
      rig.viewWidth += (fahrt.w - rig.viewWidth) * k;
      if (Math.hypot(fahrt.x - rig.target.x, fahrt.z - rig.target.z) < 0.05 && Math.abs(fahrt.w - rig.viewWidth) < 0.05) fahrt = null;
      rig._clamp?.();
      rig._apply?.();
    }
  }
  // Schilder weg (Schließen, Boot gewählt)
  function schilderLeeren() {
    schilder.replaceChildren();
    schildListe = [];
  }
  Object.assign(bau, { ansichtMerken, ansichtZurueck, freieFlaeche, fahre, zeigeOrt, bauplatzRahmen, uebersicht, zeigeSchilder, freierBereich, schneidet, platziereSchild, setzeSchilder, setzeSparSchild, rechteck, grenzeZurueck, kameraTakt, schilderLeeren, schilder });
}
