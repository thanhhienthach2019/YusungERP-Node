/**
 * ============================================================
 * ERP SYSTEM SETTINGS SERVICE
 * Quản lý cấu hình hệ thống (erp_settings) & Từ điển đa ngôn ngữ (languages)
 * ============================================================
 */

const DEFAULT_ERP_SETTINGS_ = {
  company: {
    companyName: "YUSUNG ATECH VINA CO.,LTD",
    taxCode: "3702493376",
    address: "16B Vsip II-A, Road No. 26, Vietnam - Singapore Industrial Park II-A, Vinh Tan Ward, Ho Chi Minh City, Vietnam",
    phone: "0975 448 616",
    email: "it-hienthach@yusungms.com",
    preparedBy: "Prepared By",
    checkedBy: "Checked By",
    approvedBy: "Approved By"
  },
  kpi: {
    dueSoonDays: 3,
    scrapWarnPct: 2,
    scrapCritPct: 5,
    defaultDashPeriodMode: "current_plus_1"
  },
  production: {
    compoundLossRate: 15,
    defaultBarcodeFormat: "2D",
    defaultDivision: "IP Size",
    defaultTagCount: 1,
    defaultBatchType: "L/S"
  }
};

function getErpSettings(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Your session has expired. Please login again." };
  }

  const merged = {
    company: Object.assign({}, DEFAULT_ERP_SETTINGS_.company),
    kpi: Object.assign({}, DEFAULT_ERP_SETTINGS_.kpi),
    production: Object.assign({}, DEFAULT_ERP_SETTINGS_.production)
  };
  let tableReady = true;
  let langCount = 0;

  try {
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled() && typeof supabaseFetch_ === 'function') {
      const res = supabaseFetch_("/rest/v1/erp_settings?select=key,value,updated_by,updated_at");
      if (res && res.code >= 200 && res.code < 300 && Array.isArray(res.json)) {
        res.json.forEach(function(row) {
          if (row && row.key && merged[row.key] && row.value && typeof row.value === 'object') {
            merged[row.key] = Object.assign({}, merged[row.key], row.value);
          }
        });
      } else {
        tableReady = false;
      }

      try {
        const dicts = typeof getAllLanguageDictionaries === "function" ? getAllLanguageDictionaries() : null;
        if (dicts && dicts.en) {
          langCount = Object.keys(dicts.en).length;
        }
      } catch (e) {}
    }
  } catch (e) {
    tableReady = false;
  }

  return {
    status: true,
    data: {
      settings: merged,
      tableReady: tableReady,
      langCount: langCount,
      supabaseEnabled: typeof isSupabaseEnabled === 'function' ? isSupabaseEnabled() : false
    }
  };
}

function saveErpSettings(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Your session has expired. Please login again." };
  }

  payload = payload || {};
  const category = String(payload.key || payload.category || "").trim();
  const value = payload.value;
  if (!category || !value || typeof value !== 'object') {
    return { status: false, message: "Invalid settings payload." };
  }

  try {
    const actor = (session.user && (session.user.username || session.user.fullName)) || "admin";
    const row = [{
      key: category,
      category: category,
      value: value,
      updated_by: actor,
      updated_at: new Date().toISOString()
    }];
    const res = supabaseFetch_("/rest/v1/erp_settings?on_conflict=key", {
      method: "POST",
      headers: { "Prefer": "resolution=merge-duplicates,return=representation" },
      payload: row
    });
    if (!res || res.code < 200 || res.code >= 300) {
      return {
        status: false,
        message: "Table erp_settings not found or write failed. Please run database/settings_schema.sql in Supabase SQL Editor."
      };
    }
    return { status: true, message: "Settings saved successfully." };
  } catch (e) {
    return { status: false, message: e.message };
  }
}

function getSettingsI18nList(sessionToken, search, page, pageSize) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Your session has expired. Please login again." };
  }

  page = Math.max(1, Number(page || 1));
  pageSize = Math.min(100, Math.max(10, Number(pageSize || 25)));
  const offset = (page - 1) * pageSize;
  const q = String(search || "").trim().toLowerCase();

  try {
    const dicts = typeof getAllLanguageDictionaries === "function" ? getAllLanguageDictionaries() : { vi: {}, en: {}, ko: {}, zh: {} };
    const keySet = new Set();
    ["en", "vi", "ko", "zh"].forEach(function(lang) {
      if (dicts[lang]) Object.keys(dicts[lang]).forEach(function(k) { keySet.add(k); });
    });

    let allRows = Array.from(keySet).sort().map(function(k, idx) {
      return {
        id: idx + 1,
        key: k,
        vi: (dicts.vi && dicts.vi[k]) || "",
        en: (dicts.en && dicts.en[k]) || "",
        ko: (dicts.ko && dicts.ko[k]) || "",
        zh: (dicts.zh && dicts.zh[k]) || ""
      };
    });

    if (q) {
      allRows = allRows.filter(function(r) {
        return (r.key + " " + r.vi + " " + r.en + " " + r.ko + " " + r.zh).toLowerCase().indexOf(q) !== -1;
      });
    }

    const totalRows = allRows.length;
    const rows = allRows.slice(offset, offset + pageSize);
    return {
      status: true,
      data: {
        rows: rows,
        totalRows: totalRows,
        page: page,
        pageSize: pageSize,
        totalPages: Math.max(1, Math.ceil(totalRows / pageSize))
      }
    };
  } catch (e) {
    return { status: false, message: e.message };
  }
}

function saveSettingsI18nRow(sessionToken, row) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Your session has expired. Please login again." };
  }
  row = row || {};
  const key = String(row.key || "").trim();
  if (!key) return { status: false, message: "Key is required." };

  try {
    const fs = require("fs");
    const path = require("path");
    const jsonPath = path.join(__dirname, "..", "..", "public", "locales", "i18n.json");
    const dicts = fs.existsSync(jsonPath)
      ? JSON.parse(fs.readFileSync(jsonPath, "utf8"))
      : { vi: {}, ko: {}, zh: {}, en: {} };
    ["vi", "en", "ko", "zh"].forEach(function(lang) {
      if (!dicts[lang]) dicts[lang] = {};
      dicts[lang][key] = String(row[lang] || "");
    });
    fs.writeFileSync(jsonPath, JSON.stringify(dicts, null, 2), "utf8");
    global.__erpI18nJsonCache = dicts;
    return { status: true, message: "Translation saved to JSON." };
  } catch (e) {
    return { status: false, message: e.message };
  }
}
