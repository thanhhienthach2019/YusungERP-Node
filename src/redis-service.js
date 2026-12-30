const EventEmitter = require('events');
const Redis = require('ioredis');

const ERP_EVENT_CHANNEL = 'yusung:erp:events';

const memoryCache = new Map();
const localBus = new EventEmitter();
localBus.setMaxListeners(100);

let redisClient = null;
let redisSub = null;
let redisReady = false;

function initRedis() {
  const url = String(process.env.REDIS_URL || '').trim();
  if (!url) {
    console.log('[Redis] REDIS_URL not set -> using in-memory cache & local EventEmitter fallback.');
    return;
  }

  const commonOpts = {
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
    lazyConnect: false,
    retryStrategy(times) {
      return Math.min(times * 500, 10000);
    }
  };
  if (url.startsWith('rediss://')) {
    commonOpts.tls = { rejectUnauthorized: false };
  }

  try {
    redisClient = new Redis(url, commonOpts);
    redisClient.on('ready', () => {
      redisReady = true;
      console.log('[Redis] Connected & ready (Upstash/Redis).');
    });
    redisClient.on('error', (err) => {
      redisReady = false;
      console.warn('[Redis] Client error (falling back safely):', err.message);
    });
    redisClient.on('close', () => {
      redisReady = false;
    });

    redisSub = new Redis(url, commonOpts);
    redisSub.on('error', (err) => {
      console.warn('[Redis] Sub error:', err.message);
    });
    redisSub.subscribe(ERP_EVENT_CHANNEL, (err) => {
      if (err) console.warn('[Redis] Subscribe error:', err.message);
    });
    redisSub.on('message', (channel, msg) => {
      if (channel === ERP_EVENT_CHANNEL) {
        try {
          localBus.emit('erp_event', JSON.parse(msg));
        } catch (_) {}
      }
    });
  } catch (e) {
    console.warn('[Redis] Init failed, using in-memory fallback:', e.message);
    redisReady = false;
  }
}

initRedis();

function isRedisReady() {
  return Boolean(redisClient && redisReady);
}

async function cacheGet(key) {
  if (isRedisReady()) {
    try {
      const raw = await redisClient.get(key);
      if (raw) return JSON.parse(raw);
      return null;
    } catch (_) {}
  }
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (entry.exp && Date.now() > entry.exp) {
    memoryCache.delete(key);
    return null;
  }
  return entry.val;
}

async function cacheSet(key, value, ttlSeconds = 45) {
  memoryCache.set(key, { val: value, exp: Date.now() + ttlSeconds * 1000 });
  if (isRedisReady()) {
    try {
      await redisClient.set(key, JSON.stringify(value), 'EX', ttlSeconds);
    } catch (_) {}
  }
}

async function cacheDelPrefix(prefix) {
  for (const k of memoryCache.keys()) {
    if (k.startsWith(prefix)) memoryCache.delete(k);
  }
  if (isRedisReady()) {
    try {
      const keys = await redisClient.keys(prefix + '*');
      if (keys && keys.length > 0) {
        await redisClient.del(...keys);
      }
    } catch (_) {}
  }
}

async function publishErpEvent(payload) {
  const evt = Object.assign({ ts: Date.now() }, payload || {});
  if (isRedisReady()) {
    try {
      await redisClient.publish(ERP_EVENT_CHANNEL, JSON.stringify(evt));
      return;
    } catch (_) {}
  }
  localBus.emit('erp_event', evt);
}

function subscribeErpEvents(handler) {
  localBus.on('erp_event', handler);
  return () => localBus.off('erp_event', handler);
}

async function getRedisDiagnostics() {
  const url = String(process.env.REDIS_URL || '').trim();
  let safeHost = '';
  let tls = false;
  if (url) {
    tls = url.startsWith('rediss://');
    try {
      const parsed = new URL(url);
      safeHost = parsed.hostname + (parsed.port ? ':' + parsed.port : '');
    } catch (_) {
      safeHost = 'configured';
    }
  }

  let pingMs = null;
  let dbSize = null;
  let pingOk = false;
  const ready = isRedisReady();
  if (redisClient && ready) {
    const t0 = Date.now();
    try {
      const pong = await Promise.race([
        redisClient.ping(),
        new Promise((_, rej) => setTimeout(() => rej(new Error('Redis ping timeout')), 3000))
      ]);
      pingMs = Math.max(1, Date.now() - t0);
      pingOk = String(pong).toUpperCase() === 'PONG';
      try {
        dbSize = await Promise.race([
          redisClient.dbsize(),
          new Promise((_, rej) => setTimeout(() => rej(new Error('dbsize timeout')), 1500))
        ]);
      } catch (_) {}
    } catch (_) {
      pingMs = Math.max(1, Date.now() - t0);
      pingOk = false;
    }
  }

  return {
    configured: Boolean(url),
    connected: Boolean(ready && pingOk),
    ready: ready,
    mode: ready ? 'upstash-redis' : 'in-memory-fallback',
    clientStatus: redisClient ? redisClient.status : 'unconfigured',
    host: safeHost || 'localhost (memory)',
    tls: tls,
    pingMs: pingMs,
    dbSize: typeof dbSize === 'number' ? dbSize : memoryCache.size,
    memoryCacheKeys: memoryCache.size
  };
}

module.exports = {
  isRedisReady,
  cacheGet,
  cacheSet,
  cacheDelPrefix,
  publishErpEvent,
  subscribeErpEvents,
  getRedisDiagnostics
};
