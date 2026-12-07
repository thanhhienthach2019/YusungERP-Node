/**
 * ============================================================
 * TM MANUFACTURING - TRIMMING & DEFLASHING PRODUCTION SERVICE
 * Phân hệ Sản Xuất Cắt Biên (TM Manufacturing - Xưởng D & Gia Công Ngoài)
 *
 * 100% SUPABASE CLOUD INTEGRATION (Không sử dụng Google Sheets)
 * Database: Supabase PostgreSQL (whodhhsaojzfftzwdyrt)
 *
 * 4 Transaction Tables:
 *  1. tm_in_internal:   Nhận vào cắt biên nội bộ (Xưởng D) -> Số lượng Dương (+)
 *  2. tm_out_internal:  Xuất cắt biên nội bộ ra ngoài gia công -> Số lượng Âm (-)
 *  3. tm_in_outsource:  Bên gia công ngoài nhận vào để cắt biên -> Số lượng Dương (+)
 *  4. tm_out_outsource: Bên gia công ngoài xuất trả về công ty -> Số lượng Âm (-)
 *
 * 2 Master / Catalog Tables:
 *  5. tm_partners: Danh mục Nhà Đối Tác Cắt Biên Ngoài (Outsourcing Partners)
 *  6. tm_depts:    Danh mục Xưởng Nguồn / Bộ Phận (Departments)
 *
 * Master Data Dropdowns:
 *  - Model Code, Pantone Code, Separator load 100% từ master_mapping & order_list trong Supabase
 * ============================================================
 */

const TM_DB_TABLES = {
  IN_INTERNAL: "tm_in_internal",
  OUT_INTERNAL: "tm_out_internal",
  IN_OUTSOURCE: "tm_in_outsource",
  OUT_OUTSOURCE: "tm_out_outsource",
  PARTNERS: "tm_partners",
  DEPTS: "tm_depts"
};

// 29 Standard Sizes from 1 (160) to 15 (300)
const TM_STANDARD_SIZES = [
  { size: "1", mm: "160", label: "1 (160)" },
  { size: "1.5", mm: "165", label: "1.5 (165)" },
  { size: "2", mm: "170", label: "2 (170)" },
  { size: "2.5", mm: "175", label: "2.5 (175)" },
  { size: "3", mm: "180", label: "3 (180)" },
  { size: "3.5", mm: "185", label: "3.5 (185)" },
  { size: "4", mm: "190", label: "4 (190)" },
  { size: "4.5", mm: "195", label: "4.5 (195)" },
  { size: "5", mm: "200", label: "5 (200)" },
  { size: "5.5", mm: "205", label: "5.5 (205)" },
  { size: "6", mm: "210", label: "6 (210)" },
  { size: "6.5", mm: "215", label: "6.5 (215)" },
  { size: "7", mm: "220", label: "7 (220)" },
  { size: "7.5", mm: "225", label: "7.5 (225)" },
  { size: "8", mm: "230", label: "8 (230)" },
  { size: "8.5", mm: "235", label: "8.5 (235)" },
  { size: "9", mm: "240", label: "9 (240)" },
  { size: "9.5", mm: "245", label: "9.5 (245)" },
  { size: "10", mm: "250", label: "10 (250)" },
  { size: "10.5", mm: "255", label: "10.5 (255)" },
  { size: "11", mm: "260", label: "11 (260)" },
  { size: "11.5", mm: "265", label: "11.5 (265)" },
  { size: "12", mm: "270", label: "12 (270)" },
  { size: "12.5", mm: "275", label: "12.5 (275)" },
  { size: "13", mm: "280", label: "13 (280)" },
  { size: "13.5", mm: "285", label: "13.5 (285)" },
  { size: "14", mm: "290", label: "14 (290)" },
  { size: "14.5", mm: "295", label: "14.5 (295)" },
  { size: "15", mm: "300", label: "15 (300)" }
];

/**
 * Standard Size column name for Supabase: size_1, size_1_5, size_2...
 */
function getTmSizeColumnName_(sizeStr) {
  return "size_" + String(sizeStr).replace('.', '_');
}

/**
 * Get Departments list from Supabase table tm_depts
 */
function getTmDeptsList_() {
  const defaultDepts = [
    { id: "TM-D001", name: "Xưởng IP (D)", status: "Active" },
    { id: "TM-D002", name: "Xưởng SD (D)", status: "Active" },
    { id: "TM-D003", name: "Kho Bán Thành Phẩm", status: "Active" },
    { id: "TM-D004", name: "Xưởng Khuôn", status: "Active" },
    { id: "TM-D005", name: "Xưởng Compound", status: "Active" }
  ];

  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const records = fetchAllSupabaseRows_(TM_DB_TABLES.DEPTS, "*", "id.asc");
      if (records && records.length > 0) {
        const list = [];
        records.forEach(function(r) {
          const id = String(r.dept_id || ("TM-D" + r.id)).trim();
          const name = String(r.dept_name || "").trim();
          const status = String(r.status || "Active").trim();
          if (name) {
            list.push({ id: id, name: name, status: status });
          }
        });
        if (list.length > 0) return list;
      }
    } catch (err) {
      Logger.log("getTmDeptsList_ Supabase error: " + err.message);
    }
  }

  return defaultDepts;
}

