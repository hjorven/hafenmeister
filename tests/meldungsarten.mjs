// Meldungsarten im Quelltext finden (Meldungsbudget, docs/meldungen.md). Genutzt von tests/meldungen.test.mjs
// und tests/specs/meldungsbudget.spec.mjs: genutzt = ids in game.meldungen.wunsch/anmelden, angemeldet = ids in
// game.meldungen.art({ id }) und den Listen FENSTER und PLATZ in web/js/ui/meldungen.js.
export function meldungsArtenImCode(fs, path, wurzel, FENSTER, PLATZ) {
  const genutzt = new Map();   // id -> Dateien
  const angemeldet = new Map();
  const merke = (karte, id, datei) => karte.set(id, [...(karte.get(id) ?? []), datei]);
  const lauf = (dir) => {
    for (const f of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, f.name);
      if (f.isDirectory()) lauf(p);
      else if (p.endsWith('.js')) {
        const s = fs.readFileSync(p, 'utf8');
        const kon = Object.fromEntries([...s.matchAll(/const\s+([A-Z_]+)\s*=\s*'([^']+)'/g)].map((m) => [m[1], m[2]]));
        const datei = path.relative(wurzel, p);
        for (const m of s.matchAll(/meldungen\??\.wunsch\??\.?\(\s*(?:'([^']+)'|([A-Za-z_]+))/g)) {
          const id = m[1] ?? kon[m[2]];
          if (id) merke(genutzt, id, datei);
          else if (!['id', 'p'].includes(m[2])) throw new Error(`${datei}: Meldungs-id ${m[2]} nicht lesbar, bitte als Text oder const ... = '...' schreiben`);
        }
        for (const m of s.matchAll(/meldungen\??\.anmelden\??\.?\(\s*'[^']*'\s*,\s*(?:'([^']+)'|([A-Z_]+))/g)) {
          const id = m[1] ?? kon[m[2]];
          if (!id) throw new Error(`${datei}: Meldungs-id ${m[2]} nicht lesbar`);
          merke(genutzt, id, datei);
        }
        for (const m of s.matchAll(/meldungen\??\.art\??\.?\(\s*\{\s*id:\s*(?:'([^']+)'|([A-Z_]+))/g)) {
          const id = m[1] ?? kon[m[2]];
          if (!id) throw new Error(`${datei}: Meldungsart ${m[2]} nicht lesbar`);
          merke(angemeldet, id, datei);
        }
      }
    }
  };
  lauf(wurzel);
  for (const f of FENSTER) { merke(genutzt, f.id, 'ui/meldungen.js FENSTER'); merke(angemeldet, f.id, 'ui/meldungen.js FENSTER'); }
  for (const p of PLATZ) { merke(genutzt, p.id, 'ui/meldungen.js PLATZ'); merke(angemeldet, p.id, 'ui/meldungen.js PLATZ'); }
  return { genutzt, angemeldet };
}
