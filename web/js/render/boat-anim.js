// Schiffsanimationen fuer alle Groessen: Schaukeln, Fahren auf einem Kurs, Segel bergen und setzen,
// Fender, Anlegen mit fliegenden Leinen, Ablegen (rueckwaerts aus der Box oder seitlich vom Kai),
// Warten vor den Stegen, Bugwelle und Kielwasser, Querstrahlruder-Schaum bei grossen Schiffen.
//
// Schnittstelle und Beispiele: docs/schiffsanimationen.md
//
// Kurz:
//   import { addBoat, berthFromPlatz } from '../boat-anim.js';
//   const a = addBoat(game, gruppe);              // gruppe: THREE.Group, Bug zeigt nach lokal +x
//   await a.sailTo([{ x, z }, ...]);              // Kurs abfahren
//   await a.dock(berthFromPlatz(platz, stufe));   // anlegen, Leinen fest
//   await a.undock([{ x, z }, ...], { remove: true });
//
// Das Modul rechnet ohne Speicheranforderungen pro Bild (wichtig fuer Handys) und haengt sich mit
// einem einzigen game.onTick an die Spielschleife.
import * as THREE from 'three';
import { Engstellen, wartePlatz } from './boat-channel.js';
import { seeEngen } from './see-engen.js';
import { liegeGeometrie, liegeVersatz } from '../data/liegelage.js';
import { ECONOMY } from '../data/economy.js';
import {
  SegelRegel, HAFEN_ABSTAND_M, scheinWind, baumWinkel, fockWinkel, kraengungsFaktor, kurvenNeigung, flaggenWinkel, leeSeite,
  KREUZ_GRAD, FLAUTE_UNTER, polare, segelHoehe, kraengungsGrenze, schlagKurs, segelVorrang,
} from './segeln.js';
import { Kreuzen, kreuzBreite, kreuzEnde, WENDE_PAUSE_S } from './kreuzen.js';

const U = 0.62;               // Meter je Planeinheit (wie main.js und harbor.js)
const TAU = Math.PI * 2;

// Fahrverhalten und Seegang je Groesse. Geschwindigkeiten in m/s Spielzeit.
export const SIZES = {
  S:   { cruise: 2.4, harbor: 1.5, accel: 0.8,  turn: 1.1,  heave: 0.10, roll: 0.10,  pitch: 0.05,  period: 2.4, trim: 0.06 },
  M:   { cruise: 2.8, harbor: 1.5, accel: 0.6,  turn: 0.75, heave: 0.09, roll: 0.065, pitch: 0.035, period: 3.0, trim: 0.05 },
  L:   { cruise: 3.2, harbor: 1.4, accel: 0.45, turn: 0.5,  heave: 0.08, roll: 0.045, pitch: 0.025, period: 3.8, trim: 0.03 },
  XL:  { cruise: 3.4, harbor: 1.2, accel: 0.25, turn: 0.25, heave: 0.06, roll: 0.02,  pitch: 0.012, period: 5.0, trim: 0.0 },
  XXL: { cruise: 3.8, harbor: 1.0, accel: 0.12, turn: 0.12, heave: 0.04, roll: 0.008, pitch: 0.005, period: 7.0, trim: 0.0 },
};

const BOX_KINDS = new Set(['box', 'finger']);

function sizeFor(length) {
  if (length <= 6) return 'S';
  if (length <= 9) return 'M';
  if (length <= 14) return 'L';
  if (length <= 40) return 'XL';
  return 'XXL';
}

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = (t) => t * t * (3 - 2 * t);
// 0 bis 1 mit kleinem Ueberschwingen am Ende (Leine federt beim Dichtholen nach)
// Alle Leinen dicht (ohne neue Funktion je Aufruf, lodRuhig laeuft jedes Bild)
function alleStraff(lines) { for (const l of lines) if ((l.straff ?? 1) < 1) return false; return true; }
const easeOutBack = (t) => { const c = 1.4; const u = t - 1; return 1 + (c + 1) * u * u * u + c * u * u; };
const wrapAngle = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
const approach = (v, target, step) => (v < target ? Math.min(v + step, target) : Math.max(v - step, target));
const GRAD = Math.PI / 180;

// ---------------------------------------------------------------------------------------------
// Liegeplatz aus harbor.js umrechnen

/**
 * Wandelt einen Eintrag aus HAFEN.plaetze (web/js/data/harbor.js) in einen Liegeplatz fuer dock().
 * hafen (optional, das HAFEN-Objekt) bestimmt bei Laengsseits-Plaetzen, auf welcher Seite der Steg liegt.
 */
export function berthFromPlatz(platz, stufe, hafen) {
  const lagen = platz.lage ?? {};
  const lage = lagen[stufe] ?? lagen[String(stufe)] ?? Object.values(lagen).at(-1);
  if (!lage) throw new Error(`Liegeplatz ${platz.id} hat keine Lage`);
  const [px, py, deg] = lage;
  const heading = (deg * Math.PI) / 180;
  const berth = {
    id: platz.id,
    x: px * U,
    z: -py * U,
    heading,
    kind: platz.art ?? 'box',
    length: (platz.laenge ?? 10) * U,
    width: (platz.breite ?? 5) * U,
    side: 1,
  };
  if (hafen && !BOX_KINDS.has(berth.kind)) {
    const side = sideFromStege(hafen, stufe, platz.steg, px, py, heading);
    if (side) berth.side = side;
  }
  // Genaue Lage je Bootsgroesse (data/liegelage.js): Bug vor dem Steg, Bordwand an der Stegkante,
  // eigener Abschnitt am Steg. finalPose rechnet damit.
  if (hafen) {
    try { berth.liege = liegeGeometrie(hafen, stufe).get(platz.id) ?? null; } catch { berth.liege = null; }
  }
  return berth;
}

// Naechster Punkt auf den Steglinien derselben Stufe: liegt er rechts vom Bug, ist side = +1 (Steuerbord).
function sideFromStege(hafen, stufe, steg, px, py, heading) {
  const st = hafen.stufen?.[stufe] ?? hafen.stufen?.[String(stufe)];
  if (!st?.stege) return 0;
  let best = Infinity, qx = 0, qy = 0;
  const lines = st.stege.filter((s) => s.steg === steg);
  for (const s of lines.length ? lines : st.stege) {
    const p = s.punkte ?? [];
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1];
      const dx = bx - ax, dy = by - ay;
      const l2 = dx * dx + dy * dy || 1;
      const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
      const cx = ax + dx * t, cy = ay + dy * t;
      const d = (cx - px) ** 2 + (cy - py) ** 2;
      if (d < best) { best = d; qx = cx; qy = cy; }
    }
  }
  if (best === Infinity) return 0;
  // in Weltkoordinaten: x = x * U, z = -y * U; Steuerbord = (sin h, cos h)
  const wx = (qx - px) * U, wz = -(qy - py) * U;
  const dot = wx * Math.sin(heading) + wz * Math.cos(heading);
  return dot >= 0 ? 1 : -1;
}

function normBerth(b) {
  return {
    id: b.id,
    x: b.x, z: b.z,
    heading: b.heading ?? 0,
    kind: b.kind ?? 'box',
    length: b.length ?? 8,
    width: b.width ?? 4,
    side: b.side === -1 || b.side === 'port' ? -1 : 1,
    deck: b.deck ?? (b.kind === 'kai' || b.kind === 'pier' ? 1.5 : b.kind === 'buoy' ? 0.25 : 0.86),
    bollards: b.bollards,
    liege: b.liege ?? null,
    abstand: b.abstand,
    paeckchen: b.paeckchen,
    innenBoot: b.innenBoot,
    kreis: b.kreis,
  };
}

// ---------------------------------------------------------------------------------------------
// Benannte Teile im Modell

function collectParts(model) {
  const parts = {
    sails: [], booms: [], covers: [], fenders: [], flags: [], radars: [],
    spinners: [], oars: [], smoke: [], cleats: {}, ownWake: false,
  };
  const taken = new Map();
  const RE = /^(sail|boom|cover|fender|flag|radar|prop|paddle|oar|smoke)/;
  model.traverse((o) => {
    const n = (o.name || '').toLowerCase();
    if (!n || o === model) return;
    // Teil in einem gleichartigen Teil (z. B. Mesh 'fender' in Gruppe 'fenders') nicht doppelt bewegen;
    // Segel im Baum ('sail-main' in 'boom') werden dagegen beide erfasst
    const cat = n.match(RE)?.[1];
    for (let p = o.parent; cat && p && p !== model; p = p.parent) if (taken.get(p) === cat) return;
    if (cat) taken.set(o, cat);
    const rec = { o, s: o.scale.clone(), r: o.rotation.clone(), p: o.position.clone() };
    // Segel, die geborgen gebaut wurden (L-Modelle stauchen sie dafür auf 0), haben gesetzt das Maß 1:
    // sonst bliebe ein gesetztes Segel unsichtbar (W2-04)
    if (n.startsWith('sail')) for (const k of ['x', 'y', 'z']) if (!(Math.abs(rec.s[k]) > 1e-3)) rec.s[k] = 1;
    if (n.startsWith('sail')) parts.sails.push(rec);
    else if (n.startsWith('boom')) parts.booms.push(rec);
    else if (n.startsWith('cover')) parts.covers.push(rec);
    else if (n.startsWith('fender')) parts.fenders.push(rec);
    else if (n.startsWith('flag')) parts.flags.push(rec);
    else if (n.startsWith('radar')) parts.radars.push(rec);
    else if (n.startsWith('prop') || n.startsWith('paddle')) parts.spinners.push(rec);
    else if (n.startsWith('oar')) { rec.side = n.includes('stb') ? -1 : 1; parts.oars.push(rec); }
    else if (n.startsWith('smoke')) parts.smoke.push(rec);
    else if (n === 'wake' || n.startsWith('wake-')) parts.ownWake = true;
    else if (n.startsWith('cleat')) parts.cleats[n] = o;
  });
  return parts;
}

// ---------------------------------------------------------------------------------------------
// Gemeinsame Geometrien (einmal je Spiel)

function makeWakeGeometry() {
  // V-foermige Heckwelle: Spitze am Bug (0,0), Arme nach hinten bis x = -1, z = +-1.
  // Dazu ein Streifen Schraubenwasser in der Mitte. Vierte Farbkomponente = Deckkraft.
  const pos = [], col = [], idx = [];
  const add = (x, z, a) => { pos.push(x, 0, z); col.push(1, 1, 1, a); return pos.length / 3 - 1; };
  const arm = (s) => {
    const a0 = add(0.02, s * 0.05, 0.9), a1 = add(0.0, s * 0.16, 0.9);
    const b0 = add(-1.0, s * 0.92, 0.0), b1 = add(-1.0, s * 1.0, 0.0);
    // Dreiecke muessen von oben gesehen gegen den Uhrzeigersinn laufen (Vorderseite nach oben),
    // sonst schneidet die Grafik sie weg: der gespiegelte Backbord-Arm braucht die umgekehrte Reihenfolge.
    if (s > 0) idx.push(a0, b0, a1, a1, b0, b1);
    else idx.push(a0, a1, b0, a1, b1, b0);
  };
  arm(1); arm(-1);
  const c0 = add(-0.45, 0.12, 0.7), c1 = add(-0.45, -0.12, 0.7);
  const c2 = add(-1.05, 0.28, 0.0), c3 = add(-1.05, -0.28, 0.0);
  idx.push(c0, c1, c2, c1, c3, c2);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  return g;
}

function defaultShelter(x, z) {
  // Ostsee nordlich der Nehrung (Platzhalter-Landschaft): voller Seegang, Binnensee geschuetzt.
  return z < -186 * U ? 1 : 0.4;
}

// ---------------------------------------------------------------------------------------------
// Verwaltung je Spiel