/**
 * Get Partners list from Supabase table tm_partners
 */
function getTmPartnersList_() {
  const defaultPartners = [
    { id: "TM-P001", name: "Cơ sở Cắt Biên Minh Trí", phone: "0908 123 456", address: "Bình Dương", status: "Active" },
    { id: "TM-P002", name: "Xưởng Gia Công Hưng Phát", phone: "0912 345 678", address: "Đồng Nai", status: "Active" },
    { id: "TM-P003", name: "Cắt Biên Gia Công Tân Bình", phone: "0934 567 890", address: "TP. Hồ Chí Minh", status: "Active" },
    { id: "TM-P004", name: "Đối Tác Cắt Biên Tuấn Đạt", phone: "0977 888 999", address: "Bình Dương", status: "Active" },
    { id: "TM-P005", name: "Đối Tác Gia Công Đại Phong", phone: "0988 222 333", address: "Bình Dương", status: "Active" }
  ];

  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const records = fetchAllSupabaseRows_(TM_DB_TABLES.PARTNERS, "*", "id.asc");
      if (records && records.length > 0) {
        const list = [];
        records.forEach(function(r) {
          const id = String(r.partner_id || ("TM-P" + r.id)).trim();
          const name = String(r.partner_name || "").trim();
          const phone = String(r.phone || "").trim();
          const address = String(r.address || "").trim();
          const status = String(r.status || "Active").trim();
          if (name) {
            list.push({ id: id, name: name, phone: phone, address: address, status: status });
          }
        });
        if (list.length > 0) return list;
      }
    } catch (err) {
      Logger.log("getTmPartnersList_ Supabase error: " + err.message);
    }
  }

  return defaultPartners;
}

/**
 * Get Master Mappings (Model, Pantone, Separator) 100% from Supabase (master_mapping & order_list)
 */
function getTmMappings_(sessionToken) {
  const mappingResult = {
    models: [],
    pantones: [],
    separators: [],
    pairs: []
  };

  try {
    // 1. Load standard mappings from Supabase master_mapping via getCompoundMappingOptions_
    if (typeof getCompoundMappingOptions_ === "function") {
      const opts = getCompoundMappingOptions_(sessionToken);
      if (opts) {
        mappingResult.models = opts.models || opts.modelCode || [];
        mappingResult.pantones = opts.pantones || opts.pantoneCode || [];
        mappingResult.separators = opts.separators || opts.separator || [];
      }
    }

    // 2. Load active Model + Pantone + Separator combinations from Supabase order_list
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
      const ordPairs = fetchAllSupabaseRows_("order_list", "model_code,pantone_code,separator", "id.asc");
      if (ordPairs && ordPairs.length > 0) {
        const pairSet = new Set();
        ordPairs.forEach(function(r) {
          const m = String(r.model_code || "").trim();
          const p = String(r.pantone_code || "").trim();
          const s = String(r.separator || "").trim();
          if (m || p) {
            const key = m + "___" + p + "___" + s;
            if (!pairSet.has(key)) {
              pairSet.add(key);
              mappingResult.pairs.push({ modelCode: m, pantoneCode: p, separator: s });
            }
          }
          if (m && mappingResult.models.indexOf(m) === -1) mappingResult.models.push(m);
          if (p && mappingResult.pantones.indexOf(p) === -1) mappingResult.pantones.push(p);
          if (s && mappingResult.separators.indexOf(s) === -1) mappingResult.separators.push(s);
        });
      }
    }
  } catch (e) {
    Logger.log("Error loading mapping in getTmMappings_: " + e.message);
  }

  // Deduplicate and filter non-empty
  mappingResult.models = Array.from(new Set(mappingResult.models)).filter(Boolean).sort();
  mappingResult.pantones = Array.from(new Set(mappingResult.pantones)).filter(Boolean).sort();
  mappingResult.separators = Array.from(new Set(mappingResult.separators)).filter(Boolean).sort();

  // If separator empty, provide standard fallback
  if (mappingResult.separators.length === 0) {
    mappingResult.separators = ["IN", "OUT", "2", "A", "B", "C", "-"];
  }

  return mappingResult;
}

/**
 * Calculate KPI summary statistics 100% from Supabase tables
 */
