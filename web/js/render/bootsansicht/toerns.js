// Bootsansicht: Dauerlieger auf Tagestoern oder mehrtaegigem Toern und die Regatta vor dem Hafen.
// Teil von render/boat-view.js (docs/bootsansicht.md).
import * as THREE from 'three';
import { bootMass, befahrbar } from '../../world/fahrwasser.js';
import { welt } from './wartebojen.js';

export function toerns(v) {
  const { game, boats, stufe, windFrom, topMat } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const karteJetzt = (...a) => v.karteJetzt(...a);
  const rundePunkt = (...a) => v.rundePunkt(...a);
  const randPunkt = (...a) => v.randPunkt(...a);
  const freierStart = (...a) => v.freierStart(...a);
  const waehleZugang = (...a) => v.waehleZugang(...a);
  const seeTeil = (...a) => v.seeTeil(...a);
  const seeBahn = (...a) => v.seeBahn(...a);
  const ablegeTakt = (...a) => v.ablegeTakt(...a);
  const paeckchenFrei = (...a) => v.paeckchenFrei(...a);
  const entferneMuenze = (...a) => v.entferneMuenze(...a);
  const entferne = (...a) => v.entferne(...a);
  const erzeuge = (...a) => v.erzeuge(...a);
  const sucheInfo = (...a) => v.sucheInfo(...a);
  const platzBerth = (...a) => v.platzBerth(...a);
  const platzFrei = (...a) => v.platzFrei(...a);

  // --- Dauerlieger: morgens eine Runde draussen, abends zurueck an denselben Platz ----------
  // Ereignisse aus features/dauerlieger.js: 'dauer:auslaufen' { id, platzId, tage } (tage 0 = Tagestoern),
  // 'dauer:einlaufen' { id, platzId }.
  const RUNDE = {
    1: [40, 120],      // Mitte des Binnensees
    3: [110, 300],     // Ostsee vor der Einfahrt
    5: [60, 380],      // Ostsee vor dem Aussenhafen
  };
  const rundenWunsch = () => {
    const st = stufe();
    return welt(st >= 5 ? RUNDE[5] : st >= 3 ? RUNDE[3] : RUNDE[1]);
  };

  // --- Regatta (docs/bootsgeschichten.md, Abschnitt 5): Bahn mit gelben Tonnen draussen vor dem
  // Hafen. Startlinie in Lee, Luvtonne gegen den Wind; die Boote kreuzen zur Luvtonne, laufen vor dem
  // Wind zurueck, zwei Runden, danach kreisen sie am Ziel, bis die Spielregeln sie heimschicken.
  const regattaGruppe = new THREE.Group();
  regattaGruppe.name = 'regattabahn';
  game.scene.add(regattaGruppe);
  const tonneGeo = new THREE.ConeGeometry(1.5, 3.4, 8).translate(0, 1.2, 0);
  const tonneMat = new THREE.MeshLambertMaterial({ color: '#f5b400', flatShading: true });
  const stangeGeo = new THREE.CylinderGeometry(0.07, 0.07, 3, 5).translate(0, 4.2, 0);
  const flaggeGeo = new THREE.PlaneGeometry(1.4, 0.9).translate(0.7, 5.2, 0);
  const flaggeMat = new THREE.MeshLambertMaterial({ color: '#d64541', side: THREE.DoubleSide });
  let bahn = null;
  const richtung = (a) => ({ x: Math.cos(a), z: -Math.sin(a) });
  function regattaHeute() {
    const st = game.sim?.state;
    if (!st) return false;
    const w = game.events?.weather?.(st.day);
    return (w?.event ?? game.events?.current?.id) === 'regatta';
  }
  // Bahn fuer heute: freies, tiefes Wasser (wie die Tagestoerns), Schenkel so lang, wie Platz ist
  function legeBahn() {
    const tag = game.sim?.state?.day ?? 0;
    if (bahn?.tag === tag && bahn.stufe === stufe()) return bahn;
    const info = { length: 11, beam: 3.6, draft: 2, size: 'L' };
    const k = karteJetzt();
    const { r, t } = bootMass(info);
    const mitte = rundePunkt(info, rundenWunsch(), 120);
    const w = windFrom(), luvR = richtung(w), quer = richtung(w + Math.PI / 2);
    const frei = (a, b) => {
      const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 6));
      for (let i = 0; i <= n; i++) if (!befahrbar(k, a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n, r, t)) return false;
      return true;
    };
    let L = Math.max(30, Math.min(95, (mitte.frei ?? 60) * 0.9));
    let neu = null;
    for (let versuch = 0; versuch < 8 && !neu; versuch++, L *= 0.85) {
      const luv = { x: mitte.x + luvR.x * L / 2, z: mitte.z + luvR.z * L / 2 };
      const lee = { x: mitte.x - luvR.x * L / 2, z: mitte.z - luvR.z * L / 2 };
      const start = { x: lee.x - luvR.x * 10 + quer.x * 14, z: lee.z - luvR.z * 10 + quer.z * 14 };
      const schiff = { x: lee.x - luvR.x * 10 - quer.x * 14, z: lee.z - luvR.z * 10 - quer.z * 14 };
      if (frei(lee, luv) && frei(start, schiff) && frei(start, luv) && frei(schiff, luv)) neu = { luv, lee, start, schiff, L };
    }
    bahn = neu ? { ...neu, tag, stufe: stufe(), luvR, quer } : { tag, stufe: stufe(), leer: true };
    return bahn;
  }
  function zeigeBahn(an) {
    const b = an ? legeBahn() : null;
    const soll = b && !b.leer ? `${b.tag}|${b.stufe}` : '';
    if (regattaGruppe.userData.sig === soll) return;
    regattaGruppe.userData.sig = soll;
    regattaGruppe.clear();
    if (!soll) return;
    [b.luv, b.lee, b.start, b.schiff].forEach((p, i) => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(tonneGeo, tonneMat));
      // Startlinie: Flaggen an beiden Enden
      if (i >= 2) g.add(new THREE.Mesh(stangeGeo, topMat), new THREE.Mesh(flaggeGeo, flaggeMat));
      g.position.set(p.x, 0, p.z);
      g.userData.phase = i * 2.3;
      regattaGruppe.add(g);
    });
  }
  let bahnPruef = 0;
  game.onTick(() => {
    const t = game.time;
    if (t - bahnPruef > 1.5 || t < bahnPruef) { bahnPruef = t; zeigeBahn(regattaHeute()); }
    for (const g of regattaGruppe.children) {
      const ph = g.userData.phase;
      g.position.y = Math.sin(t * 1.4 + ph) * 0.08 - 0.1 + (game.landscape?.pegel ?? 0);
      g.rotation.x = Math.sin(t * 1.2 + ph) * 0.06;
      g.rotation.z = Math.cos(t * 1.0 + ph) * 0.06;
    }
  });
  // Kurs eines Teilnehmers: von der Startlinie im Zickzack (Kreuzen) zur Luvtonne, vor dem Wind zur
  // Leetonne, noch einmal hinauf und zurueck ins Ziel. Jedes Boot kreuzt etwas anders (nr).
  function regattaKurs(b, nr) {
    const k = karteJetzt();
    const seite = nr % 2 ? 1 : -1;
    const breite = b.L * (0.22 + (nr % 3) * 0.06);
    const um = (p, f) => ({ x: p.x + b.quer.x * f, z: p.z + b.quer.z * f });
    const kreuz = (von, nach) => {
      const pts = [];
      for (const [a, s2] of [[0.3, 1], [0.6, -1], [0.85, 1]]) {
        const q = um({ x: von.x + (nach.x - von.x) * a, z: von.z + (nach.z - von.z) * a }, seite * s2 * breite);
        if (befahrbar(k, q.x, q.z, 3, 2)) pts.push(q);
      }
      return pts;
    };
    // Tonne auf der richtigen Seite runden: etwas aussen herum
    const rundeLuv = [um(b.luv, -seite * 6), { x: b.luv.x + b.luvR.x * 7, z: b.luv.z + b.luvR.z * 7 }, um(b.luv, seite * 6)];
    const rundeLee = [um(b.lee, seite * 6), { x: b.lee.x - b.luvR.x * 7, z: b.lee.z - b.luvR.z * 7 }, um(b.lee, -seite * 6)];
    const linie = { x: (b.start.x + b.schiff.x) / 2 + b.quer.x * (nr % 5 - 2) * 4, z: (b.start.z + b.schiff.z) / 2 + b.quer.z * (nr % 5 - 2) * 4 };
    return [linie, ...kreuz(linie, b.luv), ...rundeLuv, ...rundeLee, ...kreuz(b.lee, b.luv), ...rundeLuv,
      { x: linie.x + b.luvR.x * 4, z: linie.z + b.luvR.z * 4 }];
  }
  let regattaNr = 0;
  const regattaImBild = (b) => !!game.boatAnim.imBild?.((b.luv.x + b.lee.x) / 2, (b.luv.z + b.lee.z) / 2, b.L);
  // Abends: Ergebnis ins Logbuch, Siegerehrung am Segelclub (oder am Hafenmeister), alle Crews kommen hin
  game.on('sim:evening', () => {
    const b = bahn;
    const st = game.sim?.state;
    if (!b || b.leer || !b.teilnehmer?.length || b.geehrt || b.tag !== st?.day) return;
    b.geehrt = true;
    const ziel = (b.ziel ?? []).filter((id) => st.boats[id]);
    const rest = b.teilnehmer.filter((id) => !ziel.includes(id) && st.boats[id]);
    const folge = [...ziel, ...rest];
    if (!folge.length) return;
    const name = (id) => { const x = st.boats[id]; return x?.bootsname ? `„${x.bootsname}“` : `die ${x?.name ?? 'Yacht'}`; };
    const text = folge.length === 1
      ? `Regatta: ${name(folge[0])} segelt allein die Bahn ab`
      : `Regatta mit ${folge.length} Booten: ${name(folge[0])} gewinnt vor ${name(folge[1])}`;
    game.logbuch?.merken?.({ a: 'text', text: text.charAt(0).toUpperCase() + text.slice(1) });
    game.emit('regatta:ergebnis', { reihenfolge: folge, tag: st.day });
    // Siegerehrung: am Segelclub, sonst vor dem Hafenmeister; Crews der Teilnehmer und Leute aus dem Ort
    const club = game.services?.gruppe?.children?.find((c) => c.name === 'service-segelclub' && c.visible);
    const hm = game.buildings?.items?.find((it) => it.art === 'hafenmeister' && it.mesh?.visible);
    const ort = club?.position ?? hm?.mesh?.position;
    // vor der Tür (Landseite, zur Kamera hin), nicht hinter dem Haus am Wasser
    if (ort) game.people?.versammeln?.({ x: ort.x, z: ort.z + 9, anzahl: 6 + Math.min(6, folge.length), dauer: 70, boote: folge });
  });
  // Start nacheinander: wer an der Linie wartet, startet zu seiner Spielzeit (kein Pulk an der Tonne)
  const startWarten = [];
  game.onTick(() => {
    const uhr = game.sim?.state?.clock;
    if (uhr == null || !startWarten.length) return;
    for (let i = startWarten.length - 1; i >= 0; i--) {
      const w = startWarten[i];
      if (uhr >= w.uhr || uhr < w.uhr - 600) { startWarten.splice(i, 1); w.los(); }
    }
  });
  // Warteplatz vor der Startlinie: Boote verteilt in zwei Reihen, weit genug auseinander
  function vorStartPunkt(b, nr, info) {
    const k = karteJetzt(), { r, t } = bootMass(info);
    for (let v = 0; v < 12; v++) {
      const i = nr + v;
      const p = { x: b.lee.x - b.luvR.x * (24 + (i % 2) * 16) + b.quer.x * ((i % 6) - 2.5) * 15,
        z: b.lee.z - b.luvR.z * (24 + (i % 2) * 16) + b.quer.z * ((i % 6) - 2.5) * 15 };
      if (befahrbar(k, p.x, p.z, r, t)) return p;
    }
    return { x: b.lee.x - b.luvR.x * 20, z: b.lee.z - b.luvR.z * 20 };
  }

  game.on('dauer:auslaufen', ({ id, tage, platzId, gast } = {}) => {
    const e = boats.get(id);
    if (!e) return;
    // Ein Gast, dessen Boot noch gar nicht am Platz liegt (ab Stufe 5 wartet es bei rotem Hafensignal auf der
    // Reede, die Spielregeln fuehren es schon als fest), faehrt nicht auf Toern: es bleibt bei seiner Anfahrt.
    // Vorher drehte es auf dem Weg zur Boje ab und kam bis zur Abreise nicht mehr herein (Stirnplatz-Test).
    // Die Rueckkehr ('dauer:einlaufen') aendert dann ebenfalls nichts (e.toernAus).
    if (gast && !(e.anim.moored && String(e.anim.berth?.id ?? '') === String(platzId ?? e.info.platz ?? ''))) { e.toernAus = true; return; }
    e.toernAus = false;
    const n = draussenZahl++ % 4;
    const kreis = 18 + e.anim.info.length + n * 11;
    const runde = rundePunkt(e.anim.info, rundenWunsch(), kreis);
    // Regattatag: Teilnehmer und Begleitboote fahren zur Bahn statt eine Runde zu drehen
    const regatta = !tage && game.sim?.state?.boats?.[id]?.trip?.regatta && regattaHeute() ? legeBahn() : null;
    const regattaOk = regatta && !regatta.leer;
    // mehrtaegiger Toern: hinaus auf See bis zu einem Seezugang wie die abreisenden Gaeste
    const zugang = tage > 0 ? waehleZugang(e.anim.info) : null;
    const raus = zugang ? seeBahn([...seeTeil(zugang).see.reverse(), { x: zugang.x, z: zugang.z }]) : null;
    const segel = e.anim.info.kind === 'sail';
    const nr = regattaOk ? regattaNr++ : 0;
    const vorStart = regattaOk ? vorStartPunkt(regatta, nr, e.anim.info) : null;
    const ziel = regattaOk ? vorStart : raus ? raus[0] : tage > 0 ? (randPunkt(e.anim.info) ?? runde) : runde;
    const weg = [ziel];
    e.draussen = true;
    entferneMuenze(id, 0);
    e.anim.undock(weg, { sails: segel, route: true, takt: ablegeTakt, see: raus ? raus.slice(1) : undefined, warte: paeckchenFrei }).then((ok) => {
      if (!ok || boats.get(id) !== e) return;
      // schon wieder auf dem Heimweg ('dauer:einlaufen' kam, bevor es draussen war): keine Runde mehr drehen
      if (!e.draussen) return;
      if (tage > 0) {
        // mehrtaegiger Toern: aus dem Bild, kommt mit 'dauer:einlaufen' zurueck
        e.faehrt = true;
        entferne(id);
        return;
      }
      if (regattaOk) {
        if (!segel) {
          // Begleitboot: liegt am Startschiff und passt auf
          e.anim.hold(regatta.schiff, { radius: 10 + (nr % 3) * 4, speed: e.anim.cfg.cruise * 0.4, sails: false, state: 'sailing' });
          return;
        }
        // an der Linie kreuzen, bis das Boot dran ist; dann die Bahn abfahren
        e.anim.hold(vorStart, { radius: 6, speed: e.anim.cfg.cruise * 0.35, sails: true, state: 'sailing' });
        const uhr = game.sim?.state?.clock ?? 0;
        // Verfolgungsstart: das erste Boot startet mit dem Startschuss, die anderen in festen Abständen
        (regatta.teilnehmer ||= []).includes(id) || regatta.teilnehmer.push(id);
        startWarten.push({ uhr: uhr + 3 + (nr % 6) * 4, los: () => {
          if (boats.get(id) !== e || !e.draussen) return;
          if (!regatta.gestartet) {
            regatta.gestartet = true;
            if (regattaImBild(regatta)) game.emit('sound', { name: 'regatta' });
          }
          e.anim.sailTo(regattaKurs(regatta, nr), { sails: true, speed: e.anim.cfg.cruise * (1.05 + (nr % 3) * 0.06) }).then((fertig) => {
            if (!fertig || boats.get(id) !== e || !e.draussen) return;
            // Zieleinlauf: Reihenfolge für die Siegerehrung, der Erste bekommt ein Horn
            (regatta.ziel ||= []).includes(id) || regatta.ziel.push(id);
            if (regatta.ziel.length === 1 && regattaImBild(regatta)) game.emit('horn', { groesse: 'M', stoesse: 2 });
            // im Ziel: kreuzt gemuetlich hinter der Linie, bis es heimgeht
            e.anim.hold(vorStart, { radius: 10 + (nr % 4) * 5, speed: e.anim.cfg.cruise * 0.5, sails: true, state: 'sailing' });
          });
        } });
        return;
      }
      // Tagestoern: grosse, gemuetliche Kreise unter Segeln oder Motor
      // jedes Boot auf einem eigenen Kreis, damit sich die Runden nicht kreuzen
      // Kreis nur so gross, wie freies Wasser um den Punkt ist
      const rad = Math.max(8, Math.min(kreis, runde.frei - bootMass(e.anim.info).r - 2));
      e.anim.hold(ziel, { radius: rad, speed: e.anim.cfg.cruise * 0.7, sails: segel, state: 'sailing' });
    });
  });

  let draussenZahl = 0;
  // warten: Dauerlieger ist früher zurück, sein Platz ist noch belegt. Er kreist vor dem Hafen,
  // bis der Gast umgelegt ist (features/dauerlieger.js), und kommt dann mit einem zweiten
  // 'dauer:einlaufen' ohne warten herein. info: Bootsdaten, falls das Boot nicht in game.sim.boote steht.
  game.on('dauer:einlaufen', ({ id, platzId, warten, info: mitInfo } = {}) => {
    let e = boats.get(id), zurueck = null;
    // Toern fiel aus (Boot war noch auf der Anfahrt): es faehrt weiter dorthin, statt umgeleitet zu werden.
    // Vorher schickte die Rueckkehr ein Boot, das schon im Hafen vor seinem Platz wartete, zurueck auf die Reede.
    if (e?.toernAus && !warten) { e.toernAus = false; return; }
    if (!e) {
      const info = sucheInfo(id) ?? mitInfo;
      if (!info) return;
      e = erzeuge(info);
      // vom mehrtaegigen Toern zurueck: von weit draussen ueber einen Seezugang (nicht beim Warten,
      // dann kreist es gleich vor dem Hafen)
      zurueck = warten ? null : waehleZugang(e.anim.info);
      const start = zurueck ? { x: zurueck.x, z: zurueck.z } : freierStart(e.anim.info);
      e.anim.place(start.x, start.z, 0);
    }
    e.faehrt = false;
    if (warten) {
      // wartet wie die Tagestörns auf freiem Wasser (Punkt über die Fahrwege, Kreis so groß wie das freie Wasser)
      e.draussen = true;
      const n = draussenZahl++ % 4;
      const kreis = 14 + e.anim.info.length + n * 9;
      const ziel = rundePunkt(e.anim.info, rundenWunsch(), kreis);
      e.anim.undock([ziel], { sails: false, route: true }).then((ok) => {
        if (!ok || boats.get(id) !== e || !e.draussen) return;
        const rad = Math.max(8, Math.min(kreis, ziel.frei - bootMass(e.anim.info).r - 2));
        e.anim.hold(ziel, { radius: rad, speed: e.anim.cfg.cruise * 0.5, sails: false, state: 'waiting' });
      });
      return;
    }
    e.draussen = false;
    const b = platzBerth(platzId ?? e.info.platz);
    if (!b) return;
    const see = zurueck ? seeBahn(seeTeil(zurueck).see) : undefined;
    // Hafensignal (P91): bei Rot erst auf die Reede (Boje oder Anker), von dort weiter wie jedes Gastboot
    const signal = v.einlaufSignal(b);
    if (signal && v.zurReede(e, platzId ?? e.info.platz, signal, see)) return;
    // Liegt noch ein Gast in der Box (er wird gerade umgelegt oder legt morgens ab), erst warten
    e.anim.dock(b, { route: true, seconds: 30, waitFor: () => platzFrei(platzId ?? e.info.platz, b, e.anim), see, signal });
  });

  Object.assign(v, {  });
}
