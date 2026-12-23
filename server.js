require('dotenv').config();
const express = require('express');
const compression = require('compression');
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const VIEWS_DIR = path.join(__dirname, 'views');

app.use(compression());
app.use(express.json({ limit: '25mb' }));
app.use(express.urlencoded({ extended: true, limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/image', express.static(path.join(__dirname, 'src/image')));

// Persistent RPC worker thread keeps Express event loop non-blocking
let rpcWorker = null;
let rpcSeq = 0;
const pendingCalls = new Map();

function ensureRpcWorker() {
  if (rpcWorker) return rpcWorker;
  rpcWorker = new Worker(path.join(__dirname, 'src', 'rpc-worker.js'));
  rpcWorker.on('message', (msg) => {
    const p = pendingCalls.get(msg.id);
    if (!p) return;
    pendingCalls.delete(msg.id);
    if (msg.ok) p.resolve(msg.result);
    else p.reject(new Error(msg.message || 'RPC Error'));
  });
  rpcWorker.on('error', (err) => {
    console.error('[RPC Worker Error]', err);
    for (const [id, p] of pendingCalls.entries()) {
      p.reject(err);
      pendingCalls.delete(id);
    }
    rpcWorker = null;
  });
  return rpcWorker;
}

function callGasRpc(fnName, args) {
  return new Promise((resolve, reject) => {
    const worker = ensureRpcWorker();
    const id = ++rpcSeq;
    pendingCalls.set(id, { resolve, reject });
    worker.postMessage({ id, fnName, args: Array.isArray(args) ? args : [] });
  });
}

function renderHtmlView(viewName) {
  const filePath = path.join(VIEWS_DIR, viewName + '.html');
  if (!fs.existsSync(filePath)) return null;
  let html = fs.readFileSync(filePath, 'utf8');

  // Resolve GAS <?!= include('name'); ?> directives
  html = html.replace(/<\?!=\s*include\(['"]([^'"]+)['"]\);\s*\?>/g, (_m, incName) => {
    const incPath = path.join(VIEWS_DIR, incName.trim() + '.html');
    return fs.existsSync(incPath) ? fs.readFileSync(incPath, 'utf8') : '';
  });

  // Inject google.script.run shim right after <head>
  if (html.includes('<head>')) {
    html = html.replace('<head>', '<head>\n  <script src="/js/gas-shim.js"></script>');
  } else {
    html = '<script src="/js/gas-shim.js"></script>\n' + html;
  }
  return html;
}

let lastSupabasePingAt = 0;
let lastSupabasePingOk = null;
const SUPABASE_PING_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

function pingSupabaseIfDue_() {
  const now = Date.now();
  if (now - lastSupabasePingAt < SUPABASE_PING_INTERVAL_MS) return;
  const sbUrl = process.env.SUPABASE_URL;
  const sbKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!sbUrl || !sbKey) return;

  lastSupabasePingAt = now;
  fetch(sbUrl.replace(/\/+$/, '') + '/rest/v1/master_mapping?select=id&limit=1', {
    method: 'GET',
    headers: {
      apikey: sbKey,
      Authorization: 'Bearer ' + sbKey
    }
  })
    .then((r) => {
      lastSupabasePingOk = r.ok;
    })
    .catch(() => {
      lastSupabasePingOk = false;
    });
}

app.get('/health', (_req, res) => {
  pingSupabaseIfDue_();
  res.json({
    ok: true,
    service: 'yusung-erp-node',
    modules: ['auth', 'master-data', 'sales-orders', 'compound', 'cp', 'ip', 'tm', 'user-management'],
    supabaseKeepAlive: {
      lastPingAt: lastSupabasePingAt ? new Date(lastSupabasePingAt).toISOString() : null,
      lastOk: lastSupabasePingOk
    },
    timestamp: new Date().toISOString()
  });
});

const SPA_ROUTES = [
  '/',
  '/dashboard',
  '/login',
  '/master-data',
  '/user-management',
  '/sales-order',
  '/order-list',
  '/shipping-list',
  '/order-balance',
  '/order-report',
  '/shipping-report',
  '/compound',
  '/compound-order',
  '/compound-report',
  '/raw-material-order',
  '/cp-planning',
  '/cp-production',
  '/cp-outbound',
  '/cp-inventory',
  '/cp-info',
  '/cp-barcode',
  '/cp-report',
  '/production-planning',
  '/ip-production',
  '/production-info',
  '/barcode-production',
  '/tm-production',
  '/tm-report',
  '/packing-production',
  '/fg-outbound',
  '/fg-inventory-report',
  '/quality-defects',
  '/quality-scrap',
  '/quality-report'
];

app.get(SPA_ROUTES, async (req, res) => {
  if (req.query && req.query.action) {
    try {
      const result = await callGasRpc('handleApiRequestRaw', [req.query.action, req.query]);
      return res.json(result);
    } catch (err) {
      return res.status(500).json({ status: false, message: err.message });
    }
  }
  const html = renderHtmlView('dashboard');
  if (!html) return res.status(404).send('dashboard.html not found');
  res.type('html').send(html);
});

app.post('/', async (req, res) => {
  const action = (req.body && req.body.action) || (req.query && req.query.action);
  if (!action) return res.status(400).json({ status: false, message: 'Missing action' });
  try {
    const result = await callGasRpc('handleApiRequestRaw', [action, req.body || {}]);
    if (MAPPING_MUTATION_FNS.has(action) && result && result.status !== false) {
      broadcastMappingUpdated(action);
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ status: false, message: err.message });
  }
});

const mappingSseClients = new Set();
let mappingVersion = Date.now();
const MAPPING_MUTATION_FNS = new Set([
  'addMappingItem',
  'updateMappingItem',
  'deleteMappingItem',
  'syncMappingFromSheetToSupabaseApi'
]);

function broadcastMappingUpdated(reason) {
  mappingVersion = Date.now();
  const payload = `data: ${JSON.stringify({ type: 'mapping_updated', version: mappingVersion, reason: reason || 'update' })}\n\n`;
  mappingSseClients.forEach((clientRes) => {
    try {
      clientRes.write(payload);
    } catch (_) {
      mappingSseClients.delete(clientRes);
    }
  });
}

app.get('/api/events/mapping', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  mappingSseClients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'connected', version: mappingVersion })}\n\n`);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch (_) {
      clearInterval(heartbeat);
      mappingSseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    mappingSseClients.delete(res);
  });
});

app.post('/api/rpc/:fn', async (req, res) => {
  const fnName = String(req.params.fn || '').trim();
  const args = (req.body && Array.isArray(req.body.args)) ? req.body.args : [];
  try {
    const result = await callGasRpc(fnName, args);
    if (MAPPING_MUTATION_FNS.has(fnName) && result && result.status !== false) {
      broadcastMappingUpdated(fnName);
    }
    res.json({ result });
  } catch (err) {
    console.error('[RPC Error]', fnName, err.message);
    res.status(500).json({ __rpcError: true, message: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`YUSUNG ERP Node.js server listening on http://0.0.0.0:${PORT}`);
  // Pre-warm GAS RPC worker immediately on boot so the first user request is instant
  try {
    ensureRpcWorker();
  } catch (e) {
    console.error('[RPC Worker Pre-warm Error]', e.message);
  }
});
