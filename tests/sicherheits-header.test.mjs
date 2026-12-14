// Sicherheits-Header (tools/sicherheits-header.mjs): CSP mit Hash je Inline-Skript für
// hafenmeister.jorven.de (Cloudflare liest _headers). Prüft ohne Browser, dass jedes Inline-Skript
// in web/ erlaubt ist, dass die CSP keine Freibriefe für Skripte enthält und dass sie unter
// Cloudflares Grenze bleibt. Ob das Spiel unter der CSP läuft, prüfen alle Browser-Tests:
// tests/server.mjs setzt dieselben Header.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  inlineSkripte, sha256, skriptHashes, csp, headersDatei, headersLesen, headerFuer, MAX_WERT,
} from '../tools/sicherheits-header.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const WEB = path.join(ROOT, 'web');

const cspAus = (text) => headerFuer(headersLesen(text), '/')['Content-Security-Policy'];

test('jedes Inline-Skript der Startseite steht mit Hash in der CSP', () => {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
  const skripte = inlineSkripte(html);
  assert.ok(skripte.length >= 1, 'index.html hat eine Importmap als Inline-Skript');
  const policy = cspAus(headersDatei(WEB));
  for (const s of skripte) assert.ok(policy.includes(sha256(s)), `Hash fehlt für: ${s.slice(0, 60)}`);
});

test('Skripte nur aus eigener Quelle, kein unsafe-inline oder unsafe-eval für Skripte', () => {
  const policy = cspAus(headersDatei(WEB));
  const script = policy.split(';').map((t) => t.trim()).find((t) => t.startsWith('script-src '));
  assert.ok(script, 'script-src fehlt');
  assert.doesNotMatch(script, /unsafe-inline|unsafe-eval|\*|https?:|data:|blob:/);
  assert.match(policy, /default-src 'self'/);
  assert.match(policy, /object-src 'none'/);
  assert.match(policy, /frame-ancestors 'none'/);
  assert.match(policy, /base-uri 'self'/);
});

test('CSP bleibt unter der Cloudflare-Grenze von 2.000 Zeichen', () => {
  const policy = cspAus(headersDatei(WEB));
  assert.ok(policy.length <= MAX_WERT, `${policy.length} Zeichen`);
});

test('src-Skripte und leere Skripte bekommen keinen Hash', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-header-'));
  fs.writeFileSync(path.join(dir, 'index.html'),
    '<script src="a.js"></script><script type="module">import "./a.js";</script><script> </script>');
  assert.deepEqual(skriptHashes(dir), [sha256('import "./a.js";')]);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('zu lange CSP bricht den Bau ab statt still zu kürzen', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hm-header-'));
  const viele = Array.from({ length: 40 }, (_, i) => `<script>var x${i}=${i};</script>`).join('');
  fs.writeFileSync(path.join(dir, 'index.html'), viele);
  assert.throws(() => headersDatei(dir), /Cloudflare erlaubt/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('_headers lesen: Muster mit * und eingerückte Header', () => {
  const regeln = headersLesen('# Kommentar\n/*\n  A: 1\n/roadmap/*\n  B: 2\n');
  assert.deepEqual(headerFuer(regeln, '/index.html'), { A: '1' });
  assert.deepEqual(headerFuer(regeln, '/roadmap/index.html'), { A: '1', B: '2' });
  assert.ok(csp([]).includes("script-src 'self'"));
});
