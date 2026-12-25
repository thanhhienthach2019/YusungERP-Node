const fs = require('fs');
const path = require('path');
const vm = require('vm');
const crypto = require('crypto');
const { Worker, MessageChannel, receiveMessageOnPort } = require('worker_threads');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PROPS_FILE = path.join(DATA_DIR, 'properties.json');
const VIEWS_DIR = path.join(ROOT_DIR, 'views');
const GAS_DIR = path.join(__dirname, 'gas');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const httpWorker = new Worker(path.join(__dirname, 'gas-http-worker.js'));

function syncFetchBatch(requests) {
  const sab = new SharedArrayBuffer(4);
  const signal = new Int32Array(sab);
  const { port1, port2 } = new MessageChannel();

  httpWorker.postMessage({ sab, port: port2, requests }, [port2]);
  Atomics.wait(signal, 0, 0);

  const msg = receiveMessageOnPort(port1);
  port1.close();
  if (!msg || !msg.message) {
    throw new Error('HTTP worker failed to return response');
  }
  if (!msg.message.ok) {
    throw new Error(msg.message.error || 'HTTP request failed');
  }
  return msg.message.results;
}

function wrapHttpResponse(raw) {
  return {
    getResponseCode: () => raw.code,
    getContentText: () => raw.text,
    getHeaders: () => raw.headers,
    getAllHeaders: () => raw.headers
  };
}

function readPropsMap() {
  try {
    if (fs.existsSync(PROPS_FILE)) {
      return JSON.parse(fs.readFileSync(PROPS_FILE, 'utf8')) || {};
    }
  } catch (_e) {}
  return {};
}

function writePropsMap(obj) {
  try {
    fs.writeFileSync(PROPS_FILE, JSON.stringify(obj, null, 2), 'utf8');
  } catch (e) {
    console.error('Failed to persist properties:', e.message);
  }
}

const memoryCache = new Map();

