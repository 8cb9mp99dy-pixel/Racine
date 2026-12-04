#!/usr/bin/env node
// Dev-only static server, after Trackr's (GitHub Pages needs none). Serves
// this folder on 127.0.0.1 with caching off, so you always see the current
// files.   node tools/dev/serve.js [port]        (default 8091)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const port = Number(process.argv[2] || process.env.PORT || 8091);
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
};
// Never served: backups and exports with real contact data that may sit in
// the working folder, and tooling folders.
const blocked = /(^|\/)(node_modules|\.git|\.claude|Backups[^/]*)(\/|$)|racine-backup[^/]*\.json$|\.(xlsx|csv|vcf)$/i;

http
  .createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]);
    // GitHub Pages serves the site under /Racine/: answer there too, so a
    // path that only works at / shows up locally.
    if (p === '/Racine') p = '/Racine/';
    if (p.startsWith('/Racine/')) p = p.slice('/Racine'.length);
    if (p.endsWith('/')) p += 'index.html';
    const file = path.join(root, p);
    if (!file.startsWith(root + path.sep) || blocked.test(path.relative(root, file))) {
      res.writeHead(404);
      return res.end('404');
    }
    fs.readFile(file, (error, body) => {
      if (error) {
        res.writeHead(404);
        return res.end('404');
      }
      res.writeHead(200, {
        'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    });
  })
  .listen(port, '127.0.0.1', () => console.log(`Racine dev server: http://127.0.0.1:${port}/`));