class BoatAnimManager {
  constructor(game) {
    this.game = game;
    this.boats = new Set();
    this.absprachen = new Map();                      // Begegnung zweier Boote: wer faehrt (vorfahrt)
    this.hindernisse = new Set();                     // fremde Schiffe (Besuchsschiffe der Services)
    this.router = null;                               // (boat, ziel) => { punkte, engstellen }, setzt boat-view.js
    this.frei = null;                                 // (x, z, r) => true, wenn dort freies Wasser ist
    // (x, z) => true, wenn dort Wasser ist (genau aus dem Gelaende, sonst aus der Karte)
    this.wasser = (x, z) => {
      const ls = this.game.landscape;
      if (ls?.istWasser) return ls.istWasser(x, z);
      return this.frei ? this.frei(x, z, 0, 0.15) : true;
    };
    this.sicht = null;                                // (a, b, r, t) => true, wenn die Strecke a-b frei ist
    this.engstellen = new Engstellen(3);              // Einbahn-Freigabe in engen Durchfahrten
    this.sea = 0.25;                                  // 0 = glatt, 1 = Sturm
    this.wind = { from: (250 * Math.PI) / 180, strength: 0.5 };  // aus Westsuedwest
    this.shelter = defaultShelter;                    // (x, z) => 0..1, Landschaft darf ersetzen
    this.anlegeFaktor = null;                         // (info, berth) => Tempo-Faktor beim Anlegen (Wind P34)
    this.frame = 0;
    this.lowPower = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

    this.root = new THREE.Group();
    this.root.name = 'boat-anim';
    game.scene.add(this.root);

    this.lineMat = new THREE.LineBasicMaterial({ color: '#f1e7d0' });
    this.wakeGeo = makeWakeGeometry();
    this.wakeMat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false,
    });
    this.foamGeo = new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2);
    // Wurfknoten am Ende einer fliegenden Leine (P96, V09): ein paar Pixel gross, damit man den Wurf sieht
    this.knotenGeo = new THREE.SphereGeometry(1, 8, 6);
    this.knotenMat = new THREE.MeshBasicMaterial({ color: '#efe2bd' });
    this.meterJePx = 0.05;
    this.foamMat = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false });

    game.onTick((dt) => this.tick(dt));
  }

  // Sichtbarer Ausschnitt der Kamera, fuer Start und Ziel ausserhalb des Bildes und den Zeitraffer
  updateView() {
    const cam = this.game.camera?.camera;
    if (!cam) { this.view = null; return; }
    cam.updateMatrixWorld();
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    (this.view ||= new THREE.Frustum()).setFromProjectionMatrix(_pm);
  }

  /** Liegt ein Kreis (x, z, r) ganz oder teilweise im Bild? Ohne Kamera immer true. */
  inView(x, z, r = 5) {
    if (!this.view) return true;
    _sph.center.set(x, 1, z);
    _sph.radius = r + 2;
    return this.view.intersectsSphere(_sph);
  }

  // Verkehr: Boote halten Abstand. Wer hinter einem anderen in dieselbe Richtung faehrt, bremst.
  // Liegt etwas im Weg (entgegenkommend, querend oder still), weicht das Boot seitlich aus
  // (entgegen: beide nach Steuerbord) und wird langsamer. Wer naeher am Ziel ist, hat Vorfahrt.
  traffic(dt) {
    const list = [];
    for (const b of this.boats) {
      if (b.model.visible === false) continue;
      list.push(b);
    }
    const andere = list.concat([...this.hindernisse].filter((h) => h.aktuell()));
    for (const b of list) {
      const mv = b.movingTask();
      if (!mv || b.ghost > 0) {
        b.yieldF = 1;
        b.laneWant = 0;
        b.room = Infinity;
        b.ghost = Math.max(0, b.ghost - dt);
        continue;
      }
      let y = 1, lane = 0, room = Infinity, hinderer = null, hGap = Infinity;
      let folgtWarter = false;
      for (const o of andere) {
        if (o === b) continue;
        const hit = b.blockedBy(o);
        if (!hit) continue;
        // Schon tief ineinander (nach einem Durchlass, beim Einblenden): nicht mehr aufeinander warten,
        // sonst stehen beide fuer immer und die ganze Abendschlange dahinter (Pulk Stufe 5, Offene Bucht)
        if (!(o instanceof Hindernis) && hit.gap < -0.5 * Math.min(b.info.length, o.info.length)) continue;
        // nie in ein anderes Boot hineinfahren, auch mit Vorfahrt nicht (Platz bis zum anderen Rumpf)
        if (hit.frueh) { if (Math.abs(hit.lane) > Math.abs(lane)) lane = hit.lane; continue; }
        if (hit.lane === 0 && o.warteSpur) folgtWarter = true;
        room = Math.min(room, hit.gap);
        if (hit.gap < hGap) { hGap = hit.gap; hinderer = o; }
        if (o.movingTask() && o.ghost <= 0 && o.blockedBy(b) && this.vorfahrt(b, o)) {
          // beide stehen sich im Weg: wer Vorfahrt hat, faehrt und weicht dabei aus, das andere wartet
          if (hit.lane && Math.abs(hit.lane) > Math.abs(lane)) lane = hit.lane;
          continue;
        }
        y = Math.min(y, hit.y);
        if (hit.lane && Math.abs(hit.lane) > Math.abs(lane)) lane = hit.lane;
      }
      // Wer vor einer Engstelle auf Freigabe wartet (und wer hinter ihm ansteht), haelt sich rechts am
      // Rand: die Mitte bleibt frei fuer den Konvoi, der herauskommt. Sonst stand die Schlange der
      // Einlaufenden genau im Weg der Auslaufenden (Kueste 14, Stufe 5 und 6).
      b.warteSpur = b.state !== 'leaving' && (b.wartetVorEngstelle || folgtWarter);
      if (b.warteSpur) lane = Math.max(lane, b.info.beam + WARTE_SPUR_M);
      b.yieldF = y;
      // Ausweichen hoechstens um gut eine Bootslaenge: einem Grossschiff quer im Weg wich ein Gastboot sonst
      // bis 70 m seitlich aus, weit neben jeden geplanten Weg (dort wartet es besser)
      const laneMax = b.info.length + b.info.beam * 2 + 2;
      b.laneWant = clamp(lane, -laneMax, laneMax);
      b.room = room;
      b.hinderer = hinderer ?? (b.blocked ? (b.hitsAt?.(b.x, b.z, b.heading) ?? b.stoesstAn ?? null) : null);
      // Kreuzen ohne Stau (W2-37): haelt ein kreuzendes Boot ein anderes 3 s auf, oder steht es selbst, laesst es
      // das Kreuzen eine Weile und faehrt auf seiner Bahn weiter (unter Motor, wenn sie gegen den Wind fuehrt)
      const hk = b.hinderer instanceof BoatAnim ? b.hinderer.movingTask()?.kz : null;
      if (hk?.kreuzt && y < 0.5) {
        b.kreuzHinter = (b.kreuzHinter ?? 0) + dt;
        if (b.kreuzHinter > 3) { hk.pause(this.game.time ?? 0); b.kreuzHinter = 0; this.kreuzPausen = (this.kreuzPausen ?? 0) + 1; }
      } else b.kreuzHinter = 0;
      if (mv.kz?.kreuzt && (b.blockedFor ?? 0) > 3) { mv.kz.pause(this.game.time ?? 0); this.kreuzPausen = (this.kreuzPausen ?? 0) + 1; }
      // nie ewig blockieren: nach 12 s Stillstand kurz ohne Verkehrsregeln weiter, aber nur bei echter
      // gegenseitiger Blockade. Steht das Boot nur in einer Schlange hinter Booten, die selbst warten
      // (Engstelle, Box noch belegt) oder fahren, wartet es weiter und schiebt sich nie hinein.
      const steht = (y < 0.08 || room < 0.6 || b.blocked) && b.speed < 0.1;
      b.blockedFor = steht ? b.blockedFor + dt : 0;
      b.blockedTotal = steht ? (b.blockedTotal ?? 0) + dt : 0;   // wird beim Pruefen nicht zurueckgesetzt
      // Auslaufende haben Vorrang (Jorven 14.11.): steht einer hinter einem wartenden Einlaufenden, macht der
      // schon nach 4 s Platz, nicht erst nach 12 s (W2-09)
      const vorWartendem = b.state === 'leaving' && b.hinderer instanceof BoatAnim && b.hinderer.state !== 'leaving' && b.hinderer.wartetVorEngstelle;
      if (b.blockedFor > (vorWartendem ? 4 : 12)) {
        const kette = this.festgefahren(b);
        if (kette) {
          // wie im echten Hafen: wer einlaeuft, setzt ein Stueck zurueck und laesst den Auslaufenden
          // vorbei. Nur wenn keiner der Kette zuruecksetzen kann, faehrt b kurz durch (Notfall).
          // Durchlass so lange, dass das Boot aus dem Stand eine Laenge weit kommt (W2-09): 4 s reichten einem
          // 10-m-Boot nicht, es blieb halb im anderen stecken und brauchte den naechsten Durchlass (bis 18 je Boot)
          if (!this.zuruecksetzen(kette)) { b.ghost = clamp(3 + b.info.length * 0.4, 4, 12); b.durchlaesse = (b.durchlaesse ?? 0) + 1; }
        }
        b.blockedFor = 0;
      }
    }
  }

  /**
   * Zwei Boote stehen sich im Weg: sie einigen sich einmal, wer faehrt und wer wartet, und bleiben
   * dabei, bis sie aneinander vorbei sind (drei Sekunden ohne Begegnung). Ohne das wechselte die
   * Vorfahrt mit jedem Meter Restweg, und beide zuckten voreinander hin und her oder standen.
   * Gibt true zurueck, wenn a faehrt.
   */
  vorfahrt(a, o) {
    if (!(a instanceof BoatAnim) || !(o instanceof BoatAnim)) return a.priorityOver(o);
    const jetzt = this.game.time ?? 0;
    const [p, q] = String(a.id) < String(o.id) ? [a, o] : [o, a];
    const key = `${p.id}|${q.id}`;
    // Wer hinaus will, behaelt immer Vorrang: legt einer inzwischen ab, neu einigen
    const raus = (p.state === 'leaving' ? 1 : 0) + (q.state === 'leaving' ? 2 : 0);
    let e = this.absprachen.get(key);
    if (!e || jetzt > e.bis || e.raus !== raus) {
      e = { vor: a.priorityOver(o) ? a : o, raus, bis: 0 };
      this.absprachen.set(key, e);
      if (this.absprachen.size > 400) for (const [k, v] of this.absprachen) if (jetzt > v.bis) this.absprachen.delete(k);
    }
    e.bis = jetzt + 3;
    return e.vor === a;
  }

  /**
   * Haengt b in einem Kreis gegenseitiger Blockade fest (A wartet auf B wartet auf A)?
   * Gibt dann die Boote der Kette zurueck (b zuerst), sonst null.
   */
  festgefahren(b) {
    let o = b.hinderer;
    const kette = [b];
    // b haelt eine Engstelle frei (faehrt im Konvoi), o wartet vor genau dieser Engstelle auf die
    // Freigabe: o kommt erst, wenn b durch ist, b erst, wenn o weg ist. Das ist eine Blockade.
    const halten = new Set([...this.engstellen.locks].filter(([, l]) => l.aktiv.has(b)).map(([nr]) => nr));
    for (let i = 0; i < 40 && o; i++) {         // abends stehen bis zu 30 Boote in einer Kette
      if (o === b) { kette.kreis = true; return kette; }   // Kreis: niemand kommt weiter
      // (nur dieselbe Engstelle: wartet o vor der naechsten, ist das eine Schlange, keine Blockade.
      // Sonst fuhr im langen Fahrwasser der Kueste 14 ein Auslaufender durch den anderen hindurch.)
      if (o.wartetVorEngstelle && halten.has(o.wartetVorNr)) return kette.concat([o]);
      // Ein Auslaufender steckt hinter einem Einlaufenden, der vor einer Engstelle auf Freigabe wartet: die
      // bekommt er erst, wenn keine Auslaufenden mehr anstehen (Vorrang), also nie, solange er dem Auslaufenden
      // im Weg steht. Auch das ist eine Blockade, nur ueber die Freigabe statt ueber den Rumpf (W2-09).
      if (b.state === 'leaving' && o instanceof BoatAnim && o.state !== 'leaving' && o.wartetVorEngstelle && (o.speed ?? 0) < 0.1) return kette.concat([o]);
      if (o instanceof Hindernis) return null;        // fremdes Schiff faehrt weiter, warten
      if (!o.movingTask?.()) return (o.moored || o.state === 'waiting') && (b.blockedTotal ?? 0) > 30 ? kette : null;   // liegt fest im Weg
      // vorn faehrt es: Schlange. Steht es (auch ohne eigene Vorfahrt-Sperre, z. B. beim Drehen),
      // weiter der Kette folgen: fuehrt sie zurueck zu b, ist es ein Kreis.
      if ((o.blockedFor ?? 0) < 1 && (o.speed ?? 0) > 0.1) return null;
      if (!kette.includes(o)) kette.push(o);
      o = o.hinderer;
    }
    return null;
  }

  /**
   * Loest eine Blockade ohne Ueberlappung: ein Boot der Kette setzt ein Stueck zurueck (eine bis
   * anderthalb Bootslaengen, nur ueber freies Wasser und an keinem Boot vorbei) und faehrt danach
   * seinen Weg neu. Einlaufende setzen zuerst zurueck, Auslaufende zuletzt (Auslaufende haben Vorrang).
   * Gibt true zurueck, wenn ein Boot zuruecksetzt.
   */
  zuruecksetzen(kette) {
    const jetzt = this.game.time ?? 0;
    // Nur Einlaufende setzen zurueck. Auslaufende stehen meist in einer Schlange gleicher Richtung,
    // dort bringt Zuruecksetzen nichts (es schiebt nur die Schlange durcheinander): dann Durchlass.
    const kann = (o) => o instanceof BoatAnim && o.task instanceof PathTask && o.task.opts.route && o.task.fest && !o.task.pivot && !o.moored
      && !(jetzt - (o.zurueckAm ?? -1e9) < 25);                  // nicht dauernd vor und zurueck
    // (W2-09 gemessen und verworfen: auch Auslaufende zuruecksetzen lassen, wenn zwei oder drei oder ein ganzer
    // Kreis sich an der Uebergabe zum Seeweg sperren. Kueste 4 Stufe 6 stand doppelt so lange, Kueste 15 gleich.)
    const kandidaten = kette.filter((o) => kann(o) && o.state !== 'leaving');
    kandidaten.sort((p, q) => (q.task.remaining ?? 0) - (p.task.remaining ?? 0));
    for (const o of kandidaten) {
      const L = o.info.length;
      const dx = Math.cos(o.heading), dz = -Math.sin(o.heading);
      const r = o.info.beam / 2 + 0.3, t = Math.min((o.info.draft ?? 1) + 0.2, 9);
      let weit = 0;
      for (const f of [1.5, 1, 0.6]) {
        const d = L * f + 2;
        let ok = true;
        // Rumpfmitte bis zum Ziel auf Boote pruefen, das Wasser bis dorthin, wo das Heck am Ende liegt
        // (eine halbe Laenge hinter der Mitte), damit das Heck nicht auf Ufer oder Steg setzt
        const n = Math.ceil((d + L / 2) / 1.5);
        for (let k = 1; k <= n && ok; k++) {
          const s = Math.min(d, ((d + L / 2) * k) / n), w = ((d + L / 2) * k) / n;
          if (this.frei && !this.frei(o.x - dx * w, o.z - dz * w, r, t)) ok = false;
          // dazu das Gelaende selbst (genauer als die Karte): ein L-Boot setzte an K02 rueckwaerts ueber den
          // Kai zurueck (Welle 1, Stufe 6 A2)
          else if (rumpfAnLand(this.wasser, o.x - dx * s, o.z - dz * s, o.heading, L, o.info.beam, true)) ok = false;
          else if (o.hitsAt(o.x - dx * s, o.z - dz * s, o.heading)) ok = false;
        }
        if (ok) { weit = d; break; }
      }
      if (!weit) continue;
      const weiter = o.task;
      if (weiter.eng) for (const e of weiter.eng) if (e.frei) { this.engstellen.release(e.nr, o); e.frei = false; }
      o.wartetVorEngstelle = false;
      o.tasks.unshift(new WaitTask(2 + Math.min(4, L / 6)), weiter);
      o.task = new StraightTask({ x: o.x - dx * weit, z: o.z - dz * weit }, { reverse: true, speed: Math.min(1.2, o.cfg.harbor * 0.4), aufgeben: true });
      o.task.start(o);
      o.zurueckAm = jetzt;
      o.zurueckgesetzt = (o.zurueckgesetzt ?? 0) + 1;
      o.blockedFor = 0;
      return true;
    }
    return false;
  }

  /** Engstellen auf den Seewegen (render/see-engen.js), je Karte neu (neue Stufe, neues Gelaende). */
  seeEngen() {
    const ep = this.engstellen.epoche;
    if (this._seeEp !== ep) {
      const ls = this.game.landscape;
      const f = ls?.tiefeNiedrig ?? ls?.tiefeBei;
      this._see = typeof f === 'function' ? seeEngen((x, z) => f(x, z)) : null;
      this._seeEp = ep;
    }
    return this._see;
  }

  /** Boote und angemeldete Hindernisse, die gerade im Wasser sind */
  alle() {
    if (!this.hindernisse.size) return this.boats;
    return [...this.boats, ...[...this.hindernisse].filter((h) => h.aktuell())];
  }

  add(model, opts) {
    const b = new BoatAnim(this, model, opts);
    this.boats.add(b);
    return b;
  }

  /** Seegang 0 (glatt) bis 1 (Sturm). Fuer Ereignisse wie Sturm. */
  setSea(level) { this.sea = clamp(level, 0, 1); }

  /** Wind: Richtung, aus der er kommt, in Grad (0 = aus Osten, 90 = aus Norden), Staerke 0 bis 1. */
  setWind(fromDeg, strength = this.wind.strength) {
    this.wind.from = (fromDeg * Math.PI) / 180;
    this.wind.strength = clamp(strength, 0, 1);
  }

  tick(dt) {
    this.frame++;
    const t = this.game.time;
    this.updateView();
    const cam = this.game.camera;
    if (cam?.viewWidth > 0 && cam.screenW > 0) this.meterJePx = cam.viewWidth / cam.screenW;
    if (dt > 0) this.traffic(dt);
    for (const b of this.boats) b.update(dt, t);

  }
}

const _pm = new THREE.Matrix4();
const _sph = new THREE.Sphere();
const managers = new WeakMap();
function manager(game) {
  let m = managers.get(game);
  if (!m) {
    m = new BoatAnimManager(game);
    managers.set(game, m);
    game.boatAnim = {
      add: (model, opts) => m.add(model, opts),
      setSea: (l) => m.setSea(l),
      setWind: (d, s) => m.setWind(d, s),
      setShelter: (fn) => { m.shelter = fn || defaultShelter; },
      // Schutz vor Seegang an einer Stelle (0 bis 1), wie ihn das Schaukeln nutzt (boot-lod.js)
      schutz: (x, z) => m.shelter(x, z),
      // Wind beim Anlegen (P34, features/wind.js): (info, berth) => Faktor fürs Tempo der letzten Meter (1 = normal)
      setAnlegeFaktor: (fn) => { m.anlegeFaktor = fn || null; },
      berthFromPlatz,
      // Fremdes Schiff (z. B. Kreuzfahrtschiff der Services) als Hindernis anmelden: Boote weichen aus,
      // warten davor und fahren nie hinein. Gibt eine Funktion zum Abmelden zurueck.
      hindernis: (group, opts) => {
        const h = new Hindernis(m, group, opts);
        m.hindernisse.add(h);
        return () => m.hindernisse.delete(h);
      },
      imBild: (x, z, r) => m.inView(x, z, r),
      // Fahrwege aus der Karte: fn(boat, ziel, opts) => { punkte, engstellen }. Neue Karte: engstellenNeu().
      setRouter: (fn) => { m.router = fn || null; },
      setFrei: (fn) => { m.frei = fn || null; },
      // (x, z, r, tiefe) => true, wenn dort freies Wasser ist (aus der Fahrwasserkarte), oder null
      get frei() { return m.frei; },
      setSicht: (fn) => { m.sicht = fn || null; },
      engstellenNeu: () => m.engstellen.reset(),
      // Nur fuer Tests: Boote ohne Bild um dt Sekunden weiterbewegen
      vorspulen: (dt) => m.tick(dt),
      get engstellen() { return m.engstellen; },
      // Fremde Schiffe, die gerade sichtbar im Wasser sind ({ x, z, heading, speed, info }), z. B. fuer das Hafensignal
      get hindernisse() { return [...m.hindernisse].filter((h) => h.aktuell()); },
      get boats() { return [...m.boats]; },
      // Alle Boote ohne neue Liste je Bild (Kielwasser, Anlegen-Gefuehl P96)
      jedesBoot: (fn) => { for (const b of m.boats) fn(b); },
      get sea() { return m.sea; },
      get wind() { return { fromDeg: (m.wind.from * 180) / Math.PI, strength: m.wind.strength }; },
    };
  }
  return m;
}

/** Wird von main.js aufgerufen, wenn das Modul angemeldet ist. Startet die Vorfuehrung mit ?demo=boote. */
export function init(game) {
  manager(game);
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search) : null;
  if (q && q.get('demo') === 'boote') {
    import('./boat-anim-demo.js').then((m) => m.startDemo(game)).catch((e) => console.error(e));
  }
}

/** Ein Boot anmelden. model: THREE.Object3D, Bug nach lokal +x, Wasserlinie y = 0. */
export function addBoat(game, model, opts) {
  return manager(game).add(model, opts);
}

// ---------------------------------------------------------------------------------------------
// Aufgaben, die ein Boot nacheinander abarbeitet. step() gibt true zurueck, wenn fertig.

const _v = new THREE.Vector3();
const _t = new THREE.Vector3();
const _ka = new THREE.Vector3();
const _kb = new THREE.Vector3();

// Fremdes Schiff, das ein anderes Modul bewegt. Verhaelt sich fuer den Verkehr wie ein Boot ohne Auftrag.
let hindernisNr = 0;
const _hp = new THREE.Vector3();
const _hq = new THREE.Quaternion();
const _he = new THREE.Euler();
class Hindernis {
  constructor(mgr, group, opts = {}) {
    this.mgr = mgr;
    this.group = group;
    this.model = group;
    this.id = `hindernis-${++hindernisNr}`;
    let L = opts.laenge, B = opts.breite;
    if (!L || !B) {
      // Masse aus dem Modell (Bug nach lokal +x), ohne Drehung gemessen
      const r = group.rotation.y;
      group.rotation.y = 0;
      group.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(group);
      group.rotation.y = r;
      group.updateMatrixWorld(true);
      L ||= box.max.x - box.min.x;
      B ||= box.max.z - box.min.z;
    }
    this.info = { length: Math.max(1, L), beam: Math.max(0.5, B), size: 'XXL' };
    this.ghost = 0;
    this.reverse = false;
    this.berth = null;
    this.moored = false;
    this.speed = 0;
    this.x = 0; this.z = 0; this.heading = 0;
    this.frame = -1;
    this.t = 0;
  }
  /** sichtbar und im Wasser? Aktualisiert dabei Lage und Fahrt einmal je Bild. */
  aktuell() {
    let o = this.group;
    while (o) { if (o.visible === false) return false; o = o.parent; }
    if (!this.group.parent) return false;
    if (this.frame !== this.mgr.frame) {
      const now = performance.now();
      this.group.getWorldPosition(_hp);
      this.group.getWorldQuaternion(_hq);
      _he.setFromQuaternion(_hq, 'YXZ');
      const dt = this.t > 0 ? (now - this.t) / 1000 : 0;
      const d = Math.hypot(_hp.x - this.x, _hp.z - this.z);
      this.speed = dt > 0 && dt < 1 ? d / dt : 0;
      this.x = _hp.x; this.z = _hp.z; this.heading = _he.y;
      this.frame = this.mgr.frame;
      this.t = now;
    }
    return true;
  }
  pose() { return { x: this.x, z: this.z, h: this.heading }; }
  movingTask() { return null; }
}

// Abstand Bootsmitte zur Boje oder zum Anker. Auf einem Ankerplatz mit Schwoikreis bleibt der ganze
// Rumpf im Kreis, so beruehren sich Boote auf benachbarten Ankerplaetzen bei keinem Wind.
function bojenAbstand(b, L) {
  const frei = L / 2 + 1.5;
  if (!Number.isFinite(b?.kreis)) return frei;
  return clamp(b.kreis - L / 2 - 0.5, 0, frei);
}

function hull(x, z, h, L, B) {
  const fx = Math.cos(h), fz = -Math.sin(h), px = -fz, pz = fx, l = L / 2, w = B / 2;
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => [x + fx * l * i + px * w * j, z + fz * l * i + pz * w * j]);
}
function sat(A, B) {
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const [x1, y1] = P[i], [x2, y2] = P[(i + 1) % 4];
    const nx = y2 - y1, ny = x1 - x2;
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, y] of A) { const d = x * nx + y * ny; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
    for (const [x, y] of B) { const d = x * nx + y * ny; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
    if (a1 < b0 || b1 < a0) return false;
  }
  return true;
}

// Marschfahrt auf dem Seeweg (Vielfaches des Fahrtempos, siehe PathTask.step)
const SEE_TEMPO = 3;
const WARTE_SPUR_M = 2.5;          // so weit (plus Bootsbreite) haelt sich rechts, wer vor einer Engstelle wartet
const SEE_KONVOI = 6;               // so viele Boote je Richtung fahren zugleich durch eine Rinne auf See (see-engen.js)
const VORAUS_S = 4;                // so viele Sekunden vor einer Begegnung beginnt das Ausweichen

