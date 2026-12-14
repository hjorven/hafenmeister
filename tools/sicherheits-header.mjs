#!/usr/bin/env node
// Schreibt <ordner>/_headers mit Content-Security-Policy und weiteren Sicherheits-Headern.
//
//   node tools/sicherheits-header.mjs _site            # schreibt _site/_headers
//   node tools/sicherheits-header.mjs _site --zeigen   # gibt die Datei nur aus
//
// Wer liest die Datei?
// - hafenmeister.jorven.de (Cloudflare Worker mit statischen Dateien, wrangler.jsonc): Cloudflare
//   liest _headers aus dem Asset-Ordner und setzt die Header auf jede Antwort. Die Datei selbst
//   wird dort nicht ausgeliefert.
// - Der Testserver (tests/server.mjs) setzt dieselben Header, damit jeder Browser-Test unter der
//   echten CSP läuft. Ein Verstoß erscheint als Konsolenfehler und lässt den Test scheitern.
// - GitHub Pages (hjorven.github.io/hafenmeister) kann keine eigenen Header setzen.
//
// Inline-Skripte (Importmaps, kleine Startskripte) bekommen keinen Freibrief ('unsafe-inline'),
// sondern ihren SHA-256-Wert. Die Werte entstehen bei jedem Bau neu aus den HTML-Dateien, darum kann
// eine geänderte Importmap die CSP nicht still brechen. Regeln: docs/sicherheit.md.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

// Cloudflare: höchstens 2.000 Zeichen je Header-Wert, höchstens 100 Regeln.
export const MAX_WERT = 2000;

// Alle Inline-Skripte einer HTML-Datei (ohne src), genau wie der Browser ihren Inhalt sieht.
export function inlineSkripte(html) {
  const liste = [];
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi;
  let m;
  while ((m = re.exec(html))) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    liste.push(m[2]);
  }
  return liste;
}

export const sha256 = (text) =>
  `'sha256-${crypto.createHash('sha256').update(text, 'utf8').digest('base64')}'`;

function htmlDateien(ordner) {
  const raus = [];
  const gehe = (d) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) gehe(p);
      else if (/\.html?$/i.test(e.name)) raus.push(p);
    }
  };
  gehe(ordner);
  return raus.sort();
}

// Hash-Werte aller Inline-Skripte im Ordner, ohne Doppelte, sortiert (stabile Ausgabe).
export function skriptHashes(ordner) {
  const werte = new Set();
  for (const datei of htmlDateien(ordner)) {
    for (const s of inlineSkripte(fs.readFileSync(datei, 'utf8'))) {
      if (s.trim() === '') continue;
      werte.add(sha256(s));
    }
  }
  return [...werte].sort();
}

// Die Content-Security-Policy. Jede Zeile mit Grund, damit niemand später rätseln muss.
export function csp(hashes) {
  const teile = [
    // Grundsatz: nur eigene Dateien
    "default-src 'self'",
    // Module aus js/ und vendor/ (Three.js), Inline-Skripte nur mit passendem Hash
    `script-src 'self' ${hashes.join(' ')}`.trim(),
    // Viele Module bauen Stile zur Laufzeit (style-Attribute, <style> mit textContent).
    // Ohne 'unsafe-inline' wären das hunderte Stellen. Stile führen keinen Code aus.
    "style-src 'self' 'unsafe-inline'",
    // Symbole als data:-SVG, Fotos/Postkarten als data:-JPEG, Spielstand-Export als blob:
    "img-src 'self' data: blob:",
    // Pixelify Sans liegt in fonts/
    "font-src 'self'",
    // fetch auf eigene Dateien; Fotomodus und Wochenhafen holen data:-Bilder per fetch als Blob
    "connect-src 'self' data: blob:",
    // Ton entsteht mit Web Audio im Speicher; falls je Dateien dazukommen, nur eigene
    "media-src 'self' data: blob:",
    // Service Worker (sw.js) für den Offline-Start
    "worker-src 'self'",
    "manifest-src 'self'",
    // Keine Plugins, keine fremden Rahmen, kein Umbiegen der Basisadresse
    "object-src 'none'",
    "frame-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    // Niemand darf das Spiel in einen Rahmen laden (wie X-Frame-Options: DENY der Zone jorven.de)
    "frame-ancestors 'none'",
  ];
  return teile.join('; ');
}

export function headersDatei(ordner) {
  const hashes = skriptHashes(ordner);
  const policy = csp(hashes);
  if (policy.length > MAX_WERT) {
    throw new Error(`Content-Security-Policy ist ${policy.length} Zeichen lang, Cloudflare erlaubt ${MAX_WERT}.`);
  }
  return [
    '# Erzeugt von tools/sicherheits-header.mjs bei jedem Bau (tools/build-pages.sh). Nicht von Hand ändern.',
    '# Gilt auf hafenmeister.jorven.de (Cloudflare) und im Testserver, nicht auf GitHub Pages.',
    '/*',
    `  Content-Security-Policy: ${policy}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Cross-Origin-Opener-Policy: same-origin',
    '  Cross-Origin-Resource-Policy: same-site',
    '',
  ].join('\n');
}

// Liest eine _headers-Datei (Teilmenge des Cloudflare-Formats: Muster mit *, eingerückte Header).
export function headersLesen(text) {
  const regeln = [];
  let aktuell = null;
  for (const zeile of text.split(/\r?\n/)) {
    if (zeile.trim() === '' || zeile.trim().startsWith('#')) continue;
    if (/^\s/.test(zeile)) {
      if (!aktuell) continue;
      const i = zeile.indexOf(':');
      if (i > 0) aktuell.header[zeile.slice(0, i).trim()] = zeile.slice(i + 1).trim();
    } else {
      aktuell = { muster: zeile.trim(), header: {} };
      regeln.push(aktuell);
    }
  }
  return regeln;
}

// Header für einen Pfad (Pfad relativ zur Seitenwurzel, beginnt mit /).
export function headerFuer(regeln, pfad) {
  const raus = {};
  for (const r of regeln) {
    const re = new RegExp('^' + r.muster.split('*').map((t) => t.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    if (re.test(pfad)) Object.assign(raus, r.header);
  }
  return raus;
}

const istHaupt = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (istHaupt) {
  const ordner = process.argv[2];
  if (!ordner || !fs.existsSync(ordner)) {
    console.error('Aufruf: node tools/sicherheits-header.mjs <ordner> [--zeigen]');
    process.exit(2);
  }
  const text = headersDatei(ordner);
  if (process.argv.includes('--zeigen')) {
    process.stdout.write(text);
  } else {
    fs.writeFileSync(path.join(ordner, '_headers'), text);
    console.log(`_headers geschrieben (${skriptHashes(ordner).length} Inline-Skripte per Hash erlaubt).`);
  }
}
