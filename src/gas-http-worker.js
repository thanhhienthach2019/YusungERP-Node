const { parentPort } = require('worker_threads');

async function executeOne(req) {
  const url = req.url;
  const opts = req.options || {};
  const method = String(opts.method || 'get').toUpperCase();
  const headers = Object.assign({}, opts.headers || {});
  if (opts.contentType && !headers['Content-Type'] && !headers['content-type']) {
    headers['Content-Type'] = opts.contentType;
  }

  const fetchOpts = { method, headers };
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    fetchOpts.signal = AbortSignal.timeout(40000);
  }
  if (method !== 'GET' && method !== 'HEAD' && opts.payload !== undefined) {
    fetchOpts.body = typeof opts.payload === 'string' ? opts.payload : JSON.stringify(opts.payload);
  }

  const res = await fetch(url, fetchOpts);
  const text = await res.text();
  const hdrObj = {};
  res.headers.forEach((v, k) => {
    hdrObj[k] = v;
  });
  return {
    code: res.status,
    text,
    headers: hdrObj
  };
}

parentPort.on('message', async (msg) => {
  const { sab, port, requests } = msg;
  const signal = new Int32Array(sab);
  try {
    const results = await Promise.all(requests.map(executeOne));
    port.postMessage({ ok: true, results });
  } catch (err) {
    port.postMessage({ ok: false, error: err && err.message ? err.message : String(err) });
  } finally {
    Atomics.store(signal, 0, 1);
    Atomics.notify(signal, 0, 1);
  }
});
