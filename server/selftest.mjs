import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const serverPath = fileURLToPath(new URL('./server.mjs', import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let child, dummy, sse, dir;

function cleanup() {
  try { sse?.destroy(); } catch {}
  try { child?.kill(); } catch {}
  try { dummy?.close(); } catch {}
  try { dir && fs.rmSync(dir, { recursive: true, force: true }); } catch {}
}
function fail(msg) {
  console.error('selftest FAIL: ' + msg);
  cleanup();
  process.exit(1);
}
function assert(cond, msg) { if (!cond) fail(msg); }
const timer = setTimeout(() => fail('overall timeout 15s'), 15000);

function req(base, opts = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(base);
    const r = http.request({ host: u.hostname, port: u.port, path: opts.path || '/', method: opts.method || 'GET', headers: opts.headers }, (res) => {
      let body = '';
      res.on('data', (d) => (body += d));
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    r.on('error', reject);
    r.end();
  });
}

async function main() {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cortex-'));
  fs.writeFileSync(path.join(dir, 'index.html'), '<html>hello cortex</html>');

  const busy = await new Promise((res) => {
    dummy = net.createServer();
    dummy.once('error', () => res(false));
    dummy.listen(7777, '127.0.0.1', () => res(true));
  });

  child = spawn(process.execPath, [serverPath, dir], { stdio: ['pipe', 'pipe', 'inherit'] });
  child.on('error', (e) => fail('spawn: ' + e.message));
  const exited = new Promise((res) => child.on('exit', (code) => res(code)));

  const url = await new Promise((resolve, reject) => {
    let buf = '';
    child.stdout.on('data', (d) => {
      buf += d;
      const m = buf.match(/^CORTEX_URL (http:\/\/127\.0\.0\.1:(\d+)\/)\n/m);
      if (m) resolve(m[1]);
    });
    exited.then((c) => reject(new Error('server exited early, code ' + c)));
    setTimeout(() => reject(new Error('no CORTEX_URL within 5s')), 5000);
  });
  const port = Number(new URL(url).port);
  if (busy) assert(port >= 7778 && port <= 7799, `7777 was occupied, got port ${port}`);
  else assert(port >= 7777 && port <= 7799, `port out of range: ${port}`);

  const r = await req(url);
  assert(r.status === 200, 'GET / status ' + r.status);
  assert(r.body.includes('hello cortex'), 'GET / body');
  assert(r.headers['cache-control'] === 'no-store', 'cache-control: ' + r.headers['cache-control']);
  assert((await req(url, { path: '/nope' })).status === 404, '/nope not 404');
  assert((await req(url, { method: 'POST' })).status === 405, 'POST not 405');
  assert((await req(url, { headers: { Host: 'evil.example' } })).status === 403, 'bad Host not 403');

  child.stdin.write('{"turn":7,"status":"idle","calls":[],"files":[],"agents":[],"usage":{},"toolCounts":{},"totalCalls":0,"lastEventAt":1}\n');
  await sleep(200);

  const events = [];
  let waiter;
  const nextEvent = () => new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error('timeout waiting for SSE data')), 4000);
    waiter = (e) => { clearTimeout(t); res(e); };
    if (events.length) waiter(events.shift());
  });
  await new Promise((resolve, reject) => {
    sse = http.get(url + 'events', (res) => {
      assert(res.statusCode === 200, '/events status ' + res.statusCode);
      assert(/text\/event-stream/.test(res.headers['content-type']), 'event-stream content-type');
      let buf = '';
      res.setEncoding('utf8');
      res.on('data', (d) => {
        buf += d;
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          if (block.startsWith('data: ')) {
            const e = JSON.parse(block.slice(6));
            waiter ? ((w) => { waiter = null; w(e); })(waiter) : events.push(e);
          }
        }
      });
      resolve();
    });
    sse.on('error', reject);
  });
  const e1 = await nextEvent();
  assert(e1.turn === 7, 'first event turn ' + e1.turn);

  const second = '{"turn":8,"status":"tool","calls":[],"files":[],"agents":[],"usage":{},"toolCounts":{},"totalCalls":0,"lastEventAt":2}\n';
  const cut = Math.floor(second.length / 2);
  const p = nextEvent();
  child.stdin.write(second.slice(0, cut));
  await sleep(100);
  child.stdin.write(second.slice(cut));
  child.stdin.write('not json\n');
  const e2 = await p;
  assert(e2.turn === 8, 'second event turn ' + e2.turn);
  await sleep(200);
  assert(child.exitCode === null, 'server died after malformed line');

  const p3 = nextEvent();
  child.stdin.write('x'.repeat(9 * 1024 * 1024));
  await sleep(300);
  child.stdin.write('\n{"turn":9,"status":"idle","calls":[],"files":[],"agents":[],"usage":{},"toolCounts":{},"totalCalls":0,"lastEventAt":3}\n');
  const e3 = await p3;
  assert(e3.turn === 9, 'event after oversized line turn ' + e3.turn);

  child.stdin.end();
  const code = await Promise.race([exited, sleep(2000).then(() => 'timeout')]);
  assert(code === 0, 'exit code after stdin end: ' + code);

  clearTimeout(timer);
  cleanup();
  console.log('selftest ok');
  process.exit(0);
}
main().catch((e) => fail(e.message));
