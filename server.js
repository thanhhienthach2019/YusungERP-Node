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
const healthPingHistory = [];
const telemetryHistory = [];

function recordHealthPing_(req) {
  const ua = String((req && req.headers && req.headers['user-agent']) || '');
  const isUptimeRobot = /uptimerobot/i.test(ua);
  healthPingHistory.push({
    ts: new Date().toISOString(),
    source: isUptimeRobot ? 'UptimeRobot' : 'Probe'
  });
  if (healthPingHistory.length > 50) healthPingHistory.shift();
}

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

app.get('/health', (req, res) => {
  recordHealthPing_(req);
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
  '/raw-material',
  '/compound',
  '/compound-order',
  '/compound-report',
  '/supplier',
  '/material-price',
  '/raw-material-order',
  '/raw-material-order-report',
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

app.get('/api/system/health', async (req, res) => {
  const checkedAt = new Date().toISOString();

  // 1. Render Cloud Hosting / Node.js Runtime
  const tRender0 = Date.now();
  const mem = process.memoryUsage();
  const heapUsedMb = Math.round((mem.heapUsed / 1048576) * 10) / 10;
  const rssMb = Math.round((mem.rss / 1048576) * 10) / 10;
  const isRender = Boolean(process.env.RENDER || process.env.RENDER_SERVICE_ID || process.env.RENDER_EXTERNAL_URL);
  const renderInfo = {
    name: 'Render Cloud',
    connected: true,
    status: 'connected',
    latencyMs: Math.max(1, Date.now() - tRender0 + 1),
    serviceName: process.env.RENDER_SERVICE_NAME || 'yusung-erp-node',
    environment: isRender ? 'Render Cloud Web Service' : 'Node.js Server Runtime',
    nodeVersion: process.version,
    uptimeSeconds: Math.floor(process.uptime()),
    heapUsedMb: heapUsedMb,
    rssMb: rssMb,
    workerOnline: Boolean(rpcWorker),
    sseClients: erpSseClients.size + mappingSseClients.size,
    dashboardUrl: 'https://dashboard.render.com/'
  };

  // 2. Upstash Redis Pub/Sub & Cache (live PING + DBSIZE)
  let upstashInfo = {
    name: 'Upstash Redis',
    connected: false,
    status: 'fallback',
    latencyMs: null,
    host: 'unconfigured',
    tls: false,
    dbSize: 0,
    mode: 'in-memory-fallback',
    dashboardUrl: 'https://console.upstash.com/redis/063236a9-6c22-4354-9bac-a2c30ce2f58b/details?teamid=0'
  };
  try {
    const rd = await redisSvc.getRedisDiagnostics();
    upstashInfo = Object.assign(upstashInfo, {
      connected: rd.connected,
      status: rd.connected ? 'connected' : (rd.configured ? 'error' : 'fallback'),
      latencyMs: rd.pingMs,
      host: rd.host,
      tls: rd.tls,
      dbSize: rd.dbSize,
      memoryCacheKeys: rd.memoryCacheKeys,
      mode: rd.mode
    });
  } catch (e) {
    upstashInfo.error = e.message;
  }

  // 3. Supabase Cloud DB (live timed REST query)
  const sbUrl = String(process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const sbKey = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  let sbRef = '';
  try {
    if (sbUrl) sbRef = new URL(sbUrl).hostname.split('.')[0] || sbUrl;
  } catch (_) {}
  const supabaseInfo = {
    name: 'Supabase PostgreSQL',
    connected: false,
    status: sbUrl && sbKey ? 'checking' : 'unconfigured',
    latencyMs: null,
    projectRef: sbRef || 'whodhhsaojzfftzwdyrt',
    httpStatus: null,
    keepAliveLastAt: lastSupabasePingAt ? new Date(lastSupabasePingAt).toISOString() : null,
    keepAliveLastOk: lastSupabasePingOk,
    dashboardUrl: 'https://supabase.com/dashboard/project/whodhhsaojzfftzwdyrt'
  };
  if (sbUrl && sbKey) {
    const tSb0 = Date.now();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const sbRes = await fetch(sbUrl + '/rest/v1/erp_settings?select=key&limit=1', {
        method: 'GET',
        headers: { apikey: sbKey, Authorization: 'Bearer ' + sbKey },
        signal: ctrl.signal
      });
      clearTimeout(timer);
      supabaseInfo.latencyMs = Math.max(1, Date.now() - tSb0);
      supabaseInfo.httpStatus = sbRes.status;
      supabaseInfo.connected = sbRes.ok;
      supabaseInfo.status = sbRes.ok ? 'connected' : 'error';
      lastSupabasePingAt = Date.now();
      lastSupabasePingOk = sbRes.ok;
      supabaseInfo.keepAliveLastAt = new Date(lastSupabasePingAt).toISOString();
      supabaseInfo.keepAliveLastOk = sbRes.ok;
    } catch (e) {
      supabaseInfo.latencyMs = Math.max(1, Date.now() - tSb0);
      supabaseInfo.status = 'error';
      supabaseInfo.error = e.message;
    }
  }

  // 4. UptimeRobot Keep-Alive Monitor (/health endpoint + optional UptimeRobot API)
  const uptimeInfo = {
    name: 'UptimeRobot Monitor',
    connected: false,
    status: 'checking',
    latencyMs: null,
    endpointPath: '/health',
    apiMode: 'health-probe',
    uptimeRatio: null,
    pingCountRecorded: healthPingHistory.length,
    lastRobotPingAt: null,
    lastProbeAt: checkedAt,
    dashboardUrl: 'https://dashboard.uptimerobot.com/monitors'
  };
  for (let i = healthPingHistory.length - 1; i >= 0; i--) {
    if (healthPingHistory[i].source === 'UptimeRobot') {
      uptimeInfo.lastRobotPingAt = healthPingHistory[i].ts;
      break;
    }
  }

  const uptimeApiKey = String(process.env.UPTIMEROBOT_API_KEY || '').trim();
  if (uptimeApiKey) {
    const tUr0 = Date.now();
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      const urRes = await fetch('https://api.uptimerobot.com/v2/getMonitors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: 'api_key=' + encodeURIComponent(uptimeApiKey) + '&format=json&all_time_uptime_ratio=1&response_times=1&response_times_limit=1',
        signal: ctrl.signal
      });
      clearTimeout(timer);
      const urJson = await urRes.json();
      uptimeInfo.latencyMs = Math.max(1, Date.now() - tUr0);
      if (urJson && urJson.stat === 'ok' && Array.isArray(urJson.monitors) && urJson.monitors.length > 0) {
        const mon = urJson.monitors[0];
        uptimeInfo.apiMode = 'uptimerobot-api';
        uptimeInfo.connected = Number(mon.status) === 2;
        uptimeInfo.status = Number(mon.status) === 2 ? 'connected' : 'warn';
        uptimeInfo.uptimeRatio = mon.all_time_uptime_ratio ? Number(mon.all_time_uptime_ratio) : null;
        uptimeInfo.monitorName = mon.friendly_name || '';
        if (mon.average_response_time) uptimeInfo.latencyMs = Math.round(Number(mon.average_response_time));
      }
    } catch (e) {
      uptimeInfo.error = e.message;
    }
  }

  if (uptimeInfo.apiMode !== 'uptimerobot-api') {
    // Live self-probe of local /health endpoint
    const tHp0 = Date.now();
    try {
      const hpRes = await fetch(`http://127.0.0.1:${PORT}/health`, {
        headers: { 'User-Agent': 'YusungERP-SystemHealthCheck/1.0' }
      });
      uptimeInfo.latencyMs = Math.max(1, Date.now() - tHp0);
      uptimeInfo.connected = hpRes.ok;
      uptimeInfo.status = hpRes.ok ? 'connected' : 'error';
      uptimeInfo.httpStatus = hpRes.status;
    } catch (e) {
      uptimeInfo.latencyMs = Math.max(1, Date.now() - tHp0);
      uptimeInfo.status = 'error';
      uptimeInfo.error = e.message;
    }
  }

  // Count i18n dictionary keys from public/locales/i18n.json
  let i18nKeyCount = 0;
  try {
    const i18nPath = path.join(__dirname, 'public', 'locales', 'i18n.json');
    if (fs.existsSync(i18nPath)) {
      const dict = JSON.parse(fs.readFileSync(i18nPath, 'utf8'));
      if (dict && dict.en) i18nKeyCount = Object.keys(dict.en).length;
    }
  } catch (_) {}

  // Append telemetry sample (keep last 12)
  const dNow = new Date();
  const timeLabel = String(dNow.getHours()).padStart(2, '0') + ':' + String(dNow.getMinutes()).padStart(2, '0') + ':' + String(dNow.getSeconds()).padStart(2, '0');
  telemetryHistory.push({
    ts: checkedAt,
    label: timeLabel,
    renderMs: renderInfo.latencyMs || 1,
    uptimeMs: uptimeInfo.latencyMs || 0,
    redisMs: upstashInfo.latencyMs || 0,
    supabaseMs: supabaseInfo.latencyMs || 0
  });
  if (telemetryHistory.length > 12) telemetryHistory.shift();

  res.json({
    status: true,
    checkedAt: checkedAt,
    i18nKeyCount: i18nKeyCount,
    services: {
      uptimerobot: uptimeInfo,
      render: renderInfo,
      upstash: upstashInfo,
      supabase: supabaseInfo
    },
    telemetryHistory: telemetryHistory
  });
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

// Fast in-memory HTML module cache served directly from Express event loop (never blocked by rpcWorker)
const ALLOWED_HTML_MODULES = new Set([
  'orderlist', 'shippinglist', 'orderbalance', 'salesorderreport', 'shippingreport',
  'ipproduction', 'productionplanning', 'productioninfo', 'barcodeproduction',
  'rawmaterial', 'compound', 'compoundorder', 'compoundreport', 'supplier', 'materialprice', 'rawmaterialorder', 'rawmaterialorderreport',
  'cpplanning', 'cpproduction', 'cpoutbound', 'cpinventory', 'cpinfo', 'cpbarcode', 'cpreport',
  'tmproduction', 'tmreport',
  'packingproduction', 'fgoutbound', 'fginventoryreport',
  'qualitydefects', 'qualityscrap', 'qualityreport',
  'mappingsettings', 'usermanagement', 'settings'
]);
const _moduleHtmlCache = new Map();

function serveModuleHtmlFast(moduleName) {
  const m = String(moduleName || '').toLowerCase().trim();
  if (!ALLOWED_HTML_MODULES.has(m)) {
    return { status: false, message: 'Phân hệ không hợp lệ: ' + moduleName };
  }
  if (_moduleHtmlCache.has(m)) {
    return { status: true, moduleName: m, html: _moduleHtmlCache.get(m) };
  }
  const filePath = path.join(VIEWS_DIR, m + '.html');
  if (!fs.existsSync(filePath)) {
    return { status: false, moduleName: m, message: 'File not found: ' + m + '.html' };
  }
  const content = fs.readFileSync(filePath, 'utf8');
  _moduleHtmlCache.set(m, content);
  return { status: true, moduleName: m, html: content };
}

app.post('/api/rpc/:fn', async (req, res) => {
  const fnName = String(req.params.fn || '').trim();
  const args = (req.body && Array.isArray(req.body.args)) ? req.body.args : [];
  try {
    // 0. Bypass single-threaded rpcWorker completely for static module HTML loads (instant menu switching)
    if (fnName === 'getModuleHtml') {
      return res.json({ result: serveModuleHtmlFast(args[0]) });
    }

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
