/**
 * ============================================================
 * SUPABASE SERVICE FOR ERP SYSTEM
 * 
 * Project: whodhhsaojzfftzwdyrt
 * Database: PostgreSQL / PostgREST REST API
 * Module: ORDER_LIST Migration & Integration
 * ============================================================
 */

const SUPABASE_CONFIG = {
  // URL dự án Supabase của bạn
  URL: "https://whodhhsaojzfftzwdyrt.supabase.co",

  // API Key: Lấy từ Project Settings -> API (anon public key hoặc service_role key)
  // Dán API Key vào đây để kích hoạt kết nối
  API_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Indob2RoaHNhb2p6ZmZ0endkeXJ0Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTM1NzEwNDQsImV4cCI6MjEwOTE0NzA0NH0.hjOq4Y8tZH7PGdZ4ST0vxwQlZkXaKklMCqPibRggo5E",

  // Bật/tắt sử dụng Supabase (Đã xác thực quyền UrlFetchApp thành công)
  ENABLED: true
};

/**
 * Kiểm tra xem Supabase đã sẵn sàng kích hoạt chưa
 */
function isSupabaseEnabled() {
  return Boolean(
    SUPABASE_CONFIG.ENABLED &&
    SUPABASE_CONFIG.API_KEY &&
    SUPABASE_CONFIG.API_KEY.length > 20 &&
    SUPABASE_CONFIG.API_KEY !== "YOUR_SUPABASE_API_KEY"
  );
}

/**
 * 53 Headers chuẩn của bảng ORDER_LIST đồng bộ giữa UI và Supabase
 */
const SUPABASE_ORDER_HEADERS = [
  'NO.',
  'PLANNING CODE',
  'ORDER TYPE',
  'DIVISION',
  'STAGE',
  'CUSTOMER PO NUMBER',
  'CUSTOMER NAME',
  'MODEL CODE',
  'PANTONE CODE',
  'SEPARATOR',
  'ETD (1)',
  'ETD (2)',
  'ETD (3)',
  'FIXED ETD',
  'PERIOD',
  'SEQ',
  'PAYMENT CODE',
  'ARTICLE',
  'ORDER DATE',
  'DIVIDE',
  'SEASON',
  'REMARK',
  'TOTAL',
  '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5',
  '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10',
  '10.5', '11', '11.5', '12', '12.5', '13', '13.5', '14', '14.5', '15',
  'STAGE_PRO'
];

/**
 * 29 Kích thước chuẩn tương ứng với tên cột PostgreSQL
 */
const SUPABASE_SIZE_COLS = [
  { size: '1', col: 'size_1' },
  { size: '1.5', col: 'size_1_5' },
  { size: '2', col: 'size_2' },
  { size: '2.5', col: 'size_2_5' },
  { size: '3', col: 'size_3' },
  { size: '3.5', col: 'size_3_5' },
  { size: '4', col: 'size_4' },
  { size: '4.5', col: 'size_4_5' },
  { size: '5', col: 'size_5' },
  { size: '5.5', col: 'size_5_5' },
  { size: '6', col: 'size_6' },
  { size: '6.5', col: 'size_6_5' },
  { size: '7', col: 'size_7' },
  { size: '7.5', col: 'size_7_5' },
  { size: '8', col: 'size_8' },
  { size: '8.5', col: 'size_8_5' },
  { size: '9', col: 'size_9' },
  { size: '9.5', col: 'size_9_5' },
  { size: '10', col: 'size_10' },
  { size: '10.5', col: 'size_10_5' },
  { size: '11', col: 'size_11' },
  { size: '11.5', col: 'size_11_5' },
  { size: '12', col: 'size_12' },
  { size: '12.5', col: 'size_12_5' },
  { size: '13', col: 'size_13' },
  { size: '13.5', col: 'size_13_5' },
  { size: '14', col: 'size_14' },
  { size: '14.5', col: 'size_14_5' },
  { size: '15', col: 'size_15' }
];

/**
 * Gọi REST API tới Supabase PostgREST
 */
function supabaseFetch_(path, options) {
  options = options || {};
  const url = SUPABASE_CONFIG.URL + path;
  const headers = {
    "apikey": SUPABASE_CONFIG.API_KEY,
    "Authorization": "Bearer " + SUPABASE_CONFIG.API_KEY,
    "Content-Type": "application/json"
  };

  if (options.prefer) {
    headers["Prefer"] = options.prefer;
  }
  if (options.headers) {
    Object.assign(headers, options.headers);
  }

  const fetchOptions = {
    method: options.method || "get",
    headers: headers,
    muteHttpExceptions: true
  };

  if (options.payload) {
    fetchOptions.payload = typeof options.payload === 'string' ? options.payload : JSON.stringify(options.payload);
  }

  const response = UrlFetchApp.fetch(url, fetchOptions);
  const code = response.getResponseCode();
  const text = response.getContentText();

  if (code < 200 || code >= 300) {
    Logger.log("Supabase error (" + code + "): " + text);
    throw new Error("Supabase API error (" + code + "): " + text);
  }

  return {
    code: code,
    headers: response.getHeaders(),
    text: text,
    json: (text && text.length > 0) ? JSON.parse(text) : null
  };
}

/**
 * Helper gọi nhanh API Supabase, tự động parse JSON kết quả
 */
function callSupabase_(path, method, payload, options) {
  options = options || {};
  var opt = {
    method: method || 'get',
    payload: payload,
    prefer: options.prefer,
    headers: options.headers
  };
  var res = supabaseFetch_(path, opt);
  return res ? res.json : null;
}

/**
 * Lấy toàn bộ bản ghi từ 1 bảng Supabase với phân trang tự động nếu > 5000 dòng
 */
function fetchAllSupabaseRows_(tableName, selectQuery, orderQuery, extraFilter) {
  var sel = selectQuery || '*';
  var ord = orderQuery ? ('&order=' + orderQuery) : '&order=id.asc';
  var filter = extraFilter ? ('&' + extraFilter.replace(/^[?&]/, '')) : '';
  var base = tableName;
  var tableExtra = '';
  if (base.indexOf('?') !== -1) {
    var parts = base.split('?');
    base = parts[0];
    tableExtra = '&' + parts[1];
  }
  var allRows = [];
  var limit = 1000;
  var offset = 0;
  while (true) {
    var path = '/rest/v1/' + base + '?select=' + sel + ord + tableExtra + filter + '&limit=' + limit + '&offset=' + offset;
    var res = supabaseFetch_(path);
    var list = (res && res.json && Array.isArray(res.json)) ? res.json : [];
    if (!list.length) break;
    allRows = allRows.concat(list);
    if (list.length < limit) break;
    offset += limit;
  }
  return allRows;
}

/**
 * Chuyển 1 bản ghi Supabase thành mảng 51 phần tử tương thích UI OrderList (bao gồm STAGE_PRO)
 */
function supabaseRecordToOrderRow_(record) {
  const row = new Array(53).fill('');
  row[0] = record.no !== undefined && record.no !== null ? record.no : (record.id || '');
  row[1] = record.planning_code || '';
  row[2] = record.order_type || '';
  row[3] = record.division || '';
  row[4] = record.stage || '';
  row[5] = record.customer_po || '';
  row[6] = record.customer_name || '';
  row[7] = record.model_code || '';
  row[8] = record.pantone_code || '';
  row[9] = record.separator || '';
  row[10] = record.etd_1 || '';
  row[11] = record.etd_2 || '';
  row[12] = record.etd_3 || '';
  row[13] = record.fixed_etd || '';
  row[14] = record.period || '';
  row[15] = record.seq || '';
  row[16] = record.payment_code || '';
  row[17] = record.article || '';
  row[18] = record.order_date || '';
  row[19] = record.divide || '';
  row[20] = record.season || '';
  row[21] = record.remark || '';
  row[22] = (record.total !== undefined && record.total !== null && record.total !== 0) ? record.total : '-';

  SUPABASE_SIZE_COLS.forEach(function(item, idx) {
    const val = record[item.col];
    row[23 + idx] = (val !== undefined && val !== null && val !== 0 && val !== '') ? val : '-';
  });

  row[52] = record.stage_pro || '';

  return row;
}

/**
 * Chuyển 1 dòng values từ UI/Google Sheets thành đối tượng Supabase Record
 */
function orderRowToSupabaseRecord_(headers, row, existingId) {
  const getVal = function(name) {
    const idx = headers.findIndex(h => String(h || '').trim().toUpperCase() === name.toUpperCase());
    if (idx < 0) return '';
    const v = row[idx];
    return v !== undefined && v !== null ? String(v).trim() : '';
  };

  const getNumVal = function(name) {
    const s = getVal(name).replace(/,/g, '');
    if (!s || s === '-' || s === '0') return 0;
    const n = Number(s);
    return isNaN(n) ? 0 : n;
  };

  const record = {
    planning_code: getVal('PLANNING CODE'),
    order_type: getVal('ORDER TYPE'),
    division: getVal('DIVISION'),
    stage: getVal('STAGE'),
    customer_po: getVal('CUSTOMER PO NUMBER') || getVal('CUSTOMER PO') || getVal('PO NUMBER'),
    customer_name: getVal('CUSTOMER NAME'),
    model_code: getVal('MODEL CODE'),
    pantone_code: getVal('PANTONE CODE'),
    separator: getVal('SEPARATOR'),
    etd_1: getVal('ETD (1)') || getVal('ETD(1)'),
    etd_2: getVal('ETD (2)') || getVal('ETD(2)'),
    etd_3: getVal('ETD (3)') || getVal('ETD(3)'),
    fixed_etd: getVal('FIXED ETD'),
    period: getVal('PERIOD'),
    seq: getVal('SEQ'),
    payment_code: getVal('PAYMENT CODE'),
    article: getVal('ARTICLE'),
    order_date: getVal('ORDER DATE'),
    divide: getVal('DIVIDE'),
    season: getVal('SEASON'),
    remark: getVal('REMARK'),
    total: getNumVal('TOTAL')
  };

  const stgPro = getVal('STAGE_PRO') || getVal('STAGE PRO') || getVal('STAGEPRO');
  if (stgPro !== '') {
    record.stage_pro = stgPro;
  }

  const noVal = getNumVal('NO.') || getNumVal('NO');
  if (noVal > 0) record.no = noVal;
  if (existingId) record.id = existingId;

  SUPABASE_SIZE_COLS.forEach(function(item) {
    record[item.col] = getNumVal(item.size);
  });

  return record;
}

/**
 * ============================================================
 * GET ORDER LIST DATA TỪ SUPABASE
 * ============================================================
 */
function toSupabaseDateNumber_(val) {
  if (!val) return null;
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    return val.getFullYear() * 10000 + (val.getMonth() + 1) * 100 + val.getDate();
  }
  const s = String(val).trim();
  if (!s) return null;
  let match = s.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (match) {
    return Number(match[1]) * 10000 + Number(match[2]) * 100 + Number(match[3]);
  }
  match = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})/);
  if (match) {
    let d = Number(match[1]);
    let m = Number(match[2]);
    const y = Number(match[3]);
    if (m > 12 && d <= 12) {
      const tmp = d;
      d = m;
      m = tmp;
    }
    return y * 10000 + m * 100 + d;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return parsed.getFullYear() * 10000 + (parsed.getMonth() + 1) * 100 + parsed.getDate();
  }
  return null;
}