function calculateTmKpis_() {
  const kpis = {
    inInternalToday: 0,
    inInternalTotal: 0,
    outInternalToday: 0,
    outInternalTotal: 0,
    inOutsourceToday: 0,
    inOutsourceTotal: 0,
    outOutsourceToday: 0,
    outOutsourceTotal: 0,
    inhouseBalance: 0,
    outsourceBalance: 0,
    totalBalance: 0
  };

  const todayStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

  const calcTable = function(tableName) {
    let todaySum = 0;
    let totalSum = 0;
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
      try {
        const rows = fetchAllSupabaseRows_(tableName, "date,total_pairs", "id.asc");
        if (rows && rows.length > 0) {
          rows.forEach(function(row) {
            const rawDate = row.date;
            let dStr = "";
            if (rawDate instanceof Date) {
              dStr = Utilities.formatDate(rawDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
            } else {
              dStr = String(rawDate || "").trim();
            }
            const total = Math.abs(Number(row.total_pairs || 0));
            totalSum += total;
            if (dStr === todayStr || dStr.indexOf(todayStr) >= 0) {
              todaySum += total;
            }
          });
        }
      } catch (err) {
        Logger.log("calcTable Supabase error for " + tableName + ": " + err.message);
      }
    }
    return { today: todaySum, total: totalSum };
  };

  const inInt = calcTable(TM_DB_TABLES.IN_INTERNAL);
  const outInt = calcTable(TM_DB_TABLES.OUT_INTERNAL);
  const inOut = calcTable(TM_DB_TABLES.IN_OUTSOURCE);
  const outOut = calcTable(TM_DB_TABLES.OUT_OUTSOURCE);

  kpis.inInternalToday = inInt.today;
  kpis.inInternalTotal = inInt.total;

  kpis.outInternalToday = outInt.today;
  kpis.outInternalTotal = outInt.total;

  kpis.inOutsourceToday = inOut.today;
  kpis.inOutsourceTotal = inOut.total;

  kpis.outOutsourceToday = outOut.today;
  kpis.outOutsourceTotal = outOut.total;

  // In-house trimming balance = Received into Xưởng D minus Dispatched out to Outsourcing
  kpis.inhouseBalance = Math.max(0, kpis.inInternalTotal - kpis.outInternalTotal);

  // Outsourcing balance = Dispatched to Outsourcing minus Returned from Outsourcing
  kpis.outsourceBalance = Math.max(0, kpis.inOutsourceTotal - kpis.outOutsourceTotal);

  // Total Trimming WIP in system
  kpis.totalBalance = kpis.inhouseBalance + kpis.outsourceBalance;

  return kpis;
}

/**
 * ============================================================
 * GET INITIAL DATA FOR TM PRODUCTION MODULE
 * ============================================================
 */
function getTmProductionInitialData(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  try {
    const mappings = getTmMappings_(sessionToken);
    const partners = getTmPartnersList_();
    const departments = getTmDeptsList_();
    const kpis = calculateTmKpis_();
    const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

    return {
      status: true,
      data: {
        today: today,
        sizes: TM_STANDARD_SIZES,
        mappings: mappings,
        partners: partners,
        departments: departments,
        kpi: kpis,
        user: {
          username: session.user ? session.user.username : (session.username || "System"),
          fullName: session.user ? session.user.fullName : (session.username || "User")
        }
      }
    };
  } catch (err) {
    return {
      status: false,
      message: "Lỗi nạp dữ liệu TM Manufacturing từ Supabase: " + err.message
    };
  }
}

/**
 * Helper to generate unique transaction ID
 */
function generateTmId_(prefix) {
  const dateStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyMMdd");
  const rand = Math.floor(1000 + Math.random() * 9000);
  return prefix + "-" + dateStr + "-" + rand;
}

/**
 * Helper to build Supabase transaction record object
 */
function buildTmSupabaseRecord_(r, transId, batchRefId, sign, transType, username, nowStr) {
  const total = Math.abs(Number(r.totalPairs || 0)) * sign;
  const rec = {
    trans_id: transId,
    ref_trans_id: batchRefId,
    date: String(r.date || "").trim(),
    shift: String(r.shift || "Shift A").trim(),
    partner_or_dept: String(r.partnerOrDept || "").trim(),
    model_code: String(r.modelCode || "").trim().toUpperCase(),
    pantone_code: String(r.pantoneCode || "").trim().toUpperCase(),
    separator: (r.separator && r.separator !== "-") ? String(r.separator).trim().toUpperCase() : "",
    note: String(r.note || "").trim(),
    total_pairs: total,
    transaction_type: transType,
    created_by: username,
    created_at: nowStr
  };

  TM_STANDARD_SIZES.forEach(function(s) {
    const col = getTmSizeColumnName_(s.size);
    const szVal = Math.abs(Number((r.sizes && r.sizes[s.size]) || 0));
    rec[col] = (szVal > 0) ? (szVal * sign) : 0;
  });

  return rec;
}

/**
 * ============================================================
 * SAVE TM PRODUCTION TRANSACTIONS - 100% SUPABASE
 *
 * Payload:
 * {
 *   tabType: "IN_INTERNAL" | "OUT_OUTSOURCE" | "RETURN_OUTSOURCE",
 *   rows: [
 *     {
 *       date: "2026-11-05",
 *       shift: "Shift A",
 *       partnerOrDept: "Xưởng IP (D)",
 *       modelCode: "ON233",
 *       pantoneCode: "033-90-02",
 *       separator: "-",
 *       note: "...",
 *       sizes: { "1": 10, "1.5": 0, ... },
 *       totalPairs: 10
 *     }
 *   ]
 * }
 * ============================================================
 */
