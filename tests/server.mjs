// Kleiner Webserver fuer die Tests: liefert _site/ unter /hafenmeister/ aus,
// genau wie GitHub Pages (https://hjorven.github.io/hafenmeister/).
// Aufruf: node server.mjs [port]   (vorher bash tools/build-pages.sh)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { headersLesen, headerFuer } from '../tools/sicherheits-header.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '_site');
const BASE = '/hafenmeister/';
const PORT = Number(process.argv[2] || process.env.PORT || 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.woff2': 'font/woff2',
};

if (!fs.existsSync(ROOT)) {
  console.error(`${ROOT} fehlt. Zuerst ausfuehren: bash tools/build-pages.sh`);
  process.exit(1);
}

// Sicherheits-Header wie auf hafenmeister.jorven.de (Cloudflare liest _site/_headers).
// So läuft jeder Browser-Test unter der echten CSP; ein Verstoß ist ein Konsolenfehler.
// HM_OHNE_HEADER=1 schaltet das ab (nur zum Vergleichen bei der Fehlersuche).
const HEADERS_DATEI = path.join(ROOT, '_headers');
const regeln = !process.env.HM_OHNE_HEADER && fs.existsSync(HEADERS_DATEI)
  ? headersLesen(fs.readFileSync(HEADERS_DATEI, 'utf8'))
  : [];

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/' || url.pathname === '/hafenmeister') {
    res.writeHead(302, { Location: BASE });
    return res.end();
  }
  if (!url.pathname.startsWith(BASE)) {
    res.writeHead(404);
    return res.end('Nicht gefunden (die Seite liegt unter /hafenmeister/)');
  }
  let rel = decodeURIComponent(url.pathname.slice(BASE.length));
  // Wie Cloudflare: _headers selbst wird nicht ausgeliefert
  if (rel === '_headers') {
    res.writeHead(404);
    return res.end('Nicht gefunden');
  }
  const sicherheit = headerFuer(regeln, '/' + rel);
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const file = path.join(ROOT, rel);
  // Wie GitHub Pages: Gross- und Kleinschreibung zaehlt, nichts ausserhalb von _site/
  if (!file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    return res.end('Nicht gefunden');
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
    'Cache-Control': 'no-store',
    ...sicherheit,
  });
  fs.createReadStream(file).pipe(res);
}).listen(PORT, () => {
  // Endet der Testlauf ohne aufzuraeumen (Abbruch, Zeitlimit), beendet sich der Server selbst,
  // statt spaeteren Laeufen einen veralteten Stand auszuliefern.
  const eltern = process.ppid;
  setInterval(() => { if (process.ppid !== eltern) process.exit(0); }, 2000).unref();
  console.log(`Hafenmeister-Testserver: http://localhost:${PORT}${BASE}`);
});
