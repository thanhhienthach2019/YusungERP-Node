require('dotenv').config();
const express = require('express');
const compression = require('compression');
const fs = require('fs');
const path = require('path');
const { Worker } = require('worker_threads');
const redisSvc = require('./src/redis-service');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const VIEWS_DIR = path.join(__dirname, 'views');

app.use(compression({
  filter: (req, res) => {
    if (req.path && req.path.startsWith('/api/events/')) return false;
    if (req.headers.accept && req.headers.accept.indexOf('text/event-stream') !== -1) return false;
    return compression.filter(req, res);
  }
}));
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

  // Compute build version automatically (git commit count -> package.json version)
  let ERP_BUILD_VERSION = 'v1.0.187 Enterprise';
  try {
    const pkg = require('./package.json');
    if (pkg && pkg.version) ERP_BUILD_VERSION = `v${pkg.version} Enterprise`;
  } catch (_) {}
  try {
    const { execSync } = require('child_process');
    const cnt = execSync('git rev-list --count HEAD', { cwd: __dirname, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    if (/^\d+$/.test(cnt)) ERP_BUILD_VERSION = `v1.0.${cnt} Enterprise`;
  } catch (_) {}

  // Inject google.script.run shim & build version right after <head>
  const headScript = `<script>window.ERP_APP_VERSION=${JSON.stringify(ERP_BUILD_VERSION)};</script>\n  <script src="/js/gas-shim.js"></script>`;
  if (html.includes('<head>')) {
    html = html.replace('<head>', '<head>\n  ' + headScript);
  } else {
    html = headScript + '\n' + html;
  }
  html = html.replace(/v1\.0\.0 Enterprise/g, ERP_BUILD_VERSION);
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
  '/settings',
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
      if (typeof clientRes.flush === 'function') clientRes.flush();
    } catch (_) {
      mappingSseClients.delete(clientRes);
    }
  });
}

app.get('/api/events/mapping', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Content-Encoding', 'none');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  mappingSseClients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'connected', version: mappingVersion })}\n\n`);
  if (typeof res.flush === 'function') res.flush();

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
      if (typeof res.flush === 'function') res.flush();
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

app.get('/api/redis/health', async (_req, res) => {
  try {
    const ready = redisSvc.isRedisReady();
    if (ready) {
      await redisSvc.cacheSet('erp:health:ping', { ok: true, ts: Date.now() }, 30);
    }
    res.json({ status: true, redisReady: ready, mode: ready ? 'redis' : 'in-memory-fallback' });
  } catch (e) {
    res.json({ status: false, redisReady: false, message: e.message });
  }
});

app.post('/api/redis/clear-cache', async (_req, res) => {
  try {
    await redisSvc.cacheDelPrefix('erp:dash:');
    await redisSvc.publishErpEvent({ type: 'erp:data_updated', fn: 'clearErpRedisCache' });
    res.json({ status: true, redisReady: redisSvc.isRedisReady(), ts: Date.now() });
  } catch (e) {
    res.status(500).json({ status: false, message: e.message });
  }
});

const erpSseClients = new Set();
redisSvc.subscribeErpEvents((evt) => {
  const payload = `data: ${JSON.stringify(evt)}\n\n`;
  erpSseClients.forEach((clientRes) => {
    try {
      clientRes.write(payload);
      if (typeof clientRes.flush === 'function') clientRes.flush();
    } catch (_) {
      erpSseClients.delete(clientRes);
    }
  });
});

app.get('/api/events/erp', (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Content-Encoding', 'none');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  erpSseClients.add(res);
  res.write(`data: ${JSON.stringify({ type: 'connected', redisReady: redisSvc.isRedisReady(), ts: Date.now() })}\n\n`);
  if (typeof res.flush === 'function') res.flush();

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
      if (typeof res.flush === 'function') res.flush();
    } catch (_) {
      clearInterval(heartbeat);
      erpSseClients.delete(res);
    }
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    erpSseClients.delete(res);
  });
});

const ERP_MUTATION_REGEX = /^(save|delete|add|update|adjust|seed|sync|create|remove)/i;
const ERP_NON_DASHBOARD_FNS = new Set(['saveUserLanguage', 'updateUserLanguage', 'createUserSession', 'updateSession']);

app.post('/api/rpc/:fn', async (req, res) => {
  const fnName = String(req.params.fn || '').trim();
  const args = (req.body && Array.isArray(req.body.args)) ? req.body.args : [];
  try {
    // 1. Redis Cache Read for Executive Dashboard
    if (fnName === 'getExecutiveErpDashboardData') {
      const f = (args[1] && typeof args[1] === 'object') ? args[1] : {};
      const cacheKey = `erp:dash:${f.orderMonthFrom || 'cur'}:${f.orderMonthTo || 'cur'}`;
      const cached = await redisSvc.cacheGet(cacheKey);
      if (cached) {
        return res.json({ result: cached, cached: true });
      }
      const result = await callGasRpc(fnName, args);
      if (result && result.status === true) {
        await redisSvc.cacheSet(cacheKey, result, 45);
      }
      return res.json({ result });
    }

    const result = await callGasRpc(fnName, args);
    if (MAPPING_MUTATION_FNS.has(fnName) && result && result.status !== false) {
      broadcastMappingUpdated(fnName);
    }
    // 2. Invalidate Dashboard cache & broadcast realtime event via Redis Pub/Sub on mutations
    if (ERP_MUTATION_REGEX.test(fnName) && !ERP_NON_DASHBOARD_FNS.has(fnName) && result && result.status !== false) {
      await redisSvc.cacheDelPrefix('erp:dash:');
      await redisSvc.publishErpEvent({ type: 'erp:data_updated', fn: fnName });
      console.log('[Realtime SSE] Published erp:data_updated:', fnName, 'clients:', erpSseClients.size);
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
