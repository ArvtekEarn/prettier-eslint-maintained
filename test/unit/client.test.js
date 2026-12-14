const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { FormatClient } = require('../../src/client');

const workerPath = path.join(__dirname, '..', 'helpers', 'hang-worker.mjs');

test('answers requests asynchronously and in parallel (no blocking)', async () => {
  const c = new FormatClient({ workerPath });
  const t0 = Date.now();
  const [a, b] = await Promise.all([c.format({ text: 'a', delay: 200 }), c.format({ text: 'b', delay: 200 })]);
  assert.strictEqual(a.output, 'A');
  assert.strictEqual(b.output, 'B');
  assert.ok(Date.now() - t0 < 1500);
  c.dispose();
});

test('a stuck format times out, the worker is restarted and the next format works', async () => {
  const logs = [];
  const c = new FormatClient({ workerPath, log: (l) => logs.push(l) });
  const first = c.worker;
  await assert.rejects(c.format({ text: 'hang', filePath: 'x.js' }, 300), /timed out after 300 ms/);
  assert.match(logs[0], /restarting the worker/);
  const r = await c.format({ text: 'ok' }, 2000);
  assert.strictEqual(r.output, 'OK');
  assert.notStrictEqual(c.worker, first);
  c.dispose();
});

test('a crashed worker rejects pending requests and is respawned', async () => {
  const c = new FormatClient({ workerPath });
  await assert.rejects(c.format({ text: 'crash' }, 5000), /exited \(code 3\)/);
  const r = await c.format({ text: 'again' }, 5000);
  assert.strictEqual(r.output, 'AGAIN');
  c.dispose();
});

test('worker errors carry the message and the plan', async () => {
  const c = new FormatClient({ workerPath });
  await assert.rejects(c.format({ text: 'throw' }), (e) => e.message === 'boom' && e.plan === 'p');
  c.dispose();
});
