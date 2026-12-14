// Formatting worker (worker_threads): keeps prettier, ESLint and the user's config loaded between formats, off the
// extension host thread. Messages: { id, req } -> { id, ok, output, ignored, plan } | { id, ok: false, error, plan }.
import { parentPort } from 'node:worker_threads';
import { format } from './engine.mjs';

parentPort.on('message', async ({ id, req }) => {
  try {
    const r = await format(req);
    parentPort.postMessage({ id, ok: true, output: r.output, ignored: r.ignored || null, plan: r.plan });
  } catch (e) {
    parentPort.postMessage({ id, ok: false, error: (e && e.message) || String(e), stack: e && e.stack, plan: e && e.plan });
  }
});