function getSupabaseOrderListData(sessionToken, page, pageSize, search, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  page = Number(page || 1);
  pageSize = Number(pageSize || 40);
  page = Math.max(1, Math.floor(page));
  pageSize = Math.min(200, Math.max(10, Math.floor(pageSize)));
  search = String(search || "").trim();
  filters = filters || {};

  try {
    const queryParts = [];
    queryParts.push("select=*");
    queryParts.push("order=no.asc,id.asc");

    // Phân trang
    const offset = (page - 1) * pageSize;
    queryParts.push("limit=" + pageSize);
    queryParts.push("offset=" + offset);

    // Filters (không phụ thuộc format ngày)
    const filterParts = [];
    if (filters.orderType) {
      filterParts.push("order_type=eq." + encodeURIComponent(filters.orderType.trim()));
    }
    if (filters.customerName) {
      filterParts.push("customer_name=ilike." + encodeURIComponent(filters.customerName.trim()));
    }
    if (filters.modelCode) {
      filterParts.push("model_code=ilike." + encodeURIComponent(filters.modelCode.trim()));
    }
    if (filters.pantoneCode) {
      filterParts.push("pantone_code=ilike." + encodeURIComponent(filters.pantoneCode.trim()));
    }
    if (filters.separator) {
      filterParts.push("separator=ilike." + encodeURIComponent(filters.separator.trim()));
    }
    if (filters.period) {
      filterParts.push("period=ilike." + encodeURIComponent("%" + filters.period.trim() + "%"));
    }

    // Search full-text across multiple columns
    if (search) {
      const s = encodeURIComponent("%" + search + "%");
      filterParts.push("or=(customer_name.ilike." + s + ",model_code.ilike." + s + ",customer_po.ilike." + s + ",planning_code.ilike." + s + ",pantone_code.ilike." + s + ")");
    }

    const fixedETDFromNum = toSupabaseDateNumber_(filters.fixedETDFrom);
    const fixedETDToNum = toSupabaseDateNumber_(filters.fixedETDTo);
    const orderDateFromNum = toSupabaseDateNumber_(filters.orderDateFrom);
    const orderDateToNum = toSupabaseDateNumber_(filters.orderDateTo);
    const hasDateFilter = Boolean(fixedETDFromNum || fixedETDToNum || orderDateFromNum || orderDateToNum);

    let records = [];
    let totalRows = 0;

    if (hasDateFilter) {
      const allMatched = fetchAllSupabaseRows_("order_list", "*", "no.asc,id.asc", filterParts.join("&"));
      const filteredRecords = allMatched.filter(function(rec) {
        if (fixedETDFromNum || fixedETDToNum) {
          const etdNum = toSupabaseDateNumber_(rec.fixed_etd);
          if (fixedETDFromNum && (!etdNum || etdNum < fixedETDFromNum)) return false;
          if (fixedETDToNum && (!etdNum || etdNum > fixedETDToNum)) return false;
        }
        if (orderDateFromNum || orderDateToNum) {
          const odNum = toSupabaseDateNumber_(rec.order_date);
          if (orderDateFromNum && (!odNum || odNum < orderDateFromNum)) return false;
          if (orderDateToNum && (!odNum || odNum > orderDateToNum)) return false;
        }
        return true;
      });
      totalRows = filteredRecords.length;
      records = filteredRecords.slice(offset, offset + pageSize);
    } else {
      filterParts.forEach(function(p) { queryParts.push(p); });
      const path = "/rest/v1/order_list?" + queryParts.join("&");
      const res = supabaseFetch_(path, {
        prefer: "count=exact"
      });

      records = res.json || [];
      totalRows = records.length;
      const contentRange = res.headers["Content-Range"] || res.headers["content-range"];
      if (contentRange) {
        const parts = String(contentRange).split("/");
        if (parts.length === 2 && !isNaN(Number(parts[1]))) {
          totalRows = Number(parts[1]);
        }
      }
    }

    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

    // Convert records to format matching OrderList UI
    const rows = records.map(function(rec) {
      return {
        sheetRow: rec.id || rec.no,
        values: supabaseRecordToOrderRow_(rec)
      };
    });

    return {
      status: true,
      data: {
        headers: SUPABASE_ORDER_HEADERS,
        rows: rows,
        totalRows: totalRows,
        page: page,
        pageSize: pageSize,
        totalPages: totalPages
      }
    };
  } catch (err) {
    Logger.log("getSupabaseOrderListData error: " + err.message);
    return {
      status: false,
      code: "SUPABASE_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * CẬP NHẬT DÒNG TRONG SUPABASE
 * ============================================================
 */
function updateSupabaseOrderListRows(sessionToken, changes) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(changes) || changes.length === 0) {
    return { status: true, message: "Nothing to update." };
  }

  try {
    const mappingResult = getOrderListMapping(sessionToken);
    let shortNameMap = {};
    if (mappingResult.status === true && mappingResult.data && mappingResult.data.shortNameMap) {
      shortNameMap = mappingResult.data.shortNameMap;
    }

    const records = [];
    changes.forEach(function(change) {
      const rowId = change.rowNumber;
      let values = normalizeOrderRow_(SUPABASE_ORDER_HEADERS, change.values);
      values = calculateOrderComputedFields_(SUPABASE_ORDER_HEADERS, values);

      // Tự sinh Planning Code nếu chưa có hoặc có thay đổi
      const planningCode = generatePlanningCode_(SUPABASE_ORDER_HEADERS, values, shortNameMap, true);
      const planningIdx = SUPABASE_ORDER_HEADERS.indexOf('PLANNING CODE');
      if (planningCode && planningIdx >= 0) {
        values[planningIdx] = planningCode;
      }

      const record = orderRowToSupabaseRecord_(SUPABASE_ORDER_HEADERS, values, rowId);
      record.id = rowId;
      records.push(record);
    });

    // Tối ưu: Bulk upsert tất cả bản ghi trong 1 request duy nhất (giảm từ N request xuống 1)
    supabaseFetch_("/rest/v1/order_list?on_conflict=id", {
      method: "post",
      payload: records,
      prefer: "resolution=merge-duplicates"
    });
    if (typeof invalidateOrderReportCache_ === 'function') invalidateOrderReportCache_();

    return {
      status: true,
      message: changes.length + " row(s) updated successfully in Supabase."
    };
  } catch (err) {
    return {
      status: false,
      code: "SUPABASE_UPDATE_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * THÊM DÒNG MỚI VÀO SUPABASE
 * ============================================================
 */
function addSupabaseOrderListRows(sessionToken, rows) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { status: true, message: "Nothing to add." };
  }

  try {
    const mappingResult = getOrderListMapping(sessionToken);
    let shortNameMap = {};
    if (mappingResult.status === true && mappingResult.data && mappingResult.data.shortNameMap) {
      shortNameMap = mappingResult.data.shortNameMap;
    }

    // Lấy MAX(no) hiện tại
    let maxNo = 0;
    try {
      const maxRes = supabaseFetch_("/rest/v1/order_list?select=no&order=no.desc&limit=1");
      if (maxRes.json && maxRes.json.length > 0 && maxRes.json[0].no) {
        maxNo = Number(maxRes.json[0].no);
      }
    } catch(e) {}

    const records = [];
    rows.forEach(function(row) {
      let normalized = normalizeOrderRow_(SUPABASE_ORDER_HEADERS, row);
      normalized = calculateOrderComputedFields_(SUPABASE_ORDER_HEADERS, normalized);

      const planningCode = generatePlanningCode_(SUPABASE_ORDER_HEADERS, normalized, shortNameMap, true);
      const planningIdx = SUPABASE_ORDER_HEADERS.indexOf('PLANNING CODE');
      if (planningCode && planningIdx >= 0) {
        normalized[planningIdx] = planningCode;
      }

      maxNo += 1;
      const record = orderRowToSupabaseRecord_(SUPABASE_ORDER_HEADERS, normalized);
      record.no = maxNo;
      records.push(record);
    });

    supabaseFetch_("/rest/v1/order_list", {
      method: "post",
      payload: records,
      prefer: "return=representation"
    });
    if (typeof invalidateOrderReportCache_ === 'function') invalidateOrderReportCache_();

    return {
      status: true,
      message: rows.length + " row(s) added successfully to Supabase."
    };
  } catch (err) {
    return {
      status: false,
      code: "SUPABASE_ADD_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * XÓA DÒNG TRONG SUPABASE
 * ============================================================
 */
function deleteSupabaseOrderListRows(sessionToken, rowNumbers) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(rowNumbers) || rowNumbers.length === 0) {
    return { status: true, message: "Nothing to delete." };
  }

  try {
    const inList = rowNumbers.join(",");
    supabaseFetch_("/rest/v1/order_list?id=in.(" + inList + ")", {
      method: "delete"
    });
    if (typeof invalidateOrderReportCache_ === 'function') invalidateOrderReportCache_();

    return {
      status: true,
      message: rowNumbers.length + " row(s) deleted successfully from Supabase."
    };
  } catch (err) {
    return {
      status: false,
      code: "SUPABASE_DELETE_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * HÀM 1-CLICK: ĐỒNG BỘ TOÀN BỘ DATA TỪ GOOGLE SHEET SANG SUPABASE
 * Chạy hàm này một lần trong Apps Script Editor để chuyển tất cả dữ liệu
 * ============================================================
 */
function syncOrderListFromSheetToSupabase() {
  if (!isSupabaseEnabled()) {
    throw new Error("Vui lòng cấu hình API_KEY và đặt ENABLED: true trong SUPABASE_CONFIG trước khi chạy!");
  }

  Logger.log("=== BẮT ĐẦU ĐỒNG BỘ GOOGLE SHEET SANG SUPABASE ===");
  const sheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
  const data = sheet.getDataRange().getDisplayValues();

  if (!data || data.length < 2) {
    return { status: false, message: "Sheet ORDER_LIST không có dữ liệu." };
  }

  const headers = data[0];
  const records = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (!row.some(c => String(c).trim() !== "")) continue;

    const rec = orderRowToSupabaseRecord_(headers, row);
    if (!rec.no) rec.no = i;
    records.push(rec);
  }

  Logger.log("Tổng số dòng cần chuyển: " + records.length);

  // Gửi theo từng batch 100 dòng để tối ưu và tránh quá tải HTTP
  const batchSize = 100;
  let totalMigrated = 0;

  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    supabaseFetch_("/rest/v1/order_list", {
      method: "post",
      payload: batch,
      headers: { "Prefer": "return=minimal" }
    });
    totalMigrated += batch.length;
    Logger.log("Đã chuyển " + totalMigrated + "/" + records.length + " dòng...");
  }

  Logger.log("=== HOÀN TẤT ĐỒNG BỘ " + totalMigrated + " DÒNG ===");
  return {
    status: true,
    message: "Đồng bộ thành công " + totalMigrated + " dòng từ Google Sheets sang Supabase order_list!"
  };
}

/**
 * API đồng bộ từ Frontend Web ERP
 */
function syncOrderListFromSheetToSupabaseApi(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    return syncOrderListFromSheetToSupabase();
  } catch (err) {
    return { status: false, message: err.message };
  }
}

/**
 * ============================================================
 * HÀM CẤP QUYỀN (AUTHORIZE) CHO APPS SCRIPT
 * Chọn hàm này trong Apps Script Editor và nhấn [Run ▶] một lần
 * để Google cấp quyền gọi UrlFetchApp ra mạng ngoài.
 * ============================================================
 */
function testSupabaseAuth() {
  Logger.log("=== BẮT ĐẦU KIỂM TRA QUYỀN KẾT NỐI SUPABASE ===");
  try {
    const res = supabaseFetch_("/rest/v1/order_list?select=id&limit=1");
    Logger.log(">>> KẾT NỐI THÀNH CÔNG! Đã xác thực quyền UrlFetchApp.");
    Logger.log("Dữ liệu kiểm tra: " + JSON.stringify(res.json));
    return "Xác thực và kết nối Supabase thành công 100%!";
  } catch (err) {
    Logger.log(">>> LỖI KẾT NỐI: " + err.message);
    throw err;
  }
}

/**
 * ============================================================
 * PHẦN HÀNH: SHIPPED LIST SERVICE (SUPABASE)
 * ============================================================
 */

/**
 * 42 Headers chuẩn của bảng SHIPPED_LIST (13 cột thông tin + 29 size chuẩn)
 */
const SUPABASE_SHIPPING_HEADERS = [
  'NO.',
  'ORDER TYPE',
  'DIVISION',
  'STAGE',
  'CUSTOMER PO NUMBER',
  'CUSTOMER NAME',
  'MODEL CODE',
  'PANTONE CODE',
  'SEPARATOR',
  'PAYMENT CODE',
  'SHIP DATE',
  'PERIOD',
  'TOTAL',
  '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5',
  '5.5', '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10',
  '10.5', '11', '11.5', '12', '12.5', '13', '13.5', '14', '14.5', '15'
];

/**
 * Chuyển 1 bản ghi Supabase thành mảng 42 phần tử tương thích UI ShippingList
 */
function supabaseRecordToShippingRow_(record) {
  const row = new Array(42).fill('');
  row[0] = record.no !== undefined && record.no !== null ? record.no : (record.id || '');
  row[1] = record.order_type || '';
  row[2] = record.division || '';
  row[3] = record.stage || '';
  row[4] = record.customer_po || '';
  row[5] = record.customer_name || '';
  row[6] = record.model_code || '';
  row[7] = record.pantone_code || '';
  row[8] = record.separator || '';
  row[9] = record.payment_code || '';
  row[10] = record.ship_date || '';
  row[11] = record.period || '';
  row[12] = (record.total !== undefined && record.total !== null && record.total !== 0) ? record.total : '-';

  SUPABASE_SIZE_COLS.forEach(function(item, idx) {
    const val = record[item.col];
    row[13 + idx] = (val !== undefined && val !== null && val !== 0 && val !== '') ? val : '-';
  });

  return row;
}

/**
 * Chuyển 1 dòng values từ UI/Google Sheets thành đối tượng Supabase Record cho shipped_list
 */
function shippingRowToSupabaseRecord_(headers, row, existingId) {
  const getVal = function(names) {
    if (!Array.isArray(names)) names = [names];
    for (let i = 0; i < names.length; i++) {
      const target = names[i].toUpperCase();
      const idx = headers.findIndex(h => String(h || '').trim().toUpperCase() === target);
      if (idx >= 0 && row[idx] !== undefined && row[idx] !== null) {
        const val = String(row[idx]).trim();
        if (val !== '') return val;
      }
    }
    return '';
  };

  const getNumVal = function(names) {
    const s = getVal(names).replace(/,/g, '');
    if (!s || s === '-' || s === '0') return 0;
    const n = Number(s);
    return isNaN(n) ? 0 : n;
  };

  const record = {
    order_type: getVal(['ORDER TYPE', 'ORDER_TYPE']) || 'NRM',
    division: getVal(['DIVISION', 'IP']) || 'IP',
    stage: getVal(['STAGE']) || 'SHIP',
    customer_po: getVal(['CUSTOMER PO NUMBER', 'CUSTOMER PO', 'PO NUMBER', 'PO NO', 'PO']),
    customer_name: getVal(['CUSTOMER NAME', 'CUSTOMER']),
    model_code: getVal(['MODEL CODE', 'MODEL']),
    pantone_code: getVal(['PANTONE CODE', 'PANTONE']),
    separator: getVal(['SEPARATOR']),
    payment_code: getVal(['PAYMENT CODE', 'PAYMENT']),
    ship_date: getVal(['SHIP DATE', 'SHIPPING DATE', 'SHIP_DATE', 'ORDER DATE']),
    period: getVal(['PERIOD']),
    planning_code: getVal(['PLANNING CODE']),
    remark: getVal(['REMARK', 'NOTE']),
    total: getNumVal(['TOTAL'])
  };

  const noVal = getNumVal(['NO.', 'NO', 'STT']);
  if (noVal > 0) record.no = noVal;
  if (existingId) record.id = existingId;

  SUPABASE_SIZE_COLS.forEach(function(item) {
    record[item.col] = getNumVal([item.size, 'SIZE ' + item.size]);
  });

  return record;
}

/**
 * ============================================================
 * GET SHIPPING LIST DATA TỪ SUPABASE
 * ============================================================
 */
function getSupabaseShippingListData(sessionToken, page, pageSize, search, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  page = Number(page || 1);
  pageSize = Number(pageSize || 40);
  page = Math.max(1, Math.floor(page));
  pageSize = Math.min(200, Math.max(10, Math.floor(pageSize)));
  search = String(search || "").trim();
  filters = filters || {};

  try {
    const queryParts = [];
    queryParts.push("select=*");
    queryParts.push("order=no.asc,id.asc");

    const offset = (page - 1) * pageSize;
    queryParts.push("limit=" + pageSize);
    queryParts.push("offset=" + offset);

    const filterParts = [];
    if (filters.orderType) {
      filterParts.push("order_type=eq." + encodeURIComponent(filters.orderType.trim()));
    }
    if (filters.customerName) {
      filterParts.push("customer_name=ilike." + encodeURIComponent(filters.customerName.trim()));
    }
    if (filters.modelCode) {
      filterParts.push("model_code=ilike." + encodeURIComponent(filters.modelCode.trim()));
    }
    if (filters.pantoneCode) {
      filterParts.push("pantone_code=ilike." + encodeURIComponent(filters.pantoneCode.trim()));
    }
    if (filters.separator) {
      filterParts.push("separator=ilike." + encodeURIComponent(filters.separator.trim()));
    }

    if (search) {
      const s = encodeURIComponent("%" + search + "%");
      filterParts.push("or=(customer_name.ilike." + s + ",model_code.ilike." + s + ",customer_po.ilike." + s + ",pantone_code.ilike." + s + ")");
    }

    const shipDateFromNum = toSupabaseDateNumber_(filters.shipDateFrom);
    const shipDateToNum = toSupabaseDateNumber_(filters.shipDateTo);
    const etdFromNum = toSupabaseDateNumber_(filters.etdFrom);
    const etdToNum = toSupabaseDateNumber_(filters.etdTo);
    const periodFilter = String(filters.period || "").trim().toLowerCase();
    const needsOrderJoin = Boolean(etdFromNum || etdToNum);
    const hasCustomFilter = Boolean(shipDateFromNum || shipDateToNum || periodFilter || needsOrderJoin);

    let records = [];
    let totalRows = 0;

    if (hasCustomFilter) {
      const allMatched = fetchAllSupabaseRows_("shipped_list", "*", "no.asc,id.asc", filterParts.join("&"));
      let orderSpecMap = null;
      let orderPoMap = null;
      if (needsOrderJoin) {
        orderSpecMap = new Map();
        orderPoMap = new Map();
        const orderRows = fetchAllSupabaseRows_("order_list", "customer_po,customer_name,model_code,pantone_code,separator,fixed_etd,period", "id.asc");
        const normPart = function(v) { return String(v || "").replace(/\s+/g, " ").trim().toUpperCase(); };
        const normSep = function(v) {
          const s = normPart(v);
          return (s === "-" || s === "--" || s === "NONE" || s === "N/A" || s === "NA") ? "" : s;
        };
        orderRows.forEach(function(o) {
          const po = normPart(o.customer_po);
          if (!po) return;
          const specKey = [po, normPart(o.customer_name), normPart(o.model_code), normPart(o.pantone_code), normSep(o.separator)].join("__||__");
          if (!orderSpecMap.has(specKey)) orderSpecMap.set(specKey, []);
          orderSpecMap.get(specKey).push(o);
          if (!orderPoMap.has(po)) orderPoMap.set(po, []);
          orderPoMap.get(po).push(o);
        });
      }

      const filteredRecords = allMatched.filter(function(rec) {
        if (shipDateFromNum || shipDateToNum) {
          const sdNum = toSupabaseDateNumber_(rec.ship_date);
          if (shipDateFromNum && (!sdNum || sdNum < shipDateFromNum)) return false;
          if (shipDateToNum && (!sdNum || sdNum > shipDateToNum)) return false;
        }
        if (periodFilter) {
          const recPeriod = String(rec.period || "").trim().toLowerCase();
          const periodNorm = periodFilter.replace(/-/g, "/");
          if (recPeriod) {
            if (recPeriod.indexOf(periodFilter) === -1 && recPeriod.indexOf(periodNorm) === -1) return false;
          } else {
            return false;
          }
        }
        if (needsOrderJoin) {
          const normPart = function(v) { return String(v || "").replace(/\s+/g, " ").trim().toUpperCase(); };
          const normSep = function(v) {
            const s = normPart(v);
            return (s === "-" || s === "--" || s === "NONE" || s === "N/A" || s === "NA") ? "" : s;
          };
          const po = normPart(rec.customer_po);
          const specKey = [po, normPart(rec.customer_name), normPart(rec.model_code), normPart(rec.pantone_code), normSep(rec.separator)].join("__||__");
          const linkedOrders = (orderSpecMap && orderSpecMap.get(specKey)) || (orderPoMap && orderPoMap.get(po)) || [];
          if (!linkedOrders.length) return false;
          const matchesOrder = linkedOrders.some(function(o) {
            if (etdFromNum || etdToNum) {
              const etdNum = toSupabaseDateNumber_(o.fixed_etd);
              if (etdFromNum && (!etdNum || etdNum < etdFromNum)) return false;
              if (etdToNum && (!etdNum || etdNum > etdToNum)) return false;
            }
            if (periodFilter) {
              const pStr = String(o.period || "").trim().toLowerCase();
              const periodNorm = periodFilter.replace(/-/g, "/");
              if (pStr.indexOf(periodFilter) === -1 && pStr.indexOf(periodNorm) === -1) return false;
            }
            return true;
          });
          if (!matchesOrder) return false;
        }
        return true;
      });
      totalRows = filteredRecords.length;
      records = filteredRecords.slice(offset, offset + pageSize);
    } else {
      filterParts.forEach(function(p) { queryParts.push(p); });
      const path = "/rest/v1/shipped_list?" + queryParts.join("&");
      const res = supabaseFetch_(path, {
        prefer: "count=exact"
      });

      records = res.json || [];
      totalRows = records.length;
      const contentRange = res.headers["Content-Range"] || res.headers["content-range"];
      if (contentRange) {
        const parts = String(contentRange).split("/");
        if (parts.length === 2 && !isNaN(Number(parts[1]))) {
          totalRows = Number(parts[1]);
        }
      }
    }

    const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));

    const rows = records.map(function(rec) {
      return {
        sheetRow: rec.id || rec.no,
        values: supabaseRecordToShippingRow_(rec)
      };
    });

    return {
      status: true,
      data: {
        headers: SUPABASE_SHIPPING_HEADERS,
        rows: rows,
        totalRows: totalRows,
        page: page,
        pageSize: pageSize,
        totalPages: totalPages
      }
    };
  } catch (err) {
    Logger.log("getSupabaseShippingListData error: " + err.message);
    return {
      status: false,
      code: "SUPABASE_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * CẬP NHẬT DÒNG TRONG SUPABASE (SHIPPED_LIST)
 * ============================================================
 */
function updateSupabaseShippingListRows(sessionToken, changes) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(changes) || changes.length === 0) {
    return { status: true, message: "Nothing to update." };
  }

  try {
    const records = [];
    changes.forEach(function(change) {
      const rowId = change.rowNumber;
      let values = normalizeShippingRow_(SUPABASE_SHIPPING_HEADERS, change.values);
      values = calculateShippingComputedFields_(SUPABASE_SHIPPING_HEADERS, values);

      const record = shippingRowToSupabaseRecord_(SUPABASE_SHIPPING_HEADERS, values, rowId);
      record.id = rowId;
      records.push(record);
    });

    // Tối ưu: Bulk upsert tất cả bản ghi xuất hàng trong 1 request duy nhất
    supabaseFetch_("/rest/v1/shipped_list?on_conflict=id", {
      method: "post",
      payload: records,
      prefer: "resolution=merge-duplicates"
    });

    return {
      status: true,
      message: changes.length + " row(s) updated successfully in Supabase."
    };
  } catch (err) {
    return {
      status: false,
      code: "SUPABASE_UPDATE_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * THÊM DÒNG MỚI VÀO SUPABASE (SHIPPED_LIST)
 * ============================================================
 */
function addSupabaseShippingListRows(sessionToken, rows) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { status: true, message: "Nothing to add." };
  }

  try {
    let maxNo = 0;
    try {
      const maxRes = supabaseFetch_("/rest/v1/shipped_list?select=no&order=no.desc&limit=1");
      if (maxRes.json && maxRes.json.length > 0 && maxRes.json[0].no) {
        maxNo = Number(maxRes.json[0].no);
      }
    } catch(e) {}

    const records = [];
    rows.forEach(function(row) {
      let normalized = normalizeShippingRow_(SUPABASE_SHIPPING_HEADERS, row);
      normalized = calculateShippingComputedFields_(SUPABASE_SHIPPING_HEADERS, normalized);

      maxNo += 1;
      const record = shippingRowToSupabaseRecord_(SUPABASE_SHIPPING_HEADERS, normalized);
      record.no = maxNo;
      records.push(record);
    });

    supabaseFetch_("/rest/v1/shipped_list", {
      method: "post",
      payload: records,
      prefer: "return=representation"
    });

    return {
      status: true,
      message: rows.length + " item(s) added successfully to Supabase."
    };
  } catch (err) {
    return {
      status: false,
      code: "SUPABASE_ADD_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * XÓA DÒNG TRONG SUPABASE (SHIPPED_LIST)
 * ============================================================
 */
function deleteSupabaseShippingListRows(sessionToken, rowNumbers) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(rowNumbers) || rowNumbers.length === 0) {
    return { status: true, message: "Nothing to delete." };
  }

  try {
    const inList = rowNumbers.join(",");
    supabaseFetch_("/rest/v1/shipped_list?id=in.(" + inList + ")", {
      method: "delete"
    });

    return {
      status: true,
      message: rowNumbers.length + " row(s) deleted successfully from Supabase."
    };
  } catch (err) {
    return {
      status: false,
      code: "SUPABASE_DELETE_ERROR",
      message: err.message
    };
  }
}

/**
 * ============================================================
 * HÀM 1-CLICK: ĐỒNG BỘ TOÀN BỘ DATA TỪ SHEET SHIPPED_LIST SANG SUPABASE
 * ============================================================
 */
function syncShippingListFromSheetToSupabase() {
  if (!isSupabaseEnabled()) {
    throw new Error("Vui lòng cấu hình API_KEY và đặt ENABLED: true trong SUPABASE_CONFIG trước khi chạy!");
  }

  Logger.log("=== BẮT ĐẦU ĐỒNG BỘ GOOGLE SHEET SHIPPED_LIST SANG SUPABASE ===");
  const sheet = getShippingSheet_();
  const data = sheet.getDataRange().getDisplayValues();

  if (!data || data.length < 2) {
    return { status: false, message: "Sheet SHIPPED_LIST không có dữ liệu." };
  }

  const headers = data[0];
  const records = [];

  for (let i = 1; i < data.length; i++) {
    const row = data[i];
    if (!row.some(c => String(c).trim() !== "")) continue;

    const rec = shippingRowToSupabaseRecord_(headers, row);
    if (!rec.no) rec.no = i;
    records.push(rec);
  }

  Logger.log("Tổng số dòng cần chuyển (Shipping): " + records.length);

  const batchSize = 100;
  let totalMigrated = 0;

  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    supabaseFetch_("/rest/v1/shipped_list", {
      method: "post",
      payload: batch,
      headers: { "Prefer": "return=minimal" }
    });
    totalMigrated += batch.length;
    Logger.log("Đã chuyển " + totalMigrated + "/" + records.length + " dòng...");
  }

  Logger.log("=== HOÀN TẤT ĐỒNG BỘ SHIPPED_LIST: " + totalMigrated + " DÒNG ===");
  return {
    status: true,
    message: "Đồng bộ thành công " + totalMigrated + " dòng từ Google Sheets sang Supabase shipped_list!"
  };
}

/**
 * API đồng bộ Shipping List từ Frontend Web ERP
 */
function syncShippingListFromSheetToSupabaseApi(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    return syncShippingListFromSheetToSupabase();
  } catch (err) {
    return { status: false, message: err.message };
  }
}

/**
 * Lấy toàn bộ dữ liệu đơn hàng (ORDER_LIST) từ Supabase dạng bảng mảng 2 chiều
 * Phục vụ báo cáo Order Balance và tính toán chéo
 */
function getAllSupabaseOrderRows() {
  const records = fetchAllSupabaseRows_("order_list", "*", "no.asc,id.asc");
  const rows = [SUPABASE_ORDER_HEADERS];
  records.forEach(function(rec) {
    rows.push(supabaseRecordToOrderRow_(rec));
  });
  return rows;
}

/**
 * Lấy toàn bộ dữ liệu xuất hàng (SHIPPED_LIST) từ Supabase dạng bảng mảng 2 chiều
 * Phục vụ báo cáo Order Balance và tính toán chéo
 */
function getAllSupabaseShippingRows() {
  const records = fetchAllSupabaseRows_("shipped_list", "*", "no.asc,id.asc");
  const rows = [SUPABASE_SHIPPING_HEADERS];
  records.forEach(function(rec) {
    rows.push(supabaseRecordToShippingRow_(rec));
  });
  return rows;
}

/**
 * TỐI ƯU SONG SONG: Đọc đồng thời cả ORDER_LIST và SHIPPED_LIST qua UrlFetchApp.fetchAll
 * Tự động phân trang theo từng cụm 1000 dòng để lấy 100% dữ liệu (tránh giới hạn 1000 dòng của PostgREST)
 */
function getAllSupabaseOrderAndShippingRowsParallel() {
  try {
    const headers = {
      "apikey": SUPABASE_CONFIG.API_KEY,
      "Authorization": "Bearer " + SUPABASE_CONFIG.API_KEY,
      "Content-Type": "application/json"
    };

    const pageSize = 1000;
    let orderRecords = [];
    let shippingRecords = [];
    let orderDone = false;
    let shippingDone = false;
    let offset = 0;

    while (!orderDone || !shippingDone) {
      const reqs = [];
      const reqMap = [];

      if (!orderDone) {
        reqs.push({
          url: SUPABASE_CONFIG.URL + "/rest/v1/order_list?select=*&order=no.asc,id.asc&limit=" + pageSize + "&offset=" + offset,
          method: "get",
          headers: headers,
          muteHttpExceptions: true
        });
        reqMap.push("order");
      }
      if (!shippingDone) {
        reqs.push({
          url: SUPABASE_CONFIG.URL + "/rest/v1/shipped_list?select=*&order=no.asc,id.asc&limit=" + pageSize + "&offset=" + offset,
          method: "get",
          headers: headers,
          muteHttpExceptions: true
        });
        reqMap.push("shipping");
      }

      if (reqs.length === 0) break;
      const responses = UrlFetchApp.fetchAll(reqs);

      for (let i = 0; i < responses.length; i++) {
        let list = [];
        try {
          const parsed = JSON.parse(responses[i].getContentText());
          if (Array.isArray(parsed)) list = parsed;
        } catch (e) {
          Logger.log("Parallel fetch " + reqMap[i] + " parse error: " + e.message);
        }

        if (reqMap[i] === "order") {
          orderRecords = orderRecords.concat(list);
          if (list.length < pageSize) orderDone = true;
        } else {
          shippingRecords = shippingRecords.concat(list);
          if (list.length < pageSize) shippingDone = true;
        }
      }

      offset += pageSize;
    }

    const orderRows = [SUPABASE_ORDER_HEADERS];
    orderRecords.forEach(function(rec) {
      orderRows.push(supabaseRecordToOrderRow_(rec));
    });

    const shippingRows = [SUPABASE_SHIPPING_HEADERS];
    shippingRecords.forEach(function(rec) {
      shippingRows.push(supabaseRecordToShippingRow_(rec));
    });

    if (orderRows.length <= 1) {
      Logger.log("Parallel fetch order returned 0 rows, fallback to sequential");
      return {
        orderRows: getAllSupabaseOrderRows(),
        shippingRows: getAllSupabaseShippingRows()
      };
    }

    return {
      orderRows: orderRows,
      shippingRows: shippingRows
    };
  } catch (err) {
    Logger.log("Parallel fetch failed, fallback to sequential: " + err.message);
    return {
      orderRows: getAllSupabaseOrderRows(),
      shippingRows: getAllSupabaseShippingRows()
    };
  }
}

/**
 * Lấy danh sách các Model Code đang có dữ liệu trong order_list kèm số lượng dòng (rất nhẹ, chỉ select 1 cột)
 */
function getSupabaseOrderModelTabs_() {
  const rows = fetchAllSupabaseRows_("order_list", "model_code", "id.asc");
  const countMap = new Map();
  (rows || []).forEach(function(r) {
    const m = String(r.model_code || "").trim();
    if (!m) return;
    countMap.set(m, (countMap.get(m) || 0) + 1);
  });
  return Array.from(countMap.keys()).sort(function(a, b) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  }).map(function(m) {
    return { modelCode: m, label: m, count: countMap.get(m) || 0 };
  });
}

/**
 * Lấy toàn bộ dữ liệu order_list của 1 Model Code cụ thể từ Supabase
 */
function getSupabaseOrderRowsByModel_(modelCode) {
  const m = String(modelCode || "").trim();
  if (!m || m.toUpperCase() === "ALL") {
    return getAllSupabaseOrderRows();
  }
  const records = fetchAllSupabaseRows_("order_list", "*", "no.asc,id.asc", "model_code=ilike." + encodeURIComponent(m));
  const rows = [SUPABASE_ORDER_HEADERS];
  records.forEach(function(rec) {
    rows.push(supabaseRecordToOrderRow_(rec));
  });
  return rows;
}

/**
 * Lấy danh sách Model Code và số lượng dòng xuất hàng từ shipped_list Supabase
 */
function getSupabaseShippingModelTabs_() {
  const rows = fetchAllSupabaseRows_("shipped_list", "model_code", "id.asc");
  const countMap = new Map();
  (rows || []).forEach(function(r) {
    const m = String(r.model_code || "").trim();
    if (!m) return;
    countMap.set(m, (countMap.get(m) || 0) + 1);
  });
  return Array.from(countMap.keys()).sort(function(a, b) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  }).map(function(m) {
    return { modelCode: m, label: m, count: countMap.get(m) || 0 };
  });
}

