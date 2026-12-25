// Schiffspass aus Helling (P149, Issue 610): Leser und Gruß, Beispielpässe aus Helling. node --test tests/helling-pass.test.mjs
import test from 'node:test'; import assert from 'node:assert/strict';
import { passLesen, grussVon } from '../web/js/data/helling-pass.js';
const BEISPIELE = [
  ["HL-20TJ-0TR0-0B0D-628X-1H6",{"typ":"ruderboot","anstrich":"wood","sterne":5,"werft":1,"bautag":214,"nummer":88,"name":"Hin"}],
  ["HL-2AJ4-03W0-1KJ5-970W-4GW9-3G02-0MJ0-28E2-841E-7W0",{"typ":"yacht","anstrich":"navy","sterne":4,"werft":2,"bautag":31,"nummer":412,"name":"Königin der Förde"}],
  ["HL-2W2T-09C0-4PH9-A184-2HRK-5RA9-1D9B-C",{"typ":"kreuzfahrt","anstrich":"white","sterne":5,"werft":5,"bautag":75,"nummer":1204,"name":"Lebenswerk"}],
  ["HL-2EDP-03G0-15N1-H788-2J8F-3RE4-64",{"typ":"retter","anstrich":"red","sterne":3,"werft":3,"bautag":28,"nummer":301,"name":"Süderoog"}],
];
test('Beispielpässe aus Helling', () => { for (const [pass, schiff] of BEISPIELE) { for (const wie of [pass, pass.toLowerCase(), pass.replace(/-/g, ' '), `https://hafenmeister.jorven.de/?schiff=${pass}`]) assert.deepEqual(passLesen(wie), { ok: true, schiff }); } });
test('Jeder einzelne Tippfehler fällt auf', () => { for (const [pass] of BEISPIELE) for (let i = 3; i < pass.length; i++) { if (pass[i] === '-') continue; for (const z of '0123456789ABCDEFGHJKMNPQRSTVWXYZ') if (z !== pass[i]) assert.equal(passLesen(pass.slice(0, i) + z + pass.slice(i + 1)).ok, false); } });
test('Unsinn wird mit einem Satz abgewiesen', () => { for (const x of ['', null, undefined, 5, {}, 'HL', 'HL-1', 'HM-3020-0020-16GZ-200E-00R0-WMV0', 'HL-ÄÖ', '<img onerror=x>', 'HL-' + '0'.repeat(999), '?schiff=%E0%A4%A']) { const r = passLesen(x); assert.equal(r.ok, false); assert.ok(r.text); } });
test('Gruß', () => { assert.equal(grussVon({ nummer: 88, anker: 4.5, stufe: 3 }), 'HG-2005-HD3P-JG'); });