class PathTask {
  constructor(points, opts) { this.points = points; this.opts = opts; }
  start(b) {
    this.pivot = false;
    this.eng = null;
    this.einfahrt = null;
    b.dreht = false;
    // Kreuzen gegen den Wind (W2-37, render/kreuzen.js): nur Segelboote, je Fahrt neu (die Bahn beginnt am Boot)
    this.kz = b.info.kind === 'sail' && b.parts.sails.length ? new Kreuzen(this.opts.kreuzBreite ?? kreuzBreite(b.info.length)) : null;
    this.kreuzUhr = 0;
    this.kreuzDarf = false;
    // Fahrweg aus der Karte (world/fahrwasser.js): vom jetzigen Ort bis zum ersten festen Punkt,
    // erst jetzt berechnet, weil das Boot erst jetzt weiss, wo es nach dem Ablegen steht.
    if (this.opts.route && b.mgr.router && this.points.length) {
      if (!this.fest) this.fest = this.points.slice();
      this.routeEpoche = b.mgr.engstellen.epoche;
      const r = b.mgr.router(b, this.fest[0], this.opts.route);
      if (r?.punkte?.length) {
        const weg = r.punkte.slice();
        const last = weg[weg.length - 1];
        if (Math.hypot(last.x - this.fest[0].x, last.z - this.fest[0].z) < 0.5) weg.pop();
        this.points = [...weg, ...this.fest];
        // Engstellen erst ab einer Bootslaenge Weg (wer schon drin ist, faehrt hinaus)
        const L = b.info.length;
        this.eng = (r.engstellen ?? []).filter((e) => e.ein > L).map((e) => ({ ...e, frei: false, epoche: b.mgr.engstellen.epoche }));
        if (!this.eng.length) this.eng = null;
        // Hafeneinfahrt auf diesem Weg (Segeln, W2-04): wer hinausfaehrt, setzt erst hinter ihr Segel
        this.einfahrt = (r.engstellen ?? []).find((e) => e.einfahrt) ?? null;
      }
    } else if (this.opts.see && this.points.length) {
      // Seeweg: schmale Rinnen draussen (Seegatt des Boddens) als Engstellen mit Freigabe (W2-09, render/see-engen.js)
      const se = b.mgr.seeEngen();
      if (se) {
        const L = b.info.length, ep = b.mgr.engstellen.epoche;
        const l = se.auf({ x: b.x, z: b.z }, this.points).filter((e) => e.ein > L);
        for (const e of l) if (!b.mgr.engstellen.konvoi.has(e.nr)) b.mgr.engstellen.konvoi.set(e.nr, SEE_KONVOI);
        this.eng = l.length ? l.map((e) => ({ ...e, frei: false, epoche: ep })) : null;
      }
    }
    const first = this.points[0];
    if (!first) { this.curve = null; return; }
    const dx = first.x - b.x, dz = first.z - b.z;
    const want = Math.atan2(-dz, dx);
    // Nach dem Ablegen aus einer engen Ecke (b.engAbgelegt, pushUndock) schon ab 30 Grad auf der Stelle drehen:
    // dort ist nur der Drehkreis frei, eine Kurve schwenkte das Heck über den Kai (Kutter an FK01/FK02)
    const eng = b.engAbgelegt;
    b.engAbgelegt = false;
    if (Math.hypot(dx, dz) > b.info.length * 0.5 && Math.abs(wrapAngle(want - b.heading)) > (eng ? 0.5 : 1.7) && b.speed < 0.4) {
      this.pivot = true;          // erst auf der Stelle drehen, sonst faehrt das Boot eine Schleife
      this.pivotTo = want;
      return;
    }
    this.build(b);
  }
  build(b) {
    // Die neue Bahn beginnt dort, wo das Boot wirklich ist (samt altem Ausweichversatz): der Versatz gilt ab
    // hier also als null. Blieb er stehen (Wartespur vor der Einfahrt, dann neuer Weg zur Reede, Umkehr oder
    // neue Karte), rechnete step() ihn ein zweites Mal drauf, und das Boot sprang um bis zu 20 m seitlich,
    // an der Westmole (Stufe 5) mit dem Rumpf auf die Mole.
    b.lane = 0;
    // Kurswaechter Ufer (step) wacht sofort, ausser der Rumpf beruehrt schon Land (Liegeplatz dicht am Kai):
    // dann erst ab einer halben Bootslaenge. Frueher immer erst ab da; wer aus der Wartespur dicht an der
    // Westmole umgeschickt wurde (Hafensignal: zur Reede), schwenkte beim Wenden das Heck ueber die Mole.
    this.wachAb = rumpfAnLand(b.mgr.wasser, b.x, b.z, b.heading, b.info.length, b.info.beam, true) ? b.info.length * 0.5 : 0;
    const pts = [new THREE.Vector3(b.x, 0, b.z)];
    const first = this.points[0];
    const d = Math.hypot(first.x - b.x, first.z - b.z);
    const lead = Math.min(b.info.length * 1.2, d * 0.4);
    if (lead > 0.3) pts.push(new THREE.Vector3(b.x + Math.cos(b.heading) * lead, 0, b.z - Math.sin(b.heading) * lead));
    for (const p of this.points) {
      const last = pts[pts.length - 1];
      if (Math.hypot(p.x - last.x, p.z - last.z) > 0.05) pts.push(new THREE.Vector3(p.x, 0, p.z));
    }
    if (pts.length < 2) { this.curve = null; return; }
    this.curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    this.curve.arcLengthDivisions = Math.min(400, 40 + pts.length * 30);
    this.len = this.curve.getLength();
    this.s = 0;
    // Weg der Kurve und Weg der Route unterscheiden sich am Anfang um den Vorlauf: s der Kurve gilt
    this.wartet = 0;
  }
  // Einbahn-Freigabe: vor einer Engstelle anfragen; ohne Freigabe davor anhalten. Gibt Hoechsttempo zurueck.
  engstelle(b, dt) {
    const mgr = b.mgr.engstellen;
    const L = b.info.length;
    let max = Infinity;
    for (const e of this.eng) {
      if (e.epoche !== mgr.epoche) continue;
      if (e.frei) {
        if (this.s > e.aus + L * 0.8) { mgr.release(e.nr, b); e.frei = false; e.fertig = true; }
        continue;
      }
      if (e.fertig) continue;
      const bis = e.ein - this.s;                          // Weg bis zur Engstelle
      // Hafeneinfahrt: Einlaufende warten ein gutes Stueck davor, damit die herauskommenden Konvois
      // frei aus der Einfahrt kommen (sonst stand die wartende Traube genau in deren Weg)
      const vorlauf = e.einfahrt ? 30 : 6;
      if (bis > L * 2 + 4 + vorlauf) continue;             // noch weit weg: nicht anfragen
      const dir = e.richtung > 0 ? 'plus' : 'minus';
      // Vorrang: Auslaufende (Hafenregel) und in der Hafeneinfahrt, wen das Hafensignal hereingelassen hat (P91):
      // es kommt von der Reede, wartet nicht im Fahrwasser auf das Ende des Auslaufens
      const vorrang = b.state === 'leaving' || (e.einfahrt && !!b.signalVorrang);
      if (mgr.request(e.nr, b, dir, b.mgr.frame, vorrang)) { e.frei = true; b.wartetVorEngstelle = false; continue; }
      // nach 120 s Warten trotzdem fahren (Fehlerfall); dann auch nicht mehr in der Schlange stehen.
      // Abends stehen bis zu 25 Boote an, die Schlange laeuft in Dreier-Konvois je Richtung; frueher
      // (45 s) fuhren Wartende dem Gegenverkehr in die Engstelle und steckten dort Bug an Bug fest.
      this.wartet += dt;
      if (this.wartet > (e.einfahrt || e.see ? 300 : 120)) { e.fertig = true; mgr.release(e.nr, b); b.wartetVorEngstelle = false; continue; }
      b.wartetVorEngstelle = true;
      b.wartetVorNr = e.nr;
      // mit Abstand vor der Engstelle warten, damit der entgegenkommende Konvoi herauskommt. Wer weiter
      // hinten in der Schlange steht, wartet weiter draussen auf seinem eigenen Weg (W2-09): sonst sammelten
      // sich vor der Hafeneinfahrt bis zu 20 Einlaufende aus allen Richtungen zu einer Traube 30 m vor den
      // Molen, und die herauskommenden Auslaufenden steckten darin fest (Kueste 1, Stufe 4, Pulk bis 48 Boote).
      const halt = Math.max(0, bis - L - vorlauf - wartePlatz(mgr.lock(e.nr), b, dir, e.einfahrt || e.see));
      max = Math.min(max, Math.sqrt(2 * b.cfg.accel * 0.8 * halt));
    }
    return max;
  }
  // Richtung der Bahn voraus (ueber einige Bootslaengen gemittelt, nicht die Tangente einer Kurve)
  bahnKurs(b) {
    if (!this.curve || !(this.len > 0)) return b.heading;
    const look = Math.max(15, b.info.length * 2);
    this.curve.getPointAt(clamp(this.s / this.len, 0, 1), _ka);
    this.curve.getPointAt(clamp((this.s + look) / this.len, 0, 1), _kb);
    if (Math.hypot(_kb.x - _ka.x, _kb.z - _ka.z) < 0.5) return b.heading;
    return Math.atan2(-(_kb.z - _ka.z), _kb.x - _ka.x);
  }
  step(b, dt) {
    const o = this.opts;
    // Neue Karte (Steg gekauft, neue Stufe, Gelaende umgebaut): Weg ab hier neu planen
    if (o.route && this.fest && this.routeEpoche !== b.mgr.engstellen.epoche && !this.pivot) {
      const rest = this.len - this.s;
      // die letzten Meter ins Ziel (Anlegen) nicht mehr umplanen
      if (rest > b.info.length * 2) { this.points = this.fest.slice(); this.start(b); return false; }
      this.routeEpoche = b.mgr.engstellen.epoche;
    }
    if (this.pivot) {
      // nicht in ein Nachbarboot hineindrehen: warten, bis es weg ist (hoechstens 8 s)
      this.pivotWait = (this.pivotWait ?? 0) + dt;
      if (this.pivotWait < 8 && b.sweepBlocked()) { b.setSpeed(0, dt); return false; }
      const diff = wrapAngle(this.pivotTo - b.heading);
      const h0 = b.heading, x0 = b.x, z0 = b.z;
      b.steer(this.pivotTo, dt, 1.4);
      // nicht in ein Nachbarboot hineindrehen (hoechstens weitere 8 s warten)
      const vorher = b.hitsAt(x0, z0, h0), nachher = b.hitsAt(b.x, b.z, b.heading);
      if (nachher && nachher !== vorher && this.pivotWait < 16) { b.heading = h0; b.setSpeed(0, dt); return false; }
      // fast auf der Stelle drehen, damit Bug und Heck nicht in die Nachbarboxen schwenken
      b.setSpeed(0.08 * b.cfg.harbor, dt);
      b.advance(b.speed * dt);
      // W2-04 (B5): ab M arbeitet dabei das Bugstrahlruder (Schaum am Bug und Heck), kleine Boote drehen
      // mit Ruder und kurzem Schraubenwasser am Heck
      b.dreht = true;
      b.thrusters = b.info.size !== 'S' ? 1 : 0;
      if (Math.abs(diff) < 0.35) { this.pivot = false; b.dreht = false; b.thrusters = 0; this.build(b); }
      return false;
    }
    if (!this.curve) return true;
    const cruise = o.speed ?? (o.harbor ? b.cfg.harbor : b.cfg.cruise);
    const remaining = this.len - this.s;
    this.remaining = remaining;
    let target = cruise * b.yieldF;
    // Grosse Gaeste (XL, XXL) fahren bis vor die Mole Marschfahrt und schleichen erst ab dort (W2-09, Welle 1
    // Grossschiffe B1): sonst kroch die Koenigsyacht ab 300 m vor der Einfahrt mit 1,2 m/s heran, und man sah
    // das Anlegen nie. Ohne Molen (Stufe 1, 2) zaehlen die letzten 120 m als Hafen.
    if (o.harbor && o.speed === undefined && o.route && b.state === 'docking' && (b.info.size === 'XL' || b.info.size === 'XXL')) {
      const vorMole = this.einfahrt ? this.einfahrt.ein - this.s : remaining - 120;
      const f = clamp((vorMole - b.info.length - 20) / 80, 0, 1);
      target = (cruise + (b.cfg.cruise - cruise) * f) * b.yieldF;
    }
    // Draussen auf See (Seezugang) fahren Boote Marschfahrt, rund dreimal so schnell wie im Revier:
    // die Anfahrt aus der Ferne dauert sonst Minuten, in denen der Spieler auf leere Bojen wartet
    // (P17-Messung Stufe 4 bis 6). Zum Hafen hin (letzte 40 bis 190 m) gleitend zurueck aufs Revier-Tempo.
    if (o.see) {
      const hafenAb = o.rein ? remaining : this.s;
      target *= 1 + (SEE_TEMPO - 1) * clamp((hafenAb - 40) / 150, 0, 1);
    }
    // Kreuzen und Fahrt nach Kurs unter Segeln (W2-37): halbe Sekunde Takt fuer die Lage, Wende je Schritt
    const kz = this.kz;
    if (kz) {
      this.kreuzUhr -= dt;
      if (this.kreuzUhr <= 0) {
        this.kreuzUhr = 0.5;
        this.kreuzDarf = b.darfKreuzen(this, remaining);
        this.bahnK = this.bahnKurs(b);
      }
      const w = kz.schritt(dt, { jetzt: b.game.time ?? 0, darf: this.kreuzDarf, windVon: b.mgr.wind.from, bahnKurs: this.bahnK ?? b.heading,
        kurs: b.heading, frei: (seite) => b.kreuzFrei(seite) });
      if (w === 'wende') b.emit('boat:wende', { seite: kz.seite });
    }
    if (b.segelt()) {
      const rel = b.mgr.wind.from - b.heading;
      target *= polare(rel, b.mgr.wind.strength);
      // in der Wende (Bug durch den Wind) verliert das Boot Fahrt
      if (kz?.kreuzt && Math.abs(wrapAngle(rel)) < (KREUZ_GRAD - 6) * GRAD) target *= 0.55;
    }
    if (this.eng) target = Math.min(target, this.engstelle(b, dt));
    if (o.stop !== false) {
      const brake = Math.max(0.05, b.cfg.accel * 0.6 * (o.brake ?? 1));
      target = Math.min(target, Math.sqrt(2 * brake * remaining) + 0.12);
    }
    b.setSpeed(target, dt, o.brake);
    if (b.yieldF < 0.05) b.speed = approach(b.speed, 0, b.cfg.accel * 2.5 * dt);
    // Rumpf an Rumpf: nur so weit, wie vor dem Bug Platz ist (Seitenversatz darf weiterlaufen)
    let weg = b.speed * dt;
    const platz = (b.room ?? Infinity) - 0.4;
    // Liegen zwei Rumpfe schon ineinander (nach einem Durchlass), darf das Boot weiter, wenn es sich
    // dabei vom anderen entfernt; sonst kaemen beide nie wieder auseinander.
    const h = b.hinderer, hp = b.room < 0 && h?.pose ? h.pose() : null;
    const trennt = hp && Math.hypot(b.x + Math.cos(b.heading) * weg - hp.x, b.z - Math.sin(b.heading) * weg - hp.z) > Math.hypot(b.x - hp.x, b.z - hp.z) + weg * 0.3;
    if (weg > platz && !trennt) { weg = Math.max(0, platz); b.speed = Math.min(b.speed, weg / Math.max(dt, 1e-3)); }
    const s0 = this.s;
    // Kreuzen (W2-37): auf einem Schlag kommt das Boot nur mit cos(d) auf der Bahn voran, der Rest geht seitlich
    const q0 = kz ? kz.q : 0;
    let entlang = weg;
    if (kz?.aktiv()) {
      this.curve.getTangentAt(this.len > 0 ? s0 / this.len : 1, _t);
      const m = kz.bewegen(weg, b.heading, Math.atan2(-_t.z, _t.x));
      entlang = m.entlang;
      kz.q += m.dq;
    }
    this.s = Math.min(this.len, this.s + entlang);
    const u = this.len > 0 ? this.s / this.len : 1;
    this.curve.getPointAt(u, _v);
    this.curve.getTangentAt(u, _t);
    const hd = Math.atan2(-_t.z, _t.x);
    let q = kz ? kz.q : 0;
    // Ausweichen: seitlicher Versatz zur Bahn, am Anfang und vor dem Ziel wieder null
    const L = b.info.length;
    const start = clamp(0.5 + this.s / L, 0, 1);
    const fade = o.stop === false ? start : clamp(remaining / (L * 2.5) - 0.2, 0, 1) * start;
    const lane0 = b.lane;
    b.lane = approach(b.lane, b.laneWant * fade, (0.8 + b.info.beam * 0.3) * dt);
    let nx = _v.x + Math.sin(hd) * (b.lane + q), nz = _v.z + Math.cos(hd) * (b.lane + q);
    // Kreuzen nur ueber freies Wasser: laege der neue Schlagversatz an Land oder in einem Liegeplatz, bleibt der
    // alte, und das Boot wendet beim naechsten Schritt (kreuzFrei sieht das sonst schon vorher)
    if (kz && q !== q0 && b.mgr.frei) {
      const r = b.info.beam / 2 + 0.3, t = Math.min((b.info.draft ?? 1) + 0.2, 9);
      if (!b.mgr.frei(nx, nz, r, t) || rumpfAnLand(b.mgr.wasser, nx, nz, b.heading, L, b.info.beam, true)) {
        kz.q = q = q0;
        kz.anstoss = true;
        nx = _v.x + Math.sin(hd) * (b.lane + q); nz = _v.z + Math.cos(hd) * (b.lane + q);
      }
    }
    // Ausweichen nur ueber freies Wasser: nie seitlich auf Land, Steg oder in einen Liegeplatz
    // (der Weg selbst ist frei, der Versatz nicht unbedingt). Sonst Versatz kleiner, notfalls null.
    const frei = b.mgr.frei;
    if (frei && Math.abs(b.lane) > 0.05) {
      const r = b.info.beam / 2 + 0.3, t = Math.min((b.info.draft ?? 1) + 0.2, 9);
      // Wer in der Wartespur steht, wird oft umgeschickt (Hafensignal: zur Reede) und dreht dort: er wartet
      // seitlich nur, wo ein Drehkreis frei ist. Sonst lag er mit der Bordwand an der Westmole und
      // schwenkte beim Wenden das Heck über die Mole (Stufe 5, Zeitraffer-Serien P90/P91).
      const rw = b.warteSpur ? Math.max(r, L / 2 + 0.3) : r;
      // dazu der ganze Rumpf im Wasser des Gelaendes: hinter dem Rand der Fahrwasserkarte gilt frei() als
      // offenes Wasser, dort kennt nur das Gelaende die Kueste (Kueste 12, Stufe 7, z -365)
      const wasser = b.mgr.wasser;
      const ok = (x, z) => frei(x, z, rw, t) && !rumpfAnLand(wasser, x, z, hd, L, b.info.beam, true);
      for (let i = 0; i < 4 && Math.abs(b.lane) > 0.05 && !ok(nx, nz); i++) {
        b.lane = Math.abs(lane0) < Math.abs(b.lane) && i === 0 ? lane0 : b.lane * 0.5;
        nx = _v.x + Math.sin(hd) * (b.lane + q); nz = _v.z + Math.cos(hd) * (b.lane + q);
      }
      if (!ok(nx, nz) && frei(_v.x + Math.sin(hd) * q, _v.z + Math.cos(hd) * q, r, t)) { b.lane = 0; nx = _v.x + Math.sin(hd) * q; nz = _v.z + Math.cos(hd) * q; }
    }
    // Kurswaechter Ufer: Bug und Heck schwenken in Kurven ueber die Bahn hinaus (an Mole und Muendung
    // auch ueber die Kante). Laege eine Rumpfecke an Land, rueckt das Boot seitlich davon weg, so weit
    // das Wasser auf der anderen Seite frei ist (nicht in den letzten Metern vor dem Liegeplatz).
    const wasser = b.mgr.wasser;
    if (frei && this.s > (this.wachAb ?? L * 0.5) && remaining > L * 0.8) {
      // der Rumpf zeigt nicht genau in Bahnrichtung (steer() dreht nur so schnell, wie das Boot kann):
      // mit dem Kurs pruefen, den es nach diesem Schritt wirklich hat
      const dmax = b.cfg.turn * 6 * dt;
      const hNeu = b.heading + clamp(wrapAngle(hd - b.heading), -dmax, dmax);
      const ecke = rumpfAnLand(wasser, nx, nz, hNeu, L, b.info.beam);
      if (ecke) {
        const r = b.info.beam / 2 + 0.3, t = Math.min((b.info.draft ?? 1) + 0.2, 9);
        let gefunden = false;
        for (let k = 0.5; k <= Math.abs(b.lane) + b.info.beam * 1.5 + 1; k += 0.5) {
          const lane = b.lane - ecke * k;
          const qx = _v.x + Math.sin(hd) * (lane + q), qz = _v.z + Math.cos(hd) * (lane + q);
          if (frei(qx, qz, r, t) && !rumpfAnLand(wasser, qx, qz, hNeu, L, b.info.beam)) { b.lane = lane; nx = qx; nz = qz; gefunden = true; break; }
        }
        // nichts frei: zurueck auf die Bahn selbst (sie haelt Abstand zum Ufer)
        if (!gefunden && Math.abs(b.lane) > 0.05) { b.lane = approach(b.lane, 0, b.info.beam * dt * 2); nx = _v.x + Math.sin(hd) * (b.lane + q); nz = _v.z + Math.cos(hd) * (b.lane + q); }
      }
    }
    // harte Regel: ein fahrendes Boot schiebt sich nie in ein anderes hinein (nicht im Notfall-Durchlass)
    if (this.s > s0 + 1e-4 || b.lane !== lane0) {
      const vorher = b.hitsAt(b.x, b.z, b.heading);
      // Beruehrt es schon ein Boot, darf es sich davon entfernen, aber nicht tiefer hinein (W2-09): sonst glitt
      // ein Wartender, der ein anderes eben streifte, Stueck fuer Stueck ganz hinein (Traube vor der Einfahrt).
      // Auslaufende (Vorrang) loesen sich weiter wie bisher: streng gerechnet steckten zwei Auslaufende, die
      // sich an der Uebergabe zum Seeweg streifen, beide fest (Kueste 15 Stufe 8, 40 % mehr Stehzeit).
      const vp = vorher && b.state !== 'leaving' ? vorher.pose() : null;
      const rein = (o, x, z) => !!o && (o !== vorher || (!!vp && Math.hypot(x - vp.x, z - vp.z) < Math.hypot(b.x - vp.x, b.z - vp.z) - 0.01));
      const nachher = b.hitsAt(nx, nz, hd);
      if (rein(nachher, nx, nz)) {
        b.lane = lane0;
        if (kz) kz.q = q = q0;
        nx = _v.x + Math.sin(hd) * (b.lane + q); nz = _v.z + Math.cos(hd) * (b.lane + q);
        let n2 = b.hitsAt(nx, nz, hd);
        // der alte Versatz laege an Land (der Kurswaechter hatte ihn verschoben): auf die Bahnmitte,
        // wenn dort kein Boot ist (die Bahn haelt Abstand zum Ufer), sonst warten
        let anLand = !n2 && this.s > (this.wachAb ?? L * 0.5) && remaining > L * 0.8 && !!rumpfAnLand(wasser, nx, nz, hd, L, b.info.beam);
        const mx = _v.x + Math.sin(hd) * q, mz = _v.z + Math.cos(hd) * q;
        if (anLand && !b.hitsAt(mx, mz, hd)) { b.lane = 0; nx = mx; nz = mz; anLand = false; n2 = null; }
        if (rein(n2, nx, nz) || anLand) {
          b.stoesstAn = n2 || nachher;   // fuer traffic(): wer im Weg ist, auch wenn es kein Boot vorn ist
          this.s = s0; b.speed = 0;
          this.curve.getPointAt(this.len > 0 ? this.s / this.len : 1, _v);
          b.blocked = true;
          return false;
        }
      }
    }
    b.blocked = false;
    b.x = nx;
    b.z = nz;
    // auf einem Schlag den Kurs am Wind halten; in der Wende dreht das Boot langsamer durch den Wind
    if (kz?.aktiv()) b.steer(kz.sollKurs(b.mgr.wind.from, hd), dt, kz.kreuzt && kz.seitWende < WENDE_PAUSE_S ? 1.3 : 3);
    else b.steer(hd, dt, 6);
    b.thrusters = o.thrusters ? clamp(1 - remaining / (b.info.length * 1.2), 0, 1) : 0;
    if (remaining < 0.02) {
      if (o.stop !== false) b.speed = 0;
      b.thrusters = 0;
      b.lane = 0;
      return true;
    }
    return false;
  }
}

