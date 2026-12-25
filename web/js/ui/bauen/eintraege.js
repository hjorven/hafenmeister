// Bauen-Menü (ui/bauen/): Einträge der Bauliste.
//
// Der Kern meldet Stegprojekte, Versorgung, Angebote, Hafenbüro und die nächste Ausbaustufe selbst.
// Alles andere melden die Features über die Andockstelle game.bauen.anbieten(fn, { rang }) an
// (Nachrüsten, Baggern, Umbauen, Bojenfeld, Verschönern, Naturecke; Welle-2-Pakete genauso).
// eintraege() sammelt alles in der Reihenfolge der Ränge (siehe RANG in hilfen.js).
import { ECONOMY } from '../../data/economy.js';
import { regelAn } from '../../data/herausforderungen.js';

import { num1, WUNSCH_KURZ, FREI, wirkungText } from '../bauen-rat.js';
import { WUNSCH_TEXTE, wunschFuerService } from '../../data/wuensche-texte.js';
import { SERVICES } from '../../data/services.js';
import { schaetzSatz } from '../../services/rules.js';
import { U, RANG } from './hilfen.js';

const SERVICE_NAME = Object.fromEntries(SERVICES.map((s) => [s.id, s.name]));

// Erweiterungen eines Stegs gehen erst, wenn der Steg selbst steht (W2-16, Welle 1 s23 C1): sonst stand der
// ganze Laufsteg im Bild, die inneren Boxen nur als Umriss. Nur das Baumenü sperrt; die Regeln kennen das nicht.
const GRUNDSTEG = { 'b-lang': 'b-steg', 'b-tkopf': 'b-steg', 'c-lang': 'c-steg', 'c-tkopf': 'c-steg', 'c-knick': 'c-steg', 'c-stich': 'c-steg' };

const GROESSEN = ['S', 'M', 'L', 'XL', 'XXL'];
function plaetzeJeGroesse(plaetze) {
  const n = {};
  for (const k of GROESSEN) {
    const r = GROESSEN.indexOf(k);
    n[k] = plaetze.filter((b) => GROESSEN.indexOf(b.size) >= r && (!b.sizes || b.sizes.includes(k))).length;
  }
  return n;
}

