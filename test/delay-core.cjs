'use strict';
// Local integration test for Meow v0.32.0. Does not use a subscription or the device VPN.
const http = require('node:http'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const { spawn } = require('node:child_process'),
  { randomUUID } = require('node:crypto'),
  assert = require('node:assert/strict');
const { setTimeout: sleep } = require('node:timers/promises');
const listen = (s) => new Promise((resolve) => s.listen(0, '127.0.0.1', () => resolve(s.address().port)));
async function run() {
  const exe = path.resolve(process.argv[2]);
  assert(fs.existsSync(exe));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'meow-probe-'));
  const free = http.createServer(),
    port = await listen(free);
  await new Promise((resolve) => free.close(resolve));
  const seen = [],
    server = http.createServer((req, res) => {
      const warm = seen.some((x) => x.socket === req.socket);
      seen.push({ socket: req.socket, method: req.method });
      setTimeout(
        () => {
          res.writeHead(204);
          res.end();
        },
        warm ? 25 : 180
      );
    });
  const target = await listen(server);
  const key = randomUUID(),
    addr = '127.0.0.1:' + port;
  const config = (on) =>
    'mode: rule\nconnection-notes: false\nunified-delay: ' + on + "\nrules: ['MATCH,REJECT']\n";
  const file = path.join(home, 'config.yaml');
  fs.writeFileSync(file, config(false));
  const secretFile = path.join(home, 'secret');
  fs.writeFileSync(secretFile, key);
  const child = spawn(exe, ['-d', home, '-f', file, '--ext-ctl', addr, '--secret-file', secretFile], {
    cwd: home,
    windowsHide: true,
    stdio: 'ignore',
  });
  try {
    async function api(route, body) {
      const res = await fetch('http://' + addr + route, {
        method: body ? 'PUT' : 'GET',
        headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
        body,
        signal: AbortSignal.timeout(3000),
      });
      if (!res.ok) throw Error(route + ' ' + res.status + ' ' + (await res.text()));
      return res.status === 204 ? null : res.json();
    }
    for (let i = 0; i < 80; i++) {
      try {
        await api('/version');
        break;
      } catch (e) {
        if (child.exitCode !== null || i === 79) throw e;
        await sleep(50);
      }
    }
    for (const on of [false, true, false]) {
      if (seen.length)
        await api('/configs', JSON.stringify({ payload: Buffer.from(config(on)).toString('base64') }));
      assert.equal((await api('/configs'))['unified-delay'], on);
      const before = seen.length;
      const { delay } = await api(
        '/proxies/DIRECT/delay?timeout=6000&expected=204&url=' +
          encodeURIComponent('http://127.0.0.1:' + target + '/generate_204')
      );
      const calls = seen.slice(before);
      console.log({ on, delay, requests: calls.map((x) => x.method) });
      assert.deepEqual(
        calls.map((x) => x.method),
        on ? ['HEAD', 'HEAD'] : ['GET']
      );
      if (on) {
        assert.equal(calls[0].socket, calls[1].socket);
        assert(delay > 0 && delay < 150);
      } else assert(delay >= 170);
    }
    await assert.rejects(
      api(
        '/proxies/DIRECT/delay?timeout=40&expected=204&url=' +
          encodeURIComponent('http://127.0.0.1:' + target + '/generate_204')
      ),
      / 504 /
    );
  } finally {
    child.kill();
    server.close();
    server.closeAllConnections();
    if (child.exitCode === null && child.signalCode === null)
      await new Promise((resolve) => child.once('exit', resolve));
    fs.rmSync(home, { recursive: true, force: true, maxRetries: 3 });
  }
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