// Liegt eine Ecke des Rumpfs (leicht verkleinert, wie die Pruefung im Zeitraffer) an Land?
// Gibt die Seite zurueck (+1 Steuerbord, -1 Backbord, Bug oder Heck mittig: Seite der naechsten Ecke),
// 0 wenn alles im Wasser liegt. jede: true = irgendeine Ecke (fuer "lag schon vorher an Land").
function rumpfAnLand(wasser, x, z, h, L, B, jede = false) {
  const c = Math.cos(h), s = -Math.sin(h), px = Math.sin(h), pz = Math.cos(h);
  for (const [l, w] of [[0.46, 0.46], [0.46, -0.46], [-0.46, 0.46], [-0.46, -0.46], [0.5, 0.25], [0.5, -0.25]]) {
    const ex = x + c * L * l + px * B * w, ez = z + s * L * l + pz * B * w;
    if (!wasser(ex, ez)) return jede ? 1 : Math.sign(w);
  }
  return 0;
}

// Abstand neben einem Laengsseits-Platz, bevor ein kleines Boot seitlich anlegt: eine halbe Breite, mind. 0,8 m
function laengsAbstand(B) { return Math.max(0.8, B * 0.5); }

// Gerade Fahrt ohne Kursaenderung, auch rueckwaerts oder seitlich (Querstrahlruder).
class StraightTask {
  constructor(to, opts) { this.to = to; this.opts = opts; }
  start(b) {
    this.fx = b.x; this.fz = b.z;
    this.len = Math.hypot(this.to.x - b.x, this.to.z - b.z);
    this.s = 0; this.v = 0;
    b.reverse = !!this.opts.reverse;
  }
  step(b, dt) {
    const max = (this.opts.speed ?? b.cfg.harbor * 0.45) * (this.opts.sideways ? 1 : b.yieldF);
    const remaining = this.len - this.s;
    this.remaining = remaining;
    const target = Math.min(max, Math.sqrt(2 * b.cfg.accel * 0.4 * remaining) + 0.05);
    this.v = approach(this.v, target, b.cfg.accel * 0.6 * dt);
    const s0 = this.s;
    this.s = Math.min(this.len, this.s + this.v * dt);
    const u = this.len > 0 ? this.s / this.len : 1;
    const nx = this.fx + (this.to.x - this.fx) * u, nz = this.fz + (this.to.z - this.fz) * u;
    // nie in ein anderes Boot hineinschieben: anhalten, bis es weg ist
    if (this.s > s0) {
      const vorher = b.hitsAt(b.x, b.z, b.heading);
      const nachher = b.hitsAt(nx, nz, b.heading);
      this.halt = nachher && nachher !== vorher ? (this.halt ?? 0) + dt : 0;
      // beim Zuruecksetzen aus einer Blockade: lieber aufhoeren als in ein Boot hinein
      if (this.halt > 0 && this.opts.aufgeben) { b.speed = 0; b.reverse = false; b.blocked = false; return true; }
      if (this.halt > 0 && this.halt < 10) { this.s = s0; this.v = 0; b.speed = 0; b.blocked = true; return false; }
    }
    b.blocked = false;
    b.x = nx;
    b.z = nz;
    b.speed = this.opts.sideways ? 0.15 : this.v;
    b.thrusters = this.opts.thrusters ? 1 : 0;
    if (this.opts.heading !== undefined) b.steer(this.opts.heading, dt, this.opts.ausrichten ? 1.5 : 1);
    // ausrichten: erst fertig, wenn auch der Kurs stimmt (hoechstens 4 s nachdrehen)
    if (remaining < 0.01 && this.opts.ausrichten && Math.abs(wrapAngle(this.opts.heading - b.heading)) > 0.004) {
      this.nach = (this.nach ?? 0) + dt;
      if (this.nach < 4) { b.speed = 0; return false; }
      b.heading = this.opts.heading;
    }
    if (remaining < 0.01) { b.speed = 0; b.reverse = false; b.thrusters = 0; return true; }
    return false;
  }
}

// Auf der Stelle auf einen Kurs drehen (grosse Schiffe mit Querstrahlrudern oder Schleppern)
class DrehTask {
  constructor(h) { this.h = h; }
  start() { this.t = 0; }
  step(b, dt) {
    this.t += dt;
    b.setSpeed(0, dt);
    b.advance(b.speed * dt);
    b.thrusters = 1;
    b.steer(this.h, dt, 0.8);
    if (Math.abs(wrapAngle(this.h - b.heading)) < 0.01 || this.t > 120) { b.thrusters = 0; return true; }
    return false;
  }
}

class WaitTask {
  constructor(sec) { this.sec = sec; }
  start() { this.t = 0; }
  step(b, dt) { b.setSpeed(0, dt); b.advance(b.speed * dt); this.t += dt; return this.t >= this.sec; }
}

// Ankunft spaeter: das Boot ist bis dahin unsichtbar (zaehlt im Verkehr nicht) und erscheint erst,
// wenn am Startpunkt kein anderes Boot liegt oder faehrt (hoechstens 60 s zusaetzlich).
// Das Verstecken ist ein Zustand des Boots (b.versteckt), nicht nur dieser Aufgabe: bricht ein neuer
// Befehl (Zuweisen, Laden, Ablegen) das Warten ab, wartet das Boot im neuen Ablauf weiter unsichtbar
// auf freien Raum (begin) oder wird sofort wieder sichtbar (cancel, moorAt). Sonst lag es fuer immer
// unsichtbar mit sichtbaren Leinen in seiner Box (Fund Jorven 14.11.).
class EinfahrtWarten {
  constructor(sec) { this.sec = sec; }
  start(b) { this.t = 0; b.verstecken(true); }
  step(b, dt) {
    b.speed = 0;
    this.t += dt;
    if (this.t < this.sec) return false;
    if (this.t < this.sec + 60) {
      for (const o of b.mgr.alle()) {
        if (o === b || o.model?.visible === false) continue;
        const r = ((b.info.length ?? 10) + (o.info?.length ?? 10)) / 2 + 6;
        if ((o.x - b.x) ** 2 + (o.z - b.z) ** 2 < r * r) return false;
      }
    }
    b.verstecken(false);
    return true;
  }
}

// Auf ein Promise warten, hoechstens timeout Sekunden Spielzeit (z. B. game.people.anBord(id)).
class AwaitTask {
  constructor(make, timeout) { this.make = make; this.timeout = timeout; }
  start(b) {
    this.t = 0; this.done = false;
    try {
      const p = this.make(b);
      if (p && typeof p.then === 'function') p.then(() => { this.done = true; }, () => { this.done = true; });
      else this.done = true;
    } catch { this.done = true; }
  }
  step(b, dt) { this.t += dt; b.setSpeed(0, dt); return this.done || this.t >= this.timeout; }
}

// Warten, bis fn() true liefert (z. B. bis die Box frei ist), hoechstens timeout Sekunden.
class UntilTask {
  constructor(fn, timeout) { this.fn = fn; this.timeout = timeout; }
  start() { this.t = 0; }
  step(b, dt) {
    this.t += dt;
    b.setSpeed(0, dt);
    b.advance(b.speed * dt);
    let ok = true;
    try { ok = !!this.fn(b); } catch { ok = true; }
    return ok || this.t >= this.timeout;
  }
}

class CallTask {
  constructor(fn) { this.fn = fn; }
  start() {}
  step(b) { this.fn(b); return true; }
}

// Kurze Ruhe im Moment des Festmachens (P96, V06): 0,1 s echte Zeit, dann 'boat:moored' (Muenze, Klang).
// Nur fuer Boote im Bild bei 1x bis 3x; im Zeitraffer, ohne Kamera (Tests, Werkzeuge) und bei 8x gar nicht.
export const RUHE_MS = 100;
class RuheTask {
  start(b) {
    const g = b.game;
    this.t0 = performance.now();
    this.aktiv = !!b.mgr.view && !(g.testTempo > 0) && (g.speed ?? 1) <= 3 && b.mgr.inView(b.x, b.z, b.info.length);
  }
  step(b, dt) {
    b.setSpeed(0, dt);
    return !this.aktiv || performance.now() - this.t0 >= RUHE_MS;
  }
}

// Leinen werfen (on) oder loswerfen (off), eine nach der anderen.
class LinesTask {
  constructor(on) { this.on = on; }
  start(b) {
    this.i = 0; this.t = 0; this.told = -1; this.halt = 0;
    if (this.on) b.makeLines();
    this.n = b.lines.length;
    this.order = this.on ? b.lines.map((_, i) => i) : b.lines.map((_, i) => this.n - 1 - i);
  }
  step(b, dt) {
    if (this.i >= this.n) {
      if (!this.on) b.lines.length = 0;
      return true;
    }
    // Leinen annehmen (P48, features/leinen.js): Vor der ersten Leine wartet die Crew kurz, ob jemand
    // am Steg sie annimmt (b.leinenHalten(), höchstens 20 s Spielzeit). Mit Helfer gehen die Leinen zügiger.
    if (this.on && this.told === -1 && this.halt < 20 && b.leinenHalten?.()) {
      this.halt += dt;
      b.setSpeed(0, dt);
      return false;
    }
    const dur = this.on ? (b.leinenHelfer ? 0.32 : 0.5) : 0.35;
    const line = b.lines[this.order[this.i]];
    if (this.told !== this.i) {
      this.told = this.i;
      if (!this.on) line.straff = 0;     // Leine kommt los: sie haengt durch, bevor sie an Bord fliegt
      b.emit('boat:line', { on: this.on, index: this.order[this.i] });
    }
    this.t += dt;
    line.p = this.on ? clamp(this.t / dur, 0, 1) : clamp(1 - this.t / dur, 0, 1);
    if (this.t >= dur) {
      // Leine fest: Klick (Modul audio.js), nur beim Festmachen im Spiel, nicht beim Laden. Nur für Boote im
      // Bild, und bei 3x/8x nur die letzte Leine: sonst klickt es bei vollem Hafen zweimal je Sekunde
      if (this.on && b.berth?.kind !== 'buoy' && (this.i === this.n - 1 || !(b.game.speed > 1)) && b.mgr?.inView?.(b.x, b.z, b.info?.length ?? 8) !== false) {
        b.game.emit('sound', { name: 'leine-einrasten', volume: 0.6 });
      }
      this.i++; this.t = 0;
    }
    b.setSpeed(0, dt);
    return false;
  }
}

// Vor den Stegen warten: langsame Kreise (kleine Boote) oder treiben (grosse Schiffe).
class HoldTask {
  constructor(center, radius, speed, opts = {}) { this.c = center; this.r = radius; this.v = speed; this.opts = opts; }
  start(b) {
    this.a = Math.atan2(b.z - this.c.z, b.x - this.c.x);
    this.dir = Math.random() < 0.5 ? 1 : -1;
    this.drift = !this.v && (b.info.size === 'XL' || b.info.size === 'XXL');
    // W2-37: Segelboote auf einer Toern-Runde fahren keinen Kreis (der fuehrt mitten durch den Wind), sondern
    // kreuzen zur Luvmarke hinauf und laufen raumschots zurueck, jede Runde auf der anderen Seite
    this.runde = !!this.opts.runde && b.info.kind === 'sail' && b.segelWunsch > 0 && this.r >= 12 && !this.drift;
    this.leg = null;
    this.nr = (Math.random() * 4) | 0;
  }
  // naechster Schenkel der Runde: gerade Nummern hinauf (kreuzen), ungerade hinunter
  schenkel(b) {
    const W = b.mgr.wind.from, R = this.r, c = this.c;
    const w = { x: Math.cos(W), z: -Math.sin(W) }, quer = { x: Math.sin(W), z: Math.cos(W) };
    const n = this.nr++;
    const seite = (n >> 1) % 2 ? 1 : -1;
    const v = this.v ?? b.cfg.cruise * 0.6;
    if (n % 2 === 0) {
      const luv = { x: c.x + w.x * R * 0.7 + quer.x * seite * R * 0.15, z: c.z + w.z * R * 0.7 + quer.z * seite * R * 0.15 };
      return new PathTask([luv], { stop: false, kreuzen: true, kreuzBreite: clamp(R * 0.5, 8, kreuzBreite(b.info.length)), speed: v });
    }
    const seit = { x: c.x + quer.x * seite * R * 0.7, z: c.z + quer.z * seite * R * 0.7 };
    const lee = { x: c.x - w.x * R * 0.7, z: c.z - w.z * R * 0.7 };
    return new PathTask([seit, lee], { stop: false, speed: v });
  }
  step(b, dt) {
    // Flaute: kein Kreuzen, gemuetlich im Kreis (Segel haengen)
    if (this.runde && !this.leg && b.mgr.wind.strength < FLAUTE_UNTER) { this.runde = false; this.a = Math.atan2(b.z - this.c.z, b.x - this.c.x); }
    if (this.runde) {
      if (!this.leg) { this.leg = this.schenkel(b); this.leg.start(b); this.legZeit = 0; this.legStand = 0; }
      this.legZeit += dt;
      // steht der Schenkel (ein Boot liegt im Weg), nach einer Weile den naechsten nehmen
      this.legStand = b.blocked || b.speed < 0.05 ? this.legStand + dt : 0;
      // darf es hinauf gerade nicht kreuzen (haelt andere auf, kein Platz), nicht gegen den Wind: gleich hinunter
      const kz = this.leg.kz;
      const gesperrt = this.leg.opts.kreuzen && kz && !kz.kreuzt && kz.pauseBis > (b.game.time ?? 0) && this.legZeit > 1;
      if (this.leg.step(b, dt) || gesperrt || this.legStand > 8 || this.legZeit > 300) this.leg = null;
      return false;
    }
    if (this.drift) {
      b.setSpeed(0, dt);
      b.advance(b.speed * dt);
      return false;
    }
    const v = this.v ?? Math.min(0.6, b.cfg.harbor * 0.5);
    b.setSpeed(v, dt);
    this.a += (this.dir * b.speed * dt) / this.r;
    // W2-37: kleiner Kreis unter Segeln (Warten an der Startlinie, enge Toern-Runde): nie mit vollen Segeln durch
    // den Wind kreisen, sondern am Rand des Windkegels wenden (der Bug geht zuegig auf den anderen Bug)
    if (b.segelt()) {
      const K = (KREUZ_GRAD - 5) * GRAD;
      const h = wrapAngle(-(this.a + (this.dir * Math.PI) / 2));
      const d = wrapAngle(h - b.mgr.wind.from);
      if (Math.abs(d) < K) {
        this.a += d + this.dir * K;
        b.emit('boat:wende', { kreis: true });
      }
    }
    const tx = this.c.x + Math.cos(this.a) * this.r;
    const tz = this.c.z + Math.sin(this.a) * this.r;
    // Richtung = Tangente an den Kreis, sanft auf die Kreisbahn ziehen
    b.x += (tx - b.x) * Math.min(1, dt * 0.8);
    b.z += (tz - b.z) * Math.min(1, dt * 0.8);
    const tang = this.a + (this.dir * Math.PI) / 2;
    b.steer(Math.atan2(-Math.sin(tang), Math.cos(tang)), dt, 1.5);
    return false;
  }
}

// ---------------------------------------------------------------------------------------------
// Ein animiertes Boot

const SEG = 8;                 // Liniensegmente je Festmacher
const STRAFF_S = 0.45;         // so lange braucht eine gelandete Leine, bis sie dicht ist (P96)
// Wie stark ein Boot vom Fender zurueckfedert: kleine Boote deutlich, grosse Schiffe kaum (P96, V05)
const FEDER_GROESSE = { S: 1.4, M: 1, L: 0.7, XL: 0.35, XXL: 0.2 };
const MAX_LINES = 6;

class BoatAnim {
  constructor(mgr, model, opts = {}) {
    this.mgr = mgr;
    this.game = mgr.game;
    this.model = model;

    const info = { ...(model.userData.boat || {}), ...opts };
    if (!info.length || !info.beam) {
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      info.length ||= Math.max(1, size.x);
      info.beam ||= Math.max(0.6, size.z);
      info.height ||= size.y;
    }
    info.size = SIZES[info.size] ? info.size : sizeFor(info.length);
    this.parts = collectParts(model);
    info.kind ||= this.parts.sails.length ? 'sail' : this.parts.oars.length ? 'row' : 'motor';
    info.freeboard ??= clamp(info.length * 0.07, 0.35, 6);
    this.info = info;
    this.cfg = { ...SIZES[info.size], ...(opts.cfg || {}) };
    this.id = info.id ?? model.userData.pick?.id ?? model.userData.id ?? model.uuid;
    // Eigene Animation des Modells (z. B. S: Riemen, Schaufelrad, Aussenborder) und Segel-Umschalter
    this.animateFn = typeof opts.animate === 'function' ? opts.animate : null;
    this.setSailsFn = typeof opts.setSails === 'function' ? opts.setSails : null;
    this.sailsShown = null;

    model.rotation.order = 'YZX';
    if (!model.parent) this.game.scene.add(model);

    this.x = model.position.x;
    this.z = model.position.z;
    this.heading = model.rotation.y;
    this.speed = 0;
    this.prevSpeed = 0;
    this.turnRate = 0;
    this.reverse = false;
    this.thrusters = 0;
    this.yieldF = 1;          // Verkehr: 0 = anhalten, 1 = freie Fahrt
    this.lane = 0;            // seitlicher Versatz zur Bahn (m, + = Steuerbord)
    this.laneWant = 0;
    this.blockedFor = 0;
    this.ghost = 0;
    this.bump = 0;            // kleines Nicken beim Festmachen
    this.state = 'idle';
    this.tasks = [];
    this.task = null;
    this.berth = null;
    this.moored = false;
    this.versteckt = false;   // wartet unsichtbar auf die Einfahrt (EinfahrtWarten)
    this.lines = [];

    this.sail = opts.sails ?? model.userData.sailsUp ?? (info.kind === 'sail' && this.parts.sails.length ? 1 : 0);
    this.sail = this.sail ? 1 : 0;
    this.sailTarget = this.sail;
    // Segeln wie echt (W2-04, render/segeln.js): segelWunsch sagt der Auftrag (undock/hold/sailTo),
    // sailTarget ist, was das Boot wirklich fuehrt (im Hafen und hoch am Wind unter Motor)
    this.segelWunsch = this.sail;
    this.segelRegel = new SegelRegel();
    this.draussen = null;
    this.draussenUhr = 0;
    this.leeBaum = 0;
    this.fock = 0;
    this.dreht = false;
    this.fender = 0;
    this.fenderTarget = 0;
    this.boom = 0;
    this.spin = 0;
    this.rowPhase = 0;
    this.ph = [Math.random() * TAU, Math.random() * TAU, Math.random() * TAU, Math.random() * TAU];

    // Klampen im Modellraum, einmal bestimmen
    model.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(model.matrixWorld).invert();
    const local = (name, fallback) => {
      const o = this.parts.cleats[name];
      if (!o) return fallback;
      return o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    };
    const L = info.length, B = info.beam, fb = info.freeboard;
    this.cleat = {
      bow: local('cleat-bow', new THREE.Vector3(L * 0.46, fb, 0)),
      stern: local('cleat-stern', new THREE.Vector3(-L * 0.44, fb, 0)),
      sternPort: local('cleat-stern-port', null),
      sternStbd: local('cleat-stern-stbd', null),
      mid: local('cleat-mid', null),
      B,
    };

    // Kielwasser, Schaum und Leinen liegen flach im Wasser, nicht im schaukelnden Modell
    this.wake = new THREE.Mesh(mgr.wakeGeo, mgr.wakeMat);
    this.wake.name = 'wake';
    this.wake.renderOrder = 2;
    this.wake.visible = false;
    mgr.root.add(this.wake);
    this.foam = null;
    if (info.size === 'L' || info.size === 'XL' || info.size === 'XXL') {
      this.foam = [new THREE.Mesh(mgr.foamGeo, mgr.foamMat), new THREE.Mesh(mgr.foamGeo, mgr.foamMat)];
      for (const f of this.foam) { f.visible = false; f.renderOrder = 2; mgr.root.add(f); }
    }
    this.lineGeo = new THREE.BufferGeometry();
    this.linePos = new Float32Array(MAX_LINES * SEG * 2 * 3);
    this.lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    this.lineObj = new THREE.LineSegments(this.lineGeo, mgr.lineMat);
    this.lineObj.frustumCulled = false;
    this.lineObj.visible = false;
    this.lineObj.name = 'mooring-lines';
    mgr.root.add(this.lineObj);

    this._resolve = null;
    this.apply(0, this.game.time);
  }

