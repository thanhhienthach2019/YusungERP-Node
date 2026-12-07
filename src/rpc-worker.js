const { parentPort } = require('worker_threads');
const { invokeGasFunction } = require('./gas-runtime');

parentPort.on('message', (msg) => {
  const { id, fnName, args } = msg;
  try {
    const result = invokeGasFunction(fnName, args);
    parentPort.postMessage({ id, ok: true, result });
  } catch (err) {
    parentPort.postMessage({
      id,
      ok: false,
      message: err && err.message ? err.message : String(err)
    });
  }
});
