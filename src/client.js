// Async client for the formatting worker: one request at a time per file, a timeout that kills and restarts a stuck
// worker, and automatic restart after a crash. Replaces the original's synckit call, which blocked the extension host.
const path = require('path');
const { Worker } = require('worker_threads');

class FormatClient {
  constructor({ workerPath = path.join(__dirname, 'worker.mjs'), log = () => {} } = {}) {
    this.workerPath = workerPath;
    this.log = log;
    this.worker = null;
    this.nextId = 1;
    this.pending = new Map();
  }

  start() {
    if (this.worker) return this.worker;
    const w = new Worker(this.workerPath);
    w.unref();
    w.on('message', (m) => {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      clearTimeout(p.timer);
      if (m.ok) p.resolve(m);
      else {
        const e = new Error(m.error);
        e.workerStack = m.stack;
        e.plan = m.plan;
        p.reject(e);
      }
    });
    const fail = (err) => {
      if (this.worker !== w) return;
      this.worker = null;
      for (const [id, p] of this.pending) {
        clearTimeout(p.timer);
        p.reject(err);
        this.pending.delete(id);
      }
    };
    w.on('error', (e) => fail(e));
    w.on('exit', (code) => fail(new Error(`formatting worker exited (code ${code})`)));
    this.worker = w;
    return w;
  }

  /** @returns {Promise<{output: string, ignored: string|null, plan: string}>} */
  format(req, timeoutMs = 15000) {
    const w = this.start();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (!this.pending.has(id)) return;
        this.pending.delete(id);
        this.log(`Formatting ${req.filePath} took more than ${timeoutMs} ms: restarting the worker.`);
        reject(new Error(`timed out after ${timeoutMs} ms`));
        this.restart();
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      w.postMessage({ id, req });
    });
  }

  restart() {
    const w = this.worker;
    this.worker = null;
    for (const [id, p] of this.pending) {
      clearTimeout(p.timer);
      p.reject(new Error('formatting worker restarted'));
      this.pending.delete(id);
    }
    if (w) w.terminate().catch(() => {});
  }

  dispose() {
    this.restart();
  }
}

module.exports = { FormatClient };