  // --- Befehle --------------------------------------------------------------------------------

  /** Sofort an eine Stelle setzen (z. B. beim Laden). heading in rad. */
  place(x, z, heading = this.heading) {
    this.cancel();
    this.x = x; this.z = z; this.heading = heading; this.speed = 0;
    this.state = 'idle';
    return this;
  }

  /** Sofort festgemacht an einen Liegeplatz setzen, mit Leinen, Fendern und Persenning (Laden eines Spielstands). */
  moorAt(berth) {
    this.cancel();
    const b = normBerth(berth);
    this.berth = b;
    const f = this.finalPose(b);
    this.x = f.x; this.z = f.z; this.heading = b.heading; this.speed = 0;
    this.sail = this.sailTarget = this.segelWunsch = 0;
    this.fender = this.fenderTarget = b.kind === 'buoy' ? 0 : 1;
    this.makeLines();
    for (const l of this.lines) { l.p = 1; l.straff = 1; }
    this.moored = true;
    this.state = 'moored';
    return this;
  }

  /** Einen Kurs abfahren. points: [{ x, z }, ...] in Metern. opts: speed, harbor, sails (true/false), hold, stop, kreuzen. */
  sailTo(points, opts = {}) {
    const p = this.begin();
    if (this.moored) this.pushUndock(opts);
    if (opts.sails !== undefined) this.push(new CallTask((b) => b.setSails(opts.sails)));
    this.push(new CallTask((b) => { b.state = 'sailing'; }));
    // opts.kreuzen (W2-37): Segelboot kreuzt auf diesem Kurs gegen den Wind, wo draussen Platz ist
    this.push(new PathTask(points, { speed: opts.speed, harbor: opts.harbor, stop: opts.stop, route: opts.route, kreuzen: opts.kreuzen }));
    const last = points[points.length - 1];
    this.push(new CallTask((b) => { b.emit('boat:arrive'); }));
    if (opts.hold && last) {
      this.push(new CallTask((b) => { b.state = 'waiting'; b.finish(true); }));
      this.push(new HoldTask(last, opts.radius ?? Math.max(3, this.info.length * 1.1)));
    } else {
      this.push(new CallTask((b) => { b.state = 'idle'; b.finish(true); }));
    }
    return p;
  }

  /** Vor den Stegen warten, bis ein Platz zugewiesen wird. */
  hold(point = { x: this.x, z: this.z }, opts = {}) {
    const p = this.begin();
    if (opts.sails !== undefined) this.push(new CallTask((b) => b.setSails(opts.sails)));
    this.push(new CallTask((b) => { b.state = opts.state ?? 'waiting'; b.emit('boat:hold'); b.finish(true); }));
    this.push(new HoldTask(point, opts.radius ?? Math.max(3, this.info.length * 1.1), opts.speed, { runde: opts.runde }));
    return p;
  }

  /** Anlegen an einen Liegeplatz ({ x, z, heading, kind, length, width, side } oder berthFromPlatz()). */
  dock(berth, opts = {}) {
    const p = this.begin();
    // opts.waitFor: () => true, sobald der Platz frei ist (das vorige Boot hat ihn verlassen)
    if (opts.waitFor) this.push(new UntilTask(opts.waitFor, 120));
    // opts.verzoegerung: erst nach so vielen Sekunden losfahren (Ankuenfte nicht alle zugleich)
    // Ein ankommendes Boot (opts.einfahrt) ist waehrenddessen noch nicht zu sehen: es liegt sonst
    // sichtbar am Startpunkt im Weg der anderen, und es taucht erst auf, wenn dort Platz ist.
    if (opts.verzoegerung > 0) this.push(opts.einfahrt ? new EinfahrtWarten(opts.verzoegerung) : new WaitTask(opts.verzoegerung));
    else if (opts.see?.length && opts.einfahrt) this.push(new EinfahrtWarten(0));
    // opts.see: Anfahrt von weit draussen auf See (Seezugang des Gelaendes, grobe Punkte ueber Wasser)
    // bis vor die Einfahrt; ab dort sucht der Fahrweg der Karte den Weg zum Platz.
    if (opts.see?.length) this.push(new PathTask(opts.see, { see: true, rein: true, stop: false }));
    // Ankunft von See: jetzt im Revier (Spielregeln, Selbst-Einfahren bei Andrang)
    if (opts.einfahrt) this.push(new CallTask((bt) => bt.emit('boat:im-revier')));
    // opts.vorruecken(boot) -> { x, z, h } | null: danach unbemerkt naeher heran (boat-view naeherStart)
    if (opts.vorruecken) this.push(new CallTask((bt) => {
      const p = opts.vorruecken(bt);
      if (p && Number.isFinite(p.x)) { bt.x = p.x; bt.z = p.z; if (Number.isFinite(p.h)) bt.heading = p.h; }
    }));
    // opts.signal: (boot) => true, sobald das Hafensignal das Boot einlaufen laesst (P91); es wartet fest an Boje
    // oder Anker auf der Reede, nicht im Fahrwasser vor der Einfahrt
    if (this.moored) this.pushUndock({ takt: opts.takt, warte: opts.warte, signal: opts.signal });
    let b = normBerth(berth);
    if (b.kind === 'buoy') b = { ...b, heading: this.bojenKurs(b) };
    const big = this.info.size === 'XL' || this.info.size === 'XXL';
    this.push(new CallTask((bt) => {
      bt.state = 'docking';
      bt.berth = b;
      if (bt.sail > 0.01 || bt.sailTarget > 0) bt.setSails(false);
      bt.fenderTarget = b.kind === 'buoy' ? 0 : 1;
      if (bt.info.size === 'XXL') bt.emit('boat:horn', { reason: 'arrive' });
    }));
    const pts = this.approachPoints(b);
    if (opts.via) pts.unshift(...opts.via);
    const f = this.finalPose(b);
    // Marschfahrt, das Bremsen vor dem Ziel macht PathTask (wird von selbst Hafenfahrt).
    // Kleine Boote sollen nach dem Zuweisen in wenigen Sekunden am Platz sein: Tempo nach Weglaenge,
    // zuegig beschleunigen und kraeftig abbremsen.
    let speed = opts.speed, brake = 1;
    // Wind (P34): große Boote mit Wind von achtern legen bei Starkwind vorsichtiger an
    let wf = 1;
    try { wf = clamp(Number(this.mgr.anlegeFaktor?.(this.info, b)) || 1, 0.2, 1); } catch { wf = 1; }
    if (speed === undefined) {
      if (big) speed = this.cfg.harbor;
      else {
        let len = 0, px = this.x, pz = this.z;
        for (const q of pts) { len += Math.hypot(q.x - px, q.z - pz); px = q.x; pz = q.z; }
        speed = clamp(len / (opts.seconds ?? 8), this.cfg.cruise, this.cfg.cruise * 2.4);
        brake = 2.2;
      }
      if (wf < 1) { speed *= wf; brake = Math.max(1, brake * wf); }
    }
    if (b.kind === 'paeckchen') {
      // Paeckchen (P27): parallel neben das Boot innen, dann seitlich heran (Leinen ueber, heranholen),
      // so streift der Rumpf das innere Boot beim Eindrehen nicht
      this.push(new PathTask(pts, { speed: big ? undefined : speed, brake, harbor: big, route: opts.route, thrusters: this.info.size !== 'S' }));
      this.push(new StraightTask(f, { sideways: true, thrusters: this.info.size !== 'S', speed: big ? 0.35 : 0.45, heading: b.heading }));
    } else if (BOX_KINDS.has(b.kind) || b.kind === 'buoy') {
      this.push(new PathTask(pts, { speed, brake, route: opts.route, thrusters: b.kind !== 'buoy' && this.info.size !== 'S' && this.info.size !== 'M' }));
    } else if (!big) {
      // laengsseits: parallel neben den Platz, dann die letzte halbe Breite seitlich an den Steg
      // (Leine ueber und heranholen) und dabei genau auf den Platzkurs
      // Liegt achteraus vom Platz kein freies Wasser (Kutter an FK01/FK02: Kai hinter und vor dem Platz, Steg
      // dahinter), kommt das Boot von der Seite: querab an eine Stelle mit freiem Drehkreis, dort auf der
      // Stelle auf den Platzkurs drehen und seitlich heran.
      // Die Karte zeichnet Land auf 1,5 m genau: liegt der Anlauf von achtern dennoch mit dem Rumpf auf Land
      // (Landzunge hinter dem Platz, Kueste 6 Stufe 9 Stegbild 8, Platz F02), auch von der Seite kommen
      const anLand = (p, q) => rumpfAnLand(this.mgr.wasser, p.x, p.z, Math.atan2(-(q.z - p.z), q.x - p.x), this.info.length, this.info.beam, true);
      const achterFrei = this.rumpfWegFrei(pts.slice(0, 2), b.heading) && !anLand(pts[0], pts[1]) && !anLand(pts[1], pts[2] ?? f);
      const seit = achterFrei ? null : this.drehStelleQuerab(b, f);
      // Auch querab kein Drehkreis (Platz am Ende einer engen Gasse, Land achteraus): wie die grossen Schiffe
      // von vorn kommen, voraus drehen und rueckwaerts bis querab
      const vonVorn = achterFrei || seit ? null : this.anlaufVonVorn(b, f);
      const strahl = this.info.size !== 'S' && this.info.size !== 'M';
      if (seit) {
        this.push(new PathTask([...(opts.via ?? []), seit], { speed, brake, route: opts.route, thrusters: strahl }));
        this.push(new DrehTask(b.heading));
      } else if (vonVorn) {
        this.push(new PathTask([...(opts.via ?? []), vonVorn.dreh], { speed, brake, route: opts.route, thrusters: strahl }));
        this.push(new DrehTask(b.heading));
        if (vonVorn.linie) this.push(new StraightTask(vonVorn.linie, { sideways: true, thrusters: strahl, speed: 0.45, heading: b.heading }));
        this.push(new StraightTask(vonVorn.querab, { reverse: true, thrusters: strahl, speed: 0.5, heading: b.heading }));
      } else {
        // Weder von der Seite noch von vorn Platz: den Anlauf von achtern so weit kuerzen, dass er nicht
        // ueber Land fuehrt (Landzunge am Ende der Gasse)
        if (!achterFrei && (!this.mgr.wasser(pts[0].x, pts[0].z) || anLand(pts[0], pts[1]))) {
          const dxh = Math.cos(b.heading), dzh = -Math.sin(b.heading), a0 = pts[0], a1 = pts[1];
          for (const anteil of [0.8, 0.6, 0.45, 0.3]) {
            const q = { x: a1.x + (a0.x - a1.x) * anteil, z: a1.z + (a0.z - a1.z) * anteil };
            if (Math.hypot(q.x - a1.x, q.z - a1.z) < 0.5 || !this.mgr.wasser(q.x, q.z)) continue;
            if (!anLand(q, a1) && !rumpfAnLand(this.mgr.wasser, q.x, q.z, Math.atan2(-dzh, dxh), this.info.length, this.info.beam, true)) { pts[0] = q; break; }
          }
        }
        this.push(new PathTask(pts, { speed, brake, route: opts.route, thrusters: strahl }));
      }
      this.push(new StraightTask(f, { sideways: true, thrusters: this.info.size !== 'S', speed: 0.45, heading: b.heading, ausrichten: true }));
    } else {
      // Grosse Schiffe: parallel zur Kante stoppen, dann mit Querstrahlrudern seitlich heran.
      // Liegt hinter dem Platz Land (Mole, Kaiecke), kaeme der Rumpf beim Anlauf von achtern darueber:
      // dann von vorn kommen, auf freiem Wasser auf der Stelle drehen und rueckwaerts bis querab (P84).
      const vonVorn = this.rumpfWegFrei(pts, b.heading) ? null : this.anlaufVonVorn(b, f);
      if (vonVorn) {
        this.push(new PathTask([...(opts.via ?? []), vonVorn.dreh], { harbor: true, route: opts.route }));
        this.push(new DrehTask(b.heading));
        if (vonVorn.linie) this.push(new StraightTask(vonVorn.linie, { sideways: true, thrusters: true, speed: 0.5, heading: b.heading }));
        this.push(new StraightTask(vonVorn.querab, { reverse: true, thrusters: true, speed: 0.6, heading: b.heading }));
      } else this.push(new PathTask(pts, { harbor: true, route: opts.route, ...(wf < 1 ? { speed: this.cfg.harbor * wf } : {}) }));
      this.push(new StraightTask(f, { sideways: true, thrusters: true, speed: 0.35 * wf, heading: b.heading }));
    }
    this.push(new CallTask((bt) => {
      bt.heading = wrapAngle(bt.heading);
      // Ankommen: Bug taucht kurz ein und wippt nach, Fender druecken sich ein (P96, V05)
      bt.bump = 1;
      if (b.kind !== 'buoy') bt.emit('boat:kontakt', { berth: b.id, art: b.kind, heading: b.heading, side: b.side ?? 0 });
    }));
    this.push(new LinesTask(true));
    this.push(new RuheTask());
    this.push(new CallTask((bt) => {
      bt.moored = true;
      bt.state = 'moored';
      // Fest an Box oder Boje (auch in einer Engstelle zwischen Stegen): Freigaben zurueckgeben,
      // sonst haelt ein liegendes Boot den Gegenverkehr bis zum Ablegen auf
      bt.mgr.engstellen.releaseAll(bt);
      bt.wartetVorEngstelle = false;
      bt.emit('boat:moored', { berth: b.id });
      bt.finish(true);
    }));
    return p;
  }

  /** Ablegen und einem Kurs folgen. opts: sails (Segel setzen, sobald frei), remove (am Ende entfernen), verzoegerung (s). */
  undock(points = [], opts = {}) {
    const p = this.begin();
    // opts.verzoegerung: erst nach so vielen Sekunden ablegen (abends nicht alle zugleich)
    // Nur wer fest liegt, wartet: ein Boot, das gerade unterwegs ist (z. B. abgewiesen auf dem Weg zur
    // Boje), faehrt sofort weiter, sonst stuende es mitten im Fahrwasser und alle anderen dahinter.
    if (opts.verzoegerung > 0 && this.moored) this.push(new WaitTask(opts.verzoegerung));
    if (this.moored) this.pushUndock(opts);
    // noch nicht fest (beim Anlegen unterbrochen): halb gelegte Leinen los, sonst zoege das Boot sie mit
    else if (this.lines.length) this.push(new CallTask((bt) => { bt.lines.length = 0; }));
    if (points.length) {
      if (opts.sails) this.push(new CallTask((b) => b.setSails(true)));
      this.push(new CallTask((b) => { b.state = 'leaving'; }));
      this.push(new PathTask(points, { speed: opts.speed, harbor: opts.harbor, stop: opts.stop ?? (opts.see?.length ? false : undefined), route: opts.route }));
      // opts.see: danach weiter hinaus auf See bis zum Seezugang (dort verschwindet das Boot)
      if (opts.see?.length) this.push(new PathTask(opts.see, { see: true, stop: false }));
    }
    this.push(new CallTask((b) => {
      b.state = 'idle';
      b.emit('boat:left');
      b.finish(true);
      if (opts.remove) b.remove();
    }));
    return p;
  }

  setSails(up) {
    if (!this.parts.sails.length && this.info.kind !== 'sail') return;
    this.segelWunsch = up ? 1 : 0;
    this.segelZiel();
  }

  // Was das Boot wirklich fuehrt: Wunsch des Auftrags und Erlaubnis der Segelregel (W2-04)
  segelZiel() {
    // W2-37: bei Starkwind gerefft (Segel nur zum Teil gesetzt), sonst voll
    const t = this.segelWunsch && this.segelRegel.erlaubt ? segelHoehe(this.mgr.wind.strength, ECONOMY.wind?.stark ?? 0.55) : 0;
    if (t !== this.sailTarget) {
      const neu = (t > 0) !== (this.sailTarget > 0);
      this.sailTarget = t;
      if (neu) this.emit('boat:sails', { up: !!t });
    }
  }

  // W2-04 (A2, B1): Auf Ueberfahrten (Ablegen hinaus, Anfahrt von See) Segel erst draussen setzen und vor
  // dem Hafen bergen, unter 40 Grad zum Wind unter Motor; mit 4 s Nachlauf. Regatta, Tagestoern-Runden und
  // Warten (sailTo ohne Fahrweg, hold) behalten ihre Segel.
  segelRegeln(dt) {
    if (!this.parts.sails.length && this.info.kind !== 'sail') return;
    const t = this.task;
    // W2-37: auch Kurse mit kreuzen (Vorbeifahrer): kann das Boot dort gerade nicht kreuzen (kein Platz, haelt
    // andere auf, ausserhalb des Bildes), faehrt es nicht mit vollen Segeln in den Wind, sondern unter Motor
    const auto = this.segelWunsch > 0 && t instanceof PathTask && !!(t.opts?.route || t.opts?.see || t.opts?.kreuzen);
    let draussen = true;
    if (auto && t.opts.kreuzen && !t.opts.route && !t.opts.see) this.draussen = null;
    else if (auto) {
      this.draussenUhr -= dt;
      if (this.draussen === null || !this.segelRegel.auto || this.draussenUhr <= 0) {
        this.draussenUhr = 0.5;
        this.draussen = this.istDraussen(t);
      }
      draussen = this.draussen;
    } else this.draussen = null;
    // W2-37: wer kreuzt, behaelt die Segel auch in der Wende; bei Flaute auf Ueberfahrten unter Motor
    const kreuzt = !!this.movingTask()?.kz?.kreuzt;
    this.segelRegel.schritt(dt, { auto, rel: this.mgr.wind.from - this.heading, draussen, kreuzt, flaute: this.mgr.wind.strength < FLAUTE_UNTER });
    this.segelZiel();
  }

  /** Faehrt das Boot gerade unter Segeln (gesetzt, nicht fest)? */
  segelt() {
    return this.info.kind === 'sail' && this.sail > 0.5 && this.sailTarget > 0 && !this.moored;
  }

  /** Draussen auf freiem Wasser (fuer die Ausweichregeln unter Segeln, W2-37), je Sekunde neu. */
  aufSee() {
    const j = this.game.time ?? 0;
    if (this._seeT !== undefined && Math.abs(j - this._seeT) < 1) return this._see;
    this._seeT = j;
    const fr = this.game.fahrwasser?.freiRadius;
    let r = Infinity;
    if (typeof fr === 'function') { try { r = Number(fr(this.x, this.z, (this.info.draft ?? 1) + 0.3)); } catch { r = Infinity; } }
    this._see = !(r < HAFEN_ABSTAND_M);
    return this._see;
  }

  /**
   * Darf das Boot auf dieser Fahrt kreuzen (W2-37)? Segelboot mit Segelwunsch, genug Wind, im Bild, draussen
   * (Ueberfahrten wie die Segelregel) oder auf einer Toern-Runde, genug Weg bis zum Ziel und vor keiner
   * Engstelle. Im Hafen bleibt es beim Motor (W2-04).
   */
  darfKreuzen(t, rest) {
    if (this.info.kind !== 'sail' || !(this.segelWunsch > 0)) return false;
    const o = t.opts ?? {};
    if (!(o.route || o.see || o.kreuzen)) return false;
    if (this.zeitraffer) return false;                     // ausserhalb des Bildes gerade durch (Zeitraffer)
    if (this.mgr.wind.strength < FLAUTE_UNTER) return false;
    if ((this.kreuzStoertBis ?? -1e9) > (this.game.time ?? 0)) return false;
    const ende = kreuzEnde(this.info.length, t.kz?.breite);
    if (o.stop !== false && rest < ende) return false;
    // vor einer Engstelle (Hafeneinfahrt, Rinne auf See) wieder auf der Bahn
    const s = t.s ?? 0;
    if (t.eng) for (const e of t.eng) if (!e.fertig && e.aus > s - this.info.length && e.ein - s < ende + 30) return false;
    if (t.einfahrt && t.einfahrt.aus > s - this.info.length && t.einfahrt.ein - s < ende + 30) return false;
    // Runden und Vorbeifahrer (kreuzen: true): rundum freies Wasser wie draussen; Ueberfahrten: wie die Segelregel
    if (o.kreuzen) return this.aufSee();
    return this.draussen === true;
  }

