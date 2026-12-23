// Bauen-Menü (ui/bauen/): Vorschau eines Eintrags, Geisterbild und Umrisse, Bestätigen (kaufen),
// Karte "ist gebaut", Rückgängig (10 s) und die kleinen Effekte nach dem Bauen (Welle, Wachsen, Flugzeile).
// Gehört in Welle 2 dem Paket W2-16 (Bauen zeigt, was entsteht).
import { gewaesserIm } from '../../data/kuestennamen.js';
import { baueModell } from '../../render/services-models.js';

import { umbauText, euro, WUNSCH, WUNSCH_KURZ } from '../bauen-rat.js';
import { wort } from '../../core/geraet.js';
import { el } from './hilfen.js';

export function vorschauTeil(bau) {
  const { game, card, root, THREE, rig, welt, kreativ, kasseText, speicher } = bau;
  // ------------------------------------------------------------------ Letzten Kauf zuruecknehmen (P18, Bed P7)
  // Solange die Karte "ist gebaut" steht (Zeit steht im Baumodus still), stellt ein Tipp den Zustand von
  // vor dem Kauf wieder her: Kasse, Ausgaben des Tages, Stege, Versorgung, Hafenbuero, Angebote, Bauabschnitt.
  const RUECK_MS = 10000;
  let rueck = null;
  const ersetze = (ziel, quelle) => { for (const k of Object.keys(ziel)) delete ziel[k]; Object.assign(ziel, quelle); };
  function schnappschuss(e) {
    const st = game.sim.state;
    try {
      return {
        key: e.key, money: st.money, office: st.office,
        buildings: { ...st.buildings }, facilities: { ...st.facilities },
        // Erster Kauf des Tages: stats.heute entsteht erst beim Bezahlen, vorher waren die Ausgaben leer
        heuteTag: st.day, ausgaben: st.stats?.heute?.tag === st.day && st.stats.heute.ausgaben ? structuredClone(st.stats.heute.ausgaben) : {},
        services: st.modules?.services ? structuredClone(st.modules.services) : null,
        nachruesten: structuredClone(st.modules?.nachruesten ?? {}),
        baggern: st.modules?.baggern ? structuredClone(st.modules.baggern) : null,
        verschoenern: structuredClone(st.modules?.verschoenern ?? {}),
        ausbau: speicher()?.ausbau ? structuredClone(speicher().ausbau) : null,
      };
    } catch { return null; }
  }
  const rueckRest = () => (rueck ? Math.ceil((rueck.bis - performance.now()) / 1000) : 0);
  const rueckText = () => `Rückgängig (${Math.max(0, rueckRest())} s)`;
  function zuruecknehmen() {
    const u = rueck;
    rueck = null;
    if (!u || performance.now() > u.bis) { bau.zeichne(); return; }
    const st = game.sim.state;
    const geaendert = [];
    for (const [alt, jetzt] of [[u.buildings, st.buildings], [u.facilities, st.facilities]]) {
      for (const k of new Set([...Object.keys(alt), ...Object.keys(jetzt)])) if ((alt[k] || 0) !== (jetzt[k] || 0)) geaendert.push({ id: k, level: alt[k] || 0 });
      ersetze(jetzt, alt);
    }
    st.money = u.money;
    st.office = u.office;
    if (st.stats?.heute && st.stats.heute.tag === u.heuteTag) st.stats.heute.ausgaben = u.ausgaben;
    if (u.services && st.modules?.services) { ersetze(st.modules.services, u.services); game.services?.neuZeichnen?.(); }
    if (u.nachruesten) { st.modules ||= {}; st.modules.nachruesten = u.nachruesten; game.emit('nachruesten:neu'); }
    if (u.baggern) { st.modules ||= {}; st.modules.baggern = u.baggern; }
    if (u.verschoenern) { st.modules ||= {}; st.modules.verschoenern = u.verschoenern; game.emit('verschoenern:neu'); }
    speicher().ausbau = u.ausbau;
    bau.zeigeBaustelle();
    for (const g of geaendert) game.emit('build', g);
    if (!geaendert.length) game.emit('build', {});
    game.emit('sim:change', { reason: 'undo' });
    game.emit('bauen:zurueck', { key: u.key, kosten: u.kosten });
    game.audio?.sfx?.('abbrechen');
    bau.fertig = null;
    bau.gebautSeitOffen = false;   // zurückgenommen: Schließen fährt wieder zur eigenen Ansicht
    bau.meldung = kreativ() ? `${u.name} zurückgenommen.` : `${u.name} zurückgenommen, ${euro(u.kosten)} sind wieder in der Kasse.`;
    bau.zeichne();
    requestAnimationFrame(bau.uebersicht);
  }
  // Zaehler im Knopf, danach verschwindet er
  game.uiTakt(() => {
    if (!rueck) return;
    const b = card.querySelector('.bau-rueck');
    if (rueckRest() <= 0 || !bau.offen || !bau.fertig) { rueck = null; b?.remove(); return; }
    if (b) b.textContent = rueckText();
  }, { alle: 0.25 });

  // ------------------------------------------------------------------ 3D: Geisterbild, Umrisse, Effekte
  const geistMat = new THREE.MeshBasicMaterial({ color: '#7fe0c4', transparent: true, opacity: 0.5, depthWrite: false });
  const stegMat = new THREE.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.55, depthWrite: false });
  const randMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.95 });
  const flaecheMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.22, depthWrite: false });
  let geist = null;
  let umrisse = null;

  function alsGeist(obj, material) {
    obj.traverse((o) => {
      // layers: ein gesammelt gezeichnetes Teil (render/sammler.js) ist für die Kamera versteckt, der Geist nicht
      if (o.isMesh) { o.material = material; o.renderOrder = 12; o.castShadow = false; o.layers.set(0); delete o.userData.pick; }
      if (o.isLine || o.isLineSegments) o.visible = false;
    });
    delete obj.userData.pick;
    return obj;
  }

  function zeigeGeist(e, ort) {
    entferneGeist();
    if (!ort) return;
    geist = new THREE.Group();
    geist.name = 'bauen-geist';
    const eigen = e.geist?.();
    if (eigen) geist.add(eigen);
    if (ort.plaetze) game.stege?.highlight?.(ort.plaetze, '#ffd23f');
    if (e.art === 'steg' && !e.nachruesten) {
      game.stege?.group?.traverse((o) => {
        if (o.userData?.bauplatz !== e.id || !o.isMesh) return;
        const m = new THREE.Mesh(o.geometry, stegMat);
        o.updateWorldMatrix(true, false);
        m.applyMatrix4(o.matrixWorld);
        m.position.y += 0.06;
        m.renderOrder = 12;
        geist.add(m);
      });
    } else if (e.modell) {
      const m = baueModell(e.modell.id, e.modell.stufe);
      const g = alsGeist(m.group, geistMat);
      const h = game.landschaft?.hoeheBei?.(ort.x, ort.z);
      g.position.set(ort.x, Number.isFinite(h) ? Math.max(0, Math.min(1, h - 0.3)) : 0, ort.z);
      g.rotation.y = ort.dreh ?? 0;
      geist.add(g);
    } else if (ort.gebaeude) {
      const l = game.buildings.lage(ort.gebaeude);
      const g = alsGeist(l.mesh.clone(true), geistMat);
      g.position.set(l.x, l.y, l.z);
      g.rotation.y = l.dreh;
      if (!ort.neu) g.scale.setScalar(1.06);    // Ausbau: Huelle um das stehende Gebaeude
      geist.add(g);
    }
    // Ring auf dem Boden, damit man die Stelle auch von weitem findet
    const r = Math.max(4, (ort.breite ?? 10) * 0.6);
    const ring = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false, depthTest: false }));
    const h = game.landschaft?.hoeheBei?.(ort.x, ort.z);
    ring.position.set(ort.x, (Number.isFinite(h) ? Math.max(0, h) : 0) + 0.15, ort.z);
    ring.renderOrder = 11;
    ring.userData.ring = true;
    geist.add(ring);
    welt.add(geist);
  }

  function entferneGeist() {
    if (geist) {
      welt.remove(geist);
      geist.traverse((o) => { try { o.userData?.weg?.(); } catch { /* egal */ } });   // P60: Anstrich-Vorschau zurück
      geist.traverse((o) => { if (o.userData?.ring) o.geometry.dispose(); });
      geist = null;
    }
    game.stege?.highlight?.([]);
  }

  // Umrisse an Land fuer Versorgung und Hafenbuero, die noch kein Gebaeude haben
  function zeigeUmrisse(liste) {
    entferneUmrisse();
    umrisse = new THREE.Group();
    umrisse.name = 'bauen-umrisse';
    for (const e of liste) {
      if (e.gesperrt || !(e.art === 'versorgung' || e.key === 'hafen:buero')) continue;
      const o = e.ort?.();
      if (!o?.gebaeude || !o.neu) continue;
      const l = (o.l || 6) + 1.5, t = (o.t || 6) + 1.5;
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(l, t).rotateX(-Math.PI / 2), flaecheMat);
      fl.position.set(o.x, (o.y ?? 0.3) + 0.08, o.z);
      fl.rotation.y = o.dreh ?? 0;
      fl.renderOrder = 3;
      fl.userData.pick = { type: 'buildsite', id: e.key };
      const rand = new THREE.LineSegments(new THREE.EdgesGeometry(fl.geometry), randMat);
      fl.add(rand);
      umrisse.add(fl);
    }
    welt.add(umrisse);
  }
  function entferneUmrisse() {
    if (!umrisse) return;
    welt.remove(umrisse);
    umrisse.traverse((o) => o.geometry?.dispose());
    umrisse = null;
  }

  // Wasser- oder Staubring nach dem Bauen
  const wellen = [];
  function welle(x, z, y = 0) {
    const m = new THREE.Mesh(new THREE.RingGeometry(1, 1.6, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
    m.position.set(x, y + 0.12, z);
    m.renderOrder = 11;
    welt.add(m);
    wellen.push({ m, t: 0 });
  }

  // Gebaeude wachsen nach dem Kauf aus dem Boden
  const wachsen = [];

  const _v = new THREE.Vector3();
  // Schwebende Zeile nach dem Bauen ("+4 Plätze")
  const flieger = [];
  function fliege(text, x, y, z) {
    const f = el('div', { class: 'bau-flieger' }, text);
    root.append(f);
    flieger.push({ f, p: new THREE.Vector3(x, y + 4, z), t: 0 });
  }

  function vorschau(key) {
    const e = bau.eintraege().find((x) => x.key === key);
    if (!e) return;
    if (!bau.offen) bau.oeffnen(e.art);
    bau.reiter = e.art;
    bau.aktiv = key;
    bau.fertig = null;
    bau.meldung = '';
    bau.zeichne();
    const ort = e.ort?.();
    zeigeGeist(e, ort);
    requestAnimationFrame(() => bau.zeigeOrt(ort));
    setTimeout(() => { if (bau.aktiv === key) bau.zeigeOrt(ort); }, 380);
    game.audio?.sfx?.('klick');
    game.emit('bauen:vorschau', { key });
  }

  function kaufen(key) {
    const e = bau.eintraege().find((x) => x.key === key);
    if (!e || e.gesperrt) return;
    const geld = game.sim.state.money;
    if (e.kosten > geld) { bau.meldung = 'Dafür reicht das Geld noch nicht.'; bau.zeichne(); game.audio?.sfx?.('fehler'); return; }
    const ort = e.ort?.();
    const vorher = game.sim.state.money;
    const snap = schnappschuss(e);
    const r = e.kaufen();
    if (!r?.ok) {
      bau.meldung = r?.geldFehlt ? 'Dafür reicht das Geld noch nicht.' : 'Das geht gerade nicht.';
      bau.zeichne();
      game.audio?.sfx?.('fehler');
      return;
    }
    entferneGeist();
    bau.gefuehrt = null;
    // Zehn Sekunden lang zuruecknehmbar (Roadmap P18, Bed P7); nicht der Stufenausbau in einem Stueck
    rueck = snap && !e.endgueltig && (e.key !== 'hafen:stufe' || r.abschnitt) ? { ...snap, bis: performance.now() + RUECK_MS, name: e.name, kosten: vorher - game.sim.state.money } : null;
    if (speicher()?.sparziel === key) { speicher().sparziel = null; bau.zeigeSparziel(); }
    if (r.abschnitt) {
      // Bauabschnitt beauftragt: Baustelle zeigen, fertig wird er ueber Nacht
      game.audio?.sfx?.('bauen');
      const o = bau.baustellenOrt(bau.ausbauStand());
      if (o) { welle(o.x, o.z, o.y); fliege('Baustelle eingerichtet', o.x, o.y, o.z); bau.zeigeOrt({ x: o.x, z: o.z, breite: 30 }); }
      // ort: dorthin fliegen die Münzen aus der Kasse (P97, render/kasse.js)
      game.emit('bauen:gebaut', { key, name: e.name, kosten: vorher - game.sim.state.money || e.kosten, ort: o ? { x: o.x, y: o.y ?? 0, z: o.z } : null });
      bau.aktiv = null;
      bau.gebautSeitOffen = true;
      bau.fertig = { abschnitt: true, titel: `${e.name} beauftragt`, text: r.abschnitt < r.von
        ? 'Die Baustelle steht. Über Nacht wird gebaut, morgen früh kannst du den nächsten Abschnitt bezahlen.'
        : 'Der letzte Abschnitt läuft. Morgen früh ist der Ausbau fertig.' };
      bau.meldung = '';
      bau.zeichne();
      return;
    }
    game.audio?.sfx?.(e.key === 'hafen:stufe' ? 'stufe' : 'bauen');
    if (ort) {
      const y = Number.isFinite(game.landschaft?.hoeheBei?.(ort.x, ort.z)) ? Math.max(0, game.landschaft.hoeheBei(ort.x, ort.z)) : 0;
      welle(ort.x, ort.z, y);
      const text = e.nachruesten || e.ueberlauf || e.art === 'deko' ? e.kurz : e.art === 'steg' ? (e.plaetzeNeu === 1 ? '+1 Liegeplatz' : `+${e.plaetzeNeu} Liegeplätze`) : e.art === 'versorgung' && e.wunsch !== 'strom' ? `${WUNSCH_KURZ[e.id]} für ${e.nutzen[0].match(/\d+/)?.[0] ?? ''} Boote` : e.name;
      fliege(text, ort.x, y, ort.z);
      if (ort.gebaeude && ort.neu) {
        const it = game.buildings.items.find((i) => i.id === ort.gebaeude);
        if (it?.mesh.parent) { it.mesh.scale.set(1, 0.01, 1); wachsen.push({ m: it.mesh, t: 0 }); }
      }
    }
    game.emit('bauen:gebaut', { key, name: e.name, kosten: vorher - game.sim.state.money || e.kosten, ort: ort ? { x: ort.x, y: ort.y ?? 0, z: ort.z } : null });
    // Kleine Karte bleibt stehen, damit das neue Bauwerk sichtbar bleibt
    bau.aktiv = null;
    bau.gebautSeitOffen = true;   // Schließen lässt die Kamera beim Neuen (ort.js)
    bau.fertig = { name: e.name, text: e.fertigText ?? (e.ueberlauf ? `${e.plaetzeNeu} Muringbojen liegen ${gewaesserIm()}. Kleine Boote können dort festmachen, ohne Strom und Wasser.` : e.art === 'steg' && !e.nachruesten ? `${e.plaetzeNeu === 1 ? 'Ein neuer Liegeplatz ist' : `${e.plaetzeNeu} neue Liegeplätze sind`} frei.` : e.nutzen[0] ?? ''), ...(e.fertigTitel ? { titel: e.fertigTitel } : {}) };
    bau.meldung = '';
    bau.zeichne();
  }

  function zeichneVorschau(e, geld) {
    const b = bau.bedarf();
    let bedarfText = null;
    if (e.bedarf) {
      bedarfText = e.bedarf();
    } else if (e.art === 'steg' && (b.weg || b.plaetze)) {
      bedarfText = b.weg ? (b.weg === 1 ? 'Zuletzt ist 1 Boot weitergefahren, ohne anzulegen.' : `Zuletzt sind ${b.weg} Boote weitergefahren, ohne anzulegen.`) : `Abends waren ${b.belegt} von ${b.plaetze} Gastplätzen belegt.`;
    } else if (e.wunsch && b.offen[e.wunsch]) {
      bedarfText = b.offen[e.wunsch] === 1 ? `Zuletzt wollte 1 Gast ${WUNSCH[e.wunsch]} und bekam es nicht.` : `Zuletzt wollten ${b.offen[e.wunsch]} Gäste ${WUNSCH[e.wunsch]} und bekamen es nicht.`;
    } else if (e.wunsch && e.art === 'versorgung' && b.abend) {
      bedarfText = 'Zuletzt hat das hier niemandem gefehlt.';
    }
    // Stufenausbau baut Stege um: wer auf wegfallenden Plaetzen liegt, reist ab oder zieht um (sim.stageUpPreview)
    const umbau = e.key === 'hafen:stufe' ? umbauText(game.sim.stageUpPreview?.()) : null;
    const teuer = e.kosten > geld;
    const knopf = e.gesperrt
      ? el('button', { type: 'button', class: 'hud-btn bau-ja', disabled: true }, e.gesperrt[0].toUpperCase() + e.gesperrt.slice(1))
      : teuer
        ? el('button', { type: 'button', class: 'hud-btn bau-ja', disabled: true }, `Noch ${euro(e.kosten - geld)} sparen`)
        : el('button', { type: 'button', class: `hud-btn bau-ja${bau.gefuehrt === e.key ? ' bau-leuchtet' : ''}`, onclick: () => kaufen(e.key) }, kreativ() ? (e.knopf ?? 'Bauen') : `${e.knopf ?? 'Bauen'} für ${euro(e.kosten)}`);
    const geschenkText = bau.gefuehrt === e.key
      ? `Dein erstes Bauwerk: Das Geld dafür (${euro(speicher()?.geschenk || e.kosten)}) ist geschenkt und liegt schon in der Kasse. Bestätige mit „Bauen für ${euro(e.kosten)}“.`
      : null;
    bau.fuelle(
      el('div', { class: 'bau-kopf' },
        el('h2', {}, e.name),
        el('span', { class: 'bau-kasse' }, kasseText(geld))),
      geschenkText ? el('p', { class: 'bau-geschenk', role: 'status' }, geschenkText) : null,
      e.auswahl ? auswahlZeile(e) : null,
      el('ul', { class: 'bau-nutzen' }, e.nutzen.map((t) => el('li', {}, t))),
      e.fortschritt ? el('div', { class: 'bau-fortschritt' }, e.fortschritt.map((f) =>
        el('div', { class: 'bau-balken-zeile' },
          el('span', {}, `${f.name}: ${f.text}`),
          el('span', { class: 'bau-balken' }, el('span', { style: `width:${Math.min(100, Math.round((f.ist / f.soll) * 100))}%` }))))) : null,
      bedarfText ? el('p', { class: 'bau-bedarf' }, bedarfText) : null,
      umbau ? el('p', { class: 'bau-bedarf bau-umbau' }, umbau) : null,
      e.warnung ? el('p', { class: 'bau-bedarf bau-endgueltig', role: 'note' }, e.warnung) : null,
      el('p', { class: 'bau-preis' }, kreativ() ? 'Kostenlos im Kreativmodus.' : preisZeile(e, geld, teuer)),
      bau.meldung ? el('p', { class: 'card-note', role: 'status' }, bau.meldung) : null,
      teuer && !e.gesperrt ? el('button', { type: 'button', class: `bau-spar${speicher()?.sparziel === e.key ? ' an' : ''}`, 'aria-pressed': speicher()?.sparziel === e.key ? 'true' : 'false', onclick: () => bau.setzeSparziel(e.key) },
        speicher()?.sparziel === e.key ? `Sparziel gemerkt (${wort('tippen', 'klicken')} zum Lösen)` : 'Als Sparziel merken') : null,
      el('div', { class: 'card-actions' },
        knopf,
        el('button', { type: 'button', class: 'hud-btn', onclick: () => { bau.aktiv = null; bau.meldung = ''; entferneGeist(); bau.zeichne(); requestAnimationFrame(bau.uebersicht); game.audio?.sfx?.('abbrechen'); } }, 'Zurück')),
    );
  }

  // Preis; beim Ausbau in Abschnitten auch der Gesamtpreis (W2-16, Welle 1 bauen C1)
  function preisZeile(e, geld, teuer) {
    const ab = e.gesamt && e.key === 'hafen:stufe' ? bau.ausbauStand() : null;
    const teil = ab ? ` (Abschnitt ${Math.min(ab.n, ab.fertig + 1)} von ${ab.n}, zusammen ${euro(e.gesamt)})` : '';
    return teuer || e.gesperrt ? `Preis ${euro(e.kosten)}${teil}` : `Preis ${euro(e.kosten)}${teil}, danach in der Kasse ${euro(geld - e.kosten)}`;
  }

  // Auswahl in der Vorschau (P60 Anstrich: Farbe), Tippen zeigt sie gleich im Hafen
  function auswahlZeile(e) {
    const a = e.auswahl;
    const wert = a.wert();
    return el('div', { class: 'bau-auswahl', role: 'radiogroup', 'aria-label': a.titel },
      ...a.optionen.map((o) => el('button', { type: 'button', class: 'bau-farbe', role: 'radio', 'data-farbe': o.id,
        'aria-checked': o.id === wert ? 'true' : 'false', title: o.name,
        onclick: () => { a.setze(o.id); game.audio?.sfx?.('klick'); const n = bau.eintraege().find((x) => x.key === e.key); if (n) { zeigeGeist(n, n.ort?.()); bau.zeichne(); } } },
        el('span', { class: 'bau-farbe-punkt', style: `background:${o.farbe}` }), el('span', { class: 'bau-farbe-name' }, o.name))));
  }
  // Karte "ist gebaut" mit "Weiter bauen", "Fertig" und Rückgängig (zeichnet liste.js zeichne())
  // Ein Doppelklick auf "Bauen für …" traf früher mit dem zweiten Klick "Rückgängig" oder "Weiter bauen"
  // (Welle 1 wirtschaft B1): Die Knöpfe der Fertig-Karte nehmen erst nach SPERRE_MS Klicks an.
  const SPERRE_MS = 450;
  let fertigSeit = 0;
  let fertigVon = null;
  const nachSperre = (fn) => (ev) => { if (performance.now() - fertigSeit < SPERRE_MS) { ev?.preventDefault?.(); return; } fn(ev); };
  function zeichneFertig(geld) {
    if (fertigVon !== bau.fertig) { fertigVon = bau.fertig; fertigSeit = performance.now(); }
    bau.fuelle(
      el('div', { class: 'bau-kopf' }, el('h2', {}, bau.fertig.titel ?? `${bau.fertig.name} ist gebaut`), el('span', { class: 'bau-kasse' }, kasseText(geld))),
      bau.fertig.text ? el('p', { class: 'bau-fertig' }, bau.fertig.text) : null,
      el('div', { class: 'card-actions' },
        el('button', { type: 'button', class: 'hud-btn bau-ja', onclick: nachSperre(() => { bau.fertig = null; rueck = null; bau.zeichne(); requestAnimationFrame(bau.uebersicht); }) }, 'Weiter bauen'),
        el('button', { type: 'button', class: 'hud-btn', onclick: nachSperre(() => bau.schliessen()) }, 'Fertig')),
      rueck ? el('button', { type: 'button', class: 'bau-rueck', onclick: nachSperre(zuruecknehmen) }, rueckText()) : null,
    );
  }

  // Takt (index.js): Puls des Geists, Wellen, wachsende Gebäude, Flugzeilen. Läuft auch in der Pause.
  function effekteTakt(dt, jetzt) {
    const puls = 0.5 + 0.5 * Math.sin(jetzt / 280);
    geistMat.opacity = 0.35 + 0.25 * puls;
    stegMat.opacity = 0.4 + 0.3 * puls;
    if (geist) geist.traverse((o) => { if (o.userData?.ring) o.scale.setScalar(1 + 0.06 * puls); });
    for (let i = wellen.length - 1; i >= 0; i--) {
      const w = wellen[i];
      w.t += dt;
      const s = 1 + w.t * 14;
      w.m.scale.set(s, 1, s);
      w.m.material.opacity = Math.max(0, 0.9 - w.t * 0.9);
      if (w.t > 1) { welt.remove(w.m); w.m.geometry.dispose(); w.m.material.dispose(); wellen.splice(i, 1); }
    }
    for (let i = wachsen.length - 1; i >= 0; i--) {
      const w = wachsen[i];
      w.t = Math.min(1, w.t + dt / 0.8);
      const p = w.t, s = 1 + 2.2 * Math.pow(p - 1, 3) + 1.2 * Math.pow(p - 1, 2);
      w.m.scale.set(1, Math.max(0.01, s), 1);
      if (w.t >= 1) { w.m.scale.set(1, 1, 1); wachsen.splice(i, 1); }
    }
    const c = game.canvas.getBoundingClientRect();
    for (let i = flieger.length - 1; i >= 0; i--) {
      const f = flieger[i];
      f.t += dt;
      _v.copy(f.p).project(rig.camera);
      let sx = (_v.x + 1) / 2 * c.width, sy = (1 - _v.y) / 2 * c.height - f.t * 40;
      // Im Bild bleiben: unter der oberen Leiste, ueber einer Karte unten, nicht ueber den Rand
      const w = f.f.offsetWidth, h = f.f.offsetHeight;
      const oben = (document.getElementById('hud-top')?.getBoundingClientRect().bottom ?? c.top) - c.top + 8 + h;
      const k = card.hidden ? null : card.getBoundingClientRect();
      const unten = k && k.width >= c.width * 0.6 ? k.top - c.top - 8 : c.height - 8;
      sy = Math.max(oben, Math.min(unten, sy));
      sx = Math.max(w / 2 + 8, Math.min(c.width - w / 2 - 8, sx));
      f.f.style.transform = `translate(-50%, -100%) translate(${Math.round(sx)}px, ${Math.round(sy)}px)`;
      f.f.style.opacity = String(Math.max(0, Math.min(1, 2.2 - f.t)));
      if (f.t > 2.2) { f.f.remove(); flieger.splice(i, 1); }
    }
  }
  Object.assign(bau, { geistMat, ersetze, schnappschuss, rueckRest, rueckText, zuruecknehmen, alsGeist, zeigeGeist, entferneGeist, zeigeUmrisse, entferneUmrisse, welle, fliege, vorschau, kaufen, zeichneVorschau, auswahlZeile, zeichneFertig, effekteTakt });
}