function saveTmTransactions(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  if (!payload || !payload.tabType || !Array.isArray(payload.rows) || payload.rows.length === 0) {
    return {
      status: false,
      message: "Không có dữ liệu hợp lệ để lưu."
    };
  }

  const tabType = String(payload.tabType || "").trim().toUpperCase();
  const validTabs = ["IN_INTERNAL", "OUT_OUTSOURCE", "RETURN_OUTSOURCE"];
  if (validTabs.indexOf(tabType) < 0) {
    return {
      status: false,
      message: "Loại giao dịch không hợp lệ: " + tabType
    };
  }

  const rows = payload.rows;
  const username = session.user ? (session.user.fullName || session.user.username) : (session.username || "Admin");
  const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm:ss");

  // Validate mapping check against master
  const mappings = getTmMappings_(sessionToken);
  const validModelSet = new Set(mappings.models.map(function(m) { return String(m).trim().toUpperCase(); }));
  const validPantoneSet = new Set(mappings.pantones.map(function(p) { return String(p).trim().toUpperCase(); }));
  const validSeparatorSet = new Set(mappings.separators.map(function(s) { return String(s).trim().toUpperCase(); }));

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowIdx = i + 1;
    const model = String(r.modelCode || "").trim().toUpperCase();
    const pantone = String(r.pantoneCode || "").trim().toUpperCase();
    const sep = String(r.separator || "").trim().toUpperCase();

    if (!r.date) {
      return { status: false, message: "Dòng " + rowIdx + ": Vui lòng chọn Ngày giao dịch." };
    }
    if (!model) {
      return { status: false, message: "Dòng " + rowIdx + ": Vui lòng nhập Model Code." };
    }
    if (validModelSet.size > 0 && !validModelSet.has(model)) {
      return { status: false, message: "Dòng " + rowIdx + ": Model Code '" + r.modelCode + "' không tồn tại trong Mapping Master." };
    }
    if (!pantone) {
      return { status: false, message: "Dòng " + rowIdx + ": Vui lòng nhập Pantone Code." };
    }
    if (validPantoneSet.size > 0 && !validPantoneSet.has(pantone)) {
      return { status: false, message: "Dòng " + rowIdx + ": Pantone Code '" + r.pantoneCode + "' không tồn tại trong Mapping Master." };
    }
    if (sep && sep !== "-" && validSeparatorSet.size > 0 && !validSeparatorSet.has(sep)) {
      return { status: false, message: "Dòng " + rowIdx + ": Separator '" + r.separator + "' không tồn tại trong Mapping Master." };
    }

    if (tabType === "OUT_OUTSOURCE" || tabType === "RETURN_OUTSOURCE") {
      const partner = String(r.partnerOrDept || "").trim();
      if (!partner) {
        return { status: false, message: "Dòng " + rowIdx + ": Vui lòng chọn Đối tác Cắt Biên Ngoài (Outsourcing Partner)." };
      }
    }

    const total = Number(r.totalPairs || 0);
    if (total <= 0) {
      return { status: false, message: "Dòng " + rowIdx + ": Tổng số lượng đôi phải lớn hơn 0." };
    }
  }

  // Acquire Lock for atomic double-entry transaction write
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
  } catch (e) {
    return {
      status: false,
      message: "Hệ thống đang bận xử lý giao dịch khác. Vui lòng thử lại sau giây lát."
    };
  }

  try {
    let savedCount = 0;
    const batchRefId = generateTmId_(tabType === "IN_INTERNAL" ? "REC" : (tabType === "OUT_OUTSOURCE" ? "DSP" : "RTN"));

    if (tabType === "IN_INTERNAL") {
      // 1. NHẬN VÀO CẮT BIÊN NỘI BỘ (XƯỞNG D) -> Ghi vào tm_in_internal (Dấu +)
      const records = [];
      rows.forEach(function(r) {
        const transId = generateTmId_("TMI");
        records.push(buildTmSupabaseRecord_(r, transId, batchRefId, 1, "IN_INTERNAL", username, nowStr));
      });

      if (records.length > 0) {
        sendSupabaseBatchPost_(TM_DB_TABLES.IN_INTERNAL, records, 100);
        savedCount = records.length;
      }

    } else if (tabType === "OUT_OUTSOURCE") {
      // 2. XUẤT CẮT BIÊN NGOÀI -> Ghi vào 2 bảng:
      //    a. tm_out_internal (Dấu -) : Xưởng D xuất đi
      //    b. tm_in_outsource (Dấu +) : Bên gia công ngoài nhận vào
      const recordsOut = [];
      const recordsIn = [];

      rows.forEach(function(r) {
        const transIdOut = generateTmId_("TMO");
        const transIdIn = generateTmId_("EXT-IN");
        recordsOut.push(buildTmSupabaseRecord_(r, transIdOut, batchRefId, -1, "OUT_INTERNAL", username, nowStr));
        recordsIn.push(buildTmSupabaseRecord_(r, transIdIn, batchRefId, 1, "IN_OUTSOURCE", username, nowStr));
      });

      if (recordsOut.length > 0) {
        sendSupabaseBatchPost_(TM_DB_TABLES.OUT_INTERNAL, recordsOut, 100);
        sendSupabaseBatchPost_(TM_DB_TABLES.IN_OUTSOURCE, recordsIn, 100);
        savedCount = recordsOut.length;
      }

    } else if (tabType === "RETURN_OUTSOURCE") {
      // 3. NHẬN VỀ HÀNG CẮT BIÊN TỪ NGOÀI -> Ghi vào 2 bảng:
      //    a. tm_out_outsource (Dấu -) : Bên gia công ngoài xuất trả về
      //    b. tm_in_internal (Dấu +)  : Xưởng D nhận lại nhập kho
      const recordsOut = [];
      const recordsIn = [];

      rows.forEach(function(r) {
        const transIdOut = generateTmId_("EXT-OUT");
        const transIdIn = generateTmId_("TMI-RTN");
        recordsOut.push(buildTmSupabaseRecord_(r, transIdOut, batchRefId, -1, "OUT_OUTSOURCE", username, nowStr));
        recordsIn.push(buildTmSupabaseRecord_(r, transIdIn, batchRefId, 1, "IN_INTERNAL", username, nowStr));
      });

      if (recordsOut.length > 0) {
        sendSupabaseBatchPost_(TM_DB_TABLES.OUT_OUTSOURCE, recordsOut, 100);
        sendSupabaseBatchPost_(TM_DB_TABLES.IN_INTERNAL, recordsIn, 100);
        savedCount = recordsOut.length;
      }
    }

    const updatedKpi = calculateTmKpis_();

    return {
      status: true,
      message: "Đã lưu thành công " + savedCount + " giao dịch cắt biên vào Supabase (Mã lô: " + batchRefId + ")!",
      batchRefId: batchRefId,
      savedCount: savedCount,
      kpi: updatedKpi
    };
  } catch (err) {
    return {
      status: false,
      message: "Lỗi trong quá trình lưu dữ liệu vào Supabase: " + err.message
    };
  } finally {
    try {
      lock.releaseLock();
    } catch (e) {}
  }
}

