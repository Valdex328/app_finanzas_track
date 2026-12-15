'use strict';
/**
 * Servidor de desarrollo sin Google: sirve el frontend y emula la Web App de Apps Script en /exec
 * usando apps-script/Code.gs con una hoja simulada (datos de dev/seed.js).
 *   node dev/mock-server.js [puerto]      (por defecto 8787; DELAY_MS=800 simula la latencia de Apps Script)
 * Luego, en la app: ⚙ → URL http://localhost:8787/exec · token TOKEN_DE_PRUEBA
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { createBackend } = require('./mock-gas');
const seed = require('./seed');

const root = path.join(__dirname, '..');
const port = Number(process.argv[2]) || 8787;
const delay = Number(process.env.DELAY_MS) || 0;
const backend = createBackend(fs.readFileSync(path.join(root, 'apps-script', 'Code.gs'), 'utf8'), seed);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function send(res, code, body, headers) {
  res.writeHead(code, Object.assign({ 'Access-Control-Allow-Origin': '*' }, headers));
  res.end(body);
}

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const reply = (obj) => setTimeout(() => send(res, 200, JSON.stringify(obj), { 'Content-Type': 'application/json' }), delay);
  if (url.pathname === '/exec') {
    if (req.method === 'GET') return reply(backend.get(Object.fromEntries(url.searchParams)));
    let raw = '';
    req.on('data', (c) => { raw += c; });
    return req.on('end', () => reply(backend.postRaw(raw)));
  }
  if (url.pathname === '/__rows') return send(res, 200, JSON.stringify(backend.snapshot()), { 'Content-Type': 'application/json' });
  // Solo se sirven los archivos del frontend (nunca .git, .claude, dev/ ni nada fuera de la raíz).
  const rel = path.normalize(url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^[/\\]+/, ''));
  const file = path.join(root, rel);
  const allowed = rel === 'index.html' || rel === 'config.js' || rel.startsWith('css' + path.sep) || rel.startsWith('js' + path.sep);
  if (!allowed || !file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return send(res, 404, 'No encontrado');
  send(res, 200, fs.readFileSync(file), { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
}).listen(port, '127.0.0.1', () => console.log('Mock en http://localhost:' + port + '  (API: /exec, token: ' + backend.token + ')'));
