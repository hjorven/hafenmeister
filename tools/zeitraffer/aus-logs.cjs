#!/usr/bin/env node
// Holt die Kurzfassungen (kurzfassung.cjs) aus den Protokollen eines Zeitraffer-Laufs auf GitHub und legt sie
// als <name>/ergebnis-<gerät>.json ab, so wie abnahme.cjs und grenzen.cjs sie lesen. Braucht gh (gh api).
//
//   node tools/zeitraffer/aus-logs.cjs <run-id> <ordner> [--repo hjorven/hafenmeister]
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFileSync } = require('child_process');


/** Zeilen "ZR-KURZ name i/n teil" eines Protokolls zu { name: Ergebnis }. */
function lesen(text) {
  const teile = {};
  for (const z of text.split('\n')) {
    const m = /ZR-KURZ (\S+) (\d+)\/(\d+) (\S+)\s*$/.exec(z);
    if (!m) continue;
    (teile[m[1]] ||= { n: +m[3], t: [] }).t[+m[2] - 1] = m[4];
  }
  const out = {};
  for (const [name, { n, t }] of Object.entries(teile)) {
    if (t.filter(Boolean).length !== n) continue;
    out[name] = JSON.parse(zlib.gunzipSync(Buffer.from(t.join(''), 'base64')).toString('utf8'));
  }
  return out;
}

module.exports = { lesen };
if (require.main === module) {
  const args = process.argv.slice(2);
  const ri = args.indexOf('--repo');
  const REPO = ri >= 0 ? args[ri + 1] : 'hjorven/hafenmeister';
  const [RUN, DIR] = args.filter((a, i) => !a.startsWith('--') && !(ri >= 0 && i === ri + 1));
  if (!/^\d+$/.test(RUN ?? '') || !DIR) { console.error('Aufruf: aus-logs.cjs <run-id> <ordner>'); process.exit(2); }
  const gh = (...a) => execFileSync('gh', ['api', ...a], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });
  const jobs = [];
  for (let p = 1; p < 10; p++) {
    const j = JSON.parse(gh(`repos/${REPO}/actions/runs/${RUN}/jobs?per_page=100&page=${p}`)).jobs;
    jobs.push(...j);
    if (j.length < 100) break;
  }
  let n = 0;
  for (const j of jobs) {
    if (j.status !== 'completed' || !/^(ostsee|nordsee) \d+ \w+$/.test(j.name)) continue;
    const name = j.name.replace(/ /g, '-');
    const geraet = name.split('-')[2];
    const f = path.join(DIR, name, `ergebnis-${geraet}.json`);
    if (fs.existsSync(f)) { n++; continue; }
    let log = '';
    try { log = gh(`repos/${REPO}/actions/jobs/${j.id}/logs`); } catch (e) { console.error(name + ': kein Protokoll'); continue; }
    const r = lesen(log)[name];
    if (!r) { console.error(name + ': keine Kurzfassung im Protokoll'); continue; }
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, JSON.stringify(r));
    n++;
  }
  console.log(`${n} Läufe in ${DIR}`);
}