/**
 * ============================================================
 * GET TRANSACTION HISTORY & BALANCES - 100% SUPABASE
 * ============================================================
 */
function getTmTransactionHistory(sessionToken, filterOptions) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  try {
    filterOptions = filterOptions || {};

    const targetSheet = String(filterOptions.sheetType || "ALL").trim().toUpperCase();
    const fromDate = filterOptions.fromDate ? String(filterOptions.fromDate).trim() : "";
    const toDate = filterOptions.toDate ? String(filterOptions.toDate).trim() : "";
    const modelCode = filterOptions.modelCode ? String(filterOptions.modelCode).trim().toUpperCase() : "";
    const pantoneCode = filterOptions.pantoneCode ? String(filterOptions.pantoneCode).trim().toUpperCase() : "";
    const partner = filterOptions.partner ? String(filterOptions.partner).trim().toLowerCase() : "";

    const tablesToRead = [];
    if (targetSheet === "ALL" || targetSheet === "TM_IN_INTERNAL" || targetSheet === "IN_INTERNAL") {
      tablesToRead.push({ table: TM_DB_TABLES.IN_INTERNAL, sheetName: "TM_IN_INTERNAL", label: "Nhận Nội Bộ (Xưởng D)", sign: 1 });
    }
    if (targetSheet === "ALL" || targetSheet === "TM_OUT_INTERNAL" || targetSheet === "OUT_INTERNAL") {
      tablesToRead.push({ table: TM_DB_TABLES.OUT_INTERNAL, sheetName: "TM_OUT_INTERNAL", label: "Xuất Cắt Ngoài", sign: -1 });
    }
    if (targetSheet === "ALL" || targetSheet === "TM_IN_OUTSOURCE" || targetSheet === "IN_OUTSOURCE") {
      tablesToRead.push({ table: TM_DB_TABLES.IN_OUTSOURCE, sheetName: "TM_IN_OUTSOURCE", label: "Gia Công Ngoài Nhận", sign: 1 });
    }
    if (targetSheet === "ALL" || targetSheet === "TM_OUT_OUTSOURCE" || targetSheet === "OUT_OUTSOURCE") {
      tablesToRead.push({ table: TM_DB_TABLES.OUT_OUTSOURCE, sheetName: "TM_OUT_OUTSOURCE", label: "Gia Công Ngoài Xuất Trả", sign: -1 });
    }

    const allRecords = [];

    tablesToRead.forEach(function(item) {
      if (!isSupabaseEnabled()) return;
      const rows = fetchAllSupabaseRows_(item.table, "*", "id.desc");

      rows.forEach(function(row) {
        const transId = String(row.trans_id || "").trim();
        const refId = String(row.ref_trans_id || "").trim();
        const rawDate = row.date;
        let dateStr = "";
        if (rawDate instanceof Date) {
          dateStr = Utilities.formatDate(rawDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
        } else {
          dateStr = String(rawDate || "").trim();
        }

        const shift = String(row.shift || "").trim();
        const partnerOrDept = String(row.partner_or_dept || "").trim();
        const mCode = String(row.model_code || "").trim();
        const pCode = String(row.pantone_code || "").trim();
        const sep = String(row.separator || "").trim();
        const note = String(row.note || "").trim();

        // Check filters
        if (fromDate && dateStr < fromDate) return;
        if (toDate && dateStr > toDate) return;
        if (modelCode && mCode.toUpperCase().indexOf(modelCode) < 0) return;
        if (pantoneCode && pCode.toUpperCase().indexOf(pantoneCode) < 0) return;
        if (partner && partnerOrDept.toLowerCase().indexOf(partner) < 0) return;

        // Size values
        const sizeObj = {};
        for (let i = 0; i < TM_STANDARD_SIZES.length; i++) {
          const szLabel = TM_STANDARD_SIZES[i].size;
          const colName = getTmSizeColumnName_(szLabel);
          const szVal = row[colName];
          sizeObj[szLabel] = (szVal !== "" && szVal !== undefined && szVal !== null) ? Number(szVal) : 0;
        }

        const totalPairs = Number(row.total_pairs || 0);
        const transType = String(row.transaction_type || item.sheetName).trim();
        const createdBy = String(row.created_by || "").trim();
        const createdAt = String(row.created_at || "").trim();

        allRecords.push({
          sheet: item.sheetName,
          sheetLabel: item.label,
          sign: item.sign,
          transId: transId,
          refId: refId,
          date: dateStr,
          shift: shift,
          partnerOrDept: partnerOrDept,
          modelCode: mCode,
          pantoneCode: pCode,
          separator: sep,
          note: note,
          sizes: sizeObj,
          totalPairs: totalPairs,
          transType: transType,
          createdBy: createdBy,
          createdAt: createdAt
        });
      });
    });

    // Sort descending by date and transId
    allRecords.sort(function(a, b) {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.transId.localeCompare(a.transId);
    });

    const kpi = calculateTmKpis_();

    return {
      status: true,
      data: {
        records: allRecords,
        totalCount: allRecords.length,
        kpi: kpi
      }
    };
  } catch (err) {
    return {
      status: false,
      message: "Lỗi tra cứu lịch sử giao dịch: " + err.message
    };
  }
}

