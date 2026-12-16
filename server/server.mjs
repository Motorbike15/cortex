import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const webDir = path.resolve(process.argv[2] || '.');
const clients = new Set();
let latest = null;
let port = 0;

const server = http.createServer((req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  const send = (code, type, body) => {
    res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
  };
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(405, 'text/plain', 'method not allowed');
  const host = req.headers.host;
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return send(403, 'text/plain', 'forbidden');

  const url = req.url.split('?')[0];
  if (url === '/' || url === '/index.html') {
    try {
      return send(200, 'text/html; charset=utf-8', fs.readFileSync(path.join(webDir, 'index.html')));
    } catch {
      return send(500, 'text/plain', 'index.html not found in ' + webDir);
    }
  }
  if (url === '/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
    res.write('retry: 2000\n\n');
    if (latest) res.write(`data: ${latest}\n\n`);
    if (req.method === 'HEAD') return res.end();
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  send(404, 'text/plain', 'not found');
});

let tryPort = 7777;
server.on('error', (e) => {
  if (e.code === 'EADDRINUSE' && tryPort < 7799) return server.listen(++tryPort, '127.0.0.1');
  process.stderr.write(e.code === 'EADDRINUSE' ? 'CORTEX_ERROR no free port 7777-7799\n' : `CORTEX_ERROR ${e.message}\n`);
  process.exit(1);
});
server.on('listening', () => {
  port = server.address().port;
  process.stdout.write(`CORTEX_URL http://127.0.0.1:${port}/\n`);
});

function onLine(line) {
  if (!line.trim()) return;
  try {
    const obj = JSON.parse(line);
    if (obj === null || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('not an object');
    latest = JSON.stringify(obj);
    for (const c of clients) c.write(`data: ${latest}\n\n`);
  } catch (e) {
    process.stderr.write(`cortex: ignored bad line (${e.message})\n`);
  }
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    onLine(buf.slice(0, i));
    buf = buf.slice(i + 1);
  }
  if (buf.length > 8 * 1024 * 1024) buf = '';
});

function shutdown() {
  clearInterval(ping);
  for (const c of clients) c.end();
  server.close();
  server.closeAllConnections?.();
  process.exit(0);
}
const ping = setInterval(() => { for (const c of clients) c.write(': ping\n\n'); }, 15000);
process.stdin.on('end', shutdown);
process.stdin.on('close', shutdown);
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

server.listen(tryPort, '127.0.0.1');