function createGasContext() {
  const ctx = {
    console,
    process,
    Buffer,
    setTimeout,
    clearTimeout,
    URL,
    URLSearchParams,
    Logger: {
      log: function (...args) {
        console.log('[GAS]', ...args);
      }
    },
    Session: {
      getScriptTimeZone: function () {
        return process.env.TZ || 'Asia/Ho_Chi_Minh';
      },
      getActiveUser: function () {
        return { getEmail: () => '' };
      }
    },
    UrlFetchApp: {
      fetch: function (url, options) {
        const res = syncFetchBatch([{ url, options: options || {} }]);
        return wrapHttpResponse(res[0]);
      },
      fetchAll: function (requests) {
        const normalized = (requests || []).map((r) => {
          if (typeof r === 'string') return { url: r, options: {} };
          return { url: r.url, options: r };
        });
        const res = syncFetchBatch(normalized);
        return res.map(wrapHttpResponse);
      }
    },
    PropertiesService: {
      getScriptProperties: function () {
        return {
          getProperty: function (k) {
            const map = readPropsMap();
            return Object.prototype.hasOwnProperty.call(map, k) ? map[k] : null;
          },
          setProperty: function (k, v) {
            const map = readPropsMap();
            map[k] = String(v);
            writePropsMap(map);
          },
          deleteProperty: function (k) {
            const map = readPropsMap();
            delete map[k];
            writePropsMap(map);
          },
          getProperties: function () {
            return readPropsMap();
          }
        };
      }
    },
    CacheService: {
      getScriptCache: function () {
        return {
          get: function (k) {
            const entry = memoryCache.get(k);
            if (!entry) return null;
            if (entry.exp && Date.now() > entry.exp) {
              memoryCache.delete(k);
              return null;
            }
            return entry.val;
          },
          put: function (k, v, ttlSec) {
            const exp = ttlSec ? Date.now() + Number(ttlSec) * 1000 : 0;
            memoryCache.set(k, { val: String(v), exp });
          },
          remove: function (k) {
            memoryCache.delete(k);
          }
        };
      }
    },
    LockService: {
      getScriptLock: function () {
        return {
          waitLock: function () { return true; },
          tryLock: function () { return true; },
          releaseLock: function () {}
        };
      }
    },
    Utilities: {
      Charset: { UTF_8: 'utf8' },
      DigestAlgorithm: {
        SHA_256: 'sha256',
        SHA_512: 'sha512',
        SHA_1: 'sha1',
        MD5: 'md5'
      },
      getUuid: function () {
        return crypto.randomUUID();
      },
      computeDigest: function (algo, input) {
        const nodeAlgo = String(algo || 'sha256').toLowerCase().replace('_', '');
        const buf = crypto.createHash(nodeAlgo).update(String(input), 'utf8').digest();
        return Array.from(buf, (b) => (b > 127 ? b - 256 : b));
      },
      base64Encode: function (input) {
        return Buffer.from(String(input), 'utf8').toString('base64');
      },
      base64Decode: function (input) {
        return Array.from(Buffer.from(String(input), 'base64'));
      },
      formatDate: function (date, tz, fmt) {
        const d = date instanceof Date ? date : new Date(date);
        if (isNaN(d.getTime())) return '';
        let safeTz = String(tz || 'Asia/Ho_Chi_Minh').trim();
        const gmtMatch = safeTz.match(/^(?:GMT|UTC)\s*([+-])\s*(\d{1,2})(?::?00)?$/i);
        if (gmtMatch) {
          const sign = gmtMatch[1] === '+' ? '-' : '+';
          const hrs = parseInt(gmtMatch[2], 10);
          safeTz = hrs === 0 ? 'UTC' : ('Etc/GMT' + sign + hrs);
        }
        let parts;
        try {
          parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: safeTz,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
          }).formatToParts(d);
        } catch (_e) {
          parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
          }).formatToParts(d);
        }
        const map = {};
        parts.forEach((p) => { map[p.type] = p.value; });
        return String(fmt || 'yyyy-MM-dd')
          .replace(/yyyy/g, map.year)
          .replace(/yy/g, String(map.year || '').slice(-2))
          .replace(/MM/g, map.month)
          .replace(/dd/g, map.day)
          .replace(/HH/g, map.hour === '24' ? '00' : map.hour)
          .replace(/mm/g, map.minute)
          .replace(/ss/g, map.second);
      }
    },
    HtmlService: {
      XFrameOptionsMode: { ALLOWALL: 'ALLOWALL' },
      createHtmlOutputFromFile: function (name) {
        const filePath = path.join(VIEWS_DIR, String(name).trim() + '.html');
        const html = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
        return {
          getContent: () => html
        };
      }
    },
    ContentService: {
      MimeType: { JSON: 'application/json', TEXT: 'text/plain' },
      createTextOutput: function (text) {
        return {
          getContent: () => text,
          setMimeType: function () { return this; }
        };
      }
    },
    SpreadsheetApp: {
      openById: function () {
        throw new Error('Google Sheets fallback is disabled in Node.js mode (Supabase-only).');
      }
    },
    getLocalImageBase64_: function (relPath) {
      try {
        const clean = String(relPath || '').replace(/^[/\\]+/, '');
        const target = path.resolve(ROOT_DIR, clean);
        if (!target.startsWith(ROOT_DIR)) return '';
        if (fs.existsSync(target)) {
          return fs.readFileSync(target).toString('base64');
        }
      } catch (_e) {}
      return '';
    }
  };

  vm.createContext(ctx);

  const loadOrder = [
    'Utils.js',
    'Database.js',
    'SupabaseService.js',
    'Session.js',
    'LanguageService.js',
    'UserManagementService.js',
    'Auth.js',
    'MappingService.js',
    'OrderList.js',
    'ShippingList.js',
    'OrderReport.js',
    'CompoundLogo.js',
    'CompoundService.js',
    'CpInventoryService.js',
    'CpProductionService.js',
    'IpProduction.js',
    'TmProductionService.js',
    'PackingWarehouseService.js',
    'QualityService.js',
    'SettingsService.js',
    'Dashboard.js',
    'Code.js'
  ];

  loadOrder.forEach((file) => {
    const fullPath = path.join(GAS_DIR, file);
    if (fs.existsSync(fullPath)) {
      const code = fs.readFileSync(fullPath, 'utf8');
      vm.runInContext(code, ctx, { filename: file });
    }
  });

  // Override Supabase config from environment variables if provided
  if (ctx.SUPABASE_CONFIG) {
    if (process.env.SUPABASE_URL) ctx.SUPABASE_CONFIG.URL = process.env.SUPABASE_URL;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) ctx.SUPABASE_CONFIG.API_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (process.env.SUPABASE_ENABLED !== undefined) {
      ctx.SUPABASE_CONFIG.ENABLED = process.env.SUPABASE_ENABLED !== 'false';
    }
  }

  return ctx;
}

const gasContext = createGasContext();

function invokeGasFunction(fnName, args) {
  const fn = gasContext[fnName];
  if (typeof fn !== 'function') {
    throw new Error('Function not found: ' + fnName);
  }
  return fn.apply(gasContext, Array.isArray(args) ? args : []);
}

module.exports = { invokeGasFunction };