/**
 * Lấy toàn bộ dữ liệu shipped_list của 1 Model Code cụ thể từ Supabase
 */
function getSupabaseShippingRowsByModel_(modelCode) {
  const m = String(modelCode || "").trim();
  if (!m || m.toUpperCase() === "ALL") {
    return getAllSupabaseShippingRows();
  }
  const records = fetchAllSupabaseRows_("shipped_list", "*", "no.asc,id.asc", "model_code=ilike." + encodeURIComponent(m));
  const rows = [SUPABASE_SHIPPING_HEADERS];
  records.forEach(function(rec) {
    rows.push(supabaseRecordToShippingRow_(rec));
  });
  return rows;
}

/**
 * Đọc song song order_list và shipped_list của 1 Model Code cụ thể (phân trang 1000 dòng)
 */
function getSupabaseOrderAndShippingRowsByModelParallel_(modelCode) {
  const m = String(modelCode || "").trim();
  if (!m || m.toUpperCase() === "ALL") {
    return getAllSupabaseOrderAndShippingRowsParallel();
  }
  try {
    const headers = {
      "apikey": SUPABASE_CONFIG.API_KEY,
      "Authorization": "Bearer " + SUPABASE_CONFIG.API_KEY,
      "Content-Type": "application/json"
    };
    const encodedM = encodeURIComponent(m);
    const pageSize = 1000;
    let orderRecords = [];
    let shippingRecords = [];
    let orderDone = false;
    let shippingDone = false;
    let offset = 0;

    while (!orderDone || !shippingDone) {
      const reqs = [];
      const reqMap = [];
      if (!orderDone) {
        reqs.push({
          url: SUPABASE_CONFIG.URL + "/rest/v1/order_list?select=*&model_code=ilike." + encodedM + "&order=no.asc,id.asc&limit=" + pageSize + "&offset=" + offset,
          method: "get",
          headers: headers,
          muteHttpExceptions: true
        });
        reqMap.push("order");
      }
      if (!shippingDone) {
        reqs.push({
          url: SUPABASE_CONFIG.URL + "/rest/v1/shipped_list?select=*&model_code=ilike." + encodedM + "&order=no.asc,id.asc&limit=" + pageSize + "&offset=" + offset,
          method: "get",
          headers: headers,
          muteHttpExceptions: true
        });
        reqMap.push("shipping");
      }
      if (reqs.length === 0) break;
      const responses = UrlFetchApp.fetchAll(reqs);
      for (let i = 0; i < responses.length; i++) {
        let list = [];
        try {
          const parsed = JSON.parse(responses[i].getContentText());
          if (Array.isArray(parsed)) list = parsed;
        } catch (e) {}
        if (reqMap[i] === "order") {
          orderRecords = orderRecords.concat(list);
          if (list.length < pageSize) orderDone = true;
        } else {
          shippingRecords = shippingRecords.concat(list);
          if (list.length < pageSize) shippingDone = true;
        }
      }
      offset += pageSize;
    }

    const orderRows = [SUPABASE_ORDER_HEADERS];
    orderRecords.forEach(function(rec) {
      orderRows.push(supabaseRecordToOrderRow_(rec));
    });
    const shippingRows = [SUPABASE_SHIPPING_HEADERS];
    shippingRecords.forEach(function(rec) {
      shippingRows.push(supabaseRecordToShippingRow_(rec));
    });
    return { orderRows: orderRows, shippingRows: shippingRows };
  } catch (err) {
    Logger.log("Model parallel fetch error: " + err.message);
    return {
      orderRows: getSupabaseOrderRowsByModel_(m),
      shippingRows: [SUPABASE_SHIPPING_HEADERS]
    };
  }
}

/**
 * ============================================================
 * PHẦN HÀNH: MASTER DATA / MAPPING SERVICE (SUPABASE)
 * Bảng: master_mapping
 * Sheet nguồn: MAPPING (gid: 2009922416) trong Spreadsheet 1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU
 * ============================================================
 */

const SUPABASE_MAPPING_TABLE = "master_mapping";

/**
 * Lấy toàn bộ dữ liệu 9 danh mục thuộc tính từ Supabase master_mapping
 */
function getSupabaseMappingAllData(sessionToken) {
  if (sessionToken) {
    const session = validateSession(sessionToken);
    if (!session || session.status !== true) {
      return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
    }
  }

  const records = (typeof fetchAllSupabaseRows_ === 'function')
    ? fetchAllSupabaseRows_(SUPABASE_MAPPING_TABLE, "*", "sort_order.asc,id.asc")
    : (supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?select=*&order=sort_order.asc,id.asc&limit=1000").json || []);

  const result = {
    pantone: [],
    model: [],
    customer: [],
    separator: [],
    orderType: [],
    division: [],
    stage: [],
    divide: [],
    replacementType: [],
    sequence: [],
    orderRound: []
  };

  records.forEach(function(rec) {
    let cat = String(rec.category || "").trim();
    if (cat === "order_type") cat = "orderType";
    if (cat === "replacement_type") cat = "replacementType";
    if (cat === "order_round") cat = "orderRound";
    if (!result[cat]) result[cat] = [];

    const rowId = rec.id;
    if (cat === "customer") {
      result.customer.push({
        id: rowId,
        row: rowId,
        name: rec.code || rec.name || "",
        shortName: rec.short_name || rec.name || ""
      });
    } else if (cat === "pantone" || cat === "model" || cat === "division") {
      result[cat].push({
        id: rowId,
        row: rowId,
        code: rec.code || ""
      });
    } else {
      result[cat].push({
        id: rowId,
        row: rowId,
        code: rec.code || "",
        description: rec.description || ""
      });
    }
  });

  const categories = (typeof MAPPING_CATEGORIES !== 'undefined') ? MAPPING_CATEGORIES : {};

  return {
    status: true,
    source: "SUPABASE",
    data: result,
    categories: categories,
    totalCount: {
      pantone: result.pantone.length,
      model: result.model.length,
      customer: result.customer.length,
      separator: result.separator.length,
      orderType: result.orderType.length,
      division: (result.division && result.division.length) || 0,
      stage: result.stage.length,
      divide: result.divide.length,
      replacementType: result.replacementType.length,
      sequence: result.sequence.length,
      orderRound: (result.orderRound && result.orderRound.length) || 0
    }
  };
}

/**
 * Thêm mới một phần tử vào Supabase master_mapping (có kiểm tra chống trùng)
 */
function addSupabaseMappingItem(sessionToken, categoryKey, itemData) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const categories = (typeof MAPPING_CATEGORIES !== 'undefined') ? MAPPING_CATEGORIES : {};
  const cfg = categories[categoryKey] || {};

  let val1 = "";
  let val2 = "";
  if (cfg.numCols === 1 || categoryKey === "pantone" || categoryKey === "model" || categoryKey === "division") {
    val1 = String(itemData.code || "").trim();
    if (!val1) return { status: false, message: "Giá trị mã không được để trống!" };
  } else {
    if (categoryKey === "customer") {
      val1 = String(itemData.name || "").trim();
      val2 = String(itemData.shortName || "").trim();
      if (!val1) return { status: false, message: "Tên khách hàng không được để trống!" };
    } else {
      val1 = String(itemData.code || "").trim();
      val2 = String(itemData.description || "").trim();
      if (!val1) return { status: false, message: "Mã thuộc tính không được để trống!" };
    }
  }

  // 1. Kiểm tra trùng lặp trong Supabase
  try {
    const checkRes = supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?category=eq." + categoryKey + "&code=ilike." + encodeURIComponent(val1));
    if (checkRes.json && checkRes.json.length > 0) {
      return {
        status: false,
        code: "DUPLICATE",
        message: "Giá trị '" + val1 + "' đã tồn tại trong danh mục hệ thống!"
      };
    }

    if (categoryKey === "customer" && val2) {
      const checkShort = supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?category=eq.customer&short_name=ilike." + encodeURIComponent(val2));
      if (checkShort.json && checkShort.json.length > 0) {
        return {
          status: false,
          code: "DUPLICATE",
          message: "Tên viết tắt '" + val2 + "' đã tồn tại trong danh mục Khách Hàng!"
        };
      }
    }
  } catch(e) {
    Logger.log("Supabase duplicate check warning: " + e.message);
  }

  // 2. Thêm vào Supabase
  const record = {
    category: categoryKey,
    code: val1,
    name: categoryKey === "customer" ? val1 : "",
    short_name: categoryKey === "customer" ? val2 : "",
    description: categoryKey === "customer" ? "" : val2
  };

  const insertRes = supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE, {
    method: "post",
    payload: [record],
    prefer: "return=representation"
  });

  const inserted = (insertRes.json && insertRes.json[0]) || {};
  const insertedId = inserted.id || 0;

  // 3. Đồng bộ bổ sung vào Google Sheet MAPPING để đảm bảo dự phòng 2 chiều
  try {
    if (typeof addMappingItemToSheet_ === 'function') {
      addMappingItemToSheet_(categoryKey, itemData);
    }
  } catch(e) {
    Logger.log("Dual write mapping to sheet note: " + e.message);
  }

  return {
    status: true,
    message: "Thêm mới bản ghi vào danh mục thành công!",
    data: {
      categoryKey: categoryKey,
      row: insertedId,
      item: (cfg.numCols === 1 || categoryKey === "pantone" || categoryKey === "model" || categoryKey === "division")
        ? { id: insertedId, row: insertedId, code: val1 }
        : (categoryKey === "customer"
            ? { id: insertedId, row: insertedId, name: val1, shortName: val2 }
            : { id: insertedId, row: insertedId, code: val1, description: val2 })
    }
  };
}

/**
 * Cập nhật một phần tử trong Supabase master_mapping
 */
function updateSupabaseMappingItem(sessionToken, categoryKey, idOrRow, itemData) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const categories = (typeof MAPPING_CATEGORIES !== 'undefined') ? MAPPING_CATEGORIES : {};
  const cfg = categories[categoryKey] || {};

  let val1 = "";
  let val2 = "";
  if (cfg.numCols === 1 || categoryKey === "pantone" || categoryKey === "model" || categoryKey === "division") {
    val1 = String(itemData.code || "").trim();
    if (!val1) return { status: false, message: "Giá trị mã không được để trống!" };
  } else {
    if (categoryKey === "customer") {
      val1 = String(itemData.name || "").trim();
      val2 = String(itemData.shortName || "").trim();
      if (!val1) return { status: false, message: "Tên khách hàng không được để trống!" };
    } else {
      val1 = String(itemData.code || "").trim();
      val2 = String(itemData.description || "").trim();
      if (!val1) return { status: false, message: "Mã thuộc tính không được để trống!" };
    }
  }

  const targetId = Number(idOrRow);

  // 1. Kiểm tra trùng lặp (trừ id hiện tại)
  try {
    if (!isNaN(targetId) && targetId > 0) {
      const checkRes = supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?category=eq." + categoryKey + "&code=ilike." + encodeURIComponent(val1) + "&id=neq." + targetId);
      if (checkRes.json && checkRes.json.length > 0) {
        return {
          status: false,
          code: "DUPLICATE",
          message: "Giá trị '" + val1 + "' đã tồn tại trong danh mục hệ thống!"
        };
      }
    }
  } catch(e) {
    Logger.log("Supabase duplicate check warning: " + e.message);
  }

  // 2. Cập nhật trong Supabase
  const patchPayload = {
    code: val1,
    name: categoryKey === "customer" ? val1 : "",
    short_name: categoryKey === "customer" ? val2 : "",
    description: categoryKey === "customer" ? "" : val2,
    updated_at: new Date().toISOString()
  };

  if (!isNaN(targetId) && targetId > 0) {
    supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?id=eq." + targetId, {
      method: "patch",
      payload: patchPayload
    });
  } else {
    supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?category=eq." + categoryKey + "&code=eq." + encodeURIComponent(val1), {
      method: "patch",
      payload: patchPayload
    });
  }

  // 3. Đồng bộ cập nhật vào Google Sheet
  try {
    if (typeof updateMappingItemInSheet_ === 'function') {
      updateMappingItemInSheet_(categoryKey, idOrRow, itemData);
    }
  } catch(e) {
    Logger.log("Dual update mapping to sheet note: " + e.message);
  }

  return {
    status: true,
    message: "Cập nhật thông tin bản ghi thành công!",
    data: {
      categoryKey: categoryKey,
      row: idOrRow,
      item: (cfg.numCols === 1 || categoryKey === "pantone" || categoryKey === "model" || categoryKey === "division")
        ? { id: idOrRow, row: idOrRow, code: val1 }
        : (categoryKey === "customer"
            ? { id: idOrRow, row: idOrRow, name: val1, shortName: val2 }
            : { id: idOrRow, row: idOrRow, code: val1, description: val2 })
    }
  };
}

/**
 * Xoá một phần tử khỏi Supabase master_mapping
 */
function deleteSupabaseMappingItem(sessionToken, categoryKey, idOrRow, targetValue) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const targetId = Number(idOrRow);
  let deletedFromSupabase = false;

  if (!isNaN(targetId) && targetId > 0) {
    try {
      supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?id=eq." + targetId, {
        method: "delete"
      });
      deletedFromSupabase = true;
    } catch(e) {
      Logger.log("Delete by ID note: " + e.message);
    }
  }

  if (!deletedFromSupabase && targetValue) {
    try {
      supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?category=eq." + categoryKey + "&code=eq." + encodeURIComponent(targetValue), {
        method: "delete"
      });
    } catch(e) {
      Logger.log("Delete by code note: " + e.message);
    }
  }

  // Đồng bộ xoá trong Google Sheet
  try {
    if (typeof deleteMappingItemFromSheet_ === 'function') {
      deleteMappingItemFromSheet_(categoryKey, idOrRow, targetValue);
    }
  } catch(e) {
    Logger.log("Dual delete mapping from sheet note: " + e.message);
  }

  return {
    status: true,
    message: "Đã xoá bản ghi khỏi hệ thống thành công!",
    data: {
      categoryKey: categoryKey,
      deletedRow: idOrRow,
      targetValue: targetValue
    }
  };
}