/**
 * ============================================================
 * GET TM REPORT DATA (KPI, GROUPED WIP BALANCE, DETAIL LOGS) - 100% SUPABASE
 * ============================================================
 */
function getTmReportData(sessionToken, filterOptions) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  try {
    filterOptions = filterOptions || {};

    const fromDate = filterOptions.fromDate ? String(filterOptions.fromDate).trim() : "";
    const toDate = filterOptions.toDate ? String(filterOptions.toDate).trim() : "";
    const modelCode = filterOptions.modelCode ? String(filterOptions.modelCode).trim().toUpperCase() : "";
    const pantoneCode = filterOptions.pantoneCode ? String(filterOptions.pantoneCode).trim().toUpperCase() : "";
    const separator = filterOptions.separator !== undefined && filterOptions.separator !== "ALL" ? String(filterOptions.separator).trim().toUpperCase() : "";
    const scope = String(filterOptions.scope || "ALL").trim().toUpperCase(); // ALL | WORKSHOP | OUTSOURCE
    const partner = filterOptions.partner && filterOptions.partner !== "ALL" ? String(filterOptions.partner).trim().toLowerCase() : "";
    const shift = filterOptions.shift && filterOptions.shift !== "ALL" ? String(filterOptions.shift).trim() : "";
    const sheetType = filterOptions.sheetType && filterOptions.sheetType !== "ALL" ? String(filterOptions.sheetType).trim().toUpperCase() : "ALL";

    // Read all 4 tables from Supabase
    const tableConfigs = [
      { table: TM_DB_TABLES.IN_INTERNAL, sheetName: "TM_IN_INTERNAL", label: "Nhận Nội Bộ (Xưởng D)", sign: 1, scope: "WORKSHOP", type: "IN_INTERNAL" },
      { table: TM_DB_TABLES.OUT_INTERNAL, sheetName: "TM_OUT_INTERNAL", label: "Xuất Cắt Ngoài", sign: -1, scope: "WORKSHOP", type: "OUT_INTERNAL" },
      { table: TM_DB_TABLES.IN_OUTSOURCE, sheetName: "TM_IN_OUTSOURCE", label: "Gia Công Ngoài Nhận", sign: 1, scope: "OUTSOURCE", type: "IN_OUTSOURCE" },
      { table: TM_DB_TABLES.OUT_OUTSOURCE, sheetName: "TM_OUT_OUTSOURCE", label: "Gia Công Ngoài Xuất Trả", sign: -1, scope: "OUTSOURCE", type: "OUT_OUTSOURCE" }
    ];

    const allFilteredTransactions = [];
    const rawAllTransactions = []; // for global KPI calculation

    tableConfigs.forEach(function(item) {
      if (!isSupabaseEnabled()) return;
      const rows = fetchAllSupabaseRows_(item.table, "*", "id.desc");

      rows.forEach(function(row) {
        const transId = String(row.trans_id || "").trim();
        const refId = String(row.ref_trans_id || "").trim();
        const rawDate = row.date;
        let dateStr = "";
        if (rawDate instanceof Date) {
          dateStr = Utilities.formatDate(rawDate, Session.getScriptTimeZone(), "yyyy-MM-dd");
        } else {
          dateStr = String(rawDate || "").trim();
        }

        const rowShift = String(row.shift || "").trim();
        const partnerOrDept = String(row.partner_or_dept || "").trim();
        const mCode = String(row.model_code || "").trim();
        const pCode = String(row.pantone_code || "").trim();
        const sep = (row.separator !== undefined && row.separator !== null) ? String(row.separator).trim() : "";
        const note = String(row.note || "").trim();

        // Sizes
        const sizeObj = {};
        for (let i = 0; i < TM_STANDARD_SIZES.length; i++) {
          const szLabel = TM_STANDARD_SIZES[i].size;
          const colName = getTmSizeColumnName_(szLabel);
          const szVal = row[colName];
          sizeObj[szLabel] = (szVal !== "" && szVal !== undefined && szVal !== null) ? Number(szVal) : 0;
        }

        const totalPairs = Number(row.total_pairs || 0);
        const transType = String(row.transaction_type || item.type).trim();
        const createdBy = String(row.created_by || "").trim();
        const createdAt = String(row.created_at || "").trim();

        const record = {
          sheet: item.sheetName,
          sheetLabel: item.label,
          sign: item.sign,
          scope: item.scope,
          transType: transType,
          transId: transId,
          refId: refId,
          date: dateStr,
          shift: rowShift,
          partnerOrDept: partnerOrDept,
          modelCode: mCode,
          pantoneCode: pCode,
          separator: sep,
          note: note,
          sizes: sizeObj,
          totalPairs: totalPairs,
          createdBy: createdBy,
          createdAt: createdAt
        };

        rawAllTransactions.push(record);

        // Check user filters
        if (sheetType !== "ALL" && item.sheetName !== sheetType && item.type !== sheetType) return;
        if (scope === "WORKSHOP" && item.scope !== "WORKSHOP") return;
        if (scope === "OUTSOURCE" && item.scope !== "OUTSOURCE") return;

        if (fromDate && dateStr < fromDate) return;
        if (toDate && dateStr > toDate) return;
        if (modelCode && modelCode !== "ALL" && mCode.toUpperCase().indexOf(modelCode) < 0) return;
        if (pantoneCode && pantoneCode !== "ALL" && pCode.toUpperCase().indexOf(pantoneCode) < 0) return;
        if (separator && separator !== "ALL") {
          if (separator === "-" || separator === "TRỐNG" || separator === "EMPTY") {
            if (sep !== "" && sep !== "-") return;
          } else if (sep.toUpperCase() !== separator) {
            return;
          }
        }
        if (partner && partnerOrDept.toLowerCase().indexOf(partner) < 0) return;
        if (shift && rowShift !== shift) return;

        allFilteredTransactions.push(record);
      });
    });

    // Sort transactions descending
    allFilteredTransactions.sort(function(a, b) {
      if (b.date !== a.date) return b.date.localeCompare(a.date);
      return b.transId.localeCompare(a.transId);
    });

    // Calculate Global and Period KPIs
    let totalWorkshopIn = 0;
    let totalOutsourceOut = 0;
    let totalOutsourceReturn = 0;

    rawAllTransactions.forEach(function(r) {
      const absTotal = Math.abs(r.totalPairs);
      if (r.sheet === "TM_IN_INTERNAL") totalWorkshopIn += absTotal;
      else if (r.sheet === "TM_OUT_INTERNAL") totalOutsourceOut += absTotal;
      else if (r.sheet === "TM_OUT_OUTSOURCE") totalOutsourceReturn += absTotal;
    });

    const workshopWip = Math.max(0, totalWorkshopIn - totalOutsourceOut);
    const outsourceWip = Math.max(0, totalOutsourceOut - totalOutsourceReturn);
    const totalSystemWip = workshopWip + outsourceWip;

    // Filtered Period KPIs
    let periodWorkshopIn = 0;
    let periodOutsourceOut = 0;
    let periodOutsourceReturn = 0;
    allFilteredTransactions.forEach(function(r) {
      const absTotal = Math.abs(r.totalPairs);
      if (r.sheet === "TM_IN_INTERNAL") periodWorkshopIn += absTotal;
      else if (r.sheet === "TM_OUT_INTERNAL") periodOutsourceOut += absTotal;
      else if (r.sheet === "TM_OUT_OUTSOURCE") periodOutsourceReturn += absTotal;
    });

    // Calculate Grouped WIP Balances (by Model + Pantone + Separator + Scope/Partner)
    const wipGroups = {};

    allFilteredTransactions.forEach(function(r) {
      const mCode = r.modelCode || "Unknown";
      const pCode = r.pantoneCode || "";
      const sep = r.separator || "";
      const scopeKey = r.scope;
      const partnerKey = scopeKey === "WORKSHOP" ? "Xưởng IP (D)" : (r.partnerOrDept || "Đối tác ngoài");

      const groupKey = scopeKey + "__" + partnerKey + "__" + mCode + "__" + pCode + "__" + sep;

      if (!wipGroups[groupKey]) {
        wipGroups[groupKey] = {
          scope: scopeKey,
          partnerOrDept: partnerKey,
          modelCode: mCode,
          pantoneCode: pCode,
          separator: sep,
          inflow: 0,
          outflow: 0,
          returned: 0,
          balance: 0,
          sizes: {}
        };
        TM_STANDARD_SIZES.forEach(function(s) {
          wipGroups[groupKey].sizes[s.size] = 0;
        });
      }

      const g = wipGroups[groupKey];
      const absTotal = Math.abs(r.totalPairs);

      if (r.sheet === "TM_IN_INTERNAL") {
        g.inflow += absTotal;
      } else if (r.sheet === "TM_OUT_INTERNAL") {
        g.outflow += absTotal;
      } else if (r.sheet === "TM_IN_OUTSOURCE") {
        g.inflow += absTotal;
      } else if (r.sheet === "TM_OUT_OUTSOURCE") {
        g.returned += absTotal;
        g.outflow += absTotal;
      }

      // Sizes accumulation (with sign)
      TM_STANDARD_SIZES.forEach(function(s) {
        const szVal = Number((r.sizes && r.sizes[s.size]) || 0);
        g.sizes[s.size] += szVal;
      });
    });

    const groupedWipList = Object.values(wipGroups).map(function(g) {
      if (g.scope === "WORKSHOP") {
        g.balance = Math.max(0, g.inflow - g.outflow);
      } else {
        g.balance = Math.max(0, g.inflow - g.returned);
      }
      return g;
    });

    // Sort grouped WIP descending by balance then model
    groupedWipList.sort(function(a, b) {
      if (b.balance !== a.balance) return b.balance - a.balance;
      return a.modelCode.localeCompare(b.modelCode);
    });

    // Load Mappings & Partners directly from Supabase
    const mappings = getTmMappings_(sessionToken);
    const partners = getTmPartnersList_();
    const departments = getTmDeptsList_();

    return {
      status: true,
      data: {
        kpis: {
          totalWorkshopIn: totalWorkshopIn,
          totalOutsourceOut: totalOutsourceOut,
          totalOutsourceReturn: totalOutsourceReturn,
          workshopWip: workshopWip,
          outsourceWip: outsourceWip,
          totalSystemWip: totalSystemWip,
          periodWorkshopIn: periodWorkshopIn,
          periodOutsourceOut: periodOutsourceOut,
          periodOutsourceReturn: periodOutsourceReturn
        },
        groupedWip: groupedWipList,
        transactions: allFilteredTransactions,
        mappings: mappings,
        partners: partners,
        departments: departments,
        sizes: TM_STANDARD_SIZES
      }
    };
  } catch (err) {
    return {
      status: false,
      message: "Lỗi tải dữ liệu báo cáo TM từ Supabase: " + err.message
    };
  }
}

