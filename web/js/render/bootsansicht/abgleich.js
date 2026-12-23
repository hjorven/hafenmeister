// Bootsansicht: alle Boote aus dem Spielstand an ihre Plaetze legen (Start, Laden, Stufe, Winter).
// Teil von render/boat-view.js (docs/bootsansicht.md).

export function abgleichen(v) {
  const { game, boats, muenzen } = v;
  // aus den anderen Teilen der Bootsansicht (erst beim Aufruf nachgeschlagen)
  const baueBojen = (...a) => v.baueBojen(...a);
  const erzeuge = (...a) => v.erzeuge(...a);
  const entferne = (...a) => v.entferne(...a);
  const warteplatz = (...a) => v.warteplatz(...a);
  const platzBerth = (...a) => v.platzBerth(...a);
  const zeigeMuenze = (...a) => v.zeigeMuenze(...a);
  const entferneMuenze = (...a) => v.entferneMuenze(...a);
  const amPlatz = (...a) => v.amPlatz(...a);

  // Alle Boote aus dem Spielstand sofort an ihre Plaetze legen (Start, Laden, neues Spiel)
  // sprung: die Spielzeit ist um Tage gesprungen (Winter ueberspringen): niemand faehrt mehr zu Ende,
  // sonst faehrt ein Boot von vor dem Winter durch den Steg und ueber den neuen Gast in seiner Box (F7)
  function abgleich(laden = false, sprung = false) {
    baueBojen();
    const liste = game.sim?.boote ?? [];
    const ids = new Set(liste.map((b) => b.id));
    // Boote, die gerade abfahren, fahren zu Ende (sie sind in den Regeln schon weg)
    // Nachts abgerechnete Gaeste (sim:departed) liegen bis zum Ablegen am Vormittag noch in der Box,
    // nach dem Laden eines Spielstands sind sie weg (PR 108).
    for (const [id, e] of [...boats]) if (!ids.has(id) && (sprung || (!e.faehrt && !e.draussen)) && (laden || !e.abgerechnet)) entferne(id);
    for (const info of liste) {
      // Nach dem Laden: Wer noch auf der Anfahrt war, fährt von See neu an statt an der Boje aufzutauchen
      // (W2-33, Welle 1 speichern C1). Die Spielregeln haben es nicht an die Boje gesetzt (sim.settleWaiting).
      if (laden && !sprung && info.anfahrt && !info.platz && !boats.has(info.id)) { game.emit('boot-kommt', info); continue; }
      const e = erzeuge(info);
      e.info = { ...e.info, ...info };
      e.faehrt = false;
      if (sprung && !e.draussen && e.anim.state !== 'idle' && e.anim.state !== 'moored') e.anim.cancel();
      else if (e.anim.state !== 'idle' && e.anim.state !== 'moored') continue;   // faehrt gerade
      if (e.draussen) continue;                                          // Dauerlieger auf Runde
      // In der Anfahrt von See (Warten auf die Einfahrt, Seeweg) steht der Zustand noch auf 'idle':
      // Beim Stufenaufstieg faehrt das Boot weiter, statt an die Boje zu springen. Liegt die Boje
      // jetzt woanders, bekommt es den neuen Kurs. Laden und Wintersprung setzen weiter hart.
      if (!laden && !sprung && !e.anim.moored && e.anim.state === 'idle' && (e.anim.task || e.anim.tasks?.length)) {
        const neu = info.platz ? null : warteplatz(info.boje ?? 0, e.anim);
        if (neu && e.ziel && Number.isFinite(neu.x) && Number.isFinite(e.ziel.x)
          && Math.hypot(neu.x - e.ziel.x, neu.z - e.ziel.z) > 1.5) {
          e.ziel = neu;
          e.anim.dock(neu, { route: true, einfahrt: true });
        }
        continue;
      }
      const b = info.platz ? platzBerth(info.platz, e.anim.info) : warteplatz(info.boje ?? 0, e.anim);
      if (!b) continue;
      // Stufenausbau (nicht Laden): liegt das Boot sichtbar woanders, faehrt es hin statt zu springen
      const weit = Math.hypot((b.x ?? e.anim.x) - e.anim.x, (b.z ?? e.anim.z) - e.anim.z) > 1.5;
      // Wartet es fest an Boje oder Anker auf seine Box (Hafensignal, P91), laeuft es wie jedes Gastboot von dort ein
      if (!laden && weit && e.anim.model.visible !== false && info.platz && e.anim.moored && e.anim.berth?.kind === 'buoy') v.fahreZu(e, info.platz, b);
      else if (!laden && weit && e.anim.model.visible !== false && (e.anim.moored || e.anim.state === 'moored')) e.anim.dock(b, { route: true });
      else {
        e.anim.moorAt(b);
        // moorAt bricht die Anfahrt ab, 'boat:moored' kommt dann nicht mehr: Antippen hier zurückgeben
        if (e.pick) { e.anim.model.userData.pick = e.pick; e.pick = null; }
        // sofort an die Boje gelegt (Laden, Stufenwechsel): auch das ist "an der Boje" fuer die Spielregeln
        if (!info.platz) game.emit('boot:an-boje', { id: info.id, boje: info.boje ?? 0, platz: String(b.id ?? '') });
      }
    }
    for (const id of [...muenzen.keys()]) if (!boats.has(id)) entferneMuenze(id);
    const st = game.sim?.state ?? game.state;
    // Münzen nur über Booten, die schon in ihrer Box fest sind; wer noch hinfährt, bekommt sie beim Festmachen
    for (const [id, b] of Object.entries(st?.boats ?? {})) {
      if (!(b?.pendingFee > 0)) continue;
      const e = boats.get(Number(id));
      if (!e) continue;
      if (amPlatz(e.anim)) zeigeMuenze(Number(id));
      else e.muenzeWartet = true;
    }
  }

  game.on('ready', () => {
    abgleich();
    // Boote sind im Wasser zu sehen: das HUD blendet die Leiste der Wartenden aus
    game.boatsVisible = true;
    game.emit('sim:change', {});
  });
  game.on('sim:change', (d) => { if (d?.reason === 'load' || d?.reason === 'new') abgleich(true); });
  game.on('stufe', () => { if (v.bojenStufe) abgleich(); });
  game.on('winter:uebersprungen', () => abgleich(true, true));

  Object.assign(v, {  });
}
