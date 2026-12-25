// Bootsansicht: Ereignisse der Spielregeln, die Boote fahren lassen (kommt, zugewiesen, faehrt, Boje,
// Tankhalt).
// Teil von render/boat-view.js (docs/bootsansicht.md).
import { bootMass, befahrbar } from '../../world/fahrwasser.js';

export function fahrten(v) {
  const { game, boats, stufe } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const baueBojen = (...a) => v.baueBojen(...a);
  const erzeuge = (...a) => v.erzeuge(...a);
  const entferne = (...a) => v.entferne(...a);
  const sucheInfo = (...a) => v.sucheInfo(...a);
  const warteplatz = (...a) => v.warteplatz(...a);
  const platzBerth = (...a) => v.platzBerth(...a);
  const platzFrei = (...a) => v.platzFrei(...a);
  const karteJetzt = (...a) => v.karteJetzt(...a);
  const randPunkt = (...a) => v.randPunkt(...a);
  const freierStart = (...a) => v.freierStart(...a);
  const naeherStart = (...a) => v.naeherStart(...a);
  const ablegeTakt = (...a) => v.ablegeTakt(...a);
  const seeTeil = (...a) => v.seeTeil(...a);
  const seeBahn = (...a) => v.seeBahn(...a);
  const waehleZugang = (...a) => v.waehleZugang(...a);
  const entferneMuenze = (...a) => v.entferneMuenze(...a);

  // --- Ereignisse der Spielregeln -----------------------------------------------------------
  let ankunftT = -1e9;

  // Flottillen (P32): die Boote einer Gruppe kommen im Konvoi über denselben Seezugang, kurz hintereinander
  const KONVOI_ABSTAND = 2.4;
  const flottenAnfahrt = new Map();   // Flottillen-id -> { zugang, t }

  let erstesGezeigt = false;
  game.on('sim:change', (d) => { if (d?.reason === 'new') erstesGezeigt = false; });
  game.on('boot-kommt', (info) => {
    if (!info || info.id == null) return;
    if (v.bojenStufe !== stufe()) baueBojen();
    const e = erzeuge(info);
    const ziel = warteplatz(info.boje ?? 0, e.anim);
    e.ziel = ziel;
    // Erstes Boot eines neuen Spiels (Jorven: nach wenigen Sekunden da): startet kurz vor dem Bildrand
    // statt weit draussen am Seezugang. Alle anderen reisen von weit draussen an.
    const st = game.sim?.state;
    const erstes = !erstesGezeigt && st?.day === 1 && (st.clock ?? 0) < 30 && !(st.guests > 0);
    erstesGezeigt = true;
    const fl = info.flotte ?? null;
    e.anim.flotte = fl?.id ?? null;
    const vorige = fl ? flottenAnfahrt.get(fl.id) ?? null : null;
    const zugang = erstes ? null : vorige ? vorige.zugang : waehleZugang(e.anim.info, info.herkunft);
    if (fl && flottenAnfahrt.size > 20) flottenAnfahrt.clear();
    if (zugang) {
      const see = seeBahn(seeTeil(zugang).see);
      e.pick = e.anim.model.userData.pick;
      delete e.anim.model.userData.pick;
      e.anim.place(zugang.x, zugang.z, Math.atan2(-(see[0].z - zugang.z), see[0].x - zugang.x));
      if (e.anim.info.kind === 'sail') e.anim.setSails(true);
      const jetzt = game.time ?? 0;
      // Flottille: dicht hinter dem Boot davor, sonst mit eigenem Abstand
      ankunftT = vorige ? Math.max(jetzt, vorige.t + KONVOI_ABSTAND) : Math.max(jetzt, ankunftT + 3 + Math.random() * 6);
      if (fl) flottenAnfahrt.set(fl.id, { zugang, t: ankunftT });
      // Ab der Einfahrt springt das Boot, solange es niemand sieht, bis kurz vor den Bildrand (wie
      // ohne Seezugang): die Anfahrt im Revier dauert so bei jeder Kamera etwa gleich lang.
      // Eine Flottille springt nicht (sonst landeten alle an derselben Stelle und der Konvoi zerfiele).
      const vorruecken = fl ? undefined : (a) => (game.boatAnim.imBild?.(a.x, a.z, a.info.length + 6) ? null : naeherStart(a.info, { x: a.x, z: a.z }, ziel));
      e.anim.dock(ziel, { route: true, einfahrt: true, verzoegerung: ankunftT - jetzt, see, vorruecken });
      return;
    }
    const start = naeherStart(e.anim.info, freierStart(e.anim.info, info.herkunft), ziel);
    // Antippen und Ziehen erst, wenn das Boot an der Boje fest ist (siehe boat:moored unten)
    e.pick = e.anim.model.userData.pick;
    delete e.anim.model.userData.pick;
    e.anim.place(start.x, start.z, Math.atan2(-(ziel.z - start.z), ziel.x - start.x));
    if (e.anim.info.kind === 'sail') e.anim.setSails(true);
    // Segelboote bergen die Segel vor der Boje (dock() erledigt das), dann Leine an die Boje.
    // Kommen mehrere im selben Augenblick, laufen sie nacheinander los (keine Wellen).
    const jetzt = game.time ?? 0;
    ankunftT = erstes ? jetzt : vorige ? Math.max(jetzt, vorige.t + KONVOI_ABSTAND) : Math.max(jetzt, ankunftT + 3 + Math.random() * 6);
    if (fl) flottenAnfahrt.set(fl.id, { zugang: null, t: ankunftT });
    e.anim.dock(ziel, { route: true, einfahrt: true, verzoegerung: ankunftT - jetzt });
  });

  // Neue fest stationierte Boote, deren Platz noch vom Vorgaenger verlassen wird (siehe boot-zugewiesen)
  const spaeterZeigen = [];
  game.onTick(() => {
    for (let i = spaeterZeigen.length - 1; i >= 0; i--) {
      const w = spaeterZeigen[i];
      if (!boats.has(w.e.anim.id) || (game.time ?? 0) > w.bis || !w.imWeg()) {
        if (boats.has(w.e.anim.id) && w.e.anim.versteckt) w.e.anim.verstecken(false);
        spaeterZeigen.splice(i, 1);
      }
    }
  });
  game.on('boot-zugewiesen', ({ id, platz, sofort = false } = {}) => {
    const neu = !boats.has(id);
    const e = boats.get(id) ?? (sucheInfo(id) && erzeuge(sucheInfo(id)));
    if (!e) return;
    const b = platzBerth(platz, e.anim.info);
    if (!b) return;
    if (neu) {
      // ohne vorheriges boot-kommt (z. B. Fischer nach dem Aufstieg, stationBoat): liegt gleich am Platz
      e.anim.moorAt(b);
      // Liegt dort noch sichtbar ein anderes Boot, das gerade ablegt (Fischerwechsel zur neuen Saison),
      // erscheint das neue erst, wenn der Platz wirklich frei ist. Vorher lag es kurz auf dem alten.
      const imWeg = () => [...game.boatAnim.boats].some((o) => {
        if (o === e.anim || o.model.visible === false) return false;
        const d = Math.hypot(o.x - e.anim.x, o.z - e.anim.z);
        // derselbe Platz (liegt noch oder zieht gerade heraus), nicht der Nachbar in der Nebenbox
        return (String(o.berth?.id ?? '') === String(b.id) && d < (o.info.length + e.anim.info.length) / 2 + 1) || (!o.moored && d < 3);
      });
      if (imWeg()) { e.anim.verstecken(true); spaeterZeigen.push({ e, imWeg, bis: (game.time ?? 0) + 60 }); }
      return;
    }
    // Ein Boot ohne Auftrag (nach dem Laden) liegt an der Boje. Kam es gerade erst (boot-kommt im
    // selben Schritt, Spielregel 'direkt einfahren bei vollen Bojen'), hat es schon seine Anfahrt
    // und faehrt von See direkt in die Box.
    if (!e.anim.moored && e.anim.state === 'idle' && !e.anim.task && !e.anim.tasks.length) e.anim.moorAt(warteplatz(e.info.boje ?? 0, e.anim));
    if (e.pick) { e.anim.model.userData.pick = e.pick; e.pick = null; }
    // Ist die Box noch nicht frei und das Boot noch unterwegs zur Boje, faehrt es erst zur Boje
    // und wartet dort (nicht mitten im Fahrwasser, wo es anderen im Weg laege).
    if (!e.anim.moored && !platzFrei(platz, b, e.anim)) { e.spaeter = platz; return; }
    fahreZu(e, platz, b, sofort);
  });

  // Paeckchen (P27): Liegt aussen noch ein Boot an diesem, legt es erst ab, wenn das aeussere fort ist
  const paeckchenFrei = (anim) => !game.paeckchen?.blockiert?.(anim.id);

  // sofort: vom Spieler umgelegt (P33), das Boot legt ohne gemeinsamen Ablegetakt gleich ab
  function fahreZu(e, platz, b, sofort = false) {
    e.spaeter = null;
    e.anim.reserviert = null;
    // ab Stufe 3 von der Reede durch Einfahrt und Durchstich in den See.
    // Liegt noch ein Boot in der Box (es faehrt heute ab), wartet das neue, bis die Box frei ist.
    // von der Boje oder vom Anker los im gemeinsamen Ablegetakt (sonst bei 'Alle einweisen' ein Pulk)
    // Paeckchen (P27): erst los, wenn das Boot innen fest liegt (sonst laege das aeussere ihm im Weg)
    const frei = b.kind === 'paeckchen' ? () => platzFrei(platz, b, e.anim) && game.paeckchen?.innenFest?.(platz) !== false : () => platzFrei(platz, b, e.anim);
    // Hafensignal (P91, ab Stufe 5): Wer durch die Einfahrt muss, wartet bei Rot draussen auf der Reede.
    // Unterwegs (noch nicht an Boje oder Anker) faehrt es erst dorthin und kommt von dort (e.spaeter, festmachen.js).
    // Mit Signal fragt das Boot den Ablegetakt selbst, erst wenn es dran ist (siehe einlaufSignal)
    const takt = sofort ? null : ablegeTakt;
    const signal = einlaufSignal(b, takt);
    if (signal && !e.anim.moored && zurReede(e, platz, signal)) return;
    e.anim.dock(b, { route: true, waitFor: frei, takt: signal ? null : takt, warte: paeckchenFrei, signal });
  }

  // (boot) => true, sobald das Hafensignal dieses Boot zum Platz b einlaufen laesst; null ohne Signal.
  // Ein Boot, das fest an Boje oder Anker wartet, haelt erst seinen Platz in der Reihe (bereit: false). Ist es
  // dran, fragt es Nachbarn und Ablegetakt, und erst dann gibt das Signal es frei (W2-08: frueher war es ab der
  // Freigabe unterwegs und hielt einen Konvoi-Platz, waehrend es noch bis zu 180 s auf den Ablegetakt wartete).
  function einlaufSignal(b, takt = null) {
    const sig = game.hafensignal;
    if (!sig?.aktiv?.()) return null;
    return (bt) => {
      if (!bt.moored) return sig.einlaufen(bt, b);
      if (!sig.einlaufen(bt, b, { bereit: false })) { dranSeit.delete(bt); return false; }
      // Nachbar unterwegs: hoechstens NACHBAR_S warten (im Ankerfeld ist fast immer jemand in Fahrt)
      const jetzt = game.time ?? 0;
      if (!dranSeit.has(bt) || jetzt < dranSeit.get(bt)) dranSeit.set(bt, jetzt);
      if (jetzt - dranSeit.get(bt) < NACHBAR_S && bt.nachbarUnterwegs?.()) return false;
      if (takt && !takt(bt)) return false;
      dranSeit.delete(bt);
      return sig.einlaufen(bt, b);
    };
  }
  const dranSeit = new WeakMap();   // Boot an Boje oder Anker -> Spielzeit, seit es dran ist
  const NACHBAR_S = 12;
  // Signal zeigt Rot fuer ein Boot, das noch unterwegs ist: erst an Boje oder Anker (wartet dort fest).
  // true, wenn es dorthin faehrt; false, wenn es gleich weiterfahren darf.
  // see: Seeweg, wenn das Boot erst noch von weit draussen kommt (Dauerlieger vom Toern zurueck)
  function zurReede(e, platz, signal, see = undefined) {
    // schon im Hafen (Toern kehrt vor der Einfahrt um, W2-08): gleich zur Box, nicht erst hinaus auf die Reede
    if (!see && game.hafensignal?.drinnen?.(e.anim)) return false;
    if (signal(e.anim)) return false;
    e.spaeter = platz;
    // faehrt es schon zu seiner Boje (Ankunft von See), bleibt es dabei; sonst bekommt es einen Warteplatz
    if (e.anim.state === 'docking' && e.anim.berth?.kind === 'buoy') return true;
    if (e.anim.state === 'idle' && e.ziel && (e.anim.task || e.anim.tasks?.length)) return true;
    const w = warteplatz(e.info.boje ?? 0, e.anim);
    e.ziel = w;
    e.anim.dock(w, { route: true, see });
    return true;
  }

  // Stufenausbau mit weniger Bojen (Spielregel settleWaitSpots): ein wartendes Boot verholt an eine
  // andere Boje. Liegt es schon dort (abgleich nach 'stufe' hat es umgesetzt), bleibt es liegen.
  game.on('boot:boje', ({ id, boje } = {}) => {
    const e = boats.get(id);
    if (!e || boje == null) return;
    e.info = { ...e.info, boje };
    if (e.faehrt || e.anim.berth?.kind !== 'buoy' && e.anim.state !== 'idle') return;
    if (e.anim.berth?.id === `boje-${boje}`) return;
    if (v.bojenStufe !== stufe()) baueBojen();
    e.anim.dock(warteplatz(boje, e.anim), { route: true });
  });

  game.on('boot-faehrt', ({ id } = {}) => faehrtWeg(id));
  function faehrtWeg(id) {
    const e = boats.get(id);
    if (!e) return;
    // Wartete es noch draussen an Boje oder Anker auf seine Box (Hafensignal, P91: seine Zeit ist um, bevor
    // das Signal es hereinliess), war die Box nie belegt: sie ist sofort frei, nicht erst nach 300 s
    // (ohne Box in den Spielregeln aendert die Meldung nichts)
    if (e.spaeter || (e.anim.moored && e.anim.berth?.kind === 'buoy')) {
      e.spaeter = null;
      game.emit('boot:aus-box', { id });
    }
    game.hafensignal?.abmelden?.(e.anim);
    // niemand sieht es: gleich weg (spart Rueckstau beim schnellen Vorspulen)
    if (!game.boatAnim.imBild?.(e.anim.x, e.anim.z, e.anim.info.length)) { entferne(id); return; }
    // hinaus bis vor die Einfahrt und weiter auf See zu einem Seezugang (dort verschwindet es)
    const zugang = waehleZugang(e.anim.info);
    const raus = zugang ? seeBahn([...seeTeil(zugang).see.reverse(), { x: zugang.x, z: zugang.z }]) : null;
    const ziel = raus ? raus[0] : (randPunkt(e.anim.info) ?? { x: e.anim.x, z: e.anim.z - 300 });
    const weg = [ziel];
    const see = raus ? raus.slice(1) : undefined;
    e.faehrt = true;
    entferneMuenze(id, 0);
    // Abends legen viele zugleich ab: gestaffelt, 3 bis 6 s Abstand, damit es wie geordneter
    // Verkehr aussieht und nicht wie ein Pulk an der Einfahrt (hoechstens 30 s Warten)
    // Bootsgeschichte "Tanken": erst an die Tankstelle, dort kurz fest, dann hinaus
    const tank = tankHalt(e, id);
    if (tank) {
      // längsseits an den Tanksteg, Leinen fest, tanken, dann wie alle hinaus
      e.anim.dock(tank, { route: true, takt: ablegeTakt, warte: paeckchenFrei }).then((ok) => {
        if (!ok || boats.get(id) !== e) return;
        nachSpielzeit(12, () => {
          if (boats.get(id) !== e) return;
          e.anim.undock(weg, { sails: e.anim.info.kind === 'sail', route: true, see }).then((ok2) => {
            if (ok2 && boats.get(id) === e) entferne(id);
          });
        });
      });
      return;
    }
    // Hafensignal (W2-08): Kommen gerade Boote von der Reede herein, wartet es in der Box (vor dem Ablegetakt gefragt)
    const takt = (bt) => (game.hafensignal?.ablegen?.(bt) ?? true) && ablegeTakt(bt);
    e.anim.undock(weg, { sails: e.anim.info.kind === 'sail', route: true, takt, see, warte: paeckchenFrei }).then((ok) => {
      if (ok && boats.get(id) === e) entferne(id);
    });
  }
  // Geschichte merken, solange das Boot in den Spielregeln steht (Kurzhalter sind beim Ablegen schon gelöscht)
  game.on('sim:moored', (d) => {
    const e = boats.get(d?.boatId);
    const g = game.geschichten?.geschichte?.(game.sim?.state?.boats?.[d?.boatId]);
    if (e && g) e.geschichte = g;
  });
  // Tankstelle als Zwischenhalt: nur für die Geschichte "Tanken", nur wenn der Platz erreichbar ist
  // und gerade kein anderes Boot dort liegt
  function tankHalt(e, id) {
    const g = game.geschichten?.geschichte?.(game.sim?.state?.boats?.[id]) ?? e.geschichte;
    if (g?.id !== 'tanken') return null;
    const p = game.services?.tankPunkt?.();
    if (!p) return null;
    const { r, t } = bootMass(e.anim.info);
    const beam = e.anim.info.beam ?? 3;
    const platz = { id: 'tankstelle', x: p.x, z: p.z + beam / 2, heading: 0, kind: 'kai', length: e.anim.info.length + 2, width: beam + 1, side: p.seite ?? 1 };
    // vor dem Steg muss tiefes Wasser sein (ein Stück weiter draußen als die Liegelage, die am Steg selbst liegt)
    if (!befahrbar(karteJetzt(), platz.x, platz.z + beam + 2, r, t)) return null;
    if (game.boatAnim.boats.some((o) => o !== e.anim && Math.hypot(o.x - platz.x, o.z - platz.z) < (o.info.length + e.anim.info.length) / 2 + 2)) return null;
    return platz;
  }
  // Rückruf nach Spielsekunden (läuft mit Zeitraffer und steht in der Pause)
  const spaeter = [];
  function nachSpielzeit(sek, fn) { spaeter.push({ bis: (game.time ?? 0) + sek, fn }); }
  game.onTick(() => {
    if (!spaeter.length) return;
    const t = game.time ?? 0;
    for (let i = spaeter.length - 1; i >= 0; i--) if (t >= spaeter[i].bis) spaeter.splice(i, 1)[0].fn();
  });

  Object.assign(v, { fahreZu, faehrtWeg, paeckchenFrei, einlaufSignal, zurReede });
}