/**
 * ============================================================
 * ADD NEW OUTSOURCING PARTNER - 100% SUPABASE
 * ============================================================
 */
function addTmPartner(sessionToken, partnerData) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  const name = String(partnerData && partnerData.name || "").trim();
  if (!name) {
    return { status: false, message: "Vui lòng nhập tên đối tác gia công." };
  }

  try {
    const phone = String(partnerData.phone || "").trim();
    const address = String(partnerData.address || "").trim();
    const notes = String(partnerData.notes || "").trim();
    const nowStr = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");

    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
      const currentList = getTmPartnersList_();
      const newId = "TM-P" + String(currentList.length + 1).padStart(3, "0");

      const payload = {
        partner_id: newId,
        partner_name: name,
        phone: phone,
        address: address,
        status: "Active",
        notes: notes,
        created_at: new Date().toISOString()
      };

      supabaseFetch_("/rest/v1/" + TM_DB_TABLES.PARTNERS, {
        method: "post",
        payload: payload,
        headers: { "Prefer": "return=minimal" }
      });

      return {
        status: true,
        message: "Đã thêm đối tác mới vào Supabase: " + name,
        partner: { id: newId, name: name, phone: phone, address: address, status: "Active" }
      };
    } else {
      return { status: false, message: "Supabase chưa được cấu hình kết nối." };
    }
  } catch (err) {
    return {
      status: false,
      message: "Lỗi thêm đối tác: " + err.message
    };
  }
}