/**
 * ============================================================
 * HÀM 1-CLICK: ĐỒNG BỘ TOÀN BỘ MASTER DATA TỪ GOOGLE SHEET MAPPING SANG SUPABASE
 * Đọc Spreadsheet 1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU, Sheet MAPPING (gid: 2009922416)
 * ============================================================
 */
function syncMappingFromSheetToSupabase() {
  if (!isSupabaseEnabled()) {
    throw new Error("Vui lòng cấu hình API_KEY và đặt ENABLED: true trong SUPABASE_CONFIG trước khi chạy!");
  }

  Logger.log("=== BẮT ĐẦU ĐỒNG BỘ GOOGLE SHEET MAPPING SANG SUPABASE ===");
  const sheet = getMappingSheetInstance_();
  if (!sheet) {
    return { status: false, message: "Không tìm thấy Sheet MAPPING trong hệ thống." };
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { status: false, message: "Sheet MAPPING không có dữ liệu để đồng bộ." };
  }

  const numCols = Math.max(17, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getDisplayValues();

  // Xoá dữ liệu cũ trong bảng master_mapping trước khi đẩy dữ liệu mới
  try {
    supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE + "?id=gt.0", {
      method: "delete"
    });
    Logger.log("Đã làm sạch bảng master_mapping trong Supabase.");
  } catch(e) {
    Logger.log("Làm sạch bảng master_mapping ghi chú: " + e.message);
  }

  const records = [];
  const counts = {
    pantone: 0,
    model: 0,
    customer: 0,
    separator: 0,
    orderType: 0,
    division: 0,
    stage: 0,
    divide: 0,
    replacementType: 0,
    sequence: 0
  };

  // Hàm tạo bản ghi chuẩn với đầy đủ tất cả các trường để tránh lỗi PostgREST PGRST102
  function createMappingRecord_(cat, codeVal, nameVal, shortVal, descVal, sOrder) {
    return {
      category: String(cat || ""),
      code: String(codeVal || ""),
      name: String(nameVal || ""),
      short_name: String(shortVal || ""),
      description: String(descVal || ""),
      sort_order: Number(sOrder) || 0
    };
  }

  values.forEach(function(row, idx) {
    const orderNum = idx + 1;

    // Col A (0): Pantone Code
    const p = String(row[0] || "").trim();
    if (p) {
      records.push(createMappingRecord_("pantone", p, "", "", "", orderNum));
      counts.pantone++;
    }

    // Col B (1): Model Code
    const m = String(row[1] || "").trim();
    if (m) {
      records.push(createMappingRecord_("model", m, "", "", "", orderNum));
      counts.model++;
    }

    // Col C & D (2, 3): Customer Name & Short Name
    const cName = String(row[2] || "").trim();
    const cShort = String(row[3] || "").trim();
    if (cName || cShort) {
      records.push(createMappingRecord_("customer", cName, cName, cShort, "", orderNum));
      counts.customer++;
    }

    // Col E & F (4, 5): Separator & Description
    const sep = String(row[4] || "").trim();
    const sepDesc = String(row[5] || "").trim();
    if (sep || sepDesc) {
      records.push(createMappingRecord_("separator", sep, "", "", sepDesc, orderNum));
      counts.separator++;
    }

    // Col G & H (6, 7): Order Type & Description
    const ot = String(row[6] || "").trim();
    const otDesc = String(row[7] || "").trim();
    if (ot || otDesc) {
      records.push(createMappingRecord_("orderType", ot, "", "", otDesc, orderNum));
      counts.orderType++;
    }

    // Col I (8): Division
    const divCol = String(row[8] || "").trim();
    if (divCol) {
      records.push(createMappingRecord_("division", divCol, "", "", "", orderNum));
      counts.division++;
    }

    // Col J & K (9, 10): Stage & Description
    const stg = String(row[9] || "").trim();
    const stgDesc = String(row[10] || "").trim();
    if (stg || stgDesc) {
      records.push(createMappingRecord_("stage", stg, "", "", stgDesc, orderNum));
      counts.stage++;
    }

    // Col L & M (11, 12): Divide & Description
    const div = String(row[11] || "").trim();
    const divDesc = String(row[12] || "").trim();
    if (div || divDesc) {
      records.push(createMappingRecord_("divide", div, "", "", divDesc, orderNum));
      counts.divide++;
    }

    // Col N & O (13, 14): Replacement Type & Description
    const rep = String(row[13] || "").trim();
    const repDesc = String(row[14] || "").trim();
    if (rep || repDesc) {
      records.push(createMappingRecord_("replacementType", rep, "", "", repDesc, orderNum));
      counts.replacementType++;
    }

    // Col P & Q (15, 16): Sequence & Description
    const seq = String(row[15] || "").trim();
    const seqDesc = String(row[16] || "").trim();
    if (seq || seqDesc) {
      records.push(createMappingRecord_("sequence", seq, "", "", seqDesc, orderNum));
      counts.sequence++;
    }
  });

  Logger.log("Tổng số bản ghi Master Data cần chuyển: " + records.length);

  // Gửi theo từng batch 100 bản ghi để tối ưu tốc độ
  const batchSize = 100;
  let totalMigrated = 0;

  for (let i = 0; i < records.length; i += batchSize) {
    const batch = records.slice(i, i + batchSize);
    supabaseFetch_("/rest/v1/" + SUPABASE_MAPPING_TABLE, {
      method: "post",
      payload: batch,
      headers: { "Prefer": "return=minimal" }
    });
    totalMigrated += batch.length;
    Logger.log("Đã chuyển " + totalMigrated + "/" + records.length + " bản ghi Master Data...");
  }

  Logger.log("=== HOÀN TẤT ĐỒNG BỘ " + totalMigrated + " BẢN GHI MASTER DATA ===");
  return {
    status: true,
    message: "Đồng bộ thành công " + totalMigrated + " bản ghi Master Data từ Google Sheets sang Supabase master_mapping!",
    totalMigrated: totalMigrated,
    counts: counts
  };
}

/**
 * API đồng bộ Master Data từ Frontend Web ERP
 */
function syncMappingFromSheetToSupabaseApi(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    return syncMappingFromSheetToSupabase();
  } catch (err) {
    return { status: false, message: err.message };
  }
}




/**
 * ==============================================================================
 * PHÂN HỆ MATERIAL MANAGEMENT & CP PRODUCTION: SUPABASE INTEGRATION & SYNC
 * Spreadsheet ID: 1s6yIys6hNXeie4WfMsUUtQCT_zQOrs1XGG_7DdnkeBs
 * 13 Sheets:
 *  1. RAW_MATERIAL (gid: 0)
 *  2. RAW_PRICE (gid: 381993394)
 *  3. BOM_S (gid: 246690799)
 *  4. BOM_L (gid: 662407548)
 *  5. BOM_M (gid: 884512318)
 *  6. CPD_ORDER_REQUEST (gid: 262387417)
 *  7. CPD_STOCK (gid: 900313362)
 *  8. CPD_REQUIREMENT (gid: 651964704)
 *  9. CP_MACHINE (gid: 1333458522)
 * 10. CP_PRODUCTION (gid: 1039128977)
 * 11. CP_PLANNING_STAGE (gid: 1165203251)
 * 12. CP_PRODUCTION_PLAN (gid: 1699127853)
 * 13. CP_BARCODE_LOG (gid: 559157386)
 * ==============================================================================
 */

const SUPABASE_CPD_DATABASE_ID = "1s6yIys6hNXeie4WfMsUUtQCT_zQOrs1XGG_7DdnkeBs";

/**
 * Lấy instance Spreadsheet Compound an toàn
 */
function getCompoundSpreadsheetForSync_() {
  try {
    return SpreadsheetApp.openById(SUPABASE_CPD_DATABASE_ID);
  } catch (err) {
    throw new Error("Không thể mở Spreadsheet Compound Database (" + SUPABASE_CPD_DATABASE_ID + "): " + err.message);
  }
}

/**
 * Lấy Sheet theo GID hoặc Tên
 */
function getCompoundSheetByGidOrName_(ss, targetGid, sheetName) {
  if (targetGid !== undefined && targetGid !== null) {
    const sheets = ss.getSheets();
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].getSheetId() === targetGid) {
        return sheets[i];
      }
    }
  }
  return ss.getSheetByName(sheetName);
}

/**
 * 29 kích thước chuẩn và tên cột PostgreSQL tương ứng
 */
const SUPABASE_CPD_SIZE_KEYS = [
  'size_1_160', 'size_1_5_165', 'size_2_170', 'size_2_5_175', 'size_3_180',
  'size_3_5_185', 'size_4_190', 'size_4_5_195', 'size_5_200', 'size_5_5_205',
  'size_6_210', 'size_6_5_215', 'size_7_220', 'size_7_5_225', 'size_8_230',
  'size_8_5_235', 'size_9_240', 'size_9_5_245', 'size_10_250', 'size_10_5_255',
  'size_11_260', 'size_11_5_265', 'size_12_270', 'size_12_5_275', 'size_13_280',
  'size_13_5_285', 'size_14_290', 'size_14_5_295', 'size_15_300'
];

/**
 * Metadata 29 kích thước phục vụ tìm kiếm động cột trong Google Sheets
 */
const SUPABASE_CPD_SIZE_META = [
  { key: 'size_1_160', size: '1', mm: '160' },
  { key: 'size_1_5_165', size: '1.5', mm: '165' },
  { key: 'size_2_170', size: '2', mm: '170' },
  { key: 'size_2_5_175', size: '2.5', mm: '175' },
  { key: 'size_3_180', size: '3', mm: '180' },
  { key: 'size_3_5_185', size: '3.5', mm: '185' },
  { key: 'size_4_190', size: '4', mm: '190' },
  { key: 'size_4_5_195', size: '4.5', mm: '195' },
  { key: 'size_5_200', size: '5', mm: '200' },
  { key: 'size_5_5_205', size: '5.5', mm: '205' },
  { key: 'size_6_210', size: '6', mm: '210' },
  { key: 'size_6_5_215', size: '6.5', mm: '215' },
  { key: 'size_7_220', size: '7', mm: '220' },
  { key: 'size_7_5_225', size: '7.5', mm: '225' },
  { key: 'size_8_230', size: '8', mm: '230' },
  { key: 'size_8_5_235', size: '8.5', mm: '235' },
  { key: 'size_9_240', size: '9', mm: '240' },
  { key: 'size_9_5_245', size: '9.5', mm: '245' },
  { key: 'size_10_250', size: '10', mm: '250' },
  { key: 'size_10_5_255', size: '10.5', mm: '255' },
  { key: 'size_11_260', size: '11', mm: '260' },
  { key: 'size_11_5_265', size: '11.5', mm: '265' },
  { key: 'size_12_270', size: '12', mm: '270' },
  { key: 'size_12_5_275', size: '12.5', mm: '275' },
  { key: 'size_13_280', size: '13', mm: '280' },
  { key: 'size_13_5_285', size: '13.5', mm: '285' },
  { key: 'size_14_290', size: '14', mm: '290' },
  { key: 'size_14_5_295', size: '14.5', mm: '295' },
  { key: 'size_15_300', size: '15', mm: '300' }
];

/**
 * Hàm tìm kiếm vị trí cột linh hoạt theo danh sách ứng viên (candidate aliases)
 */
function findSheetColIndex_(cleanHeaders, candidates) {
  if (!cleanHeaders || cleanHeaders.length === 0) return -1;
  // 1. So khớp chính xác
  for (let i = 0; i < candidates.length; i++) {
    const cand = String(candidates[i] || "").trim().toUpperCase().replace(/[\s_\.\-\/\(\)]/g, "");
    if (!cand) continue;
    for (let c = 0; c < cleanHeaders.length; c++) {
      if (cleanHeaders[c] === cand) return c;
    }
  }
  // 2. So khớp substring chứa
  for (let i = 0; i < candidates.length; i++) {
    const cand = String(candidates[i] || "").trim().toUpperCase().replace(/[\s_\.\-\/\(\)]/g, "");
    if (!cand) continue;
    for (let c = 0; c < cleanHeaders.length; c++) {
      if (cleanHeaders[c] && (cleanHeaders[c].indexOf(cand) !== -1 || cand.indexOf(cleanHeaders[c]) !== -1)) return c;
    }
  }
  return -1;
}

/**
 * Lấy danh sách headers dòng 1 đã làm sạch (bỏ khoảng trắng, dấu phân cách)
 */
function getCleanHeadersFromSheet_(sheet) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < 1) return [];
  const rawHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  return rawHeaders.map(function(h) {
    return String(h || "").trim().toUpperCase().replace(/[\s_\.\-\/\(\)]/g, "");
  });
}

/**
 * Chuẩn hóa ngày an toàn yyyy-MM-dd
 */
function formatCpdIsoDate_(val) {
  if (!val) return "";
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return "";
    return Utilities.formatDate(val, "GMT+7", "yyyy-MM-dd");
  }
  const s = String(val).trim();
  if (!s || s === "-" || s.toLowerCase() === "null") return "";
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const ym = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ym) {
    const mon = String(ym[2]).padStart(2, '0');
    const day = String(ym[3]).padStart(2, '0');
    return ym[1] + "-" + mon + "-" + day;
  }
  const dm = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dm) {
    const day = String(dm[1]).padStart(2, '0');
    const mon = String(dm[2]).padStart(2, '0');
    return dm[3] + "-" + mon + "-" + day;
  }
  try {
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      return Utilities.formatDate(parsed, "GMT+7", "yyyy-MM-dd");
    }
  } catch(e) {}
  return s;
}

/**
 * Helper gửi batch lên PostgREST với chia nhỏ chunks
 */
function sendSupabaseBatchPost_(tableName, records, chunkSize) {
  if (!records || records.length === 0) return 0;
  const chunkLen = chunkSize || 100;
  let sentCount = 0;

  for (let i = 0; i < records.length; i += chunkLen) {
    const chunk = records.slice(i, i + chunkLen);
    supabaseFetch_("/rest/v1/" + tableName, {
      method: "post",
      payload: chunk,
      headers: { "Prefer": "return=minimal" }
    });
    sentCount += chunk.length;
  }
  return sentCount;
}

/**
 * 1. ĐỒNG BỘ RAW_MATERIAL (gid: 0)
 */
function syncRawMaterialToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 0, "RAW_MATERIAL");
  if (!sheet) return { status: false, message: "Sheet RAW_MATERIAL không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "RAW_MATERIAL không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxCode = findSheetColIndex_(cleanHeaders, ["MATERIAL_CODE", "MATERIALCODE", "CODE", "MA_LIEU", "MALIEU"]);
  const idxName = findSheetColIndex_(cleanHeaders, ["MATERIAL_NAME", "MATERIALNAME", "NAME", "TEN_LIEU", "TENLIEU"]);
  const idxCat = findSheetColIndex_(cleanHeaders, ["CATEGORY", "NHOM", "LOAI"]);
  const idxUnit = findSheetColIndex_(cleanHeaders, ["UNIT", "DVT", "DON_VI"]);
  const idxSupp = findSheetColIndex_(cleanHeaders, ["SUPPLIER", "NCC", "NHA_CUNG_CAP"]);
  const idxSpec = findSheetColIndex_(cleanHeaders, ["SPECIFICATION", "SPEC", "QUY_CACH"]);
  const idxMin = findSheetColIndex_(cleanHeaders, ["MIN_STOCK", "MINSTOCK", "TON_TOI_THIEU"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU", "REMARK"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/raw_material?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch raw_material: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const code = idxCode >= 0 ? String(r[idxCode] || "").trim() : "";
    if (!code) return;
    records.push({
      material_code: code,
      material_name: idxName >= 0 ? String(r[idxName] || "").trim() : "",
      category: idxCat >= 0 ? String(r[idxCat] || "").trim() : "",
      unit: idxUnit >= 0 ? String(r[idxUnit] || "KG").trim() : "KG",
      supplier: idxSupp >= 0 ? String(r[idxSupp] || "").trim() : "",
      specification: idxSpec >= 0 ? String(r[idxSpec] || "").trim() : "",
      min_stock: idxMin >= 0 ? (Number(r[idxMin]) || 0) : 0,
      status: idxStatus >= 0 ? String(r[idxStatus] || "ACTIVE").trim().toUpperCase() : "ACTIVE",
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : ""
    });
  });

  const sent = sendSupabaseBatchPost_("raw_material", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi RAW_MATERIAL." };
}

/**
 * 2. ĐỒNG BỘ RAW_PRICE (gid: 381993394)
 */
function syncRawPriceToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 381993394, "RAW_PRICE");
  if (!sheet) return { status: false, message: "Sheet RAW_PRICE không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "RAW_PRICE không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxPId = findSheetColIndex_(cleanHeaders, ["PRICE_ID", "PRICEID", "ID"]);
  const idxCode = findSheetColIndex_(cleanHeaders, ["MATERIAL_CODE", "MATERIALCODE", "CODE", "MA_LIEU"]);
  const idxName = findSheetColIndex_(cleanHeaders, ["MATERIAL_NAME", "MATERIALNAME", "NAME", "TEN_LIEU"]);
  const idxMonth = findSheetColIndex_(cleanHeaders, ["EFFECTIVE_MONTH", "EFFECTIVEMONTH", "MONTH", "THANG", "DATE", "NGAY"]);
  const idxPrice = findSheetColIndex_(cleanHeaders, ["PRICE", "DON_GIA", "GIA"]);
  const idxCurr = findSheetColIndex_(cleanHeaders, ["CURRENCY", "TIEN_TE"]);
  const idxSupp = findSheetColIndex_(cleanHeaders, ["SUPPLIER", "NCC", "NHA_CUNG_CAP"]);
  const idxActive = findSheetColIndex_(cleanHeaders, ["IS_ACTIVE", "ISACTIVE", "ACTIVE", "TRANG_THAI"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["UPDATED_BY", "UPDATEDBY", "USER", "NGUOI_CAP_NHAT"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/raw_price?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch raw_price: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const pId = idxPId >= 0 ? String(r[idxPId] || "").trim() : "";
    const code = idxCode >= 0 ? String(r[idxCode] || "").trim() : "";
    if (!pId && !code) return;

    let effMonth = idxMonth >= 0 ? String(r[idxMonth] || "").trim() : "";
    if (idxMonth >= 0 && r[idxMonth] instanceof Date) effMonth = Utilities.formatDate(r[idxMonth], "GMT+7", "yyyy-MM");
    else if (effMonth.length >= 7) effMonth = effMonth.slice(0, 7);

    records.push({
      price_id: pId || ("PRC-" + code + "-" + effMonth),
      material_code: code,
      material_name: idxName >= 0 ? String(r[idxName] || "").trim() : "",
      effective_month: effMonth,
      price: idxPrice >= 0 ? (Number(r[idxPrice]) || 0) : 0,
      currency: idxCurr >= 0 ? String(r[idxCurr] || "VND").trim() : "VND",
      supplier: idxSupp >= 0 ? String(r[idxSupp] || "").trim() : "",
      is_active: idxActive >= 0 ? String(r[idxActive] || "").toUpperCase() === "TRUE" : true,
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : "",
      updated_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin"
    });
  });

  const sent = sendSupabaseBatchPost_("raw_price", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi RAW_PRICE." };
}

/**
 * 3 & 4. ĐỒNG BỘ BOM_S (gid: 246690799) & BOM_L (gid: 662407548)
 */
function syncBomBatchToSupabase_(sheetName, gid, targetTable) {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, gid, sheetName);
  if (!sheet) return { status: false, message: "Sheet " + sheetName + " không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: sheetName + " không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxBomCode = findSheetColIndex_(cleanHeaders, ["BOM_CODE", "BOMCODE", "CODE"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN", "MAUNGAN"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE", "COLOR_CODE", "COLOR", "MAU"]);
  const idxCpdCode = findSheetColIndex_(cleanHeaders, ["COMPOUND_CODE", "COMPOUNDCODE", "CPD_CODE"]);
  const idxName = findSheetColIndex_(cleanHeaders, ["BOM_NAME", "BOMNAME", "NAME"]);
  const idxVer = findSheetColIndex_(cleanHeaders, ["VERSION", "PHIEN_BAN"]);
  const idxActive = findSheetColIndex_(cleanHeaders, ["IS_ACTIVE", "ISACTIVE", "ACTIVE"]);
  const idxMatCode = findSheetColIndex_(cleanHeaders, ["MATERIAL_CODE", "MATERIALCODE", "MAT_CODE", "RAW_CODE"]);
  const idxMatName = findSheetColIndex_(cleanHeaders, ["MATERIAL_NAME", "MATERIALNAME", "MAT_NAME"]);
  const idxWeight = findSheetColIndex_(cleanHeaders, ["WEIGHT", "KHOI_LUONG", "KG"]);
  const idxPct = findSheetColIndex_(cleanHeaders, ["PERCENTAGE", "PERCENT", "TY_LE", "%"]);
  const idxPrice = findSheetColIndex_(cleanHeaders, ["RAW_PRICE", "RAWPRICE", "PRICE", "DON_GIA"]);
  const idxAmt = findSheetColIndex_(cleanHeaders, ["AMOUNT", "THANH_TIEN"]);
  const idxTotW = findSheetColIndex_(cleanHeaders, ["BATCH_TOTAL_WEIGHT", "TOTAL_WEIGHT", "TONG_KG"]);
  const idxTotCost = findSheetColIndex_(cleanHeaders, ["BATCH_TOTAL_COST", "TOTAL_COST", "TONG_TIEN"]);
  const idxUnitCost = findSheetColIndex_(cleanHeaders, ["UNIT_COST_KG", "UNIT_COST", "GIA_KG"]);
  const idxEffDate = findSheetColIndex_(cleanHeaders, ["EFFECTIVE_DATE", "EFFECTIVEDATE", "DATE", "NGAY_AP_DUNG"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/" + targetTable + "?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch " + targetTable + ": " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const bomCode = idxBomCode >= 0 ? String(r[idxBomCode] || "").trim() : "";
    const matCode = idxMatCode >= 0 ? String(r[idxMatCode] || "").trim() : "";
    if (!bomCode || !matCode) return;

    let effDate = "";
    if (idxEffDate >= 0) {
      if (r[idxEffDate] instanceof Date) effDate = Utilities.formatDate(r[idxEffDate], "GMT+7", "yyyy-MM-dd");
      else effDate = String(r[idxEffDate] || "").trim();
    }

    records.push({
      bom_code: bomCode,
      model_code: idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      compound_code: idxCpdCode >= 0 ? String(r[idxCpdCode] || "").trim() : "",
      bom_name: idxName >= 0 ? String(r[idxName] || "").trim() : "",
      version: idxVer >= 0 ? String(r[idxVer] || "V1.0").trim() : "V1.0",
      is_active: idxActive >= 0 ? String(r[idxActive] || "").toUpperCase() === "TRUE" : true,
      material_code: matCode,
      material_name: idxMatName >= 0 ? String(r[idxMatName] || "").trim() : "",
      weight: idxWeight >= 0 ? (Number(r[idxWeight]) || 0) : 0,
      percentage: idxPct >= 0 ? (Number(r[idxPct]) || 0) : 0,
      raw_price: idxPrice >= 0 ? (Number(r[idxPrice]) || 0) : 0,
      amount: idxAmt >= 0 ? (Number(r[idxAmt]) || 0) : 0,
      batch_total_weight: idxTotW >= 0 ? (Number(r[idxTotW]) || 0) : 0,
      batch_total_cost: idxTotCost >= 0 ? (Number(r[idxTotCost]) || 0) : 0,
      unit_cost_kg: idxUnitCost >= 0 ? (Number(r[idxUnitCost]) || 0) : 0,
      effective_date: effDate,
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : ""
    });
  });

  const sent = sendSupabaseBatchPost_(targetTable, records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi " + sheetName + " sang " + targetTable + "." };
}

function syncBomSToSupabase() {
  return syncBomBatchToSupabase_("BOM_S", 246690799, "bom_s");
}

function syncBomLToSupabase() {
  return syncBomBatchToSupabase_("BOM_L", 662407548, "bom_l");
}

/**
 * 5. ĐỒNG BỘ BOM_M (gid: 884512318)
 */
function syncBomMToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 884512318, "BOM_M");
  if (!sheet) return { status: false, message: "Sheet BOM_M không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "BOM_M không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxCode = findSheetColIndex_(cleanHeaders, ["BOM_M_CODE", "BOMMCODE", "BOM_CODE", "CODE"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN", "MAUNGAN"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["BOM_DATE", "BOMDATE", "DATE", "NGAY"]);
  const idxUnit = findSheetColIndex_(cleanHeaders, ["UNIT", "DVT"]);
  const idxDivide = findSheetColIndex_(cleanHeaders, ["DIVIDE", "PHAN_LOAI", "LOAI"]);
  const idxAvg = findSheetColIndex_(cleanHeaders, ["AVG", "TRUNG_BINH"]);
  const idxVer = findSheetColIndex_(cleanHeaders, ["VERSION", "PHIEN_BAN"]);
  const idxActive = findSheetColIndex_(cleanHeaders, ["IS_ACTIVE", "ISACTIVE", "ACTIVE"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);

  // Tìm vị trí 29 cột size
  const sizeColIndices = SUPABASE_CPD_SIZE_META.map(function(meta, sI) {
    const candidates = [
      "SIZE_" + meta.size.replace('.', '_') + "_" + meta.mm,
      meta.size + "_" + meta.mm,
      meta.size + meta.mm,
      meta.size,
      meta.mm
    ];
    const foundIdx = findSheetColIndex_(cleanHeaders, candidates);
    return foundIdx >= 0 ? foundIdx : (7 + sI);
  });

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/bom_size?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch bom_size: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const code = idxCode >= 0 ? String(r[idxCode] || "").trim() : "";
    if (!code) return;

    let bDate = "";
    if (idxDate >= 0) {
      if (r[idxDate] instanceof Date) bDate = Utilities.formatDate(r[idxDate], "GMT+7", "yyyy-MM-dd");
      else bDate = String(r[idxDate] || "").trim();
    }

    const rec = {
      bom_m_code: code,
      model_code: idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      bom_date: bDate,
      unit: idxUnit >= 0 ? String(r[idxUnit] || "g/pair").trim() : "g/pair",
      divide: idxDivide >= 0 ? String(r[idxDivide] || "Product").trim() : "Product",
      avg: idxAvg >= 0 ? (Number(r[idxAvg]) || 0) : 0
    };

    SUPABASE_CPD_SIZE_META.forEach(function(meta, idx) {
      const colIdx = sizeColIndices[idx];
      rec[meta.key] = colIdx >= 0 ? (Number(r[colIdx]) || 0) : 0;
    });

    rec.version = idxVer >= 0 ? String(r[idxVer] || "V1.0").trim() : "V1.0";
    rec.is_active = idxActive >= 0 ? String(r[idxActive] || "").toUpperCase() === "TRUE" : true;
    rec.note = idxNote >= 0 ? String(r[idxNote] || "").trim() : "";

    records.push(rec);
  });

  const sent = sendSupabaseBatchPost_("bom_size", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi BOM_M." };
}

/**
 * 6. ĐỒNG BỘ CPD_ORDER_REQUEST (gid: 262387417)
 */
function syncCpdOrderRequestToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 262387417, "CPD_ORDER_REQUEST");
  if (!sheet) return { status: false, message: "Sheet CPD_ORDER_REQUEST không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CPD_ORDER_REQUEST không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxId = findSheetColIndex_(cleanHeaders, ["ORDER_REQ_ID", "ORDERREQID", "REQ_ID", "ID"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["REG_DATE", "REGDATE", "ORDER_DATE", "DATE", "NGAY_DK"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE", "COLOR_CODE", "COLOR", "MAU"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN", "MAUNGAN"]);
  const idxFixedEtd = findSheetColIndex_(cleanHeaders, ["FIXED_ETD", "FIXEDETD", "ETD", "DELIVERY_DATE", "NGAY_GH"]);
  const idxType = findSheetColIndex_(cleanHeaders, ["ORDER_TYPE", "ORDERTYPE", "TYPE", "LOAI_DON"]);
  const idxCount = findSheetColIndex_(cleanHeaders, ["REQ_COUNT", "REQCOUNT", "COUNT", "LAN_YEU_CAU"]);
  const idxRatioL = findSheetColIndex_(cleanHeaders, ["BLEND_RATIO_L", "BLENDRATIOL", "RATIO_L", "BLEND_L"]);
  const idxRatioS = findSheetColIndex_(cleanHeaders, ["BLEND_RATIO_S", "BLENDRATIOS", "RATIO_S", "BLEND_S"]);
  const idxLoss = findSheetColIndex_(cleanHeaders, ["LOSS_RATE", "LOSSRATE", "LOSS"]);
  const idxTotal = findSheetColIndex_(cleanHeaders, ["TOTAL_QTY", "TOTALQTY", "TOTAL", "TONG_SL", "QTY"]);
  const idxBatch = findSheetColIndex_(cleanHeaders, ["ODR_BATCH", "ODRBATCH", "BATCH", "DOT"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);

  // 29 size cols
  const sizeColIndices = SUPABASE_CPD_SIZE_META.map(function(meta, sI) {
    const candidates = [
      "SIZE_" + meta.size.replace('.', '_') + "_" + meta.mm,
      meta.size + "_" + meta.mm,
      meta.size + meta.mm,
      meta.size,
      meta.mm
    ];
    const foundIdx = findSheetColIndex_(cleanHeaders, candidates);
    return foundIdx >= 0 ? foundIdx : (12 + sI);
  });

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cpd_order_request?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cpd_order_request: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const id = idxId >= 0 ? String(r[idxId] || "").trim() : "";
    const mCode = idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "";
    if (!id && !mCode) return;

    let rDate = idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "";
    let fEtd = idxFixedEtd >= 0 ? formatCpdIsoDate_(r[idxFixedEtd]) : "";

    const rec = {
      order_req_id: id || ("REQ-" + Date.now()),
      reg_date: rDate,
      model_code: mCode,
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      fixed_etd: fEtd,
      order_type: idxType >= 0 ? String(r[idxType] || "NORMAL").trim() : "NORMAL",
      req_count: idxCount >= 0 ? String(r[idxCount] || "1st").trim() : "1st",
      blend_ratio_l: idxRatioL >= 0 ? (Number(r[idxRatioL]) || 1.0) : 1.0,
      blend_ratio_s: idxRatioS >= 0 ? (Number(r[idxRatioS]) || 1.0) : 1.0,
      loss_rate: idxLoss >= 0 ? (Number(r[idxLoss]) || 15) : 15,
      total_qty: idxTotal >= 0 ? (Number(r[idxTotal]) || 0) : 0
    };

    SUPABASE_CPD_SIZE_META.forEach(function(meta, idx) {
      const colIdx = sizeColIndices[idx];
      rec[meta.key] = colIdx >= 0 ? (Number(r[colIdx]) || 0) : 0;
    });

    rec.odr_batch = idxBatch >= 0 ? String(r[idxBatch] || "LAN 1").trim() : "LAN 1";
    rec.status = idxStatus >= 0 ? String(r[idxStatus] || "OK").trim() : "OK";
    rec.note = idxNote >= 0 ? String(r[idxNote] || "").trim() : "";

    records.push(rec);
  });

  const sent = sendSupabaseBatchPost_("cpd_order_request", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CPD_ORDER_REQUEST." };
}

/**
 * 7. ĐỒNG BỘ CPD_STOCK (gid: 900313362)
 */
function syncCpdStockToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 900313362, "CPD_STOCK");
  if (!sheet) return { status: false, message: "Sheet CPD_STOCK không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CPD_STOCK không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxId = findSheetColIndex_(cleanHeaders, ["STOCK_ID", "STOCKID", "ID"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["REG_DATE", "REGDATE", "DATE", "NGAY"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE", "MAU"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN"]);
  const idxBatch = findSheetColIndex_(cleanHeaders, ["ODR_BATCH", "ODRBATCH", "BATCH", "DOT"]);
  const idxTotM = findSheetColIndex_(cleanHeaders, ["TOTAL_STOCK_M", "STOCK_M"]);
  const idxTotL = findSheetColIndex_(cleanHeaders, ["TOTAL_STOCK_L", "STOCK_L"]);
  const idxTotS = findSheetColIndex_(cleanHeaders, ["TOTAL_STOCK_S", "STOCK_S"]);
  const idxIpM = findSheetColIndex_(cleanHeaders, ["IP_STOCK_M", "IP_M"]);
  const idxIpL = findSheetColIndex_(cleanHeaders, ["IP_STOCK_L", "IP_L"]);
  const idxIpS = findSheetColIndex_(cleanHeaders, ["IP_STOCK_S", "IP_S"]);
  const idxCmpM = findSheetColIndex_(cleanHeaders, ["CMP_STOCK_M", "CMP_M"]);
  const idxCmpL = findSheetColIndex_(cleanHeaders, ["CMP_STOCK_L", "CMP_L"]);
  const idxCmpS = findSheetColIndex_(cleanHeaders, ["CMP_STOCK_S", "CMP_S"]);
  const idxBackM = findSheetColIndex_(cleanHeaders, ["BACKLOG_STOCK_M", "BACKLOG_M"]);
  const idxBackL = findSheetColIndex_(cleanHeaders, ["BACKLOG_STOCK_L", "BACKLOG_L"]);
  const idxBackS = findSheetColIndex_(cleanHeaders, ["BACKLOG_STOCK_S", "BACKLOG_S"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cpd_stock?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cpd_stock: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const id = idxId >= 0 ? String(r[idxId] || "").trim() : "";
    const mCode = idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "";
    if (!id && !mCode) return;

    records.push({
      stock_id: id || ("STK-" + Date.now()),
      reg_date: idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "",
      model_code: mCode,
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      odr_batch: idxBatch >= 0 ? String(r[idxBatch] || "LAN 1").trim() : "LAN 1",
      total_stock_m: idxTotM >= 0 ? (Number(r[idxTotM]) || 0) : 0,
      total_stock_l: idxTotL >= 0 ? (Number(r[idxTotL]) || 0) : 0,
      total_stock_s: idxTotS >= 0 ? (Number(r[idxTotS]) || 0) : 0,
      ip_stock_m: idxIpM >= 0 ? (Number(r[idxIpM]) || 0) : 0,
      ip_stock_l: idxIpL >= 0 ? (Number(r[idxIpL]) || 0) : 0,
      ip_stock_s: idxIpS >= 0 ? (Number(r[idxIpS]) || 0) : 0,
      cmp_stock_m: idxCmpM >= 0 ? (Number(r[idxCmpM]) || 0) : 0,
      cmp_stock_l: idxCmpL >= 0 ? (Number(r[idxCmpL]) || 0) : 0,
      cmp_stock_s: idxCmpS >= 0 ? (Number(r[idxCmpS]) || 0) : 0,
      backlog_stock_m: idxBackM >= 0 ? (Number(r[idxBackM]) || 0) : 0,
      backlog_stock_l: idxBackL >= 0 ? (Number(r[idxBackL]) || 0) : 0,
      backlog_stock_s: idxBackS >= 0 ? (Number(r[idxBackS]) || 0) : 0,
      status: idxStatus >= 0 ? String(r[idxStatus] || "OK").trim() : "OK",
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : ""
    });
  });

  const sent = sendSupabaseBatchPost_("cpd_stock", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CPD_STOCK." };
}

/**
 * 8. ĐỒNG BỘ CPD_REQUIREMENT (gid: 651964704)
 */
function syncCpdRequirementToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 651964704, "CPD_REQUIREMENT");
  if (!sheet) return { status: false, message: "Sheet CPD_REQUIREMENT không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CPD_REQUIREMENT không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxCalcId = findSheetColIndex_(cleanHeaders, ["REQ_CALC_ID", "REQCALCID", "CALC_ID", "CALCID", "ID"]);
  const idxSlip = findSheetColIndex_(cleanHeaders, ["SLIP_NO", "SLIPNO", "REQ_CALC_ID", "ORDER_REQ_ID", "ORDER_ID"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["REG_DATE", "REGDATE", "ORDER_DATE", "DATE", "NGAY_DK"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE", "COLOR_CODE", "COLOR", "MAU"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN", "MAUNGAN", "COLOR_SEPARATOR"]);
  const idxFixedEtd = findSheetColIndex_(cleanHeaders, ["FIXED_ETD", "FIXEDETD", "FIXED_CP_ETD", "ETD", "DELIVERY_DATE", "NGAY_GH", "NGAYGH"]);
  const idxCpEtd = findSheetColIndex_(cleanHeaders, ["CP_ETD", "CPETD", "FIXED_ETD", "ETD"]);
  const idxType = findSheetColIndex_(cleanHeaders, ["ORDER_TYPE", "ORDERTYPE", "TYPE", "LOAI_DON"]);
  const idxCount = findSheetColIndex_(cleanHeaders, ["REQ_COUNT", "REQCOUNT", "COUNT", "LAN_YEU_CAU"]);
  const idxPrs = findSheetColIndex_(cleanHeaders, ["TOTAL_PRS", "TOTALPRS", "PRS", "TONG_DOI"]);
  const idxReqMat = findSheetColIndex_(cleanHeaders, ["REQ_MATERIAL_KG", "REQMATERIALKG", "REQ_KG", "MATERIAL_KG"]);
  const idxUsage = findSheetColIndex_(cleanHeaders, ["USAGE_G_PAIR", "USAGEGPAIR", "USAGE", "G_PAIR"]);
  const idxBlendL = findSheetColIndex_(cleanHeaders, ["BLEND_L", "BLENDL", "RATIO_L"]);
  const idxBlendS = findSheetColIndex_(cleanHeaders, ["BLEND_S", "BLENDS", "RATIO_S"]);
  const idxInvM = findSheetColIndex_(cleanHeaders, ["INV_M", "INVM", "STOCK_M"]);
  const idxInvL = findSheetColIndex_(cleanHeaders, ["INV_L", "INVL", "STOCK_L"]);
  const idxInvS = findSheetColIndex_(cleanHeaders, ["INV_S", "INVS", "STOCK_S"]);
  const idxShortL = findSheetColIndex_(cleanHeaders, ["SHORTAGE_L", "SHORTAGEL"]);
  const idxShortS = findSheetColIndex_(cleanHeaders, ["SHORTAGE_S", "SHORTAGES"]);
  const idxLoss = findSheetColIndex_(cleanHeaders, ["LOSS_RATE", "LOSSRATE", "LOSS"]);
  const idxNetTot = findSheetColIndex_(cleanHeaders, ["NET_TOTAL_KG", "NETTOTALKG", "TOTAL_NET_KG", "TOTALNETKG", "REQ_MATERIAL_KG", "TOTAL_KG"]);
  const idxNetL = findSheetColIndex_(cleanHeaders, ["NET_L_KG", "NETLKG", "NET_L", "SHORTAGE_L", "L_KG"]);
  const idxNetS = findSheetColIndex_(cleanHeaders, ["NET_S_KG", "NETSKG", "NET_S", "SHORTAGE_S", "S_KG"]);
  const idxDesc = findSheetColIndex_(cleanHeaders, ["DESCRIPTION", "DESC", "GHI_CHU", "NOTE"]);
  const idxBatch = findSheetColIndex_(cleanHeaders, ["ODR_BATCH", "ODRBATCH", "BATCH", "DOT"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cpd_requirement?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cpd_requirement: " + e.message);
  }

  const records = [];
  values.forEach(function(r, idx) {
    const slipVal = idxSlip >= 0 ? String(r[idxSlip] || "").trim() : "";
    const calcVal = idxCalcId >= 0 ? String(r[idxCalcId] || "").trim() : "";
    const mCode = idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "";

    // Bỏ qua dòng trống
    if (!slipVal && !calcVal && !mCode) return;

    const reqCalcId = calcVal || (slipVal ? (slipVal + "-" + (idx + 1)) : ("CALC-" + Date.now() + "-" + idx));
    const slipNo = slipVal || reqCalcId;

    records.push({
      req_calc_id: reqCalcId,
      slip_no: slipNo,
      reg_date: idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "",
      model_code: mCode,
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      fixed_etd: idxFixedEtd >= 0 ? formatCpdIsoDate_(r[idxFixedEtd]) : "",
      cp_etd: idxCpEtd >= 0 ? formatCpdIsoDate_(r[idxCpEtd]) : "",
      order_type: idxType >= 0 ? String(r[idxType] || "NORMAL").trim() : "NORMAL",
      req_count: idxCount >= 0 ? String(r[idxCount] || "1st").trim() : "1st",
      total_prs: idxPrs >= 0 ? (Number(r[idxPrs]) || 0) : 0,
      req_material_kg: idxReqMat >= 0 ? (Number(r[idxReqMat]) || 0) : 0,
      usage_g_pair: idxUsage >= 0 ? (Number(r[idxUsage]) || 0) : 0,
      blend_l: idxBlendL >= 0 ? (Number(r[idxBlendL]) || 1.0) : 1.0,
      blend_s: idxBlendS >= 0 ? (Number(r[idxBlendS]) || 1.0) : 1.0,
      inv_m: idxInvM >= 0 ? (Number(r[idxInvM]) || 0) : 0,
      inv_l: idxInvL >= 0 ? (Number(r[idxInvL]) || 0) : 0,
      inv_s: idxInvS >= 0 ? (Number(r[idxInvS]) || 0) : 0,
      shortage_l: idxShortL >= 0 ? (Number(r[idxShortL]) || 0) : 0,
      shortage_s: idxShortS >= 0 ? (Number(r[idxShortS]) || 0) : 0,
      loss_rate: idxLoss >= 0 ? (Number(r[idxLoss]) || 15) : 15,
      net_total_kg: idxNetTot >= 0 ? (Number(r[idxNetTot]) || 0) : 0,
      net_l_kg: idxNetL >= 0 ? (Number(r[idxNetL]) || 0) : 0,
      net_s_kg: idxNetS >= 0 ? (Number(r[idxNetS]) || 0) : 0,
      description: idxDesc >= 0 ? String(r[idxDesc] || "").trim() : "",
      odr_batch: idxBatch >= 0 ? String(r[idxBatch] || "LAN 1").trim() : "LAN 1",
      status: idxStatus >= 0 ? String(r[idxStatus] || "CONFIRMED").trim() : "CONFIRMED"
    });
  });

  const sent = sendSupabaseBatchPost_("cpd_requirement", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CPD_REQUIREMENT." };
}

/**
 * 9. ĐỒNG BỘ CP_MACHINE (gid: 1333458522)
 */
function syncCpMachineToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 1333458522, "CP_MACHINE");
  if (!sheet) return { status: false, message: "Sheet CP_MACHINE không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CP_MACHINE không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxId = findSheetColIndex_(cleanHeaders, ["MACHINE_ID", "MACHINEID", "ID", "MA_MAY"]);
  const idxName = findSheetColIndex_(cleanHeaders, ["MACHINE_NAME", "MACHINENAME", "NAME", "TEN_MAY"]);
  const idxType = findSheetColIndex_(cleanHeaders, ["MACHINE_TYPE", "MACHINETYPE", "TYPE", "LOAI_MAY"]);
  const idxCap = findSheetColIndex_(cleanHeaders, ["CAPACITY_L", "CAPACITYL", "CAPACITY", "DUNG_TICH"]);
  const idxSize = findSheetColIndex_(cleanHeaders, ["RUNNING_SIZE", "RUNNINGSIZE", "SIZE"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cp_machine?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cp_machine: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const id = idxId >= 0 ? String(r[idxId] || "").trim() : "";
    if (!id) return;

    records.push({
      machine_id: id,
      machine_name: idxName >= 0 ? String(r[idxName] || "").trim() : "",
      machine_type: idxType >= 0 ? String(r[idxType] || "").trim() : "",
      capacity_l: idxCap >= 0 ? (Number(r[idxCap]) || 0) : 0,
      running_size: idxSize >= 0 ? String(r[idxSize] || "").trim() : "",
      status: idxStatus >= 0 ? String(r[idxStatus] || "ACTIVE").trim().toUpperCase() : "ACTIVE",
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : ""
    });
  });

  const sent = sendSupabaseBatchPost_("cp_machine", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CP_MACHINE." };
}

/**
 * 10. ĐỒNG BỘ CP_PRODUCTION (gid: 1039128977)
 */
function syncCpProductionTableToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 1039128977, "CP_PRODUCTION");
  if (!sheet) return { status: false, message: "Sheet CP_PRODUCTION không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CP_PRODUCTION không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxRec = findSheetColIndex_(cleanHeaders, ["RECORD_ID", "RECORDID", "ID"]);
  const idxSlip = findSheetColIndex_(cleanHeaders, ["SLIP_NO", "SLIPNO", "SLIP", "ORDER_ID"]);
  const idxPlan = findSheetColIndex_(cleanHeaders, ["PLAN_ID", "PLANID"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["PROD_DATE", "PRODDATE", "DATE", "NGAY_SX"]);
  const idxShift = findSheetColIndex_(cleanHeaders, ["SHIFT", "CA", "CA_LAM"]);
  const idxMId = findSheetColIndex_(cleanHeaders, ["MACHINE_ID", "MACHINEID", "MA_MAY"]);
  const idxMName = findSheetColIndex_(cleanHeaders, ["MACHINE_NAME", "MACHINENAME", "TEN_MAY"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE", "MAU"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN"]);
  const idxBatchL = findSheetColIndex_(cleanHeaders, ["BATCH_L_QTY", "BATCH_L", "ME_L"]);
  const idxBatchS = findSheetColIndex_(cleanHeaders, ["BATCH_S_QTY", "BATCH_S", "ME_S"]);
  const idxWeightL = findSheetColIndex_(cleanHeaders, ["WEIGHT_L_KG", "WEIGHT_L", "KG_L"]);
  const idxWeightS = findSheetColIndex_(cleanHeaders, ["WEIGHT_S_KG", "WEIGHT_S", "KG_S"]);
  const idxTotBatch = findSheetColIndex_(cleanHeaders, ["TOTAL_BATCH_QTY", "TOTAL_BATCH", "TONG_ME"]);
  const idxTotWeight = findSheetColIndex_(cleanHeaders, ["TOTAL_WEIGHT_KG", "TOTAL_WEIGHT", "TONG_KG"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);
  const idxCreatedBy = findSheetColIndex_(cleanHeaders, ["CREATED_BY", "CREATEDBY", "NGUOI_TAO", "USER"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cp_production?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cp_production: " + e.message);
  }

  const records = [];
  values.forEach(function(r, idx) {
    const recId = idxRec >= 0 ? String(r[idxRec] || "").trim() : "";
    const mCode = idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "";
    if (!recId && !mCode) return;

    records.push({
      record_id: recId || ("CPREC-" + Date.now() + "-" + idx),
      slip_no: idxSlip >= 0 ? String(r[idxSlip] || "").trim() : "",
      plan_id: idxPlan >= 0 ? String(r[idxPlan] || "").trim() : "",
      prod_date: idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "",
      shift: idxShift >= 0 ? String(r[idxShift] || "SHIFT_A").trim() : "SHIFT_A",
      machine_id: idxMId >= 0 ? String(r[idxMId] || "").trim() : "",
      machine_name: idxMName >= 0 ? String(r[idxMName] || "").trim() : "",
      model_code: mCode,
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      batch_l_qty: idxBatchL >= 0 ? (Number(r[idxBatchL]) || 0) : 0,
      batch_s_qty: idxBatchS >= 0 ? (Number(r[idxBatchS]) || 0) : 0,
      weight_l_kg: idxWeightL >= 0 ? (Number(r[idxWeightL]) || 0) : 0,
      weight_s_kg: idxWeightS >= 0 ? (Number(r[idxWeightS]) || 0) : 0,
      total_batch_qty: idxTotBatch >= 0 ? (Number(r[idxTotBatch]) || 0) : 0,
      total_weight_kg: idxTotWeight >= 0 ? (Number(r[idxTotWeight]) || 0) : 0,
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : "",
      created_by: idxCreatedBy >= 0 ? String(r[idxCreatedBy] || "Admin").trim() : "Admin"
    });
  });

  const sent = sendSupabaseBatchPost_("cp_production", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CP_PRODUCTION." };
}

/**
 * 11. ĐỒNG BỘ CP_PLANNING_STAGE (gid: 1165203251)
 */
function syncCpPlanningStageToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 1165203251, "CP_PLANNING_STAGE");
  if (!sheet) return { status: false, message: "Sheet CP_PLANNING_STAGE không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CP_PLANNING_STAGE không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxSlip = findSheetColIndex_(cleanHeaders, ["SLIP_NO", "SLIPNO", "SLIP", "ID"]);
  const idxStage = findSheetColIndex_(cleanHeaders, ["STAGE", "STATUS", "TRANG_THAI"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["UPDATED_BY", "UPDATEDBY", "USER", "NGUOI_CAP_NHAT"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cp_planning_stage?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cp_planning_stage: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const slip = idxSlip >= 0 ? String(r[idxSlip] || "").trim() : "";
    if (!slip) return;

    records.push({
      slip_no: slip,
      stage: idxStage >= 0 ? String(r[idxStage] || "PRD").trim().toUpperCase() : "PRD",
      updated_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin",
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : ""
    });
  });

  const sent = sendSupabaseBatchPost_("cp_planning_stage", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CP_PLANNING_STAGE." };
}

/**
 * 12. ĐỒNG BỘ CP_PRODUCTION_PLAN (gid: 1699127853)
 */
function syncCpProductionPlanToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 1699127853, "CP_PRODUCTION_PLAN");
  if (!sheet) return { status: false, message: "Sheet CP_PRODUCTION_PLAN không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CP_PRODUCTION_PLAN không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxPlanId = findSheetColIndex_(cleanHeaders, ["PLAN_ID", "PLANID", "ID"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["PLAN_DATE", "PLANDATE", "DATE", "NGAY_KH"]);
  const idxShift = findSheetColIndex_(cleanHeaders, ["SHIFT", "CA", "CA_LAM"]);
  const idxRound = findSheetColIndex_(cleanHeaders, ["ROUND_NO", "ROUNDNO", "ROUND", "DOT"]);
  const idxMId = findSheetColIndex_(cleanHeaders, ["MACHINE_ID", "MACHINEID", "MA_MAY"]);
  const idxMName = findSheetColIndex_(cleanHeaders, ["MACHINE_NAME", "MACHINENAME", "TEN_MAY"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE", "MAU"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN"]);
  const idxSlips = findSheetColIndex_(cleanHeaders, ["SLIP_NOS", "SLIPNOS", "SLIPS", "SLIP_NO", "SLIPNO"]);
  const idxFixedEtd = findSheetColIndex_(cleanHeaders, ["FIXED_ETD", "FIXEDETD", "ETD", "DELIVERY_DATE", "NGAY_GH"]);
  const idxBatchType = findSheetColIndex_(cleanHeaders, ["BATCH_TYPE", "BATCHTYPE", "SIZE"]);
  const idxBatchL = findSheetColIndex_(cleanHeaders, ["PLAN_BATCH_L", "BATCH_L"]);
  const idxBatchS = findSheetColIndex_(cleanHeaders, ["PLAN_BATCH_S", "BATCH_S"]);
  const idxWeight = findSheetColIndex_(cleanHeaders, ["PLAN_WEIGHT_KG", "PLAN_WEIGHT", "WEIGHT_KG"]);
  const idxPriority = findSheetColIndex_(cleanHeaders, ["PRIORITY", "UU_TIEN"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);
  const idxCreatedBy = findSheetColIndex_(cleanHeaders, ["CREATED_BY", "CREATEDBY", "NGUOI_TAO", "USER"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cp_production_plan?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cp_production_plan: " + e.message);
  }

  const records = [];
  values.forEach(function(r, idx) {
    const pId = idxPlanId >= 0 ? String(r[idxPlanId] || "").trim() : "";
    const mCode = idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "";
    if (!pId && !mCode) return;

    records.push({
      plan_id: pId || ("PLAN-" + Date.now() + "-" + idx),
      plan_date: idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "",
      shift: idxShift >= 0 ? String(r[idxShift] || "SHIFT_A").trim() : "SHIFT_A",
      round_no: idxRound >= 0 ? String(r[idxRound] || "").trim() : "",
      machine_id: idxMId >= 0 ? String(r[idxMId] || "").trim() : "",
      machine_name: idxMName >= 0 ? String(r[idxMName] || "").trim() : "",
      model_code: mCode,
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      slip_nos: idxSlips >= 0 ? String(r[idxSlips] || "").trim() : "",
      fixed_etd: idxFixedEtd >= 0 ? formatCpdIsoDate_(r[idxFixedEtd]) : "",
      batch_type: idxBatchType >= 0 ? String(r[idxBatchType] || "L").trim() : "L",
      plan_batch_l: idxBatchL >= 0 ? (Number(r[idxBatchL]) || 0) : 0,
      plan_batch_s: idxBatchS >= 0 ? (Number(r[idxBatchS]) || 0) : 0,
      plan_weight_kg: idxWeight >= 0 ? (Number(r[idxWeight]) || 0) : 0,
      priority: idxPriority >= 0 ? (Number(r[idxPriority]) || 1) : 1,
      status: idxStatus >= 0 ? String(r[idxStatus] || "PENDING").trim().toUpperCase() : "PENDING",
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : "",
      created_by: idxCreatedBy >= 0 ? String(r[idxCreatedBy] || "Admin").trim() : "Admin"
    });
  });

  const sent = sendSupabaseBatchPost_("cp_production_plan", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CP_PRODUCTION_PLAN." };
}

/**
 * 13. ĐỒNG BỘ CP_BARCODE_LOG (gid: 559157386)
 */
function syncCpBarcodeLogToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getCompoundSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 559157386, "CP_BARCODE_LOG");
  if (!sheet) return { status: false, message: "Sheet CP_BARCODE_LOG không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "CP_BARCODE_LOG không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxBarcode = findSheetColIndex_(cleanHeaders, ["BARCODE", "BARCODE_ID", "CODE", "TEM"]);
  const idxPlan = findSheetColIndex_(cleanHeaders, ["PLAN_ID", "PLANID"]);
  const idxSlip = findSheetColIndex_(cleanHeaders, ["SLIP_NO", "SLIPNO", "SLIP"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE", "MAU"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN"]);
  const idxBatchType = findSheetColIndex_(cleanHeaders, ["BATCH_TYPE", "BATCHTYPE", "SIZE"]);
  const idxBatchNo = findSheetColIndex_(cleanHeaders, ["BATCH_NO", "BATCHNO", "SO_ME"]);
  const idxMName = findSheetColIndex_(cleanHeaders, ["MACHINE_NAME", "MACHINENAME", "TEN_MAY", "MACHINE_ID"]);
  const idxShift = findSheetColIndex_(cleanHeaders, ["SHIFT", "CA"]);
  const idxWeight = findSheetColIndex_(cleanHeaders, ["WEIGHT_KG", "WEIGHT", "KG"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["PROD_DATE", "PRODDATE", "DATE", "NGAY_SX"]);
  const idxCodeType = findSheetColIndex_(cleanHeaders, ["CODE_TYPE", "CODETYPE", "TYPE"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["SCAN_STATUS", "SCANSTATUS", "STATUS", "TRANG_THAI"]);
  const idxScannedBy = findSheetColIndex_(cleanHeaders, ["SCANNED_BY", "SCANNEDBY"]);
  const idxCreatedBy = findSheetColIndex_(cleanHeaders, ["CREATED_BY", "CREATEDBY", "USER"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/cp_barcode_log?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch cp_barcode_log: " + e.message);
  }

  const records = [];
  values.forEach(function(r) {
    const code = idxBarcode >= 0 ? String(r[idxBarcode] || "").trim() : "";
    if (!code) return;

    records.push({
      barcode: code,
      plan_id: idxPlan >= 0 ? String(r[idxPlan] || "").trim() : "",
      slip_no: idxSlip >= 0 ? String(r[idxSlip] || "").trim() : "",
      model_code: idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "",
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      batch_type: idxBatchType >= 0 ? String(r[idxBatchType] || "").trim() : "",
      batch_no: idxBatchNo >= 0 ? String(r[idxBatchNo] || "").trim() : "",
      machine_name: idxMName >= 0 ? String(r[idxMName] || "").trim() : "",
      shift: idxShift >= 0 ? String(r[idxShift] || "").trim() : "",
      weight_kg: idxWeight >= 0 ? (Number(r[idxWeight]) || 0) : 0,
      prod_date: idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "",
      code_type: idxCodeType >= 0 ? String(r[idxCodeType] || "CP").trim() : "CP",
      scan_status: idxStatus >= 0 ? String(r[idxStatus] || "SCANNED").trim().toUpperCase() : "SCANNED",
      scanned_by: idxScannedBy >= 0 ? String(r[idxScannedBy] || "").trim() : "",
      created_by: idxCreatedBy >= 0 ? String(r[idxCreatedBy] || "Admin").trim() : "Admin"
    });
  });

  const sent = sendSupabaseBatchPost_("cp_barcode_log", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi CP_BARCODE_LOG." };
}

/**
 * ==============================================================================
 * HÀM MASTER ĐỒNG BỘ TỔNG HỢP (MATERIAL MANAGEMENT & CP PRODUCTION)
 * ==============================================================================
 */

/**
 * Đồng bộ toàn bộ 8 bảng thuộc Material Management (Compound & BOM, Order Request, Stock, Requirement)
 */
function syncMaterialManagementToSupabase() {
  Logger.log("=== BẮT ĐẦU ĐỒNG BỘ MATERIAL MANAGEMENT SANG SUPABASE ===");
  const results = {};
  let totalCount = 0;

  try {
    results.rawMaterial = syncRawMaterialToSupabase();
    totalCount += (results.rawMaterial.count || 0);
  } catch (e) {
    results.rawMaterial = { status: false, message: e.message };
  }

  try {
    results.rawPrice = syncRawPriceToSupabase();
    totalCount += (results.rawPrice.count || 0);
  } catch (e) {
    results.rawPrice = { status: false, message: e.message };
  }

  try {
    results.bomS = syncBomSToSupabase();
    totalCount += (results.bomS.count || 0);
  } catch (e) {
    results.bomS = { status: false, message: e.message };
  }

  try {
    results.bomL = syncBomLToSupabase();
    totalCount += (results.bomL.count || 0);
  } catch (e) {
    results.bomL = { status: false, message: e.message };
  }

  try {
    results.bomM = syncBomMToSupabase();
    totalCount += (results.bomM.count || 0);
  } catch (e) {
    results.bomM = { status: false, message: e.message };
  }

  try {
    results.cpdOrderRequest = syncCpdOrderRequestToSupabase();
    totalCount += (results.cpdOrderRequest.count || 0);
  } catch (e) {
    results.cpdOrderRequest = { status: false, message: e.message };
  }

  try {
    results.cpdStock = syncCpdStockToSupabase();
    totalCount += (results.cpdStock.count || 0);
  } catch (e) {
    results.cpdStock = { status: false, message: e.message };
  }

  try {
    results.cpdRequirement = syncCpdRequirementToSupabase();
    totalCount += (results.cpdRequirement.count || 0);
  } catch (e) {
    results.cpdRequirement = { status: false, message: e.message };
  }

  Logger.log("=== KẾT THÚC ĐỒNG BỘ MATERIAL MANAGEMENT: TỔNG " + totalCount + " BẢN GHI ===");
  return {
    status: true,
    totalCount: totalCount,
    details: results,
    message: "Đồng bộ thành công " + totalCount + " bản ghi của 8 bảng Material Management sang Supabase!"
  };
}

/**
 * Đồng bộ toàn bộ bảng thuộc CP Production (bao gồm cả CPD_REQUIREMENT để phục vụ Job Sheets & Tiến độ)
 */
function syncCpProductionToSupabase() {
  Logger.log("=== BẮT ĐẦU ĐỒNG BỘ CP PRODUCTION SANG SUPABASE ===");
  const results = {};
  let totalCount = 0;

  // 1. Đồng bộ CPD_REQUIREMENT trước để làm nguồn đơn cho Production Planning & Progress
  try {
    results.cpdRequirement = syncCpdRequirementToSupabase();
    totalCount += (results.cpdRequirement.count || 0);
  } catch (e) {
    results.cpdRequirement = { status: false, message: e.message };
  }

  // 2. CP_MACHINE
  try {
    results.cpMachine = syncCpMachineToSupabase();
    totalCount += (results.cpMachine.count || 0);
  } catch (e) {
    results.cpMachine = { status: false, message: e.message };
  }

  // 3. CP_PRODUCTION
  try {
    results.cpProduction = syncCpProductionTableToSupabase();
    totalCount += (results.cpProduction.count || 0);
  } catch (e) {
    results.cpProduction = { status: false, message: e.message };
  }

  // 4. CP_PLANNING_STAGE
  try {
    results.cpPlanningStage = syncCpPlanningStageToSupabase();
    totalCount += (results.cpPlanningStage.count || 0);
  } catch (e) {
    results.cpPlanningStage = { status: false, message: e.message };
  }

  // 5. CP_PRODUCTION_PLAN
  try {
    results.cpProductionPlan = syncCpProductionPlanToSupabase();
    totalCount += (results.cpProductionPlan.count || 0);
  } catch (e) {
    results.cpProductionPlan = { status: false, message: e.message };
  }

  // 6. CP_BARCODE_LOG
  try {
    results.cpBarcodeLog = syncCpBarcodeLogToSupabase();
    totalCount += (results.cpBarcodeLog.count || 0);
  } catch (e) {
    results.cpBarcodeLog = { status: false, message: e.message };
  }

  Logger.log("=== KẾT THÚC ĐỒNG BỘ CP PRODUCTION: TỔNG " + totalCount + " BẢN GHI ===");
  return {
    status: true,
    totalCount: totalCount,
    details: results,
    message: "Đồng bộ thành công " + totalCount + " bản ghi của các bảng CP Production và Đơn Hàng Liệu sang Supabase!"
  };
}

/**
 * Đồng bộ toàn bộ 13 bảng từ Spreadsheet 1s6yIys6hNXeie4WfMsUUtQCT_zQOrs1XGG_7DdnkeBs
 */
function syncAllCompoundDatabaseToSupabase() {
  const rMat = syncMaterialManagementToSupabase();
  const rCp = syncCpProductionToSupabase();
  const total = (rMat.totalCount || 0) + (rCp.totalCount || 0);
  return {
    status: true,
    totalCount: total,
    materialManagement: rMat,
    cpProduction: rCp,
    message: "Đồng bộ thành công toàn bộ 13 bảng (" + total + " bản ghi) sang Supabase!"
  };
}

/**
 * API đồng bộ Material Management gọi từ Frontend Web ERP
 */
function syncMaterialManagementToSupabaseApi(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    return syncMaterialManagementToSupabase();
  } catch (err) {
    return { status: false, message: err.message };
  }
}

/**
 * API đồng bộ Raw Material Production (CP) gọi từ Frontend Web ERP
 */
function syncCpProductionToSupabaseApi(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    return syncCpProductionToSupabase();
  } catch (err) {
    return { status: false, message: err.message };
  }
}

/**
 * API đồng bộ toàn bộ 13 bảng gọi từ Frontend Web ERP
 */
function syncAllCompoundDatabaseApi(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    return syncAllCompoundDatabaseToSupabase();
  } catch (err) {
    return { status: false, message: err.message };
  }
}

// ==============================================================================
// ĐỒNG BỘ MODULE IP SOLE MOLDING (8 BẢNG) SANG SUPABASE CLOUD
// Spreadsheet ID: 15XJUA3xLY6zrlnxr7kl43ItwZPiv_qkj1qb6xCaBzbs
// ==============================================================================

function getIpProductionSpreadsheetForSync_() {
  const fileId = "15XJUA3xLY6zrlnxr7kl43ItwZPiv_qkj1qb6xCaBzbs";
  return SpreadsheetApp.openById(fileId);
}

/**
 * 1. Đồng bộ IP_PRODUCTION (gid: 929672385)
 */
function syncIpProductionTableToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 929672385, "IP_PRODUCTION");
  if (!sheet) return { status: false, message: "Sheet IP_PRODUCTION không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_PRODUCTION không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxNo = findSheetColIndex_(cleanHeaders, ["NO", "STT"]);
  const idxRec = findSheetColIndex_(cleanHeaders, ["RECORD_ID", "RECORDID", "ID"]);
  const idxPlanCode = findSheetColIndex_(cleanHeaders, ["PLANNING_CODE", "PLANNINGCODE", "PLANNING"]);
  const idxOrderType = findSheetColIndex_(cleanHeaders, ["ORDER_TYPE", "ORDERTYPE", "TYPE"]);
  const idxDiv = findSheetColIndex_(cleanHeaders, ["DIVISION", "DIV", "IP"]);
  const idxStage = findSheetColIndex_(cleanHeaders, ["STAGE", "STATUS", "TRANG_THAI"]);
  const idxCust = findSheetColIndex_(cleanHeaders, ["CUSTOMER_NAME", "CUSTOMERNAME", "CUSTOMER"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP", "MAU_NGAN"]);
  const idxEtd = findSheetColIndex_(cleanHeaders, ["FIXED_ETD", "FIXEDETD", "ETD"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["PRODUCT_DATE", "PRODUCTDATE", "NGAY_SX", "PROD_DATE"]);
  const idxShift = findSheetColIndex_(cleanHeaders, ["SHIFT", "CA", "CA_LAM"]);
  const idxMachine = findSheetColIndex_(cleanHeaders, ["MACHINE_NAME", "MACHINENAME", "MACHINE", "MAY"]);
  const idxPlanId = findSheetColIndex_(cleanHeaders, ["PLAN_ID", "PLANID"]);
  const idxTotal = findSheetColIndex_(cleanHeaders, ["TOTAL", "TONG"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["CREATED_BY", "CREATEDBY", "USER"]);

  const sizeCols = {};
  for (let s = 1; s <= 15; s += 0.5) {
    const sStr = String(s);
    const sClean = sStr.replace('.', '_');
    const idx = findSheetColIndex_(cleanHeaders, ["SIZE" + sClean, "SIZE" + sStr, sClean, sStr]);
    if (idx >= 0) sizeCols[sStr] = idx;
  }

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_production?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_production: " + e.message);
  }

  const records = [];
  values.forEach(function(r, idx) {
    const pCode = idxPlanCode >= 0 ? String(r[idxPlanCode] || "").trim() : "";
    const mCode = idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "";
    if (!pCode && !mCode) return;

    const rowObj = {
      no: idxNo >= 0 ? (Number(r[idxNo]) || (idx + 1)) : (idx + 1),
      record_id: idxRec >= 0 ? String(r[idxRec] || "").trim() : ("IPREC-" + Date.now() + "-" + (idx + 1)),
      planning_code: pCode,
      order_type: idxOrderType >= 0 ? String(r[idxOrderType] || "Normal").trim() : "Normal",
      division: idxDiv >= 0 ? String(r[idxDiv] || "IP").trim() : "IP",
      stage: idxStage >= 0 ? String(r[idxStage] || "PRD").trim().toUpperCase() : "PRD",
      customer_name: idxCust >= 0 ? String(r[idxCust] || "").trim() : "",
      model_code: mCode,
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      fixed_etd: idxEtd >= 0 ? formatCpdIsoDate_(r[idxEtd]) : "",
      product_date: idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "",
      shift: idxShift >= 0 ? String(r[idxShift] || "Ca A").trim() : "Ca A",
      machine_name: idxMachine >= 0 ? String(r[idxMachine] || "").trim() : "",
      plan_id: idxPlanId >= 0 ? String(r[idxPlanId] || "").trim() : "",
      total: idxTotal >= 0 ? (Number(r[idxTotal]) || 0) : 0,
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : "",
      created_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin"
    };

    for (let s = 1; s <= 15; s += 0.5) {
      const sStr = String(s);
      const colName = "size_" + sStr.replace('.', '_');
      rowObj[colName] = (sizeCols[sStr] !== undefined && sizeCols[sStr] >= 0) ? (Number(r[sizeCols[sStr]]) || 0) : 0;
    }

    records.push(rowObj);
  });

  const sent = sendSupabaseBatchPost_("ip_production", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_PRODUCTION." };
}

/**
 * 2. Đồng bộ IP_PLANNING_STAGE (gid: 1865643772)
 */
function syncIpPlanningStageToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 1865643772, "IP_PLANNING_STAGE");
  if (!sheet) return { status: false, message: "Sheet IP_PLANNING_STAGE không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_PLANNING_STAGE không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxPlan = findSheetColIndex_(cleanHeaders, ["PLANNING_CODE", "PLANNINGCODE", "PLANNING", "ID"]);
  const idxStage = findSheetColIndex_(cleanHeaders, ["STAGE", "STATUS", "TRANG_THAI"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["UPDATED_BY", "UPDATEDBY", "USER"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_planning_stage?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_planning_stage: " + e.message);
  }

  const records = [];
  const seen = new Set();
  values.forEach(function(r) {
    const pc = idxPlan >= 0 ? String(r[idxPlan] || "").trim().toUpperCase() : "";
    if (!pc || seen.has(pc)) return;
    seen.add(pc);

    records.push({
      planning_code: pc,
      stage: idxStage >= 0 ? String(r[idxStage] || "PRD").trim().toUpperCase() : "PRD",
      updated_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin",
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : ""
    });
  });

  const sent = sendSupabaseBatchPost_("ip_planning_stage", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_PLANNING_STAGE." };
}

/**
 * 3. Đồng bộ IP_PRODUCTION_PLAN (gid: 1526131864)
 */
function syncIpProductionPlanToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 1526131864, "IP_PRODUCTION_PLAN");
  if (!sheet) return { status: false, message: "Sheet IP_PRODUCTION_PLAN không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_PRODUCTION_PLAN không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxPlanId = findSheetColIndex_(cleanHeaders, ["PLAN_ID", "PLANID", "ID"]);
  const idxDate = findSheetColIndex_(cleanHeaders, ["PLAN_DATE", "PLANDATE", "DATE"]);
  const idxShift = findSheetColIndex_(cleanHeaders, ["SHIFT", "CA"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP"]);
  const idxPlans = findSheetColIndex_(cleanHeaders, ["PLANNING_CODES", "PLANNINGCODES", "PLANNING_CODE"]);
  const idxMach = findSheetColIndex_(cleanHeaders, ["MACHINES", "MACHINE", "MAY"]);
  const idxPrio = findSheetColIndex_(cleanHeaders, ["PRIORITY", "UU_TIEN"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxTotMolds = findSheetColIndex_(cleanHeaders, ["TOTAL_MOLDS", "TOTALMOLDS", "TONG_KHUON"]);
  const idxTotQty = findSheetColIndex_(cleanHeaders, ["TOTAL_PLAN_QTY", "TOTALPLANQTY", "TONG_KE_HOACH"]);
  const idxJson = findSheetColIndex_(cleanHeaders, ["PLAN_QUANTITIES_JSON", "PLANQUANTITIESJSON", "JSON"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["CREATED_BY", "CREATEDBY", "NGUOI_TAO"]);

  const moldCols = {};
  for (let s = 1; s <= 15; s += 0.5) {
    const sStr = String(s);
    const sClean = sStr.replace('.', '_');
    const idx = findSheetColIndex_(cleanHeaders, ["MOLD" + sClean, "MOLD" + sStr, "KHUON" + sClean, "KHUON" + sStr]);
    if (idx >= 0) moldCols[sStr] = idx;
  }

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_production_plan?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_production_plan: " + e.message);
  }

  const records = [];
  const seen = new Set();
  values.forEach(function(r) {
    const pId = idxPlanId >= 0 ? String(r[idxPlanId] || "").trim() : "";
    if (!pId || seen.has(pId)) return;
    seen.add(pId);

    let planJson = {};
    if (idxJson >= 0 && r[idxJson]) {
      try {
        planJson = typeof r[idxJson] === 'string' ? JSON.parse(r[idxJson]) : r[idxJson];
      } catch(e) {}
    }

    const rowObj = {
      plan_id: pId,
      plan_date: idxDate >= 0 ? formatCpdIsoDate_(r[idxDate]) : "",
      shift: idxShift >= 0 ? String(r[idxShift] || "Ca A").trim() : "Ca A",
      model_code: idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "",
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      planning_codes: idxPlans >= 0 ? String(r[idxPlans] || "").trim() : "",
      machines: idxMach >= 0 ? String(r[idxMach] || "").trim() : "",
      priority: idxPrio >= 0 ? (Number(r[idxPrio]) || 1) : 1,
      status: idxStatus >= 0 ? String(r[idxStatus] || "PLAN").trim().toUpperCase() : "PLAN",
      total_molds: idxTotMolds >= 0 ? (Number(r[idxTotMolds]) || 0) : 0,
      total_plan_qty: idxTotQty >= 0 ? (Number(r[idxTotQty]) || 0) : 0,
      plan_quantities_json: planJson,
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : "",
      created_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin"
    };

    for (let s = 1; s <= 15; s += 0.5) {
      const sStr = String(s);
      const colName = "mold_" + sStr.replace('.', '_');
      rowObj[colName] = (moldCols[sStr] !== undefined && moldCols[sStr] >= 0) ? (Number(r[moldCols[sStr]]) || 0) : 0;
    }

    records.push(rowObj);
  });

  const sent = sendSupabaseBatchPost_("ip_production_plan", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_PRODUCTION_PLAN." };
}

/**
 * 4. Đồng bộ IP_PLANNING_PRIORITY (gid: 2029596229)
 */
function syncIpPlanningPriorityToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 2029596229, "IP_PLANNING_PRIORITY");
  if (!sheet) return { status: false, message: "Sheet IP_PLANNING_PRIORITY không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_PLANNING_PRIORITY không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxPlan = findSheetColIndex_(cleanHeaders, ["PLANNING_CODE", "PLANNINGCODE", "PLANNING"]);
  const idxPrio = findSheetColIndex_(cleanHeaders, ["PRIORITY_ORDER", "PRIORITYORDER", "PRIORITY", "THU_TU"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["UPDATED_BY", "UPDATEDBY", "USER"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_planning_priority?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_planning_priority: " + e.message);
  }

  const records = [];
  const seen = new Set();
  values.forEach(function(r) {
    const pc = idxPlan >= 0 ? String(r[idxPlan] || "").trim().toUpperCase() : "";
    if (!pc || seen.has(pc)) return;
    seen.add(pc);

    records.push({
      planning_code: pc,
      priority_order: idxPrio >= 0 ? (Number(r[idxPrio]) || 1) : 1,
      updated_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin"
    });
  });

  const sent = sendSupabaseBatchPost_("ip_planning_priority", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_PLANNING_PRIORITY." };
}

/**
 * 5. Đồng bộ IP_PLANNING_ADJUSTMENT (gid: 462533152)
 */
function syncIpPlanningAdjustmentToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 462533152, "IP_PLANNING_ADJUSTMENT");
  if (!sheet) return { status: false, message: "Sheet IP_PLANNING_ADJUSTMENT không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_PLANNING_ADJUSTMENT không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxPlan = findSheetColIndex_(cleanHeaders, ["PLANNING_CODE", "PLANNINGCODE", "PLANNING"]);
  const idxTotal = findSheetColIndex_(cleanHeaders, ["TOTAL", "TONG"]);
  const idxPlanId = findSheetColIndex_(cleanHeaders, ["PLAN_ID", "PLANID"]);
  const idxNote = findSheetColIndex_(cleanHeaders, ["NOTE", "GHI_CHU"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["UPDATED_BY", "UPDATEDBY", "USER"]);

  const sizeCols = {};
  for (let s = 1; s <= 15; s += 0.5) {
    const sStr = String(s);
    const sClean = sStr.replace('.', '_');
    const idx = findSheetColIndex_(cleanHeaders, ["SIZE" + sClean, "SIZE" + sStr, sClean, sStr]);
    if (idx >= 0) sizeCols[sStr] = idx;
  }

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_planning_adjustment?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_planning_adjustment: " + e.message);
  }

  const records = [];
  const seen = new Set();
  values.forEach(function(r) {
    const pc = idxPlan >= 0 ? String(r[idxPlan] || "").trim().toUpperCase() : "";
    if (!pc || seen.has(pc)) return;
    seen.add(pc);

    const rowObj = {
      planning_code: pc,
      total: idxTotal >= 0 ? (Number(r[idxTotal]) || 0) : 0,
      plan_id: idxPlanId >= 0 ? String(r[idxPlanId] || "").trim() : "",
      note: idxNote >= 0 ? String(r[idxNote] || "").trim() : "",
      updated_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin"
    };

    for (let s = 1; s <= 15; s += 0.5) {
      const sStr = String(s);
      const colName = "size_" + sStr.replace('.', '_');
      rowObj[colName] = (sizeCols[sStr] !== undefined && sizeCols[sStr] >= 0) ? (Number(r[sizeCols[sStr]]) || 0) : 0;
    }

    records.push(rowObj);
  });

  const sent = sendSupabaseBatchPost_("ip_planning_adjustment", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_PLANNING_ADJUSTMENT." };
}

/**
 * 6. Đồng bộ IP_PLANNING_LOSS (gid: 62522214)
 */
function syncIpPlanningLossToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 62522214, "IP_PLANNING_LOSS");
  if (!sheet) return { status: false, message: "Sheet IP_PLANNING_LOSS không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_PLANNING_LOSS không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxPlan = findSheetColIndex_(cleanHeaders, ["PLANNING_CODE", "PLANNINGCODE", "PLANNING"]);
  const idxLoss = findSheetColIndex_(cleanHeaders, ["LOSS_RATE", "LOSSRATE", "LOSS", "HAO_HUT"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["UPDATED_BY", "UPDATEDBY", "USER"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_planning_loss?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_planning_loss: " + e.message);
  }

  const records = [];
  const seen = new Set();
  values.forEach(function(r) {
    const pc = idxPlan >= 0 ? String(r[idxPlan] || "").trim().toUpperCase() : "";
    if (!pc || seen.has(pc)) return;
    seen.add(pc);

    records.push({
      planning_code: pc,
      loss_rate: idxLoss >= 0 ? (Number(r[idxLoss]) || 10) : 10,
      updated_by: idxUser >= 0 ? String(r[idxUser] || "Admin").trim() : "Admin"
    });
  });

  const sent = sendSupabaseBatchPost_("ip_planning_loss", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_PLANNING_LOSS." };
}

/**
 * 7. Đồng bộ IP_MACHINES (gid: 443227156)
 */
function syncIpMachinesToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 443227156, "IP_MACHINES");
  if (!sheet) return { status: false, message: "Sheet IP_MACHINES không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_MACHINES không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxName = findSheetColIndex_(cleanHeaders, ["MACHINE_NAME", "MACHINENAME", "NAME", "TEN_MAY"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxUser = findSheetColIndex_(cleanHeaders, ["CREATED_BY", "CREATEDBY", "USER"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_machines?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_machines: " + e.message);
  }

  const records = [];
  const seen = new Set();
  values.forEach(function(r) {
    const mName = idxName >= 0 ? String(r[idxName] || "").trim() : "";
    if (!mName || seen.has(mName)) return;
    seen.add(mName);

    records.push({
      machine_name: mName,
      status: idxStatus >= 0 ? String(r[idxStatus] || "ACTIVE").trim().toUpperCase() : "ACTIVE",
      created_by: idxUser >= 0 ? String(r[idxUser] || "SYSTEM").trim() : "SYSTEM"
    });
  });

  const sent = sendSupabaseBatchPost_("ip_machines", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_MACHINES." };
}

/**
 * 8. Đồng bộ IP_BARCODE_LOG (gid: 1962026058)
 */
function syncIpBarcodeLogToSupabase() {
  if (!isSupabaseEnabled()) throw new Error("Supabase chưa được cấu hình.");
  const ss = getIpProductionSpreadsheetForSync_();
  const sheet = getCompoundSheetByGidOrName_(ss, 1962026058, "IP_BARCODE_LOG");
  if (!sheet) return { status: false, message: "Sheet IP_BARCODE_LOG không tồn tại." };

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return { status: true, count: 0, message: "IP_BARCODE_LOG không có dữ liệu." };

  const cleanHeaders = getCleanHeadersFromSheet_(sheet);
  const idxBar = findSheetColIndex_(cleanHeaders, ["BARCODE_ID", "BARCODEID", "BARCODE", "ID"]);
  const idxPayload = findSheetColIndex_(cleanHeaders, ["BARCODE_PAYLOAD", "PAYLOAD"]);
  const idxPlan = findSheetColIndex_(cleanHeaders, ["PLANNING_CODE", "PLANNINGCODE", "PLANNING"]);
  const idxCust = findSheetColIndex_(cleanHeaders, ["CUSTOMER_NAME", "CUSTOMERNAME", "CUSTOMER"]);
  const idxModel = findSheetColIndex_(cleanHeaders, ["MODEL_CODE", "MODELCODE", "MODEL"]);
  const idxPantone = findSheetColIndex_(cleanHeaders, ["PANTONE_CODE", "PANTONECODE", "PANTONE"]);
  const idxSep = findSheetColIndex_(cleanHeaders, ["SEPARATOR", "SEP"]);
  const idxDiv = findSheetColIndex_(cleanHeaders, ["DIVISION", "DIV", "IP"]);
  const idxSize = findSheetColIndex_(cleanHeaders, ["SIZE", "CO"]);
  const idxQty = findSheetColIndex_(cleanHeaders, ["PRODUCED_QTY", "PRODUCEDQTY", "QTY", "SO_LUONG"]);
  const idxShift = findSheetColIndex_(cleanHeaders, ["SHIFT", "CA"]);
  const idxPDate = findSheetColIndex_(cleanHeaders, ["PRODUCT_DATE", "PRODUCTDATE", "NGAY_SX"]);
  const idxEtd = findSheetColIndex_(cleanHeaders, ["FIXED_ETD", "FIXEDETD", "ETD"]);
  const idxSrc = findSheetColIndex_(cleanHeaders, ["SOURCE_TYPE", "SOURCETYPE"]);
  const idxFmt = findSheetColIndex_(cleanHeaders, ["BARCODE_FORMAT", "BARCODEFORMAT", "FORMAT"]);
  const idxStatus = findSheetColIndex_(cleanHeaders, ["STATUS", "TRANG_THAI"]);
  const idxCreatedAt = findSheetColIndex_(cleanHeaders, ["CREATED_AT", "CREATEDAT"]);
  const idxCreatedBy = findSheetColIndex_(cleanHeaders, ["CREATED_BY", "CREATEDBY"]);
  const idxScannedAt = findSheetColIndex_(cleanHeaders, ["SCANNED_AT", "SCANNEDAT"]);
  const idxScannedBy = findSheetColIndex_(cleanHeaders, ["SCANNED_BY", "SCANNEDBY"]);

  const numCols = sheet.getLastColumn();
  const values = sheet.getRange(2, 1, lastRow - 1, numCols).getValues();
  try {
    supabaseFetch_("/rest/v1/ip_barcode_log?id=gt.0", { method: "delete" });
  } catch (e) {
    Logger.log("Làm sạch ip_barcode_log: " + e.message);
  }

  const records = [];
  const seen = new Set();
  values.forEach(function(r) {
    const bId = idxBar >= 0 ? String(r[idxBar] || "").trim() : "";
    if (!bId || seen.has(bId)) return;
    seen.add(bId);

    records.push({
      barcode_id: bId,
      barcode_payload: idxPayload >= 0 ? String(r[idxPayload] || "").trim() : "",
      planning_code: idxPlan >= 0 ? String(r[idxPlan] || "").trim().toUpperCase() : "",
      customer_name: idxCust >= 0 ? String(r[idxCust] || "").trim() : "",
      model_code: idxModel >= 0 ? String(r[idxModel] || "").trim().toUpperCase() : "",
      pantone_code: idxPantone >= 0 ? String(r[idxPantone] || "").trim() : "",
      separator: idxSep >= 0 ? String(r[idxSep] || "").trim() : "",
      division: idxDiv >= 0 ? String(r[idxDiv] || "IP").trim() : "IP",
      size: idxSize >= 0 ? String(r[idxSize] || "").trim() : "",
      produced_qty: idxQty >= 0 ? (Number(r[idxQty]) || 0) : 0,
      shift: idxShift >= 0 ? String(r[idxShift] || "Ca A").trim() : "Ca A",
      product_date: idxPDate >= 0 ? formatCpdIsoDate_(r[idxPDate]) : "",
      fixed_etd: idxEtd >= 0 ? formatCpdIsoDate_(r[idxEtd]) : "",
      source_type: idxSrc >= 0 ? String(r[idxSrc] || "PLAN").trim() : "PLAN",
      barcode_format: idxFmt >= 0 ? String(r[idxFmt] || "CODE128").trim() : "CODE128",
      status: idxStatus >= 0 ? String(r[idxStatus] || "CREATED").trim().toUpperCase() : "CREATED",
      created_by: idxCreatedBy >= 0 ? String(r[idxCreatedBy] || "Admin").trim() : "Admin",
      scanned_by: idxScannedBy >= 0 ? String(r[idxScannedBy] || "").trim() : ""
    });
  });

  const sent = sendSupabaseBatchPost_("ip_barcode_log", records, 100);
  return { status: true, count: sent, message: "Đã đồng bộ " + sent + " bản ghi IP_BARCODE_LOG." };
}

/**
 * Đồng bộ toàn bộ 8 bảng thuộc IP Sole Molding sang Supabase Cloud
 */
function syncIpSoleMoldingToSupabase() {
  Logger.log("=== BẮT ĐẦU ĐỒNG BỘ IP SOLE MOLDING SANG SUPABASE ===");
  const results = {};
  let totalCount = 0;

  // 1. IP_MACHINES
  try {
    results.ipMachines = syncIpMachinesToSupabase();
    totalCount += (results.ipMachines.count || 0);
  } catch (e) {
    results.ipMachines = { status: false, message: e.message };
  }

  // 2. IP_PLANNING_STAGE
  try {
    results.ipPlanningStage = syncIpPlanningStageToSupabase();
    totalCount += (results.ipPlanningStage.count || 0);
  } catch (e) {
    results.ipPlanningStage = { status: false, message: e.message };
  }

  // 3. IP_PLANNING_PRIORITY
  try {
    results.ipPlanningPriority = syncIpPlanningPriorityToSupabase();
    totalCount += (results.ipPlanningPriority.count || 0);
  } catch (e) {
    results.ipPlanningPriority = { status: false, message: e.message };
  }

  // 4. IP_PLANNING_LOSS
  try {
    results.ipPlanningLoss = syncIpPlanningLossToSupabase();
    totalCount += (results.ipPlanningLoss.count || 0);
  } catch (e) {
    results.ipPlanningLoss = { status: false, message: e.message };
  }

  // 5. IP_PLANNING_ADJUSTMENT
  try {
    results.ipPlanningAdjustment = syncIpPlanningAdjustmentToSupabase();
    totalCount += (results.ipPlanningAdjustment.count || 0);
  } catch (e) {
    results.ipPlanningAdjustment = { status: false, message: e.message };
  }

  // 6. IP_PRODUCTION_PLAN
  try {
    results.ipProductionPlan = syncIpProductionPlanToSupabase();
    totalCount += (results.ipProductionPlan.count || 0);
  } catch (e) {
    results.ipProductionPlan = { status: false, message: e.message };
  }

  // 7. IP_PRODUCTION
  try {
    results.ipProduction = syncIpProductionTableToSupabase();
    totalCount += (results.ipProduction.count || 0);
  } catch (e) {
    results.ipProduction = { status: false, message: e.message };
  }

  // 8. IP_BARCODE_LOG
  try {
    results.ipBarcodeLog = syncIpBarcodeLogToSupabase();
    totalCount += (results.ipBarcodeLog.count || 0);
  } catch (e) {
    results.ipBarcodeLog = { status: false, message: e.message };
  }

  Logger.log("=== KẾT THÚC ĐỒNG BỘ IP SOLE MOLDING: TỔNG " + totalCount + " BẢN GHI ===");
  return {
    status: true,
    totalCount: totalCount,
    details: results,
    message: "Đồng bộ thành công " + totalCount + " bản ghi của 8 bảng IP Sole Molding sang Supabase Cloud!"
  };
}

/**
 * API đồng bộ IP Sole Molding gọi từ Frontend Web ERP
 */
function syncIpSoleMoldingToSupabaseApi(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    return syncIpSoleMoldingToSupabase();
  } catch (err) {
    return { status: false, message: err.message };
  }
}

/**
 * ==============================================================================
 * MODULE: USERS & USER_PERMISSIONS MIGRATION (Google Sheets -> Supabase Cloud)
 * Sheet USERS (gid: 1683488563) & USER_PERMISSIONS (gid: 59995605)
 * ==============================================================================
 */

/**
 * Đồng bộ toàn bộ dữ liệu người dùng (USERS) và phân quyền (USER_PERMISSIONS)
 * từ Google Sheets sang Supabase Cloud
 */
function syncUsersAndPermissionsFromSheetToSupabase() {
  if (!isSupabaseEnabled()) {
    throw new Error("Supabase chưa được kích hoạt hoặc API Key không hợp lệ.");
  }

  Logger.log("=== BẮT ĐẦU ĐỒNG BỘ USERS & USER_PERMISSIONS SANG SUPABASE ===");

  // 1. ĐỒNG BỘ BẢNG USERS
  var uSheet = getSystemSheet("USERS");
  var uData = uSheet.getDataRange().getValues();
  var userRecords = [];
  var existingUserMap = new Map();

  for (var i = 1; i < uData.length; i++) {
    var row = uData[i];
    var username = String(row[1] || "").trim();
    if (!username) continue;

    var userId = String(row[0] || "").trim() || ("USR_" + Utilities.getUuid().substring(0, 8).toUpperCase());
    var pwdHash = String(row[2] || "").trim();
    var fullName = String(row[3] || "").trim() || username;
    var email = String(row[4] || "").trim();
    var department = String(row[5] || "").trim() || "IP";
    var role = String(row[6] || "User").trim();
    var status = String(row[7] !== undefined && row[7] !== null && String(row[7]).trim() !== "" ? row[7] : "1").trim();
    var failedLogin = parseInt(row[8]) || 0;
    var lockUntil = row[9] ? String(row[9]).trim() : "";
    var lastLogin = "";
    if (row[10]) {
      if (row[10] instanceof Date) {
        lastLogin = Utilities.formatDate(row[10], "GMT+7", "yyyy-MM-dd HH:mm:ss");
      } else {
        lastLogin = String(row[10]).trim();
      }
    }
    var createdDate = "";
    if (row[11]) {
      if (row[11] instanceof Date) {
        createdDate = Utilities.formatDate(row[11], "GMT+7", "yyyy-MM-dd HH:mm:ss");
      } else {
        createdDate = String(row[11]).trim();
      }
    }

    var rec = {
      user_id: userId,
      username: username,
      password_hash: pwdHash,
      full_name: fullName,
      email: email,
      department: department,
      role: role,
      status: status,
      failed_login: failedLogin,
      lock_until: lockUntil,
      last_login: lastLogin,
      created_date: createdDate
    };

    userRecords.push(rec);
    existingUserMap.set(username.toLowerCase(), rec);
  }

  // Đẩy Users lên Supabase theo batch
  var userMigrated = 0;
  var batchSize = 50;
  for (var b = 0; b < userRecords.length; b += batchSize) {
    var batch = userRecords.slice(b, b + batchSize);
    supabaseFetch_("/rest/v1/users", {
      method: "post",
      payload: batch,
      headers: { "Prefer": "resolution=merge-duplicates,return=minimal" }
    });
    userMigrated += batch.length;
  }
  Logger.log("Đã đồng bộ " + userMigrated + " tài khoản người dùng sang Supabase users.");

  // 2. ĐỒNG BỘ BẢNG USER_PERMISSIONS
  var pSheet = ensureUserPermissionSheet_();
  var pMapInfo = getUserPermissionColumnMap_(pSheet);
  var pData = pMapInfo.pData;
  var colId = pMapInfo.colId;
  var colUser = pMapInfo.colUser;
  var colRole = pMapInfo.colRole;
  var colPerm = pMapInfo.colPerm;
  var colStatus = pMapInfo.colStatus;
  var colDate = pMapInfo.colDate;
  var colBy = pMapInfo.colBy;

  var permRecords = [];
  var existingPermUserSet = new Set();

  for (var p = 1; p < pData.length; p++) {
    var pRow = pData[p];
    var pUname = String(pRow[colUser] || "").trim();
    if (!pUname) continue;

    var pUserId = (colId >= 0 ? String(pRow[colId] || "").trim() : "");
    if (!pUserId && existingUserMap.has(pUname.toLowerCase())) {
      pUserId = existingUserMap.get(pUname.toLowerCase()).user_id;
    }
    var pRole = (colRole >= 0 ? String(pRow[colRole] || "User").trim() : "User");
    var parsedPerms = parsePermissionsCell_(pRow[colPerm]);
    var pStatus = (colStatus >= 0 && pRow[colStatus] !== undefined && pRow[colStatus] !== null && String(pRow[colStatus]).trim() !== "" ? String(pRow[colStatus]).trim() : "1");
    var pDate = (colDate >= 0 ? String(pRow[colDate] || "").trim() : "");
    var pBy = (colBy >= 0 ? String(pRow[colBy] || "ADMIN").trim() : "ADMIN");

    permRecords.push({
      user_id: pUserId,
      username: pUname,
      role: pRole,
      permissions: parsedPerms,
      status: pStatus,
      updated_date: pDate,
      updated_by: pBy
    });
    existingPermUserSet.add(pUname.toLowerCase());
  }

  // Nếu user nào trong USERS chưa có trong USER_PERMISSIONS -> bổ sung mặc định
  var defaultMenus = [
    "dashboard", "mapping-settings", "order-list", "shipping-list", "order-balance", "order-report", "shipping-report",
    "compound-main", "raw-material-order", "compound-order", "compound-report", "cp-planning", "cp-production",
    "cp-outbound", "cp-inventory", "cp-info", "cp-barcode", "cp-report", "production-planning", "ip-production",
    "production-info", "barcode-production", "tm-production", "tm-report"
  ];
  existingUserMap.forEach(function(uRec, uLower) {
    if (!existingPermUserSet.has(uLower)) {
      var isRoot = uRec.role.toLowerCase() === "root" || uLower === "thanhhien";
      permRecords.push({
        user_id: uRec.user_id,
        username: uRec.username,
        role: uRec.role,
        permissions: isRoot ? ["*"] : defaultMenus,
        status: uRec.status,
        updated_date: Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss"),
        updated_by: "AUTO_MIGRATE"
      });
      existingPermUserSet.add(uLower);
    }
  });

  // Đẩy Permissions lên Supabase
  var permMigrated = 0;
  for (var pb = 0; pb < permRecords.length; pb += batchSize) {
    var pBatch = permRecords.slice(pb, pb + batchSize);
    supabaseFetch_("/rest/v1/user_permissions", {
      method: "post",
      payload: pBatch,
      headers: { "Prefer": "resolution=merge-duplicates,return=minimal" }
    });
    permMigrated += pBatch.length;
  }
  Logger.log("Đã đồng bộ " + permMigrated + " bản ghi phân quyền sang Supabase user_permissions.");

  // 3. ĐỒNG BỘ BẢNG USER_SESSION (gid: 544713158)
  var sessionMigrated = 0;
  try {
    var sessSheet = null;
    var allSheets = ss.getSheets();
    for (var sIdx = 0; sIdx < allSheets.length; sIdx++) {
      if (allSheets[sIdx].getSheetId() === 544713158 || allSheets[sIdx].getName().toUpperCase() === "USER_SESSION" || allSheets[sIdx].getName().toUpperCase() === "USER_SESSIONS") {
        sessSheet = allSheets[sIdx];
        break;
      }
    }
    if (sessSheet) {
      var sessData = sessSheet.getDataRange().getValues();
      var sessRecords = [];
      for (var s = 1; s < sessData.length; s++) {
        var sRow = sessData[s];
        var sToken = String(sRow[0] || "").trim();
        if (!sToken) continue;
        var sUser = String(sRow[2] || "").trim();
        var sUserId = String(sRow[1] || "").trim();
        var sLogin = sRow[3] instanceof Date ? sRow[3].toISOString() : (sRow[3] ? String(sRow[3]) : new Date().toISOString());
        var sExpire = sRow[4] instanceof Date ? sRow[4].toISOString() : (sRow[4] ? String(sRow[4]) : new Date(Date.now() + 8 * 3600 * 1000).toISOString());
        var sIp = String(sRow[5] || "");
        var sUa = String(sRow[6] || "");
        var sLastAct = sRow[7] instanceof Date ? sRow[7].toISOString() : (sRow[7] ? String(sRow[7]) : new Date().toISOString());
        var sRem = Boolean(sRow[8]);
        var sStatus = String(sRow[9] || "ACTIVE").trim().toUpperCase();

        sessRecords.push({
          session_id: sToken,
          user_id: sUserId,
          username: sUser,
          login_time: sLogin,
          expire_time: sExpire,
          ip_address: sIp,
          user_agent: sUa,
          last_activity: sLastAct,
          remember_me: sRem,
          status: sStatus
        });
      }

      for (var sb = 0; sb < sessRecords.length; sb += batchSize) {
        var sBatch = sessRecords.slice(sb, sb + batchSize);
        supabaseFetch_("/rest/v1/user_sessions", {
          method: "post",
          payload: sBatch,
          headers: { "Prefer": "resolution=merge-duplicates,return=minimal" }
        });
        sessionMigrated += sBatch.length;
      }
      Logger.log("Đã đồng bộ " + sessionMigrated + " phiên làm việc sang Supabase user_sessions.");
    }
  } catch(sessErr) {
    Logger.log("Lỗi đồng bộ USER_SESSION: " + sessErr.message);
  }

  Logger.log("=== HOÀN TẤT ĐỒNG BỘ USERS, USER_PERMISSIONS & USER_SESSION SANG SUPABASE ===");
  return {
    status: true,
    userCount: userMigrated,
    permCount: permMigrated,
    sessionCount: sessionMigrated,
    message: "Đồng bộ thành công " + userMigrated + " tài khoản, " + permMigrated + " phân quyền, và " + sessionMigrated + " phiên làm việc từ Google Sheets sang Supabase Cloud!"
  };
}

/**
 * API đồng bộ Users & Permissions sang Supabase gọi từ Frontend Web ERP (Root Only)
 */
function syncUsersAndPermissionsFromSheetToSupabaseApi(sessionToken) {
  var session = checkRootSession_(sessionToken);
  try {
    return syncUsersAndPermissionsFromSheetToSupabase();
  } catch (err) {
    return { status: false, message: "Lỗi đồng bộ Supabase: " + err.message };
  }
}