export function eintraegeTeil(bau) {
  const { game, THREE, kreativ } = bau;
  function gastPlaetze() {
    const sim = game.sim;
    const st = sim.state;
    return sim.ctx.berths.filter((b) => (b.stages ? b.stages.includes(st.stage) : b.stage <= st.stage)
      && (!b.requires || st.buildings[b.requires]) && !b.reserved);
  }

  // ------------------------------------------------------------------ Eintraege
  function stegOrt(id) {
    // Aus dem, was stege.js tatsaechlich als Bauplatz zeichnet (Stegvarianten bleiben richtig)
    const box = new THREE.Box3();
    let n = 0;
    game.stege?.group?.traverse((o) => {
      if (o.userData?.bauplatz === id && o.isMesh) { box.expandByObject(o); n++; }
    });
    if (!n) return null;
    const c = box.getCenter(new THREE.Vector3());
    const s = box.getSize(new THREE.Vector3());
    return { x: c.x, z: c.z, breite: Math.max(s.x, s.z) };
  }

  function gebaeudeOrt(id) {
    const l = game.buildings?.lage?.(id);
    if (!l) return null;
    const b = new THREE.Box3().setFromObject(l.mesh.clone(), true);
    const s = b.getSize(new THREE.Vector3());
    return { x: l.x, z: l.z, y: l.y, dreh: l.dreh, breite: Math.max(s.x, s.z, 6), gebaeude: id, l: s.x, t: s.z };
  }

  function serviceOrt(s, naechste) {
    const lage = s.stufen?.[naechste - 1]?.lage ?? s.lage ?? s.stufen?.[0]?.lage;
    if (!lage) return null;
    return { x: lage.x * U, z: -lage.y * U, dreh: THREE.MathUtils.degToRad(lage.dreh ?? 0), breite: (s.radius ?? 8) * 2, service: s.id };
  }

  // Gebaeude, das zu einer Versorgungsstufe gehoert: das neue (Stufe n) oder das, das ausgebaut wird
  function versorgungGebaeude(key, n) {
    const fk = game.buildings?.fuerKauf;
    if (!fk) return { id: null, neu: false };
    const neu = fk(key === 'office' ? 'office' : key, n)[0];
    if (neu) return { id: neu, neu: true };
    for (let k = n - 1; k >= 1; k--) {
      const alt = fk(key === 'office' ? 'office' : key, k)[0];
      if (alt) return { id: alt, neu: false };
    }
    return { id: null, neu: false };
  }

  // Mitte und Ausdehnung einer Gruppe von Liegeplaetzen (Strom, Nachruesten), plaetze zum Einfaerben
  function plaetzeOrt(ids) {
    const pl = ids.map((id) => game.stege?.platz?.(id)).filter(Boolean);
    if (!pl.length) return null;
    const xs = pl.map((p) => p.x), zs = pl.map((p) => p.z);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2,
      breite: Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 20), plaetze: ids };
  }

  function eintraege() {
    const sim = game.sim;
    const st = sim?.state;
    if (!st) return [];
    const rules = sim.ctx.rules;
    const out = [];
    const stufe = st.stage;
    // Angemeldete Einträge der Features (game.bauen.anbieten) an ihrem Rang einreihen
    const hilfe = { stufe, bedarf: () => bau.bedarf(), plaetzeOrt, gastPlaetze };
    let von = -Infinity;
    const nimm = (bis) => {
      for (const a of bau.angebote) {
        if (a.rang < von || a.rang >= bis) continue;
        try { out.push(...(a.fn(hilfe) ?? [])); } catch (err) { console.error('Bau-Einträge eines Features fehlerhaft', err); }
      }
      von = bis;
    };

    // Liegeplaetze
    const offenIds = new Set(sim.openJettyProjects().map((p) => p.id));
    for (const p of rules.jettyProjects ?? []) {
      if (st.buildings[p.id]) continue;
      const jetzt = offenIds.has(p.id);
      if (!jetzt && p.stage !== stufe + 1) continue;
      const fuer = jetzt ? stufe : p.stage;
      const plaetze = sim.ctx.berths.filter((b) => b.requires === p.id && (b.stages ? b.stages.includes(fuer) : b.stage <= fuer));
      if (!plaetze.length) continue;
      const groessen = [...new Set(plaetze.map((b) => b.size))].sort((a, b) => 'S M L XL XXL'.indexOf(a) - 'S M L XL XXL'.indexOf(b));
      const lang = Math.max(...plaetze.map((b) => b.maxLength ?? 0));
      const strom = plaetze.some((b) => b.power);
      const grund = GRUNDSTEG[p.id] && (rules.jettyProjects ?? []).find((x) => x.id === GRUNDSTEG[p.id]);
      const ohneGrund = jetzt && grund && !st.buildings[grund.id];
      out.push({
        key: `steg:${p.id}`, art: 'steg', id: p.id, name: p.name, kosten: p.cost,
        gesperrt: !jetzt ? `ab Ausbaustufe ${p.stage}` : ohneGrund ? `erst ${grund.name} bauen` : null,
        plaetzeNeu: plaetze.length,
        // Neue Plätze je Bootsgröße, die dort liegen kann (eine Box nimmt ihre Größe und kleinere auf);
        // der Rat "Als Nächstes" empfiehlt damit den Steg für die Größe, die zuletzt wegfuhr (W2-15)
        plaetzeFuer: plaetzeJeGroesse(plaetze),
        kurz: plaetze.length === 1 ? '+1 Platz' : `+${plaetze.length} Plätze`,
        nutzen: [
          `${plaetze.length === 1 ? 'Ein neuer Liegeplatz' : `${plaetze.length} neue Liegeplätze`} für Boote der Größe ${groessen.join(', ')}${lang ? `, bis ${num1(lang)} m lang` : ''}.`,
          strom ? 'Mit Strom am Platz, das erfüllt den Wunsch nach Strom.' : null,
        ].filter(Boolean),
        ort: jetzt ? () => stegOrt(p.id) : null,
        kaufen: () => sim.buildJettyProject(p.id),
      });
    }

    nimm(RANG.versorgung);

    // Versorgung
    for (const key of Object.keys(rules.facilities)) {
      const u = sim.facilityUpgrade(key);
      if (!u || u.reason === 'max') continue;
      const f = rules.facilities[key];
      if (u.reason === 'stage' && f.fromStage[u.level] !== stufe + 1) continue;
      const name = f.names?.[u.level] ?? `${rules.facilityNames?.[key] ?? key} Stufe ${u.level}`;
      const jetzt = f.levels[u.level - 1] ?? 0;
      const neu = f.levels[u.level] ?? 0;
      const nutzen = [];
      let wunsch = key;
      let ort = null;
      let geist = null;
      if (key === 'strom') {
        const stege = ECONOMY.bauwerke?.strom?.stufen?.[u.level - 1]?.stege ?? [];
        wunsch = 'strom';
        nutzen.push(`Strom an Steg ${stege.join(', ')}: Gäste dort bekommen ihren Wunsch nach Strom erfüllt.`);
        ort = () => plaetzeOrt(gastPlaetze().filter((b) => stege.includes(b.jetty)).map((b) => b.id));
        geist = () => game.nachruesten?.geist?.('strom', stege);
      } else {
        nutzen.push(jetzt ? `Versorgt ${neu} Boote am Tag statt ${jetzt}.` : `Versorgt ${neu} Boote am Tag.`);
        nutzen.push(`Jeder erfüllte Wunsch bringt ${Math.round((ECONOMY.wunschBonus ?? 0.25) * 100)} % mehr Hafengeld und bessere Bewertungen.`);
        const g = versorgungGebaeude(key, u.level);
        if (g.id) ort = () => ({ ...gebaeudeOrt(g.id), neu: g.neu });
        // Zapfsäule/Bootstankstelle auf dem Dienststeg (render/services.js), mit Geist der neuen Stufe (W2-16)
        else if (key === 'diesel') {
          ort = () => { const o = game.services?.tankOrt?.(); return o ? { ...o, y: 0.5, breite: 12 } : null; };
          geist = () => {
            const g = game.services?.tankGeist?.(u.level);
            if (!g) return null;
            g.userData.weg = () => g.traverse((o) => o.geometry?.dispose?.());   // eigene Formen je Aufruf
            return bau.alsGeist(g, bau.geistMat);
          };
        }
        // Absaugstation (P31) steht auf dem Dienststeg der Tankstelle (render/services.js)
        else if (key === 'absaugen') ort = () => { const o = game.services?.absaugOrt?.(); return o ? { ...o, y: 0.5, breite: 12 } : null; };
      }
      out.push({
        key: `versorgung:${key}`, art: 'versorgung', id: key, name, kosten: u.cost, wunsch, stufeNeu: u.level,
        gesperrt: u.reason === 'stage' ? `ab Ausbaustufe ${f.fromStage[u.level]}` : null,
        kurz: WUNSCH_KURZ[key] ?? '',
        nutzen, ort, geist,
        kaufen: () => sim.upgradeFacility(key),
      });
    }

    nimm(RANG.angebot);

    // Angebote (Services). P93: "Wechsel erst im Winter" steht für sich, nicht hinter "braucht"
    const WINTER = 'Wechsel erst im Winter';
    // "braucht Räucherkate" nennt eine Stufe, die in der Liste nicht steht (W2-16, Welle 1 bauen C4): Die Liste
    // zeigt Grundnamen ("Räucherei"). Daraus wird "braucht Räucherei" (erste Stufe) oder
    // "braucht Fährlinie ausgebaut (Sommerfahrplan)" (spätere Stufe).
    const katalogId = Object.fromEntries((game.services?.katalog ?? []).map((k) => [k.id, k]));
    const brauchtNamen = (def) => {
      const m = new Map();
      for (const b of def?.braucht ?? []) {
        const k = katalogId[b.id];
        const n = b.stufe ?? 1;
        const alt = k?.stufen?.[n - 1]?.name;
        if (alt && k.name) m.set(alt, n > 1 ? `${k.name} ausgebaut (${alt})` : k.name);
      }
      return m;
    };
    const gesperrtText = (fehlt, def) => {
      const namen = brauchtNamen(def);
      fehlt = fehlt.map((f) => namen.get(f) ?? f);
      const rest = fehlt.filter((f) => f !== WINTER);
      return [rest.length ? `braucht ${rest.join(', ')}` : null, fehlt.includes(WINTER) ? (rest.length ? 'Wechsel erst im Winter' : WINTER) : null].filter(Boolean).join('; ');
    };
    // W2-18: beim Wechsel am Wahlplatz mit dem Wegfall der anderen Option (services/rules.js schaetzSatz)
    const schaetzText = (sch) => schaetzSatz(sch);
    for (const x of game.services?.liste?.() ?? []) {
      const p = x.naechste;
      if (!p || p.fertig || !p.def) continue;
      const s = game.services.katalog?.find((k) => k.id === x.id);
      const w = wirkungText(p.def.wirkung);
      // Gäste wünschen sich manche Angebote (P19): das erste Bauen erfüllt den Wunsch
      const wunsch = x.stufe > 0 ? null : wunschFuerService(x.id);
      out.push({
        key: `angebot:${x.id}`, art: 'angebot', id: x.id, name: `${x.stufe > 0 ? p.def.name : x.name}${p.umbau ? ` statt ${p.umbau.name}` : ''}`, kosten: p.kosten,
        ausbau: x.stufe > 0,
        gesperrt: p.freigeschaltet ? null : gesperrtText(p.fehlt, p.def),
        kurz: '',
        wunsch,
        // P23: Entweder-oder (F3) und Schätzung, was der Bau an einem Tag wie gestern bringt (F9)
        nutzen: [x.kurz, w, wunsch ? `Gäste wünschen sich ${WUNSCH_TEXTE[wunsch].mit}, das hebt ihre Note.` : null,
          p.umbau ? (p.umbau.auf > 0 ? `${p.umbau.platzName}: ${p.umbau.name} wird dafür zu ${p.umbau.aufName} zurückgebaut.` : `${p.umbau.platzName}: ${p.umbau.name} macht dafür Platz.`)
            // P93: Wahl ab Stufe 7, Wechsel nur im Winter für einen Teil des Preises
            + (p.umbau.winter ? ` Wechseln geht nur im Winter${p.umbau.fruehjahrTage ? ` und an den ersten ${p.umbau.fruehjahrTage === 1 ? 'Frühlingstag' : `${p.umbau.fruehjahrTage} Frühlingstagen`}` : ''} und kostet ${p.umbau.umbauAnteil === 0.5 ? 'die Hälfte' : `${Math.round(p.umbau.umbauAnteil * 100)} %`}.` : '')
            : x.oder && !x.oder.gebaut ? x.oder.text : null,
          schaetzText(game.services.schaetzung?.(x.id))].filter(Boolean),
        ort: s ? () => serviceOrt(s, p.stufe) : null,
        modell: s ? { id: x.id, stufe: p.stufe } : null,
        kaufen: () => game.services.bauen(x.id),
      });
    }

    nimm(RANG.buero);

    // Hafenbuero
    const o = rules.office;
    const next = st.office + 1;
    if (o.cost[next] && o.fromStage[next] <= stufe + 1) {
      const def = ECONOMY.hafenbuero?.stufen?.[next - 1];
      const g = versorgungGebaeude('office', next);
      out.push({
        key: 'hafen:buero', art: 'hafen', id: 'buero', name: o.names?.[next] ?? `Hafenbüro Stufe ${next}`, kosten: o.cost[next],
        gesperrt: regelAn(st, 'ohneBuero') ? 'Herausforderung: ohne Hafenbüro' : stufe < o.fromStage[next] ? `ab Ausbaustufe ${o.fromStage[next]}` : null,
        kurz: '',
        nutzen: (def?.schaltetFrei ?? []).map((k) => FREI[k]).filter(Boolean),
        ort: g.id ? () => ({ ...gebaeudeOrt(g.id), neu: g.neu }) : null,
        kaufen: () => sim.upgradeOffice(),
      });
    }

    nimm(RANG.stufe);

    // Naechste Ausbaustufe
    const adv = sim.canAdvanceStage();
    if (adv.goal) {
      const jetzt = ECONOMY.stufen?.find((s) => s.stufe === stufe);
      const dann = ECONOMY.stufen?.find((s) => s.stufe === stufe + 1);
      const nutzen = [];
      const plaetze = jetzt?.ausbau?.plaetze?.length ?? 0;
      // Ausbau in Abschnitten (W2-16, Welle 1 s7 C2): Die neuen Plätze kommen erst mit dem letzten Abschnitt,
      // nicht mit jedem; jeder Abschnitt sagt, wie weit es noch ist
      const abV = bau.ausbauStand();
      const viele = !!abV && abV.n > 1;
      const nrV = viele ? Math.min(abV.n, abV.fertig + 1) : 1;
      const platzWort = plaetze === 1 ? 'ein neuer Platz' : `${plaetze} neue Plätze`;
      if (plaetze && !viele) nutzen.push(`${plaetze === 1 ? 'Ein neuer Platz' : `${plaetze} neue Plätze`} und neue Bauplätze für Stege.`);
      else if (plaetze && nrV < abV.n) nutzen.push(`Nach dem letzten von ${abV.n} Abschnitten: ${platzWort} und neue Bauplätze für Stege (gelb im Hafen).`);
      else if (plaetze) nutzen.push(`Mit diesem letzten Abschnitt: ${platzWort} und neue Bauplätze für Stege.`);
      if (dann) {
        // "Etwa 31 Boote am Tag statt 31" sagt nichts (Welle 1 s45 C3)
        if (dann.ankuenfte !== jetzt?.ankuenfte) nutzen.push(`Etwa ${dann.ankuenfte} Boote am Tag statt ${jetzt?.ankuenfte ?? '?'}.`);
        const neuGr = Object.keys(dann.mix).filter((k) => !(k in (jetzt?.mix ?? {})));
        if (neuGr.length) nutzen.push(`Jetzt kommen auch Boote der Größe ${neuGr.join(', ')}.`);
        // Was die neue Stufe sonst bringt (Stufe 7 Hafenstadt, P70: Läden an der Promenade, Belegungsplan)
        const neuAlle = (ECONOMY.services ? Object.entries(ECONOMY.services) : []).filter(([, d]) => d.abStufe === dann.stufe);
        const neuSvc = neuAlle.filter(([, d]) => !d.geschenkt).map(([k]) => SERVICE_NAME[k] ?? k);
        if (neuSvc.length) nutzen.push(`Neu zu bauen: ${neuSvc.join(', ')}.`);
        // geschenkt (P71 Fährhafen): kommt mit dem Ausbau und läuft ab dem ersten Tag, danach ausbaubar
        const mitDabei = neuAlle.filter(([, d]) => d.geschenkt).map(([k]) => SERVICE_NAME[k] ?? k);
        if (mitDabei.length) nutzen.push(`Mit dabei: ${mitDabei.join(', ')}, ab dem ersten Tag in Betrieb.`);
        if (ECONOMY.belegungsplan?.abStufe === dann.stufe) nutzen.push('Belegungsplan je Steg für die Leitstelle.');
      }
      // Ausbau in Bauabschnitten (Roadmap P18): einzeln bezahlt, jeder Abschnitt wird ueber Nacht gebaut
      const ab = bau.ausbauStand();
      const mehr = !!ab && ab.n > 1;
      const begonnen = mehr && (ab.fertig > 0 || ab.imBau);
      const fehlt = [];
      if (!begonnen && adv.missing.includes('guests')) fehlt.push(`${adv.goal.guests - adv.guests} Gäste`);
      if (!begonnen && adv.missing.includes('reputation')) fehlt.push(`Ruf ${num1(adv.goal.reputation)}`);
      if (!begonnen && adv.missing.includes('ferries')) fehlt.push(`${adv.goal.ferries - adv.ferries} Fährabfahrten`);
      if (mehr) {
        nutzen.push(ab.imBau
          ? `Baustelle läuft: Abschnitt ${ab.fertig + 1} von ${ab.n} ist morgen früh fertig.`
          : `Gebaut wird in ${ab.n} Abschnitten, jeder einzeln bezahlt und über Nacht fertig.`);
      }
      if (kreativ()) nutzen.push('Im Kreativmodus sofort fertig, ohne Gäste- und Rufziel.');
      const fortschritt = kreativ() ? null : begonnen
        ? [{ name: 'Bauabschnitte fertig', ist: ab.fertig, soll: ab.n, text: `${ab.fertig} von ${ab.n}` }]
        : [
          adv.goal.guests > 0 ? { name: 'Zufriedene Gäste in dieser Stufe', ist: adv.guests, soll: adv.goal.guests, text: `${adv.guests} von ${adv.goal.guests}` } : null,
          { name: 'Ruf', ist: adv.reputation, soll: adv.goal.reputation, text: `${num1(adv.reputation)} von ${num1(adv.goal.reputation)}` },
          // Stufe 8 Fährhafen (P72): Abfahrten der Inselfähre in dieser Stufe
          adv.goal.ferries > 0 ? { name: 'Abfahrten der Inselfähre', ist: adv.ferries ?? 0, soll: adv.goal.ferries, text: `${Math.min(adv.ferries ?? 0, adv.goal.ferries)} von ${adv.goal.ferries}` } : null,
        ].filter(Boolean);
      const nr = mehr ? Math.min(ab.n, ab.fertig + 1) : 1;
      out.push({
        key: 'hafen:stufe', art: 'hafen', id: 'stufe',
        name: mehr ? `${adv.goal.name ?? 'Hafen erweitern'}, Abschnitt ${nr} von ${ab.n}` : adv.goal.name ?? 'Hafen erweitern',
        kosten: mehr ? ab.teile[nr - 1] : adv.goal.cost,
        gesamt: mehr ? adv.goal.cost : null,
        begonnen,
        gesperrt: mehr && ab.imBau ? 'Baustelle läuft, morgen früh weiter' : fehlt.length ? `fehlt: ${fehlt.join(', ')}` : null,
        kurz: 'Ausbaustufe',
        fortschritt,
        nutzen,
        // Geist (W2-16): neue Plätze gelb, wegfallende rot, Kamera über allem, was neu entsteht
        ort: () => bau.ausbauOrt(),
        geist: () => bau.ausbauGeist(),
        kaufen: mehr ? bau.abschnittKaufen : () => sim.advanceStage(),
      });
    }
    nimm(Infinity);
    return out;
  }
  Object.assign(bau, { gastPlaetze, stegOrt, gebaeudeOrt, serviceOrt, versorgungGebaeude, plaetzeOrt, eintraege });
}
