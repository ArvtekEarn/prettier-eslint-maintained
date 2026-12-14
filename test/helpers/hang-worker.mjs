// Test worker: 'hang' never answers, 'crash' exits, anything else echoes upper-cased text.
import { parentPort } from 'node:worker_threads';
parentPort.on('message', ({ id, req }) => {
  if (req.text === 'hang') return;
  if (req.text === 'crash') process.exit(3);
  if (req.text === 'throw') { parentPort.postMessage({ id, ok: false, error: 'boom', plan: 'p' }); return; }
  setTimeout(() => parentPort.postMessage({ id, ok: true, output: req.text.toUpperCase(), plan: 'echo' }), Number(req.delay || 0));
});
