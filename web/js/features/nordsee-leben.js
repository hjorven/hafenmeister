// Hafenleben der Kutter (Roadmap P89, docs/nordsee.md Abschnitt "Eigenes Hafenleben"). Nur Bild und Ton,
// keine Regeln und kein Geld: Pacht der Fischer, Balancing und Zeitraffer bleiben gleich.
//
// Fang mit Folge (beide Reviere): Kutter laufen auf Fangfahrt (sim.js planFishing, ECONOMY.fangfahrt) hinaus
// bis aus dem Bild (bridge.js schickt sie wie einen Törn über einen Seezugang). Kommen sie zurück, kreist ein
// Möwenschwarm über ihnen (game.hafengesten.begleite). Nach dem Festmachen kommen Leute aus dem Ort zum Kutter
// (Fisch frisch vom Kutter, an der Nordsee Krabben), mit Fischhalle und Räucherei gehen ein paar dorthin.
//
// Nordsee-Feste: Am Krabbenfest bleiben die Kutter im Hafen und sind über die Toppen geflaggt. Am Kutterkorso
// laufen alle Kutter mittags kurz nacheinander aus, fahren geschmückt ihre Runden vor dem Hafen und kommen
// am Nachmittag zurück (Hook 'arrivals' nach planFishing; die Fangfahrt fällt an diesem Tag aus).
//
// Schnittstelle zum Prüfen: game.nordseeLeben = { geschmueckt(), korsoHeute(), fangZurueck() }
//   geschmueckt()  ids der Kutter mit Flaggenleine
//   korsoHeute()   true am Kutterkorso (Nordsee)
//   fangZurueck(id) wie die Rückkehr von der Fangfahrt (Möwen, Leute), zum Ausprobieren
import { regelnBereit } from './regeln-bereit.js';

// Kutterkorso: Auslaufen ab diesem Tagesanteil, je Kutter so viel später, zurück ab diesem Anteil
const KORSO = { raus: 0.4, abstand: 0.012, zurueck: 0.6 };
const FLAGGEN = ['#d8443a', '#f2c14e', '#2f6f8f', '#f4f1ea', '#4f8a4b', '#e47a3c', '#1f2f4f'];

