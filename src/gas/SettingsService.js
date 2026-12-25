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
    defaultTagCount: 1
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
      if (res && res.status >= 200 && res.status < 300 && Array.isArray(res.json)) {
        res.json.forEach(function(row) {
          if (row && row.key && merged[row.key] && row.value && typeof row.value === 'object') {
            merged[row.key] = Object.assign({}, merged[row.key], row.value);
          }
        });
      } else {
        tableReady = false;
      }

      const lRes = supabaseFetch_("/rest/v1/languages?select=id&limit=1", { prefer: "count=exact" });
      if (lRes && lRes.headers) {
        const cr = lRes.headers["Content-Range"] || lRes.headers["content-range"] || "";
        const parts = String(cr).split("/");
        if (parts.length === 2 && !isNaN(Number(parts[1]))) {
          langCount = Number(parts[1]);
        }
      }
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
    if (!res || res.status < 200 || res.status >= 300) {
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
  const q = String(search || "").trim();

  try {
    const parts = [
      "select=id,key,vi,en,ko,zh",
      "order=key.asc",
      "limit=" + pageSize,
      "offset=" + offset
    ];
    if (q) {
      const enc = encodeURIComponent("%" + q + "%");
      parts.push("or=(key.ilike." + enc + ",vi.ilike." + enc + ",en.ilike." + enc + ",ko.ilike." + enc + ",zh.ilike." + enc + ")");
    }
    const res = supabaseFetch_("/rest/v1/languages?" + parts.join("&"), { prefer: "count=exact" });
    const rows = (res && Array.isArray(res.json)) ? res.json : [];
    let totalRows = rows.length;
    if (res && res.headers) {
      const cr = res.headers["Content-Range"] || res.headers["content-range"] || "";
      const p = String(cr).split("/");
      if (p.length === 2 && !isNaN(Number(p[1]))) totalRows = Number(p[1]);
    }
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
    const payload = [{
      key: key,
      vi: String(row.vi || ""),
      en: String(row.en || ""),
      ko: String(row.ko || ""),
      zh: String(row.zh || ""),
      updated_at: new Date().toISOString()
    }];
    const res = supabaseFetch_("/rest/v1/languages?on_conflict=key", {
      method: "POST",
      headers: { "Prefer": "resolution=merge-duplicates,return=representation" },
      payload: payload
    });
    if (!res || res.status < 200 || res.status >= 300) {
      return { status: false, message: "Failed to save translation key." };
    }
    return { status: true, message: "Translation saved." };
  } catch (e) {
    return { status: false, message: e.message };
  }
}
