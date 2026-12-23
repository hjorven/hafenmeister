// Engstellen auf dem Seeweg (W2-09). Die feine Fahrwasserkarte (world/fahrwasser.js) kennt ihre Engstellen nur
// innerhalb der Karte. Draussen fahren An- und Abreisende auf groben Seewegen (render/bootsansicht/seezugaenge.js),
// und dort gab es keine Einbahn-Freigabe: im Seegatt des Boddens (Kueste 4, Stufe 6) trafen sich Ein- und
// Auslaufende Bug an Bug in der schmalen Rinne, die Ankommenden stauten sich 200 m lang, und geloest wurde es
// nur per Durchlass (Boote fuhren durcheinander hindurch, Welle 1 Stufe 6 A3: 1.068 Ueberlappungen).
//
// Hier wird jeder Seeweg beim Losfahren abgetastet: Ist das tiefe Wasser quer zur Fahrt schmaler als
// BREIT_M, liegt die Stelle in einer Engstelle. Die Mitte der Rinne (nicht die Bahn des Bootes) bestimmt die
// Zelle; zusammenhaengende Zellen bilden eine Engstelle mit fester Nummer ('see:<zelle>'), die Ein- und
// Auslaufende gleich finden, egal auf welcher Bahn sie fahren. Die Freigabe selbst ist dieselbe wie in der
// Karte (render/boat-channel.js): Konvois je Richtung, Auslaufende zuerst.
//
// Rein rechnend (ohne Three), damit tests/see-engen.test.mjs es ohne Browser pruefen kann.

export const SEE_ENGE = {
  BREIT_M: 26,      // schmaler als das (tiefes Wasser quer zur Fahrt) ist eine Rinne, in der zwei Boote nicht sicher passieren
  TIEF_M: 2.5,      // so tief muss es sein (wie die Bahnen auf See, seezugaenge.js seeBahn)
  SUCH_M: 30,       // so weit wird quer zur Fahrt gesucht (weiter ist sowieso breit genug)
  QUER_M: 1.5,      // Schrittweite quer
  SCHRITT_M: 4,     // Schrittweite laengs
  ZELLE_M: 12,      // Rastergroesse fuer die Mitte der Rinne
  MIN_M: 16,        // kuerzere schmale Stuecke (Ecke einer Sandbank) sind keine Engstelle
  LUECKE_M: 16,     // getrennt durch weniger breites Wasser: dieselbe Engstelle
};

/**
 * Neue Sammlung fuer eine Landschaft. tiefe(x, z) => Wassertiefe in m (oder null/undefined = unbekannt, gilt
 * als tief). Gibt { auf(start, punkte) } zurueck: die Engstellen auf dem Weg wie fahrwasser.js engstellenAuf,
 * also [{ nr, ein, aus, richtung }] mit Weglaenge ab start.
 */
export function seeEngen(tiefe, o = {}) {
  const C = { ...SEE_ENGE, ...o };
  const eltern = new Map();          // Zelle -> Zelle (Union-Find)
  const achse = new Map();           // Wurzel -> { ax, az } Fahrtrichtung, mit der die Engstelle zuerst gefunden wurde
  const breiteCache = new Map();
  const tief = (x, z) => { const t = tiefe(x, z); return t == null || !Number.isFinite(t) || t >= C.TIEF_M; };

  const finde = (k) => {
    let r = k;
    while (eltern.has(r) && eltern.get(r) !== r) r = eltern.get(r);
    if (!eltern.has(r)) eltern.set(r, r);
    while (k !== r) { const n = eltern.get(k) ?? r; eltern.set(k, r); k = n; }
    return r;
  };
  const vereine = (a, b) => {
    const ra = finde(a), rb = finde(b);
    if (ra === rb) return ra;
    // die aeltere Wurzel (mit Achse) bleibt
    if (achse.has(rb) && !achse.has(ra)) { eltern.set(ra, rb); return rb; }
    eltern.set(rb, ra);
    return ra;
  };

  // Breite des tiefen Wassers quer zur Fahrt (dx, dz Einheitsvektor) an (x, z) und die Mitte der Rinne.
  // null, wenn breit genug (oder an (x, z) selbst kein tiefes Wasser ist: dann misst man nichts Sinnvolles).
  function quer(x, z, dx, dz) {
    const key = `${Math.round(x / 2)},${Math.round(z / 2)},${Math.round(Math.atan2(dz, dx) * 4)}`;
    if (breiteCache.has(key)) return breiteCache.get(key);
    let r = null;
    if (tief(x, z)) {
      const sx = -dz, sz = dx;
      let links = 0, rechts = 0;
      for (let d = C.QUER_M; d <= C.SUCH_M && tief(x + sx * d, z + sz * d); d += C.QUER_M) rechts = d;
      for (let d = C.QUER_M; d <= C.SUCH_M && tief(x - sx * d, z - sz * d); d += C.QUER_M) links = d;
      const breite = links + rechts + C.QUER_M;
      if (breite < C.BREIT_M) {
        const m = (rechts - links) / 2;
        r = { breite, mx: x + sx * m, mz: z + sz * m };
      }
    }
    if (breiteCache.size > 50000) breiteCache.clear();
    breiteCache.set(key, r);
    return r;
  }

  const zelle = (x, z) => `${Math.floor(x / C.ZELLE_M)},${Math.floor(z / C.ZELLE_M)}`;

  function auf(start, punkte) {
    const pts = [start, ...punkte];
    const laeufe = [];
    let akt = null, s = 0, letzte = null;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      const d = Math.hypot(b.x - a.x, b.z - a.z);
      if (d < 1e-6) continue;
      const dx = (b.x - a.x) / d, dz = (b.z - a.z) / d;
      const n = Math.max(1, Math.ceil(d / C.SCHRITT_M));
      for (let j = 1; j <= n; j++) {
        const t = j / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, ss = s + d * t;
        const q = quer(x, z, dx, dz);
        if (q) {
          const k = zelle(q.mx, q.mz);
          finde(k);
          if (akt && ss - akt.zuletzt <= C.LUECKE_M) { vereine(akt.k, k); akt.zuletzt = ss; akt.ax = x; akt.az = z; }
          else { akt = { k, ein: ss, zuletzt: ss, ex: x, ez: z, ax: x, az: z }; laeufe.push(akt); }
          letzte = ss;
        }
      }
      s += d;
    }
    void letzte;
    const out = [];
    for (const l of laeufe) {
      if (l.zuletzt - l.ein < C.MIN_M) continue;
      const w = finde(l.k);
      const vx = l.ax - l.ex, vz = l.az - l.ez, vl = Math.hypot(vx, vz) || 1;
      if (!achse.has(w)) achse.set(w, { ax: vx / vl, az: vz / vl });
      const ac = achse.get(w);
      const nr = 'see:' + w;
      const vor = out.find((e) => e.nr === nr);
      if (vor) { vor.aus = l.zuletzt; continue; }
      out.push({ nr, ein: l.ein, aus: l.zuletzt, richtung: vx * ac.ax + vz * ac.az >= 0 ? 1 : -1, see: true });
    }
    return out;
  }

  return { auf, groesse: () => eltern.size };
}