export async function init(game) {
  game.nordseeLeben = { geschmueckt: () => [], korsoHeute: () => false, fangZurueck: () => false };
  // Austernfischer im Watt (nur Bild und Ton, render/austernfischer.js); ohne Szene (Werkzeuge) nicht
  if (game.scene) import('../render/austernfischer.js').then((m) => m.init(game)).catch((e) => console.warn('Austernfischer', e));
  let api;
  try { api = await regelnBereit(game); } catch { return; }
  const st = () => api.state;
  const ctx = () => api.ctx;
  const nordsee = () => st()?.region === 'nordsee';
  const festHeute = () => game.events?.current?.id ?? null;
  const korsoHeute = () => nordsee() && festHeute() === 'kutterkorso';
  const geschmueckterTag = () => nordsee() && (festHeute() === 'kutterkorso' || festHeute() === 'krabbenfest');

  // Fest vergebene Kutter (Fischerplätze), in der Reihenfolge der Plätze
  const kutter = () => {
    const s = st(), c = ctx();
    if (!s || !c) return [];
    return Object.values(s.boats).filter((b) => b?.stationed && b.status === 'moored' && !b.dauer
      && c.typeById[b.typeId]?.kind === 'fischer' && c.berthById[b.berthId]?.reserved)
      .sort((a, b) => String(a.berthId).localeCompare(String(b.berthId), 'de', { numeric: true }));
  };

  // ------------------------------------------------------------ Kutterkorso und Krabbenfest (Regeln ohne Geld)
  api.addHook('arrivals', ({ state, ctx: c }) => {
    if (state.region !== 'nordsee') return;
    const fest = festHeute();
    if (fest !== 'kutterkorso' && fest !== 'krabbenfest') return;
    const L = c.rules.dayLength;
    kutter().forEach((b, i) => {
      // Krabbenfest: die Kutter liegen geschmückt im Hafen; Korso: alle hinaus, einer nach dem anderen
      if (fest === 'krabbenfest') { if (b.trip?.fang) b.trip = null; return; }
      b.trip = { out: Math.round((KORSO.raus + i * KORSO.abstand) * L), back: Math.round((KORSO.zurueck + i * KORSO.abstand) * L), away: false, korso: true };
    });
  });

  // ------------------------------------------------------------ Flaggenleine über die Toppen
  const THREE = game.THREE;
  const geschmueckt = new Map();     // id -> Gruppe am Bootsmodell
  function flaggenleine(anim) {
    if (!THREE) return null;
    const L = anim.info?.length ?? 8;
    const h = Math.max(3.2, Math.min(7, (anim.info?.airDraft ?? 4.5)));
    const g = new THREE.Group();
    g.name = 'korso-flaggen';
    const bug = new THREE.Vector3(L * 0.5, 1.1, 0), top = new THREE.Vector3(L * 0.06, h, 0), heck = new THREE.Vector3(-L * 0.48, 1.3, 0);
    const punkte = [];
    for (const [a, b] of [[bug, top], [top, heck]]) {
      for (let k = 0; k < 10; k++) punkte.push(a.clone().lerp(b, k / 10));
    }
    punkte.push(heck.clone());
    g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(punkte), new THREE.LineBasicMaterial({ color: '#4a4540' })));
    // Signalflaggen als kleine Dreiecke an der Leine
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.32, 0, 0, 0.12, -0.42, 0], 3));
    geo.computeVertexNormals();
    punkte.forEach((p, i) => {
      if (i === 0 || i === punkte.length - 1) return;
      const m = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color: FLAGGEN[i % FLAGGEN.length], side: THREE.DoubleSide }));
      m.position.copy(p);
      m.rotation.y = Math.PI / 2;
      g.add(m);
    });
    return g;
  }
  function schmuecke() {
    const soll = geschmueckterTag() ? new Set(kutter().map((b) => b.id)) : new Set();
    for (const [id, g] of geschmueckt) {
      if (soll.has(id) && g.parent) continue;
      g.parent?.remove(g);
      geschmueckt.delete(id);
    }
    for (const id of soll) {
      if (geschmueckt.has(id)) continue;
      const anim = game.boatView?.boot?.(id);
      const model = anim?.model ?? anim?.group;
      if (!model) continue;
      const g = flaggenleine(anim);
      if (!g) continue;
      model.add(g);
      geschmueckt.set(id, g);
    }
  }
  game.uiTakt(() => schmuecke(), { alle: 1.5 });
  for (const ev of ['event:start', 'event:end', 'boat:moored', 'sim:dayStart']) game.on(ev, () => setTimeout(schmuecke, 50));

  // ------------------------------------------------------------ Fang mit Folge
  const ortVon = (id) => () => {
    const anim = game.boatView?.boot?.(id);
    const p = (anim?.model ?? anim?.group)?.position;
    return p ? { x: p.x, y: (p.y ?? 0) + 2, z: p.z } : null;
  };
  const wartetAufKai = new Set();    // Kutter mit Fang, die gleich festmachen
  function fangZurueck(id) {
    if (!game.boatView?.boot?.(id)) return false;
    game.hafengesten?.begleite?.(ortVon(id), { anzahl: 6 + Math.floor(Math.random() * 4), dauer: 45 });
    wartetAufKai.add(String(id));
    return true;
  }
  game.on('dauer:einlaufen', (d) => {
    if (!d?.fang) return;
    // Das Bootsmodell entsteht im selben Ereignis (render/boat-view.js), darum kurz danach
    setTimeout(() => fangZurueck(d.id), 100);
  });
  game.on('boat:moored', (d) => {
    const id = String(d?.id);
    if (!wartetAufKai.has(id)) return;
    wartetAufKai.delete(id);
    // Leute kommen zum Kutter: Fisch frisch vom Kutter, an der Nordsee Krabben
    const n = nordsee() ? 7 : 5;
    game.people?.versammeln?.({ x: d.x, z: d.z, anzahl: n, dauer: 60 });
    // Mit Fischhalle und Räucherei: ein paar gehen dorthin (ohne den Bau kommt niemand)
    game.people?.besucher?.('fischhalle', 3);
    game.people?.besucher?.('raeucherei', 2);
  });

  // Kutter tuckert beim Auslaufen auf Fangfahrt oder zum Korso, wenn er nah im Bild ist
  game.on('dauer:auslaufen', (d) => {
    if (!d?.fang && !d?.korso) return;
    setTimeout(() => {
      const anim = game.boatView?.boot?.(d.id);
      const p = (anim?.model ?? anim?.group)?.position;
      if (!p || (game.boatAnim?.imBild && !game.boatAnim.imBild(p.x, p.z, 6))) return;
      game.emit('sound', { name: 'kutter', volume: 0.7 });
    }, 300);
  });

  game.nordseeLeben = {
    geschmueckt: () => [...geschmueckt.keys()],
    korsoHeute,
    fangZurueck,
  };
}