  /** Liegt voraus auf diesem Bug freies Wasser ohne Boote (W2-37)? Kurz gemerkt (0,3 s je Bug). */
  kreuzFrei(seite) {
    const j = this.game.time ?? 0;
    const c = (this._kf ||= {});
    const m = c[seite];
    if (m && Math.abs(j - m.t) < 0.3) return m.v;
    const h = schlagKurs(this.mgr.wind.from, seite);
    const r = this.info.beam / 2 + 1.5, tief = Math.min((this.info.draft ?? 1) + 0.3, 9);
    const L = this.info.length;
    let v = true;
    for (const f of [0.5, 1]) {
      const d = (L + 6 + this.speed * 2) * f;
      const x = this.x + Math.cos(h) * d, z = this.z - Math.sin(h) * d;
      if ((this.mgr.frei && !this.mgr.frei(x, z, r, tief)) || rumpfAnLand(this.mgr.wasser, x, z, h, L, this.info.beam, true) || this.hitsAt(x, z, h)) { v = false; break; }
    }
    c[seite] = { t: j, v };
    return v;
  }

  // Frei draussen: hinter der Hafeneinfahrt (wer hinausfaehrt) und rundum HAFEN_ABSTAND_M freies Wasser
  istDraussen(t) {
    const L = this.info.length;
    const e = t.einfahrt;
    if (e && this.state === 'leaving' && (t.s ?? 0) < e.aus + L) return false;
    const fr = this.game.fahrwasser?.freiRadius;
    if (typeof fr !== 'function') return true;
    let r = Infinity;
    try { r = Number(fr(this.x, this.z, (this.info.draft ?? 1) + 0.3)); } catch { r = Infinity; }
    return !(r < HAFEN_ABSTAND_M);
  }

  /** Aus der Szene nehmen und Speicher freigeben. */
  remove() {
    this.cancel();
    this.mgr.boats.delete(this);
    this.model.parent?.remove(this.model);
    this.mgr.root.remove(this.wake, this.lineObj);
    if (this.knoten) this.mgr.root.remove(this.knoten);
    if (this.foam) this.mgr.root.remove(...this.foam);
    if (this.schraube) this.mgr.root.remove(...this.schraube);
    this.lineGeo.dispose();
  }

  /** Unsichtbar bis zur Einfahrt (EinfahrtWarten). Leinen, Kielwasser und Schaum folgen dem Modell. */
  verstecken(an) {
    if (!an && !this.versteckt) return;
    this.versteckt = !!an;
    this.model.visible = !an;
  }

  cancel() {
    this.verstecken(false);
    this.mgr.engstellen.releaseAll(this);
    this.wartetVorEngstelle = false;
    this.tasks.length = 0;
    this.task = null;
    this.thrusters = 0;
    this.reverse = false;
    this.dreht = false;
    this.finish(false);
  }

  // --- intern: Ablauf -------------------------------------------------------------------------

  /** Rest der Anfahrt von See (PathTask mit opts.rein), laufend und noch geplant, oder null. */
  restSee() {
    const rest = [];
    const t = this.task;
    if (t instanceof PathTask && t.opts?.rein && t.points?.length) {
      // ab dem naechsten Punkt vor dem Boot (die Punkte liegen dicht, alle 12 m)
      let bi = 0, bd = Infinity;
      t.points.forEach((p, i) => { const d = Math.hypot(p.x - this.x, p.z - this.z); if (d < bd) { bd = d; bi = i; } });
      const p = t.points[bi], n = t.points[bi + 1];
      const vor = n ? (n.x - p.x) * (p.x - this.x) + (n.z - p.z) * (p.z - this.z) > 0 : bd > 1;
      rest.push(...t.points.slice(vor ? bi : bi + 1));
    }
    for (const q of this.tasks) if (q instanceof PathTask && q.opts?.rein) rest.push(...q.points);
    return rest.length ? rest : null;
  }

  begin() {
    // Ein neuer Auftrag (Zuweisen, Warten) unterwegs auf dem Seeweg: erst den Seeweg zu Ende fahren,
    // sonst fuehre das Boot von weit draussen gerade ueber Land auf die Karte
    const see = this.restSee();
    this.mgr.engstellen.releaseAll(this);
    this.wartetVorEngstelle = false;
    this.tasks.length = 0;
    this.task = null;
    this.finish(false);
    // Wartete das Boot noch unsichtbar auf seine Einfahrt: im neuen Ablauf erst auftauchen, wenn am
    // Startpunkt Platz ist (ohne weitere Wartezeit)
    if (this.versteckt) this.push(new EinfahrtWarten(0));
    if (see) { this.push(new PathTask(see, { see: true, rein: true, stop: false })); this.push(new CallTask((bt) => bt.emit('boat:im-revier'))); }
    return new Promise((res) => { this._resolve = res; });
  }
  finish(ok) { const r = this._resolve; this._resolve = null; if (r) r(ok); }
  push(task) { this.tasks.push(task); }

  pushUndock(opts = {}) {
    const b = this.berth;
    // Leute vom Steg erst wieder an Bord lassen (Modul render/people.js), dann Leinen los
    if (b && b.kind !== 'buoy') this.push(new AwaitTask((bt) => bt.game.people?.anBord?.(bt.id), 20));
    // opts.signal: (boot) => true, sobald das Hafensignal es einlaufen laesst (P91, features/hafensignal.js).
    // Zuerst gefragt: Bei Gruen duerfen mehrere Wartende zugleich los; Nachbar-Pruefung und Ablegetakt
    // danach verteilen sie, sonst legten alle Boote eines Bojenfelds im selben Augenblick ab.
    if (opts.signal) this.push(new UntilTask((bt) => opts.signal(bt), 1200));
    // erst ablegen, wenn kein anderes Boot direkt daneben unterwegs ist (wie im echten Hafen)
    this.push(new UntilTask((bt) => !bt.nachbarUnterwegs(), 25));
    // opts.takt: (boot) => true, sobald dieses Boot an der Reihe ist (gemeinsamer Ablegetakt aller
    // Boote, render/boat-view.js); erst unmittelbar vor dem Leinenloswerfen gefragt
    if (opts.takt) this.push(new UntilTask((bt) => opts.takt(bt), 180));
    // opts.warte: (boot) => true, sobald das Boot frei ist (Paeckchen: das aeussere Boot ist fort)
    if (opts.warte) this.push(new UntilTask((bt) => opts.warte(bt), 240));
    this.push(new CallTask((bt) => {
      bt.state = 'casting-off';
      bt.emit('boat:cast-off', { berth: b?.id });
      if (b?.kind !== 'buoy' && (bt.info.size === 'XL' || bt.info.size === 'XXL')) bt.emit('boat:horn', { reason: 'leave' });
    }));
    this.push(new LinesTask(false));
    this.push(new CallTask((bt) => { bt.moored = false; bt.state = 'leaving'; bt.ablegeOrt = b && b.kind !== 'buoy' ? { x: b.x, z: b.z, r: b.length / 2 + bt.info.length * 1.5 } : null; }));
    if (!b) return;
    const L = this.info.length, B = this.info.beam;
    const dx = Math.cos(b.heading), dz = -Math.sin(b.heading);
    const px = Math.sin(b.heading), pz = Math.cos(b.heading);
    if (b.kind === 'buoy') {
      // Leine von der Boje los, das Boot treibt kurz zurueck
      this.push(new StraightTask({ x: this.x - dx * L * 0.25, z: this.z - dz * L * 0.25 }, { reverse: true, speed: 0.9 }));
    } else if (BOX_KINDS.has(b.kind)) {
      // rueckwaerts aus der Box
      // so weit zurueck, dass das Boot beim Drehen die Nachbarn nicht beruehrt
      // Mitte eine halbe Bootslaenge plus Luft vor dem Boxende: beim Drehen auf der Stelle
      // bleiben Bug und Heck vor den Nachbarboxen und vor der gegenueberliegenden Reihe
      const back = b.length / 2 + L * 0.5 + 0.7;
      this.push(new StraightTask({ x: b.x - dx * back, z: b.z - dz * back }, { reverse: true }));
    } else {
      // seitlich frei kommen, dann voraus
      const out = -b.side;
      const big = this.info.size === 'XL' || this.info.size === 'XXL';
      // Paeckchen (P27): weiter hinaus, damit Bug und Heck beim Drehen das Boot innen nicht streifen
      const pk = b.kind === 'paeckchen';
      let off = pk ? Math.max(B * 1.2 + 1, L * 0.5 - B * 0.5) : big ? B * 1.2 : B * 0.6;
      // Kleine und mittlere Boote laengsseits (Stirnplatz, Kai): so weit seitlich frei, dass sie danach auf
      // der Stelle drehen koennen, ohne mit Bug oder Heck ueber den Steg zu schwenken (Pruefwelle 29.11.,
      // Steg E Kopf: ein L-Boot drehte 2,7 m neben dem Steg und schwenkte darueber). Nur so weit Wasser frei ist.
      let eng = false;
      if (!pk && !big) {
        const frei = this.mgr.frei, t = (this.info.draft ?? 1) + 0.2;
        const ziel = Math.max(off, L * 0.5 - B * 0.5 + 0.6);
        // Liegt voraus und achteraus kein freies Wasser (enge Ecke am Kai), so weit seitlich hinaus, bis der
        // ganze Drehkreis frei ist; dort dreht das Boot auf der Stelle (PathTask, b.engAbgelegt)
        const geradeFrei = this.rumpfWegFrei([{ x: this.x + px * out * ziel, z: this.z + pz * out * ziel }, { x: this.x + px * out * ziel + dx * L, z: this.z + pz * out * ziel + dz * L }], b.heading, true);
        const dreh = !geradeFrei && frei ? this.drehStelleQuerab(b, { x: this.x, z: this.z }) : null;
        if (dreh) { off = Math.hypot(dreh.x - this.x, dreh.z - this.z); eng = true; } else {
          for (let o2 = ziel; o2 > off; o2 -= 0.5) {
            if (!frei || frei(this.x + px * out * o2, this.z + pz * out * o2, B / 2 + 0.3, t)) { off = o2; break; }
          }
        }
      }
      const querab = { x: this.x + px * out * off, z: this.z + pz * out * off };
      this.push(new StraightTask(querab, { sideways: true, thrusters: big || pk, speed: big ? 0.35 : pk ? 0.5 : Math.min(0.5, 0.3 + off * 0.03), heading: b.heading }));
      if (eng) this.push(new CallTask((bt) => { bt.engAbgelegt = true; }));
      // Grosse Schiffe fahren erst geradeaus an der Kante entlang frei, bevor sie abdrehen: sonst
      // schwenkt das Heck gleich neben dem Platz ueber die Kaikante (P84)
      if (big && !pk) {
        const k = [1.2, 0.8, 0.5].find((kk) => this.rumpfWegFrei([querab, { x: querab.x + dx * L * kk, z: querab.z + dz * L * kk }], b.heading, true));
        const vor = k ? { x: querab.x + dx * L * k, z: querab.z + dz * L * k } : querab;
        if (k) this.push(new StraightTask(vor, { thrusters: false, speed: Math.min(1.2, this.cfg.harbor * 0.6), heading: b.heading }));
        // Abdrehen erst, wo der ganze Drehkreis frei ist: sonst seitlich weiter hinaus (sonst schwenkt
        // das Heck beim Abdrehen ueber die Kante)
        if (this.mgr.frei) {
          const t = (this.info.draft ?? 1) + 0.2, rd = Math.hypot(L / 2, B / 2) + 0.5;
          const weiter = [0, 0.5, 1, 1.5, 2, 2.5, 3, 4].map((m) => B * m).find((o2) => {
            const q = { x: vor.x + px * out * o2, z: vor.z + pz * out * o2 };
            return this.mgr.frei(q.x, q.z, rd, t) && this.rumpfWegFrei([vor, q], b.heading, true);
          });
          if (weiter > 0) this.push(new StraightTask({ x: vor.x + px * out * weiter, z: vor.z + pz * out * weiter }, { sideways: true, thrusters: true, speed: 0.5, heading: b.heading }));
        }
      }
    }
    this.push(new CallTask((bt) => { bt.fenderTarget = 0; bt.berth = null; bt.emit('boat:clear', { berth: b.id }); }));
  }

  finalPose(b) {
    const L = this.info.length;
    const dx = Math.cos(b.heading), dz = -Math.sin(b.heading);
    if (b.kind === 'buoy') {
      // Bug zur Boje, Boot liegt im Wind dahinter
      const r = bojenAbstand(b, L);
      return { x: b.x - dx * r, z: b.z - dz * r };
    }
    const B = this.info.beam;
    // Genaue Lage aus data/liegelage.js (Box: Bug mit Luft vor dem Steg, laengere Boote ragen achtern
    // hinaus; laengsseits: Bordwand am Steg, im eigenen Abschnitt). Versatz in Planeinheiten.
    const lg = b.liege && (Math.abs(((b.liege.u ? Math.atan2(b.liege.u[1], b.liege.u[0]) : b.heading) - b.heading + Math.PI * 3) % TAU - Math.PI) < 0.05) ? b.liege : null;
    const v = lg ? liegeVersatz(lg, L, B) : null;
    if (BOX_KINDS.has(b.kind)) {
      if (v) return { x: b.x + dx * v.a * U, z: b.z + dz * v.a * U };
      // Bug zum Steg, mit etwas Abstand zur Stegkante
      const fwd = Math.max(0, b.length / 2 - L / 2 - 0.3);
      return { x: b.x + dx * fwd, z: b.z + dz * fwd };
    }
    // laengsseits (Kai, Pier): liegt der Rumpf auf Land (Kaimauer, Mole am Ende eines zu kurzen
    // Kais fuer ein langes Schiff, Gelaende aus Seed), die naechste Lage im Wasser suchen: entlang
    // des Kais bis zur halben Laenge oder quer bis zur Rumpfbreite
    const frei = this.mgr.frei, wasser = this.mgr.wasser;
    let x = b.x, z = b.z;
    if (v) {
      // links vom Bug in Weltkoordinaten: (-sin h, -cos h)
      x += (dx * v.a - Math.sin(b.heading) * v.q) * U;
      z += (dz * v.a - Math.cos(b.heading) * v.q) * U;
      b = { ...b, x, z };
    }
    if (frei && rumpfAnLand(wasser, x, z, b.heading, L, B)) {
      const px = Math.sin(b.heading), pz = Math.cos(b.heading);
      suche: for (let d = 0.5; d <= Math.max(L / 2, B); d += 0.5) {
        for (const [a, q] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
          if ((a && Math.abs(a) > L / 2) || (q && Math.abs(q) > B)) continue;
          const tx = b.x + dx * a + px * q, tz = b.z + dz * a + pz * q;
          if (!rumpfAnLand(wasser, tx, tz, b.heading, L, B)) { x = tx; z = tz; break suche; }
        }
      }
    }
    return { x, z };
  }

