// Bootsansicht: Seezugaenge (Boote kommen von weit draussen), Bahnen auf See und gemeinsamer Ablegetakt.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import { bootMass, befahrbar, erreichbar, zelleBei } from '../../world/fahrwasser.js';
import { BAHN_ABSTAND_M } from './fahrwasser-karte.js';

export function seezugaenge(v) {
  const { game, stufe } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const karteJetzt = (...a) => v.karteJetzt(...a);
  const tiefePlan = (...a) => v.tiefePlan(...a);

  // Abfahrtsgrenze, nur auf Kuesten mit einem einzigen Weg nach draussen (alle Seezugaenge verlassen die
  // Karte an derselben Stelle, etwa Kueste 14): dort bildete eine Massenabfahrt eine lange stehende Schlange.
  // So viele Boote sind dann hoechstens zugleich im Revier am Auslaufen, bevor das naechste ablegt.
  // Auf allen anderen Kuesten gilt keine Grenze: wer wartet, haelt seine Box besetzt, und das kostete dort
  // 4 bis 8 Punkte abgewiesene Gaeste und bis zu 10 Tage bis zum Ziel, ohne dass es einen Stau zu loesen gab.
  const AUSLAUFEND_MAX = 11;
  const TRICHTER_M = 60;
  let trichter = { karte: null, ja: false };
  function einWegNachDraussen() {
    const k = karteJetzt();
    if (trichter.karte === k) return trichter.ja;
    const pts = zugaenge({ length: 8, beam: 3, draft: 1.2 }).map((z) => seeTeil(z).uebergabe);
    const xs = pts.map((q) => q.x), zs = pts.map((q) => q.z);
    const ja = pts.length > 0 && Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) < TRICHTER_M;
    trichter = { karte: k, ja };
    return ja;
  }

  // Gemeinsamer Ablegetakt (Gaeste abends, Dauerlieger und Tagesausfluege morgens, Wartende von Boje
  // und Anker zur Box): unmittelbar vor dem Leinenloswerfen fragt jedes Boot, ob es an der Reihe ist.
  // 6 bis 9 s Spielzeit Abstand, damit auch bei 8x und 'Alle einweisen' nie mehrere zugleich in die
  // Einfahrt fahren. Warten mehr als zehn Boote, rueckt der Takt auf 4 s (die Boxen muessen fuer die
  // naechsten Gaeste frei werden). Wer wartet, liegt noch fest. (Ein Takt je Steg liess ab Stufe 3 zu
  // viele zugleich hinaus: Pulk an der Ausfahrt, Zeitraffer 15.11.)
  const takt = { naechst: -1e9, fragt: new Map() };
  function ablegeTakt(anim) {
    const jetzt = game.time ?? 0;
    if (takt.naechst - jetzt > 30) takt.naechst = jetzt;     // Spielzeit neu (Laden, neues Spiel)
    takt.fragt.set(anim, jetzt);
    if (jetzt < takt.naechst) return false;
    // Kueste mit nur einem Weg nach draussen: nicht noch mehr losschicken, solange schon viele Auslaufende
    // im Revier unterwegs sind. Die Boote warten in ihrer Box statt in einer Schlange im Fahrwasser.
    // Wer draussen auf dem Seeweg ist, zaehlt nicht mehr. (Laenger als 180 s wartet niemand: boat-anim.js.)
    if (einWegNachDraussen()) {
      let unterwegs = 0;
      for (const o of game.boatAnim.boats) if (o.state === 'leaving' && o.model.visible !== false && !o.task?.opts?.see) unterwegs++;
      if (unterwegs >= AUSLAUFEND_MAX) return false;
    }
    takt.fragt.delete(anim);
    let wartend = 0;
    for (const [a, t] of takt.fragt) { if (jetzt - t > 2) takt.fragt.delete(a); else wartend++; }
    takt.naechst = jetzt + (wartend > 10 ? 4 : 6 + Math.random() * 3);
    return true;
  }
  // --- Seezugaenge: Boote kommen von weit draussen auf See (ausserhalb jeder Zoomstufe), aus
  // verschiedenen Richtungen, nie ueber Land (game.gelaende.seezugaenge, Gelaende-Thread). Ohne
  // Seezugaenge (aeltere Gelaende, Tests) bleibt der Start am Kartenrand.
  let letzterZugang = null;

  function zugaenge(info) {
    const f = game.gelaende?.seezugaenge;
    if (typeof f !== 'function') return [];
    const tiefeM = bootMass(info).t > 2.3 ? 4 : 2;
    let l = null;
    try { l = f(stufe(), { tiefeM }); } catch (err) { console.warn('Seezugaenge nicht lesbar', err); }
    return (l ?? []).filter((z) => !z.umweg && Array.isArray(z.weg) && z.weg.length >= 2);
  }
  // Wasserflaeche der feinen Karte, die mit dem Hafen zusammenhaengt (ab dem Ende des Seewegs vor der
  // Einfahrt, Radius 4 m, Tiefgang 2 m wie befahrbar unten). Je Karte und Endpunkt einmal gerechnet.
  const verbunden = new Map();
  let verbundenKarte = null;
  function hafenWasser(k, ende) {
    if (verbundenKarte !== k) { verbunden.clear(); verbundenKarte = k; }
    const key = Math.round(ende.x) + ',' + Math.round(ende.z);
    // ohne freie Zelle am Ende (Testkarten): keine Einschraenkung
    if (!verbunden.has(key)) { const hw = erreichbar(k, ende.x, ende.z, 4, 2); verbunden.set(key, hw.includes(1) ? hw : null); }
    return verbunden.get(key);
  }
  // Seeweg eines Zugangs teilen: draussen die groben Punkte, ab dem ersten Punkt in der feinen Karte
  // (frei von Wartebojen und Ankerplaetzen) sucht die Karte den Weg. Rueckgabe { see, uebergabe }.
  function seeTeil(zugang) {
    const k = karteJetzt();
    const w = game.landscape?.warteplaetze ?? {};
    // Wartebereiche und alle, die dort gerade liegen (auch auf Ausweichplaetzen um das Ankerfeld)
    const kreise = [...(w.bojen ?? []).map((o) => ({ x: o.x, z: o.z, r: 30 })),
      ...(w.ankerbereiche ?? []).map((o) => ({ x: o.x, z: o.z, r: (o.radiusM ?? 30) + 20 })),
      ...(game.landscape?.bojenfeld ?? []).map((o) => ({ x: o.x, z: o.z, r: 22 }))];
    for (const o of game.boatAnim.boats) if (o.moored && (o.berth?.kind === 'buoy' || o.berth?.kind === 'anchor')) kreise.push({ x: o.x, z: o.z, r: 30 });
    const innen = (p) => p.x > k.x0 + 20 && p.x < k.x1 - 20 && p.z > k.z0 + 20 && p.z < k.z1 - 20;
    const frei = (p) => kreise.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > o.r);
    const pts = [{ x: zugang.x, z: zugang.z }, ...zugang.weg.slice(1).map((p) => ({ x: p.x, z: p.z }))];
    // Uebergabe nur in Wasser, das in der Karte mit dem Hafen zusammenhaengt. Sonst endete der Kartenweg
    // in einer abgetrennten Bucht und das Boot fuhr von dort gerade uebers Land zum Platz (P90: Kueste 9,
    // Seezugang West hinter dem Strandhaken, Boote bei -238/-135 dauerhaft ueber Land)
    const hw = hafenWasser(k, pts[pts.length - 1]);
    const amHafen = (q) => { if (!hw) return true; const c = zelleBei(k, q.x, q.z); return c < 0 || hw[c] === 1; };
    // Uebergabe an die feine Karte: die erste Stelle des Seewegs (alle 4 m geprueft) in der Karte und
    // in befahrbarem Wasser, also meist am Kartenrand in Richtung des Zugangs. So verteilen sich An- und
    // Abfahrten rund um die Karte, statt alle am Endpunkt vor der Einfahrt zusammenzulaufen. Beruehrt
    // der Weg vorher einen Wartebereich, ist die Stelle davor die Uebergabe.
    const see = [];
    let vorher = pts[0];
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], d = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      for (let t = 4; t <= d + 0.01; t += 4) {
        const q = { x: a.x + (b.x - a.x) * Math.min(1, t / d), z: a.z + (b.z - a.z) * Math.min(1, t / d) };
        // Wartebereiche zaehlen erst in der Karte: davor findet der Fahrweg keinen Weg und das Boot
        // fuhre gerade uebers Land (Zeitraffer Stufe 6: Treffer an Land weit draussen)
        const drin = innen(q) && befahrbar(k, q.x, q.z, 4, 2) && amHafen(q);
        if (!frei(q) && innen(vorher) && befahrbar(k, vorher.x, vorher.z, 4, 2) && amHafen(vorher)) { see.push(vorher); return { see, uebergabe: vorher }; }
        if (drin) { see.push(q); return { see, uebergabe: q }; }
        vorher = q;
        // dicht gesetzt (alle 12 m): die Kurve des Bootes bleibt so auf der geraden Strecke des Seewegs
        // und schneidet an Kuestenknicken kein Land
        if (t % 12 < 4 && t < d - 6) see.push(q);
      }
      see.push(b);
    }
    return { see: see.length ? see : [pts[0]], uebergabe: see[see.length - 1] ?? pts[0] };
  }
  // Seeweg in Fahrtrichtung nach Steuerbord versetzen (halber Bahnabstand), so weit dort tiefes Wasser
  // ist. An- und Abreisende desselben Seezugangs fahren so auf zwei Bahnen statt Bug auf Bug auf einer
  // Linie und treffen sich nicht mehr alle im selben Uebergabepunkt (Kueste 15: Knoten 100 m vor der Einfahrt).
  function seeBahn(pts) {
    if (!pts || pts.length < 2) return pts;
    const k = karteJetzt();
    const tief = (x, z) => (tiefePlan(x, z) ?? 99) >= 2.5;
    const ok = (x, z) => {
      const drin = x > k.x0 + 20 && x < k.x1 - 20 && z > k.z0 + 20 && z < k.z1 - 20;
      return drin ? befahrbar(k, x, z, 4, 2) : tief(x, z);
    };
    return pts.map((q, i) => {
      const a = pts[Math.max(0, i - 1)], c = pts[Math.min(pts.length - 1, i + 1)];
      const dx = c.x - a.x, dz = c.z - a.z, l = Math.hypot(dx, dz);
      if (l < 0.5) return q;
      const sx = -dz / l, sz = dx / l;
      for (let off = BAHN_ABSTAND_M / 2; off > 1.5; off *= 0.6) {
        // auch ein Stueck weiter aussen muss Wasser sein (Abstand zum Ufer)
        if (ok(q.x + sx * off, q.z + sz * off) && ok(q.x + sx * (off + 6), q.z + sz * (off + 6))) return { ...q, x: q.x + sx * off, z: q.z + sz * off };
      }
      return q;
    });
  }
  function waehleZugang(info, herkunft) {
    const l = zugaenge(info);
    if (!l.length) return null;
    // Richtungen gleichmaessig: nach Himmelsrichtung ordnen, herkunft (0..1) waehlt die Richtung
    const nach = l.slice().sort((a, b) => (a.grad ?? 0) - (b.grad ?? 0));
    let z = Number.isFinite(herkunft) ? nach[Math.min(nach.length - 1, Math.floor(Math.max(0, herkunft) * nach.length))]
      : nach[Math.floor(Math.random() * nach.length)];
    if (z === letzterZugang && nach.length > 1) z = nach[(nach.indexOf(z) + 1 + Math.floor(Math.random() * (nach.length - 1))) % nach.length];
    letzterZugang = z;
    return z;
  }
  // Beim Laden einmal rechnen (erster Aufruf kostet bis 0,6 s), nicht erst beim ersten Boot
  setTimeout(() => { zugaenge({ length: 8, beam: 3, draft: 1.2 }); zugaenge({ length: 30, beam: 8, draft: 3.5, size: 'XL' }); }, 0);

  Object.assign(v, { ablegeTakt, seeTeil, seeBahn, waehleZugang });
}