  /** Anlaufrichtung an Boje oder Ankerplatz: gegen den Wind, aber liegt der Platz nah am Ufer, aus der
   *  naechsten Richtung, aus der der ganze Anlauf auf freiem Wasser liegt (mgr.frei/mgr.sicht). */
  bojenKurs(b) {
    const frei = this.mgr.frei, sicht = this.mgr.sicht;
    if (!frei) return b.heading;
    const L = this.info.length, r = this.info.beam / 2 + 0.4, t = (this.info.draft ?? 1) + 0.2;
    const ok = (h) => {
      const ex = Math.cos(h), ez = -Math.sin(h);
      const f = this.finalPose({ ...b, heading: h });
      const a = { x: f.x - ex * L * 2.2, z: f.z - ez * L * 2.2 };
      const m = { x: f.x - ex * L * 0.6, z: f.z - ez * L * 0.6 };
      return frei(a.x, a.z, r, t) && frei(m.x, m.z, r, t) && (!sicht || sicht(a, f, r, t));
    };
    const h = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2, -2, 2.6, -2.6, Math.PI].map((d) => b.heading + d).find(ok);
    return h ?? b.heading;
  }

  /** Liegt der Rumpf auf dem Anlauf (gerade Stuecke zwischen den Punkten, Kurs je Stueck, am letzten
   *  Punkt mit dem Liegekurs; festerKurs: ueberall Liegekurs) ueberall auf freiem Wasser? Ohne Fahrwasserkarte: ja. */
  rumpfWegFrei(pts, endKurs, festerKurs = false) {
    const frei = this.mgr.frei;
    if (!frei || pts.length < 2) return true;
    // Rumpf als Punktraster (Mitte und beide Seiten, alle 2 m, die gerundeten Enden ausgenommen), kein
    // Punkt auf Land, Steg oder Platzrechteck der Karte und genug Tiefe. Die Karte zeichnet Molen und
    // Stege etwas breiter: ein Heck, das am Platz bis an die Mole reicht, zaehlt nicht.
    const L = this.info.length, hb = this.info.beam / 2 - 0.4, t = (this.info.draft ?? 1) + 0.2;
    const rumpf = (x, z, h) => {
      const ex = Math.cos(h), ez = -Math.sin(h);
      for (let u = -L / 2 + 3; u <= L / 2 - 2.99; u += 2) {
        for (const v of [-hb, 0, hb]) if (!frei(x + ex * u - ez * v, z + ez * u + ex * v, 0.3, t)) return false;
      }
      return true;
    };
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], c = pts[i], len = Math.hypot(c.x - a.x, c.z - a.z);
      const h = len > 0.5 && !festerKurs ? Math.atan2(-(c.z - a.z), c.x - a.x) : endKurs;
      for (let s = 0; s <= len; s += 3) if (!rumpf(a.x + ((c.x - a.x) * s) / (len || 1), a.z + ((c.z - a.z) * s) / (len || 1), h)) return false;
    }
    const e = pts[pts.length - 1];
    return rumpf(e.x, e.z, endKurs);
  }

  /** Kleine und mittlere Boote laengsseits: die naechste Stelle querab vom Platz (Pose f), an der der ganze
   *  Drehkreis frei ist.
   *  null, wenn es bis anderthalb Bootslaengen hinaus keine gibt. */
  drehStelleQuerab(b, f) {
    const frei = this.mgr.frei;
    if (!frei) return null;
    const L = this.info.length, B = this.info.beam, t = (this.info.draft ?? 1) + 0.2;
    const px = Math.sin(b.heading), pz = Math.cos(b.heading), out = -b.side;
    const r = Math.hypot(L / 2, B / 2) + 0.5;
    for (let o = Math.max(laengsAbstand(B), L * 0.5 - B * 0.5 + 0.6); o <= L * 1.5; o += 0.5) {
      const q = { x: f.x + px * out * o, z: f.z + pz * out * o };
      if (frei(q.x, q.z, r, t)) return q;
    }
    return null;
  }

  /** Anlauf von vorn fuer grosse Schiffe: Drehpunkt voraus (Drehkreis frei), von dort rueckwaerts mit
   *  Liegekurs bis querab vom Platz. null, wenn auch das nicht frei ist. */
  anlaufVonVorn(b, f) {
    const frei = this.mgr.frei;
    if (!frei) return null;
    const L = this.info.length, B = this.info.beam, t = (this.info.draft ?? 1) + 0.2;
    const dx = Math.cos(b.heading), dz = -Math.sin(b.heading);
    const px = Math.sin(b.heading), pz = Math.cos(b.heading);
    const out = -b.side, off = B * 1.2;
    const querab = { x: f.x + px * out * off, z: f.z + pz * out * off };
    // Drehpunkt voraus und etwas weiter draussen; nach dem Drehen erst seitlich auf die Linie querab,
    // dann rueckwaerts heran (so bleibt der Rumpf von Stegen gegenueber frei)
    let best = null;
    for (let k = 0.9; k <= 3.01; k += 0.15) {
      for (let e = 0; e <= B * 4.01; e += B / 2) {
        const linie = { x: querab.x + dx * L * k, z: querab.z + dz * L * k };
        const dreh = { x: linie.x + px * out * e, z: linie.z + pz * out * e };
        if (!frei(dreh.x, dreh.z, Math.hypot(L / 2, B / 2) + 1, t)) continue;
        const weg = e > 0.1 ? [dreh, linie, querab] : [dreh, querab];
        if (!this.rumpfWegFrei(weg, b.heading, true)) continue;
        const kosten = k * L + e * 1.5;
        if (!best || kosten < best.kosten) best = { kosten, dreh, linie: e > 0.1 ? linie : null, querab };
      }
    }
    if (best) return best;
    return null;
  }

  approachPoints(b) {
    const L = this.info.length, B = this.info.beam;
    const dx = Math.cos(b.heading), dz = -Math.sin(b.heading);
    const px = Math.sin(b.heading), pz = Math.cos(b.heading);
    const f = this.finalPose(b);
    if (b.kind === 'buoy') {
      // gegen den Wind langsam an die Boje (Richtung vorher mit bojenKurs geprueft)
      return [
        { x: f.x - dx * L * 2.2, z: f.z - dz * L * 2.2 },
        { x: f.x - dx * L * 0.6, z: f.z - dz * L * 0.6 },
        f,
      ];
    }
    if (BOX_KINDS.has(b.kind)) {
      // aus der Gasse kommend in die Box drehen
      const side = Math.sign((this.x - b.x) * px + (this.z - b.z) * pz) || 1;
      const out = b.length / 2;
      // Drehpunkt in der Gasse: moeglichst weit draussen und seitlich, aber nur auf freiem Wasser
      // (die Gasse ist je nach Stegbild unterschiedlich breit; mgr.frei kommt aus der Fahrwasser-Karte)
      const frei = this.mgr.frei;
      let k = 1.1, q = 0.9;
      if (frei) {
        const r = B / 2 + 0.4;
        const t = Math.min((this.info.draft ?? 1) + 0.3, b.depth ?? 9);
        // Vom Drehpunkt muss die Gerade bis vor die Box frei sein (sonst schneidet der Rumpf einen
        // Nachbarsteg, der zwischen Box und Gasse liegt)
        const vor = { x: b.x - dx * (out + L * 0.25), z: b.z - dz * (out + L * 0.25) };
        const sicht = this.mgr.sicht;
        const ok = (kk, qq) => {
          const p = { x: b.x - dx * (out + L * kk) + px * side * L * qq, z: b.z - dz * (out + L * kk) + pz * side * L * qq };
          return frei(p.x, p.z, r, t) && (!sicht || sicht(p, vor, B / 2 + 0.2, t));
        };
        // erst die Seite, von der das Boot kommt, dann die andere
        let wahl = [[1.1, 0.9], [1.1, 0.5], [0.9, 0.6], [1.1, 0], [0.8, 0.3], [0.7, 0], [0.55, 0]].find(([kk, qq]) => ok(kk, qq));
        if (!wahl) wahl = [[1.1, -0.9], [1.1, -0.5], [0.9, -0.6]].find(([kk, qq]) => ok(kk, qq));
        // enge Gasse ohne freie Gerade: wenigstens ein freier Drehpunkt (wie vor der Sichtpruefung)
        const nurFrei = (kk, qq) => frei(b.x - dx * (out + L * kk) + px * side * L * qq, b.z - dz * (out + L * kk) + pz * side * L * qq, r, t);
        if (!wahl) wahl = [[1.1, 0.9], [1.1, 0.5], [0.9, 0.6], [1.1, 0], [0.8, 0.3], [0.7, 0], [0.55, 0], [1.1, -0.9], [1.1, -0.5], [0.9, -0.6]].find(([kk, qq]) => nurFrei(kk, qq));
        if (wahl) [k, q] = wahl;
      }
      return [
        { x: b.x - dx * (out + L * k) + px * side * L * q, z: b.z - dz * (out + L * k) + pz * side * L * q },
        { x: b.x - dx * (out + L * 0.25), z: b.z - dz * (out + L * 0.25) },
        f,
      ];
    }
    const out = -b.side;
    const big = this.info.size === 'XL' || this.info.size === 'XXL';
    if (b.kind === 'paeckchen') {
      // Paeckchen (P27): von hinten aussen parallel heran bis querab, der Rest seitlich (dock)
      const off = B * 0.9 + 0.8;
      return [
        { x: f.x - dx * L * 1.6 + px * out * (off + B + 1), z: f.z - dz * L * 1.6 + pz * out * (off + B + 1) },
        { x: f.x - dx * L * 0.35 + px * out * off, z: f.z - dz * L * 0.35 + pz * out * off },
        { x: f.x + px * out * off, z: f.z + pz * out * off },
      ];
    }
    if (big) {
      // parallel zur Kante in einer Schiffsbreite Abstand
      const off = B * 1.2;
      return [
        { x: f.x - dx * L * 1.4 + px * out * (off + B), z: f.z - dz * L * 1.4 + pz * out * (off + B) },
        { x: f.x - dx * L * 0.3 + px * out * off, z: f.z - dz * L * 0.3 + pz * out * off },
        { x: f.x + px * out * off, z: f.z + pz * out * off },
      ];
    }
    // Kleine und mittlere Boote laengsseits (Stirnplatz am Stegkopf, Kai): schraeg heran bis parallel neben
    // den Platz, eine halbe Breite vom Steg, den Rest seitlich (dock: StraightTask mit Platzkurs).
    // Vorher endete der Weg schraeg im Platz: der Kurs blieb die Tangente der Kurve, das Boot lag 14 bis
    // 23 Grad schief mit dem Bug im Steg (Pruefwelle 29.11., Stirnplaetze C23/C24, D19, Y02, E27/E28).
    const off = laengsAbstand(B);
    return [
      { x: f.x - dx * L * 2.2 + px * out * (B * 1.8 + 1.5), z: f.z - dz * L * 2.2 + pz * out * (B * 1.8 + 1.5) },
      { x: f.x - dx * L * 0.8 + px * out * (off + B * 0.25), z: f.z - dz * L * 0.8 + pz * out * (off + B * 0.25) },
      { x: f.x + px * out * off, z: f.z + pz * out * off },
    ];
  }

  // Festmacher je nach Platzart: Box = 2 Vorleinen zum Steg, 2 Achterleinen zu den Pfaehlen;
  // laengsseits = Vor- und Achterleine, ab 9 m dazu zwei Springs.
  makeLines() {
    this.lines.length = 0;
    this.lines.push(...this.linienFuer(this.berth));
  }

  /** Festmacher für einen Liegeplatz: [{ from (am Boot, lokal), to (Welt), p: 0, slack }], ohne das Boot zu ändern. */
  linienFuer(b) {
    const lines = [];
    if (!b) return lines;
    const L = this.info.length, B = this.info.beam, c = this.cleat;
    const f = this.finalPose(b);
    const dx = Math.cos(b.heading), dz = -Math.sin(b.heading);
    const px = Math.sin(b.heading), pz = Math.cos(b.heading);
    const at = (along, across, y) => new THREE.Vector3(b.x + dx * along + px * across, y, b.z + dz * along + pz * across);
    const atF = (along, across, y) => new THREE.Vector3(f.x + dx * along + px * across, y, f.z + dz * along + pz * across);
    const add = (from, to, slack = 1) => { if (lines.length < MAX_LINES) lines.push({ from, to, p: 0, slack, straff: 0, nass: false }); };

    if (b.kind === 'buoy') {
      add(c.bow, new THREE.Vector3(b.x, b.deck, b.z), 1.2);
      return lines;
    }
    if (b.bollards?.length) {
      // eigene Poller vom Liegeplatz: abwechselnd Bug und Heck
      b.bollards.forEach((p, i) => add(i % 2 ? c.stern : c.bow, new THREE.Vector3(p.x, p.y ?? b.deck, p.z)));
      return lines;
    }
    if (BOX_KINDS.has(b.kind)) {
      const half = b.length / 2;
      const spread = Math.min(b.width * 0.3, B * 0.7);
      add(c.bow, at(half + 0.2, -spread, b.deck), 0.6);
      add(c.bow, at(half + 0.2, spread, b.deck), 0.6);
      const sternTo = b.kind === 'finger' ? half - 1.2 : half;
      add(c.sternPort ?? c.stern, at(-sternTo, -b.width / 2, b.kind === 'finger' ? b.deck : 1.0), 1.2);
      add(c.sternStbd ?? c.stern, at(-sternTo, b.width / 2, b.kind === 'finger' ? b.deck : 1.0), 1.2);
      return lines;
    }
    const s = b.side;
    const edge = s * (B / 2 + Math.max(0.6, B * 0.15));
    const sideCleat = (v) => (v.z === 0 ? new THREE.Vector3(v.x, v.y, s * B * 0.42) : v);
    add(sideCleat(c.bow), atF(L * 0.75, edge, b.deck), 1);
    add(sideCleat(c.stern), atF(-L * 0.75, edge, b.deck), 1);
    if (L >= 9) {
      const mid = c.mid ?? new THREE.Vector3(0, this.info.freeboard, s * B * 0.48);
      add(mid, atF(-L * 0.3, edge, b.deck), 0.5);
      add(mid, atF(L * 0.3, edge, b.deck), 0.5);
    }
    return lines;
  }

  emit(name, data = {}) {
    this.game.emit(name, { boat: this, id: this.id, size: this.info.size, kind: this.info.kind, x: this.x, z: this.z, ...data });
  }

  // --- intern: Bewegung -----------------------------------------------------------------------

  setSpeed(target, dt, boost = 1) {
    this.speed = approach(this.speed, target, this.cfg.accel * (boost || 1) * dt);
  }

  // --- intern: Verkehr --------------------------------------------------------------------------

  /** Faehrt das Boot gerade selbst (Kurs oder gerade Fahrt, nicht seitlich an die Kante)? */
  movingTask() {
    const t = this.task;
    if (t instanceof PathTask) return t.pivot ? null : t;
    // Toern-Runde unter Segeln (W2-37): der Schenkel ist eine Fahrt wie jede andere (Verkehr, Ausweichen)
    if (t instanceof HoldTask && t.runde && t.leg && !t.leg.pivot) return t.leg;
    if (t instanceof StraightTask && !t.opts.sideways) return t;
    return null;
  }

  /** Wo das Boot gerade wirklich liegt (an der Boje schwojt es um die Boje). */
  pose() {
    return this.moored && this.berth?.kind === 'buoy'
      ? { x: this.model.position.x, z: this.model.position.z, h: this.model.rotation.y }
      : { x: this.x, z: this.z, h: this.heading };
  }

  /** Steht o im Weg? Liefert { y: Tempofaktor, lane: Ausweichversatz } oder null. */
  blockedBy(o) {
    // fest an Steg, Kai oder in der Box: die Anfahrwege sind dafuer gebaut. Ein Boot im Paeckchen
    // (laengsseits aussen an einem anderen) ragt ins Fahrwasser: dem weichen Vorbeifahrende aus.
    if (o.berth && o.berth.kind !== 'buoy' && o.berth.kind !== 'paeckchen' && (o.moored || o.state === 'casting-off')) return null;
    // Schleppverband (P37, render/havarie-bild.js): Helfer und Havarist an derselben Leine stehen sich nie im Weg
    if (o.angehaengtAn === this || this.angehaengtAn === o) return null;
    const dir = this.heading + (this.reverse ? Math.PI : 0);
    const fx = Math.cos(dir), fz = -Math.sin(dir);
    const p = o.pose();
    const rx = p.x - this.x, rz = p.z - this.z;
    const ahead = rx * fx + rz * fz;
    if (ahead <= 0) return null;
    const lat = rx * Math.sin(dir) + rz * Math.cos(dir);      // + = an Steuerbord
    const dh = p.h - this.heading;
    const oL = o.info.length / 2, oB = o.info.beam / 2;
    const oAhead = oL * Math.abs(Math.cos(dh)) + oB * Math.abs(Math.sin(dh));
    const oLat = oL * Math.abs(Math.sin(dh)) + oB * Math.abs(Math.cos(dh));
    const L = this.info.length / 2, B = this.info.beam / 2;
    const gap = ahead - oAhead - L;
    const look = 1.5 + this.speed * 1.6 + (this.speed * this.speed) / (2 * this.cfg.accel);
    const oMoving = o.speed > 0.15 || !!o.movingTask();
    const oDir = p.h + (o.reverse ? Math.PI : 0);
    // Vorausschauen: einem Entgegenkommer weicht das Boot schon einige Sekunden vor der Begegnung nach
    // Steuerbord aus (noch ohne zu bremsen), statt erst kurz vor seinem Bug
    const entgegen = oMoving && Math.cos(oDir - dir) < -0.5;
    if (gap > look + (entgegen ? (this.speed + (o.speed ?? 0)) * VORAUS_S : 0)) return null;
    const clear = B + oLat + 0.5;
    if (Math.abs(lat) > clear) return null;
    if (gap > look) return { y: 1, lane: clamp(this.lane + (clear - Math.abs(lat) + 0.3), 0, clear + 0.8), gap, frueh: true };
    if (oMoving && Math.cos(oDir - dir) > 0.4) {
      // hinterherfahren: Abstand halten
      return { y: clamp((gap - 1.2) / (1.5 + this.info.length * 0.4), 0, 1), lane: 0, gap };
    }
    const need = clear - Math.abs(lat) + 0.3;
    // Seite einmal waehlen und dabei bleiben (sonst pendelt das Boot hin und her, sobald es die Mitte kreuzt)
    const side = oMoving ? 1 : Math.abs(this.lane) > 0.2 ? Math.sign(this.lane) : lat > 0 ? -1 : 1;
    // quer liegende Boote ragen weit in die Bahn: so weit ausweichen, wie noetig
    const cap = Math.max(this.info.beam + o.info.beam + 2, clear + 0.8);
    return { y: clamp(gap / (2 + this.info.length), 0, 1) * 0.8 + (gap > 0 ? 0.1 : 0), lane: clamp(this.lane + side * need, -cap, cap), gap };
  }

  /** Liegt ein anderes Boot im Kreis, den Bug und Heck beim Drehen auf der Stelle ueberstreichen? */
  /** Ueberlappt der Rumpf an (x, z, h) ein anderes sichtbares Boot? (gedrehte Rechtecke, leicht verkleinert) */
  hitsAt(x, z, h) {
    const A = hull(x, z, h, this.info.length * 0.92, this.info.beam * 0.92);
    for (const o of this.mgr.alle()) {
      if (o === this || o.model.visible === false || o.ghost > 0) continue;
      if (o.angehaengtAn === this || this.angehaengtAn === o) continue;   // Schleppverband (P37)
      // im Notfall-Durchlass nur durch Boote, nie durch ein grosses fremdes Schiff
      if (this.ghost > 0 && !(o instanceof Hindernis)) continue;
      // in die eigene Box hinein: Nachbarn in ihren Boxen begrenzen die Box, nicht die Fahrt
      if (o.moored && o.berth && o.berth.kind !== 'buoy' && (this.task?.remaining ?? 1e9) < this.info.length * 1.5) continue;
      // aus der eigenen Box heraus ebenso: wer gerade abgelegt hat und noch vor seiner Box ist, bleibt
      // nicht an einem Nachbarn haengen (sonst stand er dort fuer immer, und alle hinter ihm auch)
      const ab = this.ablegeOrt;
      if (ab && this.state === 'leaving' && o.moored && o.berth && o.berth.kind !== 'buoy' && Math.hypot(this.x - ab.x, this.z - ab.z) < ab.r) continue;
      const p = o.pose();
      if (Math.hypot(p.x - x, p.z - z) > (this.info.length + o.info.length) / 2) continue;
      if (sat(A, hull(p.x, p.z, p.h, o.info.length * 0.92, o.info.beam * 0.92))) return o;
    }
    return null;
  }

  /** Ist ein anderes Boot nah bei diesem gerade in Fahrt (nicht fest)? */
  nachbarUnterwegs() {
    for (const o of this.mgr.alle()) {
      if (o === this || o.model.visible === false || o.moored) continue;
      if (!(o instanceof Hindernis) && !o.task && !o.tasks?.length) continue;
      const p = o.pose();
      if (Math.hypot(p.x - this.x, p.z - this.z) < (this.info.length + o.info.length) / 2 + 4) return true;
    }
    return false;
  }

  sweepBlocked() {
    const r = this.info.length / 2;
    for (const o of this.mgr.alle()) {
      if (o === this || o.model.visible === false) continue;
      if (o.berth && o.berth.kind !== 'buoy' && o.moored) continue;
      const p = o.pose();
      if (Math.hypot(p.x - this.x, p.z - this.z) < r + o.info.beam / 2 + 0.4) return true;
    }
    return false;
  }

  /** Liegt das Boot noch genau so fest wie beim Einsammeln (boot-lod.js)? Jeder Auftrag, ein neuer
   *  Platz, Segel, Fender oder ein Ruck beim Anlegen weckt es auf. */
  lodRuhig() {
    const p = this.lodPose;
    return !!p && this.moored && this.state === 'moored' && !this.task && !this.tasks.length && this.bump === 0
      && alleStraff(this.lines)
      && this.berth === p.berth && this.x === p.x && this.z === p.z && this.heading === p.heading
      && this.sail === this.sailTarget && this.fender === this.fenderTarget && this.model.visible !== false;
  }

  priorityOver(o) {
    // Draussen (W2-37): Segel vor Motor, zwei Segler: Steuerbordbug vor Backbordbug (KVR). Nur, wo beide auf
    // freiem Wasser sind: im Hafen und in der Einfahrt zaehlt weiter, wer hinaus will (sonst Staus)
    if (o instanceof BoatAnim && (this.segelt() || o.segelt()) && this.aufSee() && o.aufSee()) {
      const r = segelVorrang({ segelt: this.segelt(), kurs: this.heading }, { segelt: o.segelt(), kurs: o.heading }, this.mgr.wind.from);
      if (r) { this.mgr.segelVorrang = (this.mgr.segelVorrang ?? 0) + 1; return r > 0; }
    }
    // Hafenregel: Auslaufende haben Vorrang vor Einlaufenden (wer hinaus will, macht Platz frei)
    const raus = (b) => (b.state === 'leaving' ? 1 : 0);
    if (raus(this) !== raus(o)) return raus(this) > raus(o);
    const a = this.movingTask()?.remaining ?? 1e9, c = o.movingTask()?.remaining ?? 1e9;
    if (Math.abs(a - c) > 1) return a < c;
    return String(this.id) < String(o.id);
  }

  advance(dist) {
    const s = this.reverse ? -1 : 1;
    this.x += Math.cos(this.heading) * dist * s;
    this.z -= Math.sin(this.heading) * dist * s;
  }

  steer(want, dt, factor = 1) {
    const diff = wrapAngle(want - this.heading);
    const max = this.cfg.turn * factor * dt;
    const d = clamp(diff, -max, max);
    this.heading += d;
    this.turnRate = dt > 0 ? d / dt : 0;
  }

  update(dt, t) {
    // Detailstufen (render/boot-lod.js, P68): ein ruhig liegendes Boot wird gesammelt gezeichnet und
    // schaukelt im Shader mit genau dieser Formel weiter. Solange sich nichts ändert, rechnet es hier nichts.
    if (this.lodRuht) {
      if (this.lodRuhig()) return;
      this.lodRuht = false;
    }
    this.prevSpeed = this.speed;
    // je Zeit, nicht je Bild (bei 30 Bildern sonst halb so schnell, W2-04 C1)
    this.turnRate *= Math.pow(0.9, Math.max(0, dt) * 60);
    // Zeitraffer: ausserhalb des Bildes faehrt ein Boot auf freier Strecke viermal so schnell,
    // damit An- und Abfahrt auf der Spieluhr nicht Stunden dauern
    const offen = this.task instanceof PathTask && !this.task.pivot && !this.mgr.inView(this.x, this.z, this.info.length);
    this.zeitraffer = offen;
    // Auf dem langen Weg draussen auf See (Seezugang) noch schneller: so dauert die Anfahrt aus
    // mehreren Kilometern nur Sekunden, solange niemand hinsieht. Sieht man das Boot, faehrt es echt.
    if (offen) dt *= this.task.opts?.see ? 24 : 4;
    // grosse Schritte teilen, damit das Boot keine Kurve abschneidet
    if (dt > 1.2) {
      const n = Math.ceil(dt / 1.2);
      for (let i = 0; i < n; i++) this.schritt(dt / n, t);
      return;
    }
    this.schritt(dt, t);
  }

  schritt(dt, t) {
    if (dt > 0) {
      let guard = 8;
      while (guard-- > 0) {
        if (!this.task) {
          this.task = this.tasks.shift() || null;
          if (!this.task) break;
          this.task.start(this);
        }
        if (this.task.step(this, dt)) { this.task = null; dt = 0; continue; }
        break;
      }
      this.segelRegeln(dt);
      if (!this.task && !this.tasks.length && !this.moored) {
        this.setSpeed(0, dt);
        this.advance(this.speed * dt);
      }
    }
    this.apply(dt, t);
  }

  apply(dt, t) {
    const m = this.model, cfg = this.cfg, info = this.info, mgr = this.mgr;
    const step = dt > 0 ? dt : 0;

    // Segel und Fender
    if (this.sail !== this.sailTarget) this.sail = approach(this.sail, this.sailTarget, step / 2.5);
    if (this.fender !== this.fenderTarget) this.fender = approach(this.fender, this.fenderTarget, step / 1.2);

    // Seegang
    const water = this.game.water;
    const shelter = mgr.shelter(this.x, this.z);
    const amp = (0.3 + 1.7 * mgr.sea) * shelter * (this.moored ? 0.55 : 1);
    const w = TAU / cfg.period;
    let heave, roll, pitch;
    if (water && typeof water.heightAt === 'function') {
      const ch = Math.cos(this.heading), sh = Math.sin(this.heading);
      const hl = info.length * 0.4, hb = info.beam * 0.5;
      const h0 = water.heightAt(this.x, this.z, t);
      const hf = water.heightAt(this.x + ch * hl, this.z - sh * hl, t);
      const hs = water.heightAt(this.x + sh * hb, this.z + ch * hb, t);
      heave = h0;
      pitch = Math.atan2(hf - h0, hl) * 0.8;
      roll = Math.atan2(hs - h0, hb) * 0.6;
    } else {
      heave = cfg.heave * amp * (Math.sin(w * t + this.ph[0]) * 0.7 + Math.sin(w * 1.7 * t + this.ph[3]) * 0.3);
      roll = cfg.roll * amp * Math.sin(w * 0.8 * t + this.ph[1]);
      pitch = cfg.pitch * amp * Math.sin(w * 1.15 * t + this.ph[2]);
    }

    // Krängung durch Wind (Segel) und Kurven, Trimm beim Gasgeben
    const wind = mgr.wind;
    const rel = wind.from - this.heading;
    const lee = Math.sin(rel) >= 0 ? 1 : -1;       // +1 = Lee an Steuerbord
    const sailing = this.sail * clamp(this.speed / 1.2, 0, 1);
    // W2-04 (B3): am Wind am staerksten, vor dem Wind kaum; in Kurven Verdraenger nach aussen, Gleiter nach innen
    roll += lee * sailing * wind.strength * 0.22 * kraengungsFaktor(rel) * kraengungsGrenze(wind.strength, ECONOMY.wind?.stark ?? 0.55);
    roll += kurvenNeigung(this.turnRate, this.speed, info);
    const acc = step > 0 ? (this.speed - this.prevSpeed) / step : 0;
    if (info.kind === 'motor') pitch += cfg.trim * clamp(this.speed / cfg.cruise, 0, 1) + clamp(acc, -1, 1) * cfg.trim * 0.4;
    let feder = 0, federQuer = 0;
    if (this.bump > 0) {
      // beim Ankommen: Bug taucht kurz ein und wippt nach. P96 (V05): dazu federt das Boot vom Fender
      // zurueck (Box: nach achtern, laengsseits: vom Steg weg) und schwingt in zwei, drei Wellen aus.
      this.bump = Math.max(0, this.bump - step / 1.4);
      const k = this.bump * this.bump;
      const gf = FEDER_GROESSE[info.size] ?? 1;
      pitch -= Math.sin((1 - this.bump) * 14) * 0.05 * k * (info.size === 'S' ? 1.4 : 1);
      heave -= Math.sin((1 - this.bump) * 11) * 0.06 * k;
      const welle = Math.sin((1 - this.bump) * 12) * k * gf;
      if (this.berth && BOX_KINDS.has(this.berth.kind)) feder = -Math.abs(welle) * 0.14;
      else if (this.berth && this.berth.kind !== 'buoy') {
        federQuer = -(this.berth.side || 1) * Math.abs(welle) * 0.12;
        roll += (this.berth.side || 1) * welle * 0.035;
      }
    }

    // kleines Einruecken an den Leinen, an der Boje langsames Schwojen um die Boje
    let sx = 0;
    let px = this.x, pz = this.z, yaw = this.heading;
    const bb = this.berth;
    if (this.moored && bb?.kind === 'buoy') {
      // Schwojen nur so weit, wie Platz zur Nachbarboje ist
      const swing = Number.isFinite(bb.abstand) ? clamp((bb.abstand - info.beam - 1.2) / (info.length + 3) - 0.1, 0.02, 0.25) : 0.25;
      yaw = bb.heading + Math.sin(t * 0.12 + this.ph[0]) * swing;
      const r = bojenAbstand(bb, this.info.length) + Math.sin(t * 0.3 + this.ph[1]) * 0.3;
      px = bb.x - Math.cos(yaw) * r;
      pz = bb.z + Math.sin(yaw) * r;
    } else if (this.moored) {
      sx = Math.sin(t * 0.4 + this.ph[0]) * 0.06 * shelter;
    }
    sx += feder;

    const ch = Math.cos(yaw), sh = Math.sin(yaw);
    if (federQuer) { px += sh * federQuer; pz += ch * federQuer; }
    // Ebbe und Flut (Nordsee, P57): Boote schwimmen auf dem Wasser, das mit dem Pegel steigt und fällt
    const pegel = this.game.landscape?.pegel ?? 0;
    this.pegelY = pegel;
    let y = heave + pegel;
    // Trockenfallplätze (Nordsee): an der Muringboje auf der Plate liegt das Boot bei Ebbe auf dem Schlick,
    // leicht schräg, und schwojt nicht
    const tf = ECONOMY.nordsee?.trockenfallen;
    if (tf && this.moored && bb?.kind === 'buoy' && this.game.landscape?.region === 'nordsee') {
      const grund = -tf.platte + (info.draft ?? 0.5) * 0.6;
      if (y < grund) {
        y = grund;
        roll = 0.07 + 0.03 * Math.sin(this.ph[0] * 7);
        pitch = 0.02;
        yaw = bb.heading;
      }
    }
    m.position.set(px + ch * sx, y, pz - sh * sx);
    m.rotation.set(roll, yaw, pitch);

    this.applyParts(step, t, lee, rel);
    this.applyWake(t, ch, sh);
    // Gelandete Leinen holen sich dicht (P96, V09): erst lose, dann straff mit kleinem Ueberschwingen
    for (const l of this.lines) if (l.p >= 1 && l.straff < 1) l.straff = Math.min(1, l.straff + step / STRAFF_S);
    // Leinen gibt es nur an einem sichtbaren Boot (nie eine Leine ohne Boot)
    if (this.lines.length && m.visible !== false) {
      // auf Handys werden die Leinen liegender Boote nur jedes zweite Bild nachgefuehrt
      const busy = !this.moored || this.state !== 'moored';
      if (busy || !mgr.lowPower || ((mgr.frame + (this.ph[0] * 10 | 0)) & 1) === 0) this.applyLines();
      this.lineObj.visible = true;
    } else if (this.lineObj.visible) {
      this.lineObj.visible = false;
    }
    if (this.knoten?.visible && (!this.lines.length || m.visible === false)) this.knoten.visible = false;
  }

  applyParts(dt, t, lee, rel) {
    const P = this.parts;
    const e = ease(this.sail);
    // W2-37: Bug durch den Wind (Wende, oder zu hoch am Wind) mit gesetzten Segeln: das Tuch schlaegt
    const killt = this.sail > 0.3 && !this.moored && Math.abs(wrapAngle(rel)) < 34 * GRAD;
    const flaute = this.mgr.wind.strength < FLAUTE_UNTER;
    // Segel-Umschalter des Modells: an, sobald gesetzt wird, aus, wenn ganz geborgen
    if (this.setSailsFn) {
      const on = this.sail > 0.001 || this.sailTarget > 0;
      if (on !== this.sailsShown) { this.sailsShown = on; this.setSailsFn(this.model, on); }
    }
    for (const r of P.sails) {
      const axis = r.o.userData.furl === 'x' ? 'x' : 'y';
      r.fock ??= /jib|fock/.test(r.o.name.toLowerCase());
      r.o.visible = this.sail > 0.01;
      r.o.scale[axis] = r.s[axis] * (0.03 + 0.97 * e);
      // beim Bergen und Setzen killt das Tuch ein wenig, in der Wende (Bug im Wind) stark
      r.o.rotation.y = r.r.y + (killt ? Math.sin(t * 13 + this.ph[2]) * 0.14 : this.sail > 0.02 && this.sail !== this.sailTarget ? Math.sin(t * 9) * 0.06 : 0);
    }
    // W2-04 (A1, C3): Baum und Fock nach dem Scheinwind, am Wind dicht, vor dem Wind weit offen
    const schein = scheinWind(rel, this.mgr.wind.strength, this.reverse ? 0 : this.speed);
    this.leeBaum = leeSeite(this.leeBaum, rel);
    const offen = this.sail > 0.5 && !this.moored;
    // in der Wende kommt der Baum mittschiffs und schlaegt dann auf die neue Seite; bei Flaute pendelt er schlaff
    const schlaff = offen && flaute ? Math.sin(t * 0.6 + this.ph[1]) * 0.18 : 0;
    const baumSoll = offen ? (killt ? Math.sin(t * 5 + this.ph[0]) * 0.05 : this.leeBaum * baumWinkel(schein) + schlaff) : 0;
    this.boom = approach(this.boom, baumSoll, dt * (killt ? 1.2 : 0.6));
    this.fock = approach(this.fock, offen ? (killt ? 0 : this.leeBaum * fockWinkel(schein)) : 0, dt * (killt ? 1.6 : 0.8));
    for (const r of P.booms) r.o.rotation.y = r.r.y + this.boom;
    for (const r of P.sails) if (r.fock) r.o.rotation.y += this.fock;

    // Persenning nur am Liegeplatz; eingerollte Fock (cover-jib) immer, wenn die Segel unten sind
    const furled = this.sail < 0.05;
    for (const r of P.covers) r.o.visible = furled && (this.moored || r.o.name.toLowerCase().includes('jib'));

    // fenderBeide: ein anderes Boot liegt laengsseits aussen (Paeckchen, render/paeckchen.js)
    const side = this.berth && !BOX_KINDS.has(this.berth.kind) && !this.fenderBeide ? this.berth.side : 0;
    for (const r of P.fenders) {
      const onSide = !side || Math.abs(r.p.z) < 0.01 || Math.sign(r.p.z) === side;
      const v = onSide ? this.fender : 0;
      r.o.visible = v > 0.02;
      r.o.scale.y = r.s.y * Math.max(0.02, v);
      // P96 (V05): beim Anlegen drueckt sich der Fender ein und springt zurueck
      const q = this.bump > 0 ? Math.abs(Math.sin((1 - this.bump) * 12)) * this.bump * this.bump : 0;
      r.o.scale.x = r.s.x * (1 + 0.25 * q);
      r.o.scale.z = r.s.z * (1 - 0.4 * q);
    }

    if (this.animateFn) {
      // das Modell bewegt Riemen, Schrauben und eigenes Kielwasser selbst
      // gemeinsam: Baum, Fender und Flagge stellt diese Animation (W2-04 B2), das Modell nur Riemen, Schraube, Kielwasser
      this.animateFn(this.model, t, { speed: this.speed * (this.reverse ? -1 : 1), moored: this.moored, sway: 1, gemeinsam: true });
    } else {
      this.applyMovers(dt);
    }
    for (const r of P.radars) r.o.rotation.y += dt * 2.4;

    if (P.flags.length) {
      // Flagge weht nach Lee, ganz mit dem Scheinwind (Ruhestellung: Flagge zeigt nach achtern, -x; W2-04 C2)
      const ws = this.mgr.wind.strength;
      const fw = flaggenWinkel(scheinWind(rel, ws, this.reverse ? -this.speed : this.speed));
      for (const r of P.flags) r.o.rotation.y = r.r.y + fw + Math.sin(t * (5 + ws * 6) + this.ph[1]) * (0.08 + ws * 0.12);
    }

    const smokeOn = this.speed > 0.05 || this.thrusters > 0 || this.state === 'casting-off';
    for (const r of P.smoke) {
      r.o.visible = smokeOn;
      if (smokeOn) r.o.scale.setScalar(r.s.x * (0.9 + Math.sin(t * 3 + this.ph[2]) * 0.12));
    }
  }

  // Riemen und Schrauben, falls das Modell sie nicht selbst bewegt
  applyMovers(dt) {
    const P = this.parts;
    const sgn = this.reverse ? -1 : 1;
    this.spin += dt * (this.speed * 14 + this.thrusters * 6) * sgn;
    for (const r of P.spinners) r.o.rotation.x = r.r.x + this.spin;
    if (P.oars.length) {
      if (this.speed > 0.05) this.rowPhase += dt * (1.6 + this.speed * 1.5);
      const a = this.speed > 0.05 ? 1 : 0;
      for (const r of P.oars) {
        r.o.rotation.y = r.r.y + Math.sin(this.rowPhase) * 0.5 * a * r.side;
        r.o.rotation.x = r.r.x + Math.cos(this.rowPhase) * 0.12 * a * r.side;
      }
    }
  }

  applyWake(t, ch, sh) {
    const v = this.speed;
    const L = this.info.length, B = this.info.beam;
    const show = v > 0.12 && !this.reverse && !this.parts.ownWake && this.model.visible !== false;
    this.wake.visible = show;
    if (show) {
      const k = clamp(v / this.cfg.cruise, 0, 1.4);
      const len = L * (0.9 + k * 1.6);
      const wid = B * 0.5 + len * 0.36;
      const bow = L * 0.48;
      this.wake.position.set(this.x + ch * bow, 0.04 + (this.pegelY ?? 0), this.z - sh * bow);
      this.wake.rotation.y = this.heading;
      this.wake.scale.set(len, 1, wid * (0.95 + Math.sin(t * 2.3 + this.ph[0]) * 0.05));
    }
    // Querstrahler-Schaum ab M (W2-04 B5: auch beim Drehen auf der Stelle), erst bei Bedarf angelegt
    if (!this.foam && this.info.size !== 'S' && this.thrusters > 0.05) {
      this.foam = [new THREE.Mesh(this.mgr.foamGeo, this.mgr.foamMat), new THREE.Mesh(this.mgr.foamGeo, this.mgr.foamMat)];
      for (const f of this.foam) { f.visible = false; f.renderOrder = 2; this.mgr.root.add(f); }
    }
    this.applySchraube(t, ch, sh);
    if (this.foam) {
      const on = this.thrusters > 0.05 && this.model.visible !== false;
      for (let i = 0; i < 2; i++) {
        const f = this.foam[i];
        f.visible = on;
        if (!on) continue;
        const along = i === 0 ? L * 0.38 : -L * 0.4;
        const out = (this.berth ? -this.berth.side : 1) * this.info.beam * 0.8;
        f.position.set(this.x + ch * along + sh * out, 0.05 + (this.pegelY ?? 0), this.z - sh * along + ch * out);
        const r = this.info.beam * (0.45 + 0.25 * Math.sin(t * 5 + i * 2)) * this.thrusters;
        f.scale.set(r, 1, r);
      }
    }
  }

  // Schraubenwasser (W2-04 B4): rueckwaerts ein unruhiger Schaumfleck am Heck, der am Rumpf nach vorn zieht
  // (Eindampfen); beim Drehen auf der Stelle ein kurzer Schwall am Heck. Zwei Flecken, erst bei Bedarf angelegt.
  applySchraube(t, ch, sh) {
    const rueck = this.reverse && this.speed > 0.12;
    const on = (rueck || (this.dreht && this.info.size !== 'XXL')) && !this.parts.ownWake && this.model.visible !== false && !this.versteckt;
    if (!on) {
      if (this.schraube) for (const f of this.schraube) f.visible = false;
      return;
    }
    if (!this.schraube) {
      this.schraube = [new THREE.Mesh(this.mgr.foamGeo, this.mgr.foamMat), new THREE.Mesh(this.mgr.foamGeo, this.mgr.foamMat)];
      for (const f of this.schraube) { f.visible = false; f.renderOrder = 2; this.mgr.root.add(f); }
    }
    const L = this.info.length, B = this.info.beam;
    const k = rueck ? clamp(this.speed / 1.2, 0.35, 1) : 0.6;
    const y = 0.05 + (this.pegelY ?? 0);
    for (let i = 0; i < 2; i++) {
      const f = this.schraube[i];
      // Phase 0..1: der Fleck entsteht am Heck und zieht rueckwaerts fahrend am Rumpf entlang nach vorn
      const ph = (t * 0.9 + i * 0.5 + this.ph[2]) % 1;
      const along = rueck ? -L * (0.5 - 0.35 * ph) : -L * (0.5 + 0.1 * ph);
      const quer = Math.sin(t * 7 + i * 3 + this.ph[0]) * B * 0.12;
      f.position.set(this.x + ch * along + sh * quer, y, this.z - sh * along + ch * quer);
      const r = B * k * (0.55 + 0.25 * Math.sin(t * 6 + i * 2)) * (1 - ph * 0.6);
      f.scale.set(r * 1.3, 1, r);
      f.rotation.y = this.heading;
      f.visible = true;
    }
  }

  applyLines() {
    const m = this.model;
    m.updateMatrix();
    const mat = m.parent && m.parent !== this.game.scene ? _m.multiplyMatrices(m.parent.matrixWorld, m.matrix) : m.matrix;
    const pos = this.linePos;
    const wasserY = (this.pegelY ?? 0) - 0.03;
    let k = 0;
    let fliegt = null;
    for (const line of this.lines) {
      const a = _a.copy(line.from).applyMatrix4(mat);
      const dist = Math.hypot(line.to.x - a.x, line.to.z - a.z);
      let bx, by, bz, bend;
      if (line.p < 1) {
        // Im Flug (P96, V09): das Ende mit dem Wurfknoten fliegt im hohen Bogen, die Leine haengt leicht hinterher
        const p = ease(line.p);
        const bogen = 4 * line.p * (1 - line.p) * Math.max(0.8, dist * 0.45);
        bx = a.x + (line.to.x - a.x) * p;
        by = a.y + (line.to.y - a.y) * p + bogen;
        bz = a.z + (line.to.z - a.z) * p;
        bend = -Math.hypot(bx - a.x, bz - a.z) * 0.12;
        if (line.p > 0 && !fliegt) fliegt = _k.set(bx, by, bz);
      } else {
        // Gelandet: erst lose durchhaengend (auch bis ins Wasser), dann dichtgeholt mit kleinem Nachfedern
        bx = line.to.x; by = line.to.y; bz = line.to.z;
        const s = line.straff ?? 1;
        const lose = s >= 1 ? 0 : 1 - easeOutBack(s);
        bend = -line.slack * dist * (0.08 + 0.3 * lose);
      }
      let lx = a.x, ly = a.y, lz = a.z;
      let tief = Infinity, tx = 0, tz = 0;
      for (let i = 1; i <= SEG; i++) {
        const u = i / SEG;
        const x = a.x + (bx - a.x) * u;
        const z = a.z + (bz - a.z) * u;
        let y = a.y + (by - a.y) * u + 4 * u * (1 - u) * bend;
        if (y < tief) { tief = y; tx = x; tz = z; }
        if (y < wasserY) y = wasserY;            // eine lose Leine liegt auf dem Wasser, nicht darunter
        pos[k++] = lx; pos[k++] = ly; pos[k++] = lz;
        pos[k++] = x; pos[k++] = y; pos[k++] = z;
        lx = x; ly = y; lz = z;
      }
      // Lag die lose Leine im Wasser und kommt beim Dichtholen heraus: es tropft (Anlegen-Gefuehl, P96 V07)
      if (line.p >= 1 && (line.straff ?? 1) < 1) {
        if (tief < wasserY) line.nass = true;
        else if (line.nass) { line.nass = false; this.emit('boat:leine-straff', { lx: tx, ly: wasserY, lz: tz }); }
      }
    }
    this.lineGeo.setDrawRange(0, k / 3);
    this.lineGeo.attributes.position.needsUpdate = true;
    // Wurfknoten am fliegenden Ende, auf dem Bildschirm etwa 3 Pixel gross
    if (fliegt) {
      if (!this.knoten) {
        this.knoten = new THREE.Mesh(this.mgr.knotenGeo, this.mgr.knotenMat);
        this.knoten.name = 'wurfknoten';
        this.mgr.root.add(this.knoten);
      }
      this.knoten.position.copy(fliegt);
      this.knoten.scale.setScalar(clamp(this.mgr.meterJePx * 2.2, 0.06, 0.7));
      this.knoten.visible = true;
    } else if (this.knoten?.visible) this.knoten.visible = false;
  }
}

const _a = new THREE.Vector3();
const _k = new THREE.Vector3();
const _m = new THREE.Matrix4();

export default init;
