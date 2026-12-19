/**
 * ============================================================
 * IP PRODUCTION SERVICE (PHÂN HỆ IP SẢN XUẤT)
 *
 * Spreadsheet:
 *   https://docs.google.com/spreadsheets/d/1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU/edit?gid=2025417131#gid=2025417131
 *
 * Spreadsheet ID:
 *   1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU
 *
 * Sheet GID:
 *   2025417131
 *
 * Ca làm việc (Shifts):
 *   - Ca A
 *   - Ca B
 *
 * Quy tắc:
 *   1. Mỗi Planning Code có:
 *      - Dòng ORDER: Gom từ ORDER_LIST (bỏ qua đơn hàng LOSS)
 *      - Dòng SẢN XUẤT: Các bản ghi theo ngày Product Date & Ca làm việc (Ca A, Ca B)
 *      - Dòng REMAIN: Order - Tổng Sản Xuất (Ca A + Ca B)
 *   2. Group theo Model Code thành các Tab trên giao diện.
 *   3. Mỗi Planning Code có Stage: PRD (Đang sản xuất) hoặc CLS (Đã đóng).
 *   4. Nhập số lượng sản xuất mỗi ngày bao gồm Ca A và Ca B.
 * ============================================================
 */

const CORE_DATABASE_ID = "1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU";
const CORE_SETUP_SHEET_GID = 2025417131;
const ROOT_DRIVE_FOLDER_ID = "1Xtm3_IZlDSRIIZvgxyP-JAoCF7-GM9mu";

const IP_PROD_DATABASE_ID = "15XJUA3xLY6zrlnxr7kl43ItwZPiv_qkj1qb6xCaBzbs";
const IP_BARCODE_LOG_SHEET_GID = 1962026058;

const IP_PRODUCTION_DB_CODE = "IP_PRODUCTION";
const IP_PRODUCTION_TABLE_NAME = "IP_PRODUCTION";

/**
 * Danh sách 29 kích thước chuẩn (1 -> 15 bước 0.5) giống hệt Order List
 */
const IP_STANDARD_SIZES = (function() {
  const list = [];
  for (let s = 1; s <= 15; s += 0.5) {
    list.push(String(s));
  }
  return list;
})();

/**
 * Tính số mm tương ứng cho từng size (1 -> 160mm, 1.5 -> 165mm, ..., 15 -> 300mm)
 */
function getIpSizeMm(sizeStr) {
  const num = parseFloat(sizeStr);
  if (isNaN(num)) return "";
  const idx = Math.round((num - 1) / 0.5);
  return String(160 + idx * 5);
}

/**
 * Chuẩn hóa header của cột Size (khớp '1', '1.5', ..., '15' hoặc 'Size 1', 'Size 1.5', '1/160', 'Size 1/160mm', v.v.)
 */
function normalizeIpSizeHeader_(header) {
  if (!header) return null;
  let str = String(header).replace(/[\r\n\t]/g, ' ').trim().toUpperCase();
  if (!str) return null;
  if (str === 'TOTAL' || str === 'PLANNING CODE' || str === 'NO' || str === 'NO.' || str === 'NO .' || str === 'SEQ' || str === 'DIVIDE' || str.startsWith('ETD')) {
    return null;
  }
  str = str.replace(/^(?:SIZE\s*|MOLD\s*|KHUÔN\s*|KHUON\s*)/i, '').trim();
  const m = str.match(/^(\d+(?:\.\d+)?)/);
  if (m) {
    const num = parseFloat(m[1]);
    if (!isNaN(num) && num >= 1 && num <= 15 && (num * 10) % 5 === 0) {
      return String(num);
    }
  }
  return null;
}

/**
 * Nhận diện chính xác chỉ mục cột cho 29 size chuẩn từ bảng ORDER_LIST
 * Kết hợp cả định vị tương đối sau cột TOTAL và khớp theo tên Header
 */
function getIpOrderSizeCols_(oHeaders, oIdxTotal) {
  const oSizeCols = {};
  if (!oHeaders || oHeaders.length === 0) return oSizeCols;

  // 1. Quét tìm cột đầu tiên khớp với mỗi size (tránh quét phải cột trùng ở cuối bảng)
  const firstFoundCols = {};
  for (let c = 0; c < oHeaders.length; c++) {
    if (oIdxTotal >= 0 && c <= oIdxTotal) continue;
    const sNorm = normalizeIpSizeHeader_(oHeaders[c]);
    if (sNorm && firstFoundCols[sNorm] === undefined) {
      firstFoundCols[sNorm] = c;
    }
  }

  // 2. Nếu có cột TOTAL, 29 cột tiếp theo sau TOTAL (oIdxTotal + 1 .. oIdxTotal + 29)
  // là vị trí chuẩn theo quy cách của ERP ORDER_LIST
  if (oIdxTotal >= 0) {
    for (let i = 0; i < IP_STANDARD_SIZES.length; i++) {
      const s = IP_STANDARD_SIZES[i];
      const expectedCol = oIdxTotal + 1 + i;
      if (firstFoundCols[s] !== undefined) {
        oSizeCols[s] = firstFoundCols[s];
      } else if (expectedCol < oHeaders.length) {
        oSizeCols[s] = expectedCol;
      }
    }
  } else {
    for (let i = 0; i < IP_STANDARD_SIZES.length; i++) {
      const s = IP_STANDARD_SIZES[i];
      if (firstFoundCols[s] !== undefined) {
        oSizeCols[s] = firstFoundCols[s];
      }
    }
  }

  return oSizeCols;
}

/**
 * Chuẩn hóa giá trị Period về định dạng 'yyyy-mm' (ví dụ: '2026-09')
 */
function normalizePeriod_(val) {
  if (!val) return "";
  const s = String(val).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})/);
  if (m) {
    const year = m[1];
    const month = m[2].length === 1 ? ("0" + m[2]) : m[2];
    return year + "-" + month;
  }
  let m2 = s.match(/^(\d{1,2})[-/.](\d{4})/);
  if (m2) {
    const month = m2[1].length === 1 ? ("0" + m2[1]) : m2[1];
    const year = m2[2];
    return year + "-" + month;
  }
  return s.length >= 7 ? s.slice(0, 7) : s;
}

/**
 * ============================================================
 * SUPABASE ADAPTER HELPERS CHO IP SOLE MOLDING
 * ============================================================
 */
function isSupabaseIpEnabled_() {
  return typeof isSupabaseEnabled === 'function' && isSupabaseEnabled();
}

/**
 * Đọc dữ liệu ORDER_LIST từ Supabase (hoặc fallback Google Sheets)
 * Trả về { headers, rows, records } tương thích 100% cấu trúc sheet
 */
function getIpOrderListData_() {
  if (isSupabaseIpEnabled_()) {
    try {
      const records = fetchAllSupabaseRows_("order_list");
      if (records && records.length > 0) {
        const headers = [
          'NO.', 'PLANNING CODE', 'ORDER TYPE', 'DIVISION', 'STAGE',
          'CUSTOMER PO NUMBER', 'CUSTOMER NAME', 'MODEL CODE', 'PANTONE CODE', 'SEPARATOR',
          'ETD (1)', 'ETD (2)', 'ETD (3)', 'FIXED ETD', 'PERIOD', 'SEQ',
          'PAYMENT CODE', 'REMARK', 'ORDER DATE', 'DIVIDE', 'TOTAL'
        ];
        SUPABASE_SIZE_COLS.forEach(function(item) {
          headers.push(item.size);
        });
        headers.push('STAGE_PRO');
        const rows = [headers];
        records.forEach(function(rec) {
          rows.push(supabaseRecordToOrderRow_(rec));
        });
        return { headers: headers, rows: rows, records: records };
      }
      return { headers: [], rows: [], records: [] };
    } catch (e) {
      Logger.log("getIpOrderListData_ Supabase error: " + e.message);
      return { headers: [], rows: [], records: [] };
    }
  }

  try {
    const orderSheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
    if (orderSheet) {
      const rows = orderSheet.getDataRange().getDisplayValues();
      return { headers: (rows && rows[0]) || [], rows: rows || [], records: [] };
    }
  } catch (err) {
    Logger.log("getIpOrderListData_ fallback error: " + err.message);
  }
  return { headers: [], rows: [], records: [] };
}

/**
 * Đọc dữ liệu IP_PRODUCTION từ Supabase (hoặc fallback Google Sheets)
 */
function getIpProductionRecords_() {
  const prodHeaders = [
    "NO", "PLANNING CODE", "ORDER TYPE", "DIVISION", "STAGE",
    "CUSTOMER NAME", "MODEL CODE", "PANTONE CODE", "SEPARATOR", "FIXED ETD",
    "PRODUCT DATE", "SHIFT", "TOTAL"
  ];
  IP_STANDARD_SIZES.forEach(function(s) {
    prodHeaders.push("Size " + s);
  });
  prodHeaders.push("NOTE", "RECORD_ID", "CREATED_AT", "CREATED_BY");

  if (isSupabaseIpEnabled_()) {
    try {
      const records = fetchAllSupabaseRows_("ip_production", "*", "id.asc");
      if (records && records.length > 0) {
        const rows = [prodHeaders];
        records.forEach(function(rec, idx) {
          const row = [];
          row.push(rec.no || (idx + 1));
          row.push(rec.planning_code || "");
          row.push(rec.order_type || "Normal");
          row.push(rec.division || "IP");
          row.push(rec.stage || "PRD");
          row.push(rec.customer_name || "");
          row.push(rec.model_code || "");
          row.push(rec.pantone_code || "");
          row.push(rec.separator || "");
          row.push(rec.fixed_etd || "");
          row.push(rec.product_date || "");
          row.push(rec.shift || "Ca A");
          row.push(rec.total || 0);

          IP_STANDARD_SIZES.forEach(function(s) {
            const col = "size_" + s.replace('.', '_');
            row.push(rec[col] || 0);
          });

          row.push(rec.note || "");
          row.push(rec.record_id || ("IPREC-" + (idx + 1)));
          row.push(rec.created_at || "");
          row.push(rec.created_by || "");

          rows.push(row);
        });
        return { headers: prodHeaders, rows: rows, records: records };
      }
      return { headers: prodHeaders, rows: [prodHeaders], records: [] };
    } catch (e) {
      Logger.log("getIpProductionRecords_ Supabase error: " + e.message);
      return { headers: prodHeaders, rows: [prodHeaders], records: [] };
    }
  }

  try {
    const prodSheet = getIpProductionSheet_();
    if (prodSheet) {
      const rows = prodSheet.getDataRange().getDisplayValues();
      return { headers: (rows && rows[0]) || prodHeaders, rows: rows || [], records: [] };
    }
  } catch (err) {
    Logger.log("getIpProductionRecords_ fallback error: " + err.message);
  }
  return { headers: prodHeaders, rows: [prodHeaders], records: [] };
}

/**
 * Đọc dữ liệu IP_PRODUCTION_PLAN từ Supabase (hoặc fallback Google Sheets)
 */
function getIpProductionPlanRows_() {
  const planHeaders = [
    "PLAN_ID", "PLAN_DATE", "SHIFT", "MODEL_CODE", "PANTONE_CODE", "PLANNING_CODES",
    "MACHINES", "PRIORITY", "STATUS", "TOTAL_MOLDS", "TOTAL_PLAN_QTY"
  ];
  IP_STANDARD_SIZES.forEach(function(s) {
    planHeaders.push("Mold " + s);
  });
  planHeaders.push("NOTE", "CREATED_AT", "CREATED_BY", "PLAN_QUANTITIES_JSON");

  if (isSupabaseIpEnabled_()) {
    try {
      const records = fetchAllSupabaseRows_("ip_production_plan", "*", "created_at.desc");
      if (records && records.length > 0) {
        const rows = [planHeaders];
        records.forEach(function(rec) {
          const row = [];
          row.push(rec.plan_id || "");
          row.push(rec.plan_date || "");
          row.push(rec.shift || "Ca A");
          row.push(rec.model_code || "");
          row.push(rec.pantone_code || "");
          row.push(rec.planning_codes || "");
          row.push(rec.machines || "");
          row.push(rec.priority || "1");
          row.push(rec.status || "PLAN");
          row.push(rec.total_molds || 0);
          row.push(rec.total_plan_qty || 0);

          IP_STANDARD_SIZES.forEach(function(s) {
            const col = "mold_" + s.replace('.', '_');
            row.push(rec[col] || 0);
          });

          row.push(rec.note || "");
          row.push(rec.created_at || "");
          row.push(rec.created_by || "");
          row.push(typeof rec.plan_quantities_json === 'object' ? JSON.stringify(rec.plan_quantities_json) : (rec.plan_quantities_json || ""));

          rows.push(row);
        });
        return { headers: planHeaders, rows: rows, records: records };
      }
      return { headers: planHeaders, rows: [planHeaders], records: [] };
    } catch (e) {
      Logger.log("getIpProductionPlanRows_ Supabase error: " + e.message);
      return { headers: planHeaders, rows: [planHeaders], records: [] };
    }
  }

  try {
    const planSheet = getIpProductionPlanSheet_();
    if (planSheet) {
      const rows = planSheet.getDataRange().getDisplayValues();
      return { headers: (rows && rows[0]) || planHeaders, rows: rows || [], records: [] };
    }
  } catch (err) {
    Logger.log("getIpProductionPlanRows_ fallback error: " + err.message);
  }
  return { headers: planHeaders, rows: [planHeaders], records: [] };
}

/**
 * Đọc toàn bộ bảng IP_PLANNING_PRIORITY sang Map (planningCode -> priorityNumber)
 */
function getIpPlanningPriorityMap_() {
  const priorityMap = new Map();
  if (isSupabaseIpEnabled_()) {
    try {
      const records = fetchAllSupabaseRows_("ip_planning_priority", "planning_code,priority_order");
      if (records && records.length > 0) {
        records.forEach(function(r) {
          const pc = String(r.planning_code || "").trim().toUpperCase();
          const po = parseInt(r.priority_order, 10);
          if (pc) priorityMap.set(pc, isNaN(po) ? 0 : po);
        });
        return priorityMap;
      }
      return priorityMap;
    } catch (e) {
      Logger.log("getIpPlanningPriorityMap_ Supabase error: " + e.message);
      return priorityMap;
    }
  }

  try {
    const prioritySheet = getIpPlanningPrioritySheet_();
    const priorityData = prioritySheet.getDataRange().getDisplayValues();
    if (priorityData && priorityData.length > 1) {
      const prHeaders = priorityData[0].map(h => String(h || "").trim().toUpperCase());
      const idxPCode = prHeaders.indexOf("PLANNING_CODE");
      const idxPOrder = prHeaders.indexOf("PRIORITY_ORDER");
      for (let r = 1; r < priorityData.length; r++) {
        const pc = idxPCode >= 0 ? String(priorityData[r][idxPCode] || "").trim().toUpperCase() : "";
        const po = idxPOrder >= 0 ? parseInt(priorityData[r][idxPOrder], 10) : 0;
        if (pc) priorityMap.set(pc, isNaN(po) ? 0 : po);
      }
    }
  } catch (err) {
    Logger.log("getIpPlanningPriorityMap_ error: " + err.message);
  }
  return priorityMap;
}

/**
 * Đọc toàn bộ bảng IP_PLANNING_STAGE sang Map (planningCode -> { stage, updatedAt, updatedBy, note })
 */
function getIpPlanningStageMap_() {
  const planningStageMap = new Map();
  if (isSupabaseIpEnabled_()) {
    try {
      const records = fetchAllSupabaseRows_("ip_planning_stage", "planning_code,stage,updated_at,updated_by,note");
      if (records && records.length > 0) {
        records.forEach(function(r) {
          const pCode = String(r.planning_code || "").trim().toUpperCase();
          const rawStg = String(r.stage || "PRD").trim().toUpperCase();
          let stg = "PRD";
          if (rawStg === "CLS" || rawStg === "CLOSED" || rawStg === "ĐÃ ĐÓNG") stg = "CLS";
          else if (rawStg === "COMP" || rawStg === "COMPLETED" || rawStg === "COMPLETE" || rawStg === "HOÀN THÀNH") stg = "COMP";
          else if (rawStg === "PRD" || rawStg === "RUNNING" || rawStg === "PROD") stg = "PRD";
          if (pCode) {
            planningStageMap.set(pCode, {
              stage: stg,
              updatedAt: r.updated_at || "",
              updatedBy: r.updated_by || "",
              note: r.note || ""
            });
          }
        });
        return planningStageMap;
      }
    } catch (e) {
      Logger.log("getIpPlanningStageMap_ Supabase error: " + e.message);
    }
  }

  try {
    const stageSheet = getIpPlanningStageSheet_();
    const stageData = stageSheet.getDataRange().getDisplayValues();
    if (stageData && stageData.length > 1) {
      const sHeaders = stageData[0].map(function(h) { return String(h || "").trim().toUpperCase(); });
      const idxPlan = findColumnIndex_(sHeaders, ["PLANNING_CODE", "PLANNING CODE", "PLANNING", "MÃ KẾ HOẠCH"]);
      const idxStg = findColumnIndex_(sHeaders, ["STAGE", "STATUS", "TRẠNG THÁI"]);
      const idxUpd = findColumnIndex_(sHeaders, ["UPDATED_AT", "UPDATED AT", "NGÀY CẬP NHẬT"]);
      const idxUser = findColumnIndex_(sHeaders, ["UPDATED_BY", "UPDATED BY", "NGƯỜI CẬP NHẬT"]);
      const idxNote = findColumnIndex_(sHeaders, ["NOTE", "GHI CHÚ"]);

      for (let r = 1; r < stageData.length; r++) {
        const pCode = idxPlan >= 0 ? String(stageData[r][idxPlan] || "").trim().toUpperCase() : "";
        const rawStg = idxStg >= 0 ? String(stageData[r][idxStg] || "").trim().toUpperCase() : "";
        let stg = "PRD";
        if (rawStg === "CLS" || rawStg === "CLOSED" || rawStg === "ĐÃ ĐÓNG") {
          stg = "CLS";
        } else if (rawStg === "COMP" || rawStg === "COMPLETED" || rawStg === "COMPLETE" || rawStg === "HOÀN THÀNH") {
          stg = "COMP";
        } else if (rawStg === "PRD" || rawStg === "RUNNING" || rawStg === "PROD") {
          stg = "PRD";
        }
        if (pCode) {
          planningStageMap.set(pCode, {
            stage: stg,
            updatedAt: idxUpd >= 0 ? stageData[r][idxUpd] : "",
            updatedBy: idxUser >= 0 ? stageData[r][idxUser] : "",
            note: idxNote >= 0 ? stageData[r][idxNote] : ""
          });
        }
      }
    }
  } catch (err) {
    Logger.log("getIpPlanningStageMap_ error: " + err.message);
  }
  return planningStageMap;
}

/**
 * ============================================================
 * LẤY HOẶC TẠO GOOGLE SPREADSHEET CHO IP PRODUCTION
 * - Đọc từ Sheet SETUP (GID 2025417131) trong Core DB
 * - Nếu chưa có, tạo Spreadsheet mới trong thư mục 1Xtm3_IZlDSRIIZvgxyP-JAoCF7-GM9mu
 * - Đăng ký DB_CODE IP_PRODUCTION vào SETUP để dùng chung toàn hệ thống
 * ============================================================
 */
function getIpProductionSpreadsheet_() {
  // 1. Ưu tiên mở trực tiếp Database chính thức của IP Production (15XJUA3xLY6zrlnxr7kl43ItwZPiv_qkj1qb6xCaBzbs)
  if (typeof IP_PROD_DATABASE_ID !== 'undefined' && IP_PROD_DATABASE_ID) {
    try {
      const ss = SpreadsheetApp.openById(IP_PROD_DATABASE_ID);
      ensureIpProductionSheetStructure_(ss);
      return ss;
    } catch (e) {
      Logger.log("Không thể mở Spreadsheet từ IP_PROD_DATABASE_ID (" + IP_PROD_DATABASE_ID + "): " + e.message);
    }
  }

  const coreSs = SpreadsheetApp.openById(CORE_DATABASE_ID);
  let setupSheet = null;
  const sheets = coreSs.getSheets();
  for (let i = 0; i < sheets.length; i++) {
    if (sheets[i].getSheetId() === CORE_SETUP_SHEET_GID) {
      setupSheet = sheets[i];
      break;
    }
  }
  if (!setupSheet) {
    setupSheet = coreSs.getSheetByName("SETUP");
  }

  if (!setupSheet) {
    throw new Error("Không tìm thấy Sheet SETUP trong Core Database.");
  }

  // Dọn dẹp các dòng rác có thể đã ghi nhầm vào sheet SETUP
  cleanCorruptedSetupRows_(setupSheet);

  const data = setupSheet.getDataRange().getValues();
  const headers = (data && data.length > 0) ? data[0].map(function(h) { return String(h || "").trim().toUpperCase(); }) : [];
  const dbCodeCol = headers.indexOf("DB_CODE");
  const fileIdCol = headers.indexOf("FILE_ID");
  const statusCol = headers.indexOf("STATUS");

  let prodFileId = "";
  let prodRowIndex = -1;
  const candidateCodes = ["IP_PRODUCTION", "PRODUCTION", "ERP_PRODUCTION"];

  if (dbCodeCol !== -1 && fileIdCol !== -1 && data.length > 1) {
    for (let r = 1; r < data.length; r++) {
      const code = String(data[r][dbCodeCol] || "").trim().toUpperCase();
      if (candidateCodes.indexOf(code) !== -1) {
        const fid = String(data[r][fileIdCol] || "").trim();
        if (fid) {
          prodFileId = fid;
          prodRowIndex = r + 1;
          break;
        }
      }
    }
  }

  // Nếu đã cấu hình fileId trong SETUP, mở kiểm tra
  if (prodFileId) {
    try {
      const ss = SpreadsheetApp.openById(prodFileId);
      ensureIpProductionSheetStructure_(ss);
      return ss;
    } catch (e) {
      Logger.log("Không thể mở Spreadsheet từ SETUP ID: " + prodFileId + ". Sẽ khởi tạo lại: " + e.message);
    }
  }

  // Tạo mới file Google Spreadsheet cho IP_PRODUCTION
  const newSs = SpreadsheetApp.create("ERP_PRODUCTION");
  const newId = newSs.getId();

  // Thử đưa vào thư mục gốc 1Xtm3_IZlDSRIIZvgxyP-JAoCF7-GM9mu nếu có quyền Drive
  try {
    const folder = DriveApp.getFolderById(ROOT_DRIVE_FOLDER_ID);
    const file = DriveApp.getFileById(newId);
    folder.addFile(file);
    try {
      DriveApp.getRootFolder().removeFile(file);
    } catch (ignoreRoot) {}
  } catch (driveErr) {
    Logger.log("DriveApp warning (file vẫn được lưu qua ID): " + driveErr.message);
  }

  // Cấu hình bảng dữ liệu vào file mới
  ensureIpProductionSheetStructure_(newSs);

  // Ghi nhận cấu hình vào sheet SETUP
  if (dbCodeCol !== -1 && fileIdCol !== -1) {
    const newRow = [];
    for (let c = 0; c < headers.length; c++) newRow.push("");
    newRow[dbCodeCol] = "IP_PRODUCTION";
    newRow[fileIdCol] = newId;
    if (statusCol !== -1) newRow[statusCol] = "ACTIVE";
    const nameCol = headers.indexOf("DB_NAME");
    if (nameCol !== -1) newRow[nameCol] = "ERP_PRODUCTION";
    const descCol = headers.indexOf("DESCRIPTION");
    if (descCol !== -1) newRow[descCol] = "IP Production Management";

    if (prodRowIndex > 0) {
      setupSheet.getRange(prodRowIndex, fileIdCol + 1).setValue(newId);
      if (statusCol !== -1) setupSheet.getRange(prodRowIndex, statusCol + 1).setValue("ACTIVE");
    } else {
      setupSheet.appendRow(newRow);
    }
  }

  return newSs;
}

/**
 * Dọn dẹp các dòng dữ liệu không hợp lệ có thể đã bị ghi nhầm vào sheet SETUP
 */
function cleanCorruptedSetupRows_(setupSheet) {
  try {
    const data = setupSheet.getDataRange().getValues();
    if (!data || data.length < 2) return;
    const headers = data[0].map(function(h) { return String(h || "").trim().toUpperCase(); });
    const dbCodeCol = headers.indexOf("DB_CODE");
    if (dbCodeCol === -1) return;

    for (let r = data.length - 1; r >= 1; r--) {
      const val = String(data[r][dbCodeCol] || "").trim();
      if (val.startsWith("PRD-") || /^\d+$/.test(val)) {
        setupSheet.deleteRow(r + 1);
      }
    }
  } catch (e) {
    Logger.log("Clean setup error: " + e.message);
  }
}

/**
 * Đảm bảo bảng IP_PRODUCTION và IP_PLANNING_STAGE trong spreadsheet
 */
function ensureIpProductionSheetStructure_(ss) {
  let sheet = ss.getSheetByName("IP_PRODUCTION");
  if (!sheet) {
    const sheets = ss.getSheets();
    if (sheets.length === 1 && sheets[0].getName().toLowerCase().indexOf("sheet") !== -1) {
      sheet = sheets[0];
      sheet.setName("IP_PRODUCTION");
    } else {
      sheet = ss.insertSheet("IP_PRODUCTION");
    }
  }

  const prodHeaders = [
    "NO", "PLANNING CODE", "ORDER TYPE", "DIVISION", "STAGE",
    "CUSTOMER NAME", "MODEL CODE", "PANTONE CODE", "SEPARATOR", "FIXED ETD",
    "PRODUCT DATE", "SHIFT", "TOTAL"
  ];
  // 29 size chuẩn từ 1 đến 15 bước 0.5
  IP_STANDARD_SIZES.forEach(function(s) {
    prodHeaders.push("Size " + s);
  });
  prodHeaders.push("NOTE", "RECORD_ID", "CREATED_AT", "CREATED_BY");

  const data = sheet.getDataRange().getValues();
  const firstRow = (data && data.length > 0) ? data[0] : [];
  const hasPlan = firstRow.some(function(c) {
    const s = String(c || "").trim().toUpperCase();
    return s === "PLANNING CODE" || s === "PLANNING_CODE";
  });

  if (!hasPlan) {
    sheet.clear();
    sheet.getRange(1, 1, 1, prodHeaders.length).setValues([prodHeaders]);
    sheet.getRange(1, 1, 1, prodHeaders.length)
      .setFontWeight("bold")
      .setBackground("#1e293b")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 35);
  }

  // Khởi tạo Sheet lưu Stage nếu chưa có
  let stageSheet = ss.getSheetByName("IP_PLANNING_STAGE");
  if (!stageSheet) {
    stageSheet = ss.insertSheet("IP_PLANNING_STAGE");
    const stageHeaders = ["PLANNING_CODE", "STAGE", "UPDATED_AT", "UPDATED_BY", "NOTE"];
    stageSheet.getRange(1, 1, 1, stageHeaders.length).setValues([stageHeaders]);
    stageSheet.getRange(1, 1, 1, stageHeaders.length)
      .setFontWeight("bold")
      .setBackground("#0f766e")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    stageSheet.setFrozenRows(1);
    stageSheet.setRowHeight(1, 32);
  }

  // Khởi tạo Sheet lưu Kế Hoạch / Tờ Gạch IP_PRODUCTION_PLAN
  let planSheet = ss.getSheetByName("IP_PRODUCTION_PLAN");
  if (!planSheet) {
    planSheet = ss.insertSheet("IP_PRODUCTION_PLAN");
    const planHeaders = [
      "PLAN_ID", "PLAN_DATE", "SHIFT", "MODEL_CODE", "PANTONE_CODE", "PLANNING_CODES",
      "MACHINES", "PRIORITY", "STATUS", "TOTAL_MOLDS", "TOTAL_PLAN_QTY"
    ];
    IP_STANDARD_SIZES.forEach(function(s) {
      planHeaders.push("Mold " + s);
    });
    planHeaders.push("NOTE", "CREATED_AT", "CREATED_BY");
    planSheet.getRange(1, 1, 1, planHeaders.length).setValues([planHeaders]);
    planSheet.getRange(1, 1, 1, planHeaders.length)
      .setFontWeight("bold")
      .setBackground("#1e3a8a")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    planSheet.setFrozenRows(1);
    planSheet.setRowHeight(1, 32);
  }

  // Khởi tạo Sheet lưu Thứ Tự Ưu Tiên Planning Code IP_PLANNING_PRIORITY
  let prioritySheet = ss.getSheetByName("IP_PLANNING_PRIORITY");
  if (!prioritySheet) {
    prioritySheet = ss.insertSheet("IP_PLANNING_PRIORITY");
    const priorityHeaders = ["PLANNING_CODE", "PRIORITY_ORDER", "UPDATED_AT", "UPDATED_BY"];
    prioritySheet.getRange(1, 1, 1, priorityHeaders.length).setValues([priorityHeaders]);
    prioritySheet.getRange(1, 1, 1, priorityHeaders.length)
      .setFontWeight("bold")
      .setBackground("#701a75")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    prioritySheet.setFrozenRows(1);
    prioritySheet.setRowHeight(1, 32);
  }

  // Khởi tạo Sheet lưu Điều Chỉnh Số Lượng IP_PLANNING_ADJUSTMENT
  let adjSheet = ss.getSheetByName("IP_PLANNING_ADJUSTMENT");
  if (!adjSheet) {
    adjSheet = ss.insertSheet("IP_PLANNING_ADJUSTMENT");
    const adjHeaders = ["PLANNING_CODE", "TOTAL"];
    IP_STANDARD_SIZES.forEach(function(s) {
      adjHeaders.push("Size " + s);
    });
    adjHeaders.push("PLAN_ID", "NOTE", "UPDATED_AT", "UPDATED_BY");
    adjSheet.getRange(1, 1, 1, adjHeaders.length).setValues([adjHeaders]);
    adjSheet.getRange(1, 1, 1, adjHeaders.length)
      .setFontWeight("bold")
      .setBackground("#047857")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    adjSheet.setFrozenRows(1);
    adjSheet.setRowHeight(1, 32);
  }

  // Khởi tạo Sheet lưu Tỷ Lệ Hao Hụt IP_PLANNING_LOSS
  let lossSheet = ss.getSheetByName("IP_PLANNING_LOSS");
  if (!lossSheet) {
    lossSheet = ss.insertSheet("IP_PLANNING_LOSS");
    const lossHeaders = ["PLANNING_CODE", "LOSS_RATE", "UPDATED_AT", "UPDATED_BY"];
    lossSheet.getRange(1, 1, 1, lossHeaders.length).setValues([lossHeaders]);
    lossSheet.getRange(1, 1, 1, lossHeaders.length)
      .setFontWeight("bold")
      .setBackground("#c2410c")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    lossSheet.setFrozenRows(1);
    lossSheet.setRowHeight(1, 32);
  }

  return sheet;
}

/**
 * Thiết lập bảng IP Sản Xuất
 */
function setupIpProductionTable() {
  const ss = getIpProductionSpreadsheet_();
  const sheet = ensureIpProductionSheetStructure_(ss);
  return {
    status: true,
    sheetName: sheet.getName(),
    spreadsheetId: ss.getId(),
    message: "Bảng IP Sản Xuất đã sẵn sàng!"
  };
}

/**
 * Lấy Sheet IP_PRODUCTION
 */
function getIpProductionSheet_() {
  const ss = getIpProductionSpreadsheet_();
  return ensureIpProductionSheetStructure_(ss);
}

/**
 * Lấy Sheet IP_PLANNING_STAGE
 */
function getIpPlanningStageSheet_() {
  const ss = getIpProductionSpreadsheet_();
  let stageSheet = ss.getSheetByName("IP_PLANNING_STAGE");
  if (!stageSheet) {
    stageSheet = ss.insertSheet("IP_PLANNING_STAGE");
    const stageHeaders = ["PLANNING_CODE", "STAGE", "UPDATED_AT", "UPDATED_BY", "NOTE"];
    stageSheet.getRange(1, 1, 1, stageHeaders.length).setValues([stageHeaders]);
    stageSheet.getRange(1, 1, 1, stageHeaders.length)
      .setFontWeight("bold")
      .setBackground("#0f766e")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    stageSheet.setFrozenRows(1);
    stageSheet.setRowHeight(1, 32);
  }
  return stageSheet;
}

/**
 * Tìm chỉ mục cột trong headers theo mảng tên gọi (hỗ trợ không phân biệt hoa thường, khoảng trắng, gạch dưới)
 */
function findIpColIndex_(headers, names) {
  if (!headers || !headers.length) return -1;
  const upperNames = names.map(function(n) { return String(n || '').trim().toUpperCase(); });
  for (let i = 0; i < headers.length; i++) {
    const h = String(headers[i] || '').trim().toUpperCase();
    if (upperNames.indexOf(h) !== -1) return i;
  }
  const cleanNames = upperNames.map(function(n) { return n.replace(/[\s_\-]/g, ''); });
  for (let i = 0; i < headers.length; i++) {
    const cleanH = String(headers[i] || '').trim().toUpperCase().replace(/[\s_\-]/g, '');
    if (cleanNames.indexOf(cleanH) !== -1) return i;
  }
  return -1;
}

function formatSheetDate_(val) {
  if (!val) return Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");
  if (val instanceof Date) {
    return Utilities.formatDate(val, "GMT+7", "dd/MM/yyyy");
  }
  const str = String(val).trim();
  const m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return ("0" + m[3]).slice(-2) + "/" + ("0" + m[2]).slice(-2) + "/" + m[1];
  }
  return str;
}

function formatSheetDateTime_(val) {
  if (!val) return Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy HH:mm:ss");
  if (val instanceof Date) {
    return Utilities.formatDate(val, "GMT+7", "dd/MM/yyyy HH:mm:ss");
  }
  const str = String(val).trim();
  const m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})\s*(.*)$/);
  if (m) {
    return ("0" + m[3]).slice(-2) + "/" + ("0" + m[2]).slice(-2) + "/" + m[1] + (m[4] ? " " + m[4] : "");
  }
  return str;
}

function ensureIpPlanSheetColumns_(planSheet) {
  try {
    const lastCol = Math.max(planSheet.getLastColumn(), 1);
    const data = planSheet.getRange(1, 1, 1, lastCol).getValues();
    const headers = (data && data.length > 0) ? data[0].map(h => String(h || "").trim().toUpperCase()) : [];
    if (headers.length === 0 || headers.indexOf("PLAN_ID") === -1) return;

    // 1. Kiểm tra và bổ sung cột SHIFT (Ca Làm Việc) ngay sau PLAN_DATE
    if (findIpColIndex_(headers, ["SHIFT", "CA", "CA LÀM VIỆC", "CA SX"]) === -1) {
      const idxPlanDate = findIpColIndex_(headers, ["PLAN_DATE", "PLAN DATE", "NGÀY DỰ KIẾN", "NGÀY SX"]);
      const insertAfter = idxPlanDate !== -1 ? (idxPlanDate + 1) : 2;
      planSheet.insertColumnAfter(insertAfter);
      planSheet.getRange(1, insertAfter + 1).setValue("SHIFT")
        .setFontWeight("bold")
        .setBackground("#1e3a8a")
        .setFontColor("#ffffff")
        .setHorizontalAlignment("center");
    }

    // 2. Refresh headers sau khi chèn cột SHIFT để định vị chính xác
    const updatedData = planSheet.getRange(1, 1, 1, Math.max(planSheet.getLastColumn(), 1)).getValues();
    const updatedHeaders = (updatedData && updatedData.length > 0) ? updatedData[0].map(h => String(h || "").trim().toUpperCase()) : [];

    if (findIpColIndex_(updatedHeaders, ["TOTAL_PLAN_QTY", "TOTAL PLAN QTY", "TỔNG SL KẾ HOẠCH"]) === -1) {
      const idxTotalMolds = findIpColIndex_(updatedHeaders, ["TOTAL_MOLDS", "TOTAL MOLDS", "TỔNG KHUÔN"]);
      if (idxTotalMolds !== -1) {
        planSheet.insertColumnAfter(idxTotalMolds + 1);
        planSheet.getRange(1, idxTotalMolds + 2).setValue("TOTAL_PLAN_QTY")
          .setFontWeight("bold")
          .setBackground("#1e3a8a")
          .setFontColor("#ffffff")
          .setHorizontalAlignment("center");
      }
    }
  } catch (e) {
    Logger.log("ensureIpPlanSheetColumns_ error: " + e.message);
  }
}

/**
 * Lấy Sheet IP_PRODUCTION_PLAN
 */
function getIpProductionPlanSheet_() {
  const ss = getIpProductionSpreadsheet_();
  let planSheet = ss.getSheetByName("IP_PRODUCTION_PLAN");
  if (!planSheet) {
    planSheet = ss.insertSheet("IP_PRODUCTION_PLAN");
    const planHeaders = [
      "PLAN_ID", "PLAN_DATE", "SHIFT", "MODEL_CODE", "PANTONE_CODE", "PLANNING_CODES",
      "MACHINES", "PRIORITY", "STATUS", "TOTAL_MOLDS", "TOTAL_PLAN_QTY"
    ];
    IP_STANDARD_SIZES.forEach(function(s) {
      planHeaders.push("Mold " + s);
    });
    planHeaders.push("NOTE", "CREATED_AT", "CREATED_BY");
    planSheet.getRange(1, 1, 1, planHeaders.length).setValues([planHeaders]);
    planSheet.getRange(1, 1, 1, planHeaders.length)
      .setFontWeight("bold")
      .setBackground("#1e3a8a")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    planSheet.setFrozenRows(1);
    planSheet.setRowHeight(1, 32);
  } else {
    ensureIpPlanSheetColumns_(planSheet);
  }
  return planSheet;
}

/**
 * Lấy Sheet IP_PLANNING_ADJUSTMENT
 */
function getIpPlanningAdjustmentSheet_() {
  const ss = getIpProductionSpreadsheet_();
  let adjSheet = ss.getSheetByName("IP_PLANNING_ADJUSTMENT");
  if (!adjSheet) {
    adjSheet = ss.insertSheet("IP_PLANNING_ADJUSTMENT");
    const adjHeaders = ["PLANNING_CODE", "TOTAL"];
    IP_STANDARD_SIZES.forEach(function(s) {
      adjHeaders.push("Size " + s);
    });
    adjHeaders.push("PLAN_ID", "NOTE", "UPDATED_AT", "UPDATED_BY");
    adjSheet.getRange(1, 1, 1, adjHeaders.length).setValues([adjHeaders]);
    adjSheet.getRange(1, 1, 1, adjHeaders.length)
      .setFontWeight("bold")
      .setBackground("#047857")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    adjSheet.setFrozenRows(1);
    adjSheet.setRowHeight(1, 32);
  }
  return adjSheet;
}

/**
 * ============================================================
 * QUẢN LÝ DANH SÁCH MÁY SẢN XUẤT (IP_MACHINES)
 * - Mặc định 34 máy (Máy 01 -> Máy 34)
 * - Tự động lưu vào Sheet IP_MACHINES để lưu vĩnh viễn
 * - Cho phép thêm máy mới và lưu ngay vào bảng tính
 * ============================================================
 */
const IP_DEFAULT_MACHINES = (function() {
  const list = [];
  for (let i = 1; i <= 34; i++) {
    list.push("Máy " + (i < 10 ? "0" + i : i));
  }
  return list;
})();

/**
 * Lấy hoặc tạo Sheet IP_MACHINES
 */
function getIpMachinesSheet_() {
  const ss = getIpProductionSpreadsheet_();
  let sheet = ss.getSheetByName("IP_MACHINES");
  if (!sheet) {
    const sheets = ss.getSheets();
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].getSheetId() === 443227156 || sheets[i].getName().trim().toUpperCase() === "IP_MACHINES") {
        sheet = sheets[i];
        break;
      }
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet("IP_MACHINES");
    const headers = ["MACHINE_NAME", "STATUS", "CREATED_AT", "CREATED_BY"];
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.getRange(1, 1, 1, headers.length)
      .setFontWeight("bold")
      .setBackground("#1e293b")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    sheet.setFrozenRows(1);
    sheet.setRowHeight(1, 30);

    const initialRows = [];
    for (let i = 1; i <= 34; i++) {
      const mName = "Máy " + (i < 10 ? "0" + i : i);
      initialRows.push([mName, "ACTIVE", new Date().toISOString(), "SYSTEM"]);
    }
    sheet.getRange(2, 1, initialRows.length, 4).setValues(initialRows);
  }
  return sheet;
}

/**
 * Đọc danh sách máy từ Sheet IP_MACHINES (lọc status = ACTIVE)
 */
function getIpMachinesList_() {
  if (isSupabaseIpEnabled_()) {
    try {
      const rows = fetchAllSupabaseRows_("ip_machines", "machine_name,status", "id.asc");
      if (rows && rows.length > 0) {
        const machines = [];
        const seen = new Set();
        rows.forEach(function(r) {
          const name = String(r.machine_name || "").trim();
          const status = String(r.status || "ACTIVE").trim().toUpperCase();
          if (name && (status === "ACTIVE" || status === "HOẠT ĐỘNG" || status === "TRUE" || status === "1")) {
            if (!seen.has(name.toUpperCase())) {
              seen.add(name.toUpperCase());
              machines.push(name);
            }
          }
        });
        machines.sort(function(a, b) {
          const numA = parseInt(a.replace(/\D/g, ""), 10);
          const numB = parseInt(b.replace(/\D/g, ""), 10);
          if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
          return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
        });
        if (machines.length > 0) return machines;
      }
      const fallbackMachines = [];
      for (let i = 1; i <= 34; i++) {
        fallbackMachines.push("Máy " + (i < 10 ? "0" + i : i));
      }
      return fallbackMachines;
    } catch (e) {
      Logger.log("getIpMachinesList_ Supabase error: " + e.message);
      return [];
    }
  }

  try {
    const sheet = getIpMachinesSheet_();
    const data = sheet.getDataRange().getDisplayValues();
    if (!data || data.length < 2) {
      const initialRows = [];
      for (let i = 1; i <= 34; i++) {
        const mName = "Máy " + (i < 10 ? "0" + i : i);
        initialRows.push([mName, "ACTIVE", new Date().toISOString(), "SYSTEM"]);
      }
      sheet.getRange(2, 1, initialRows.length, 4).setValues(initialRows);
      return initialRows.map(r => r[0]);
    }

    const headers = data[0].map(h => String(h || "").trim().toUpperCase());
    const idxName = findIpColIndex_(headers, ["MACHINE_NAME", "MACHINE", "MÁY SẢN XUẤT", "MÁY", "TÊN MÁY"]);
    const idxStatus = findIpColIndex_(headers, ["STATUS", "TRẠNG THÁI"]);

    const machines = [];
    const seen = new Set();
    for (let r = 1; r < data.length; r++) {
      const name = idxName >= 0 ? String(data[r][idxName] || "").trim() : String(data[r][0] || "").trim();
      const status = idxStatus >= 0 ? String(data[r][idxStatus] || "ACTIVE").trim().toUpperCase() : "ACTIVE";
      if (name && (status === "ACTIVE" || status === "HOẠT ĐỘNG" || status === "TRUE" || status === "1")) {
        if (!seen.has(name.toUpperCase())) {
          seen.add(name.toUpperCase());
          machines.push(name);
        }
      }
    }

    machines.sort(function(a, b) {
      const numA = parseInt(a.replace(/\D/g, ""), 10);
      const numB = parseInt(b.replace(/\D/g, ""), 10);
      if (!isNaN(numA) && !isNaN(numB)) return numA - numB;
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
    });

    return machines.length > 0 ? machines : IP_DEFAULT_MACHINES.slice();
  } catch (err) {
    Logger.log("getIpMachinesList_ error: " + err.message);
    return IP_DEFAULT_MACHINES.slice();
  }
}

/**
 * Lấy danh sách Model Code từ cột B của Sheet MAPPING (gid: 2009922416)
 * Spreadsheet ID: 1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU
 */
function getMappingModelCodesList_() {
  if (isSupabaseIpEnabled_()) {
    try {
      const res = supabaseFetch_("/rest/v1/master_mapping?category=eq.model&select=code&order=sort_order.asc,code.asc&limit=2000");
      const records = (res && res.json) || [];
      if (records.length > 0) {
        const set = new Set();
        records.forEach(function(r) {
          const code = String(r.code || "").trim();
          if (code && code !== "-" && code.toUpperCase() !== "MODEL CODE" && code.toUpperCase() !== "MODEL") {
            set.add(code);
          }
        });
        if (set.size > 0) {
          return Array.from(set).sort(function(a, b) {
            return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
          });
        }
      }
    } catch (e) {
      Logger.log("getMappingModelCodesList_ Supabase error: " + e.message);
    }
  }

  try {
    let sheet = null;
    if (typeof getMappingSheetInstance_ === "function") {
      sheet = getMappingSheetInstance_();
    }
    if (!sheet) {
      const ss = SpreadsheetApp.openById("1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU");
      if (ss) {
        const sheets = ss.getSheets();
        for (let i = 0; i < sheets.length; i++) {
          if (sheets[i].getSheetId() === 2009922416 || sheets[i].getName().trim().toUpperCase() === "MAPPING") {
            sheet = sheets[i];
            break;
          }
        }
        if (!sheet) sheet = ss.getSheetByName("MAPPING");
      }
    }
    if (!sheet) return [];
    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];

    const values = sheet.getRange(2, 2, lastRow - 1, 1).getDisplayValues();
    const set = new Set();
    for (let i = 0; i < values.length; i++) {
      const code = String(values[i][0] || "").trim();
      if (code && code !== "-" && code.toUpperCase() !== "MODEL CODE" && code.toUpperCase() !== "MODEL") {
        set.add(code);
      }
    }
    return Array.from(set).sort(function(a, b) {
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
    });
  } catch (err) {
    Logger.log("getMappingModelCodesList_ error: " + err.message);
    return [];
  }
}

/**
 * API: Thêm máy mới và lưu vĩnh viễn vào Sheet IP_MACHINES
 */
function addIpProductionMachine(sessionToken, machineName) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  machineName = String(machineName || "").trim();
  if (!machineName) {
    return {
      status: false,
      message: "Tên máy không được để trống."
    };
  }

  try {
    const sheet = getIpMachinesSheet_();
    const data = sheet.getDataRange().getDisplayValues();
    const headers = (data && data.length > 0) ? data[0].map(h => String(h || "").trim().toUpperCase()) : [];
    const idxName = headers.indexOf("MACHINE_NAME");

    for (let r = 1; r < data.length; r++) {
      const existing = idxName >= 0 ? String(data[r][idxName] || "").trim() : String(data[r][0] || "").trim();
      if (existing.toUpperCase() === machineName.toUpperCase()) {
        return {
          status: true,
          message: "Máy '" + machineName + "' đã có sẵn trong hệ thống.",
          data: {
            machineName: existing,
            machines: getIpMachinesList_()
          }
        };
      }
    }

    const creatorName = (session.user && session.user.fullName) || (session.user && session.user.username) || "User";
    if (isSupabaseIpEnabled_()) {
      try {
        supabaseFetch_("/rest/v1/ip_machines", {
          method: "post",
          payload: {
            machine_name: machineName,
            status: "ACTIVE",
            created_by: creatorName,
            created_at: new Date().toISOString()
          }
        });
      } catch (eSup) {
        Logger.log("addIpProductionMachine Supabase error: " + eSup.message);
      }
    }
    sheet.appendRow([machineName, "ACTIVE", new Date().toISOString(), creatorName]);

    return {
      status: true,
      message: "Đã thêm và lưu máy '" + machineName + "' thành công!",
      data: {
        machineName: machineName,
        machines: getIpMachinesList_()
      }
    };
  } catch (err) {
    return {
      status: false,
      message: "Không thể lưu máy mới: " + err.message
    };
  }
}

/**
 * API: Lấy danh sách máy sản xuất
 */
function getIpProductionMachines(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  return {
    status: true,
    data: getIpMachinesList_()
  };
}

/**
 * Đọc toàn bộ bảng IP_PLANNING_ADJUSTMENT sang Map (planningCode -> { total, sizes, planId })
 */
function getIpPlanningAdjustmentMap_(adjSheet) {
  const adjMap = new Map();
  if (isSupabaseIpEnabled_()) {
    try {
      const records = fetchAllSupabaseRows_("ip_planning_adjustment");
      if (records && records.length > 0) {
        records.forEach(function(r) {
          const pCode = String(r.planning_code || "").trim();
          if (!pCode) return;
          const pKey = pCode.toUpperCase();
          const sizes = {};
          let sumSizes = 0;
          IP_STANDARD_SIZES.forEach(function(s) {
            const col = "size_" + s.replace('.', '_');
            const val = Number(r[col]) || 0;
            sizes[s] = val;
            sumSizes += val;
          });
          let totalVal = Number(r.total) || sumSizes;
          adjMap.set(pKey, {
            total: totalVal,
            sizes: sizes,
            planId: String(r.plan_id || "").trim()
          });
        });
        return adjMap;
      }
    } catch (e) {
      Logger.log("getIpPlanningAdjustmentMap_ Supabase error: " + e.message);
    }
  }

  if (!adjSheet) adjSheet = getIpPlanningAdjustmentSheet_();
  const data = adjSheet.getDataRange().getValues();
  if (!data || data.length < 2) return adjMap;

  const headers = data[0].map(h => String(h || "").trim().toUpperCase());
  const idxPlan = headers.indexOf("PLANNING_CODE");
  const idxTotal = headers.indexOf("TOTAL");
  const idxPlanId = headers.indexOf("PLAN_ID");
  if (idxPlan === -1) return adjMap;

  const sizeCols = {};
  for (let c = 0; c < headers.length; c++) {
    const sNorm = normalizeIpSizeHeader_(headers[c]);
    if (sNorm) sizeCols[sNorm] = c;
  }

  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    const pCode = String(row[idxPlan] || "").trim();
    if (!pCode) continue;
    const pKey = pCode.toUpperCase();

    const sizes = {};
    let sumSizes = 0;
    IP_STANDARD_SIZES.forEach(function(s) {
      const val = sizeCols[s] !== undefined ? (Number(row[sizeCols[s]]) || 0) : 0;
      sizes[s] = val;
      sumSizes += val;
    });

    let totalVal = idxTotal >= 0 ? (Number(row[idxTotal]) || 0) : 0;
    if (totalVal === 0) totalVal = sumSizes;

    adjMap.set(pKey, {
      total: totalVal,
      sizes: sizes,
      planId: idxPlanId >= 0 ? String(row[idxPlanId] || "").trim() : ""
    });
  }
  return adjMap;
}

/**
 * Đồng bộ số lượng Đặt Hàng đã điều chỉnh trở lại Sheet IP_PLANNING_ADJUSTMENT
 */
function syncAdjustedOrderBackToSheet_(planKey, sizesObj, totalVal) {
  if (!planKey) return;
  if (isSupabaseIpEnabled_()) {
    try {
      const adjRec = {
        planning_code: planKey.trim().toUpperCase(),
        total: totalVal || 0,
        updated_at: new Date().toISOString()
      };
      if (sizesObj) {
        for (const s in sizesObj) {
          adjRec["size_" + s.replace('.', '_')] = Number(sizesObj[s]) || 0;
        }
      }
      supabaseFetch_("/rest/v1/ip_planning_adjustment?on_conflict=planning_code", {
        method: "post",
        payload: [adjRec],
        prefer: "resolution=merge-duplicates"
      });
    } catch (eSup) {
      Logger.log("syncAdjustedOrderBackToSheet_ Supabase error: " + eSup.message);
    }
  }
  try {
    const adjSheet = getIpPlanningAdjustmentSheet_();
    const data = adjSheet.getDataRange().getValues();
    if (!data || data.length < 2) return;
    const headers = data[0].map(h => String(h || "").trim().toUpperCase());
    const idxPlan = headers.indexOf("PLANNING_CODE");
    const idxTotal = headers.indexOf("TOTAL");
    if (idxPlan === -1) return;

    const sizeCols = {};
    for (let c = 0; c < headers.length; c++) {
      const sNorm = normalizeIpSizeHeader_(headers[c]);
      if (sNorm) sizeCols[sNorm] = c;
    }

    const pKey = planKey.trim().toUpperCase();
    for (let r = 1; r < data.length; r++) {
      const rowPlan = String(data[r][idxPlan] || "").trim().toUpperCase();
      if (rowPlan === pKey) {
        const rowIdx = r + 1;
        if (idxTotal >= 0 && totalVal > 0) adjSheet.getRange(rowIdx, idxTotal + 1).setValue(totalVal);
        for (const s in sizeCols) {
          if (sizesObj[s] !== undefined) {
            const val = Number(sizesObj[s]) || 0;
            adjSheet.getRange(rowIdx, sizeCols[s] + 1).setValue(val > 0 ? val : "");
          }
        }
        break;
      }
    }
  } catch (e) {
    Logger.log("syncAdjustedOrderBackToSheet_ error: " + e.message);
  }
}

/**
 * Lấy Sheet IP_PLANNING_PRIORITY
 */
function getIpPlanningPrioritySheet_() {
  const ss = getIpProductionSpreadsheet_();
  let prioritySheet = ss.getSheetByName("IP_PLANNING_PRIORITY");
  if (!prioritySheet) {
    prioritySheet = ss.insertSheet("IP_PLANNING_PRIORITY");
    const priorityHeaders = ["PLANNING_CODE", "PRIORITY_ORDER", "UPDATED_AT", "UPDATED_BY"];
    prioritySheet.getRange(1, 1, 1, priorityHeaders.length).setValues([priorityHeaders]);
    prioritySheet.getRange(1, 1, 1, priorityHeaders.length)
      .setFontWeight("bold")
      .setBackground("#701a75")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    prioritySheet.setFrozenRows(1);
    prioritySheet.setRowHeight(1, 32);
  }
  return prioritySheet;
}

/**
 * Lấy Sheet IP_PLANNING_LOSS
 */
function getIpPlanningLossSheet_() {
  const ss = getIpProductionSpreadsheet_();
  let lossSheet = ss.getSheetByName("IP_PLANNING_LOSS");
  if (!lossSheet) {
    lossSheet = ss.insertSheet("IP_PLANNING_LOSS");
    const lossHeaders = ["PLANNING_CODE", "LOSS_RATE", "UPDATED_AT", "UPDATED_BY"];
    lossSheet.getRange(1, 1, 1, lossHeaders.length).setValues([lossHeaders]);
    lossSheet.getRange(1, 1, 1, lossHeaders.length)
      .setFontWeight("bold")
      .setBackground("#c2410c")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
    lossSheet.setFrozenRows(1);
    lossSheet.setRowHeight(1, 32);
  }
  return lossSheet;
}

/**
 * Đọc toàn bộ bảng IP_PLANNING_LOSS sang Map (planningCode -> lossRate)
 */
function getIpPlanningLossMap_(lossSheet) {
  const lossMap = new Map();
  if (isSupabaseIpEnabled_()) {
    try {
      const records = fetchAllSupabaseRows_("ip_planning_loss", "planning_code,loss_rate");
      if (records && records.length > 0) {
        records.forEach(function(r) {
          const pCode = String(r.planning_code || "").trim().toUpperCase();
          const rateVal = Number(r.loss_rate);
          if (pCode && !isNaN(rateVal)) lossMap.set(pCode, rateVal);
        });
        return lossMap;
      }
    } catch (e) {
      Logger.log("getIpPlanningLossMap_ Supabase error: " + e.message);
    }
  }

  if (!lossSheet) lossSheet = getIpPlanningLossSheet_();
  const data = lossSheet.getDataRange().getValues();
  if (!data || data.length < 2) return lossMap;

  const headers = data[0].map(h => String(h || "").trim().toUpperCase());
  const idxPlan = headers.indexOf("PLANNING_CODE");
  const idxRate = headers.indexOf("LOSS_RATE");
  if (idxPlan === -1 || idxRate === -1) return lossMap;

  for (let r = 1; r < data.length; r++) {
    const pCode = String(data[r][idxPlan] || "").trim().toUpperCase();
    if (!pCode) continue;
    const rateVal = Number(data[r][idxRate]);
    if (!isNaN(rateVal)) {
      lossMap.set(pCode, rateVal);
    }
  }
  return lossMap;
}

/**
 * Lưu tỷ lệ hao hụt (Loss Rate) cho Planning Code
 */
function savePlanningLossRate(sessionToken, planningCode, lossRate) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  const pCode = String(planningCode || "").trim().toUpperCase();
  if (!pCode) {
    return { status: false, message: "Thiếu Planning Code." };
  }

  const rateNum = Number(lossRate);
  if (isNaN(rateNum) || rateNum < 0) {
    return { status: false, message: "Tỷ lệ hao hụt không hợp lệ." };
  }

  const lossSheet = getIpPlanningLossSheet_();
  const data = lossSheet.getDataRange().getValues();
  const headers = (data && data.length > 0) ? data[0].map(h => String(h || "").trim().toUpperCase()) : [];
  const idxPlan = headers.indexOf("PLANNING_CODE");
  const idxRate = headers.indexOf("LOSS_RATE");
  const idxUpdAt = headers.indexOf("UPDATED_AT");
  const idxUpdBy = headers.indexOf("UPDATED_BY");

  let existingRow = -1;
  if (idxPlan >= 0 && data.length > 1) {
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][idxPlan] || "").trim().toUpperCase() === pCode) {
        existingRow = r + 1;
        break;
      }
    }
  }

  const nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");
  const userDisplayName = (session.user && (session.user.fullName || session.user.username)) || "System";

  if (isSupabaseIpEnabled_()) {
    try {
      supabaseFetch_("/rest/v1/ip_planning_loss?on_conflict=planning_code", {
        method: "post",
        payload: [{
          planning_code: pCode,
          loss_rate: rateNum,
          updated_at: new Date().toISOString(),
          updated_by: userDisplayName
        }],
        prefer: "resolution=merge-duplicates"
      });
    } catch (eSup) {
      Logger.log("savePlanningLossRate Supabase error: " + eSup.message);
    }
  }

  if (existingRow > 0) {
    if (idxRate >= 0) lossSheet.getRange(existingRow, idxRate + 1).setValue(rateNum);
    if (idxUpdAt >= 0) lossSheet.getRange(existingRow, idxUpdAt + 1).setValue(nowStr);
    if (idxUpdBy >= 0) lossSheet.getRange(existingRow, idxUpdBy + 1).setValue(userDisplayName);
  } else {
    lossSheet.appendRow([pCode, rateNum, nowStr, userDisplayName]);
  }

  return { status: true, message: "Đã lưu tỷ lệ loss " + rateNum + "% cho " + pCode, planningCode: pCode, lossRate: rateNum };
}

/**
 * ============================================================
 * LẤY DỮ LIỆU PHÂN HỆ IP SẢN XUẤT
 * ============================================================
 */
function getIpProductionData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  options = options || {};
  const search = String(options.search || "").trim().toLowerCase();
  const modelFilter = String(options.modelFilter || "ALL").trim();
  const stageFilter = String(options.stageFilter || "ALL").trim().toUpperCase(); // ALL, PRD, CLS
  const dateFrom = String(options.dateFrom || "").trim();
  const dateTo = String(options.dateTo || "").trim();
  const periodFrom = String(options.periodFrom || "").trim();
  const periodTo = String(options.periodTo || "").trim();

  // Đảm bảo table đã có header
  try {
    setupIpProductionTable();
  } catch (e) {}

  // 1. Mở ORDER_LIST từ Supabase Cloud (hoặc fallback Google Sheets)
  const orderRes = getIpOrderListData_();
  const orderData = orderRes.rows;
  if (!orderData || orderData.length < 2) {
    return {
      status: true,
      data: {
        summary: createEmptyIpSummary_(),
        modelTabs: [],
        standardSizes: IP_STANDARD_SIZES,
        groups: [],
        periodFrom: periodFrom,
        periodTo: periodTo
      }
    };
  }

  // 2. Nhận diện chỉ mục cột ORDER_LIST
  const oHeaders = orderData[0];
  const oIdxPO = findColumnIndex_(oHeaders, ['CUSTOMER PO NUMBER', 'PO NUMBER', 'PO']);
  const oIdxCustomer = findColumnIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
  const oIdxModel = findColumnIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
  const oIdxPantone = findColumnIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
  const oIdxSeparator = findColumnIndex_(oHeaders, ['SEPARATOR']);
  const oIdxOrderType = findColumnIndex_(oHeaders, ['ORDER TYPE', 'ORDER_TYPE']);
  const oIdxDivision = findColumnIndex_(oHeaders, ['DIVISION', 'IP']);
  const oIdxPlanning = findColumnIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
  const oIdxFixedETD = findColumnIndex_(oHeaders, ['FIXED ETD', 'ETD']);
  const oIdxPeriod = findColumnIndex_(oHeaders, ['PERIOD', 'KỲ', 'KY']);
  const oIdxTotal = findColumnIndex_(oHeaders, ['TOTAL']);
  const oIdxStage = findColumnIndex_(oHeaders, ['STAGE', 'STATUS', 'TRẠNG THÁI']);
  const oIdxStagePro = findColumnIndex_(oHeaders, ['STAGE_PRO', 'STAGE PRO', 'STAGEPRO', 'PRODUCTION_STAGE']);

  // 3. Đọc dữ liệu Nhật ký sản xuất từ Supabase IP_PRODUCTION (hoặc fallback Google Sheets)
  const prodRes = getIpProductionRecords_();
  const prodData = prodRes.rows;
  const prodSheet = isSupabaseIpEnabled_() ? null : getIpProductionSheet_();
  const pHeaders = (prodData && prodData.length > 0) ? prodData[0] : [];

  // Nhận diện cột kích thước từ ORDER_LIST và IP_PRODUCTION
  const oSizeCols = getIpOrderSizeCols_(oHeaders, oIdxTotal);

  const pSizeCols = {};
  for (let c = 0; c < pHeaders.length; c++) {
    const sNorm = normalizeIpSizeHeader_(pHeaders[c]);
    if (sNorm) {
      pSizeCols[sNorm] = c;
    }
  }

  // 29 size chuẩn từ 1 đến 15 bước 0.5
  const standardSizes = IP_STANDARD_SIZES.slice();

  // 4. Đọc dữ liệu Stage của Planning Code từ Supabase IP_PLANNING_STAGE (hoặc fallback Google Sheets)
  const planningStageMap = getIpPlanningStageMap_();

  // 5. Tập hợp các bản ghi sản xuất (Ca A & Ca B)
  const prodEntriesMap = new Map(); // planningKey -> [ entries ]

  if (prodData && prodData.length > 1) {
    const pIdxNo = findColumnIndex_(pHeaders, ["NO", "STT"]);
    const pIdxRecord = findColumnIndex_(pHeaders, ["RECORD_ID", "ID"]);
    const pIdxPlan = findColumnIndex_(pHeaders, ["PLANNING CODE", "PLANNING_CODE"]);
    const pIdxDate = findColumnIndex_(pHeaders, ["PRODUCT DATE", "DATE"]);
    const pIdxShift = findColumnIndex_(pHeaders, ["SHIFT", "CA"]);
    const pIdxTotal = findColumnIndex_(pHeaders, ["TOTAL"]);
    const pIdxNote = findColumnIndex_(pHeaders, ["NOTE", "GHI CHU"]);

    for (let r = 1; r < prodData.length; r++) {
      const row = prodData[r];
      const planCode = pIdxPlan >= 0 ? String(row[pIdxPlan] || "").trim() : "";
      if (!planCode) continue;

      const planKey = planCode.toUpperCase();
      const pDate = pIdxDate >= 0 ? String(row[pIdxDate] || "").trim() : "";
      let shift = pIdxShift >= 0 ? String(row[pIdxShift] || "").trim() : "Ca A";
      if (!shift) shift = "Ca A";

      // Lọc theo ngày
      if (dateFrom && pDate && pDate < dateFrom) continue;
      if (dateTo && pDate && pDate > dateTo) continue;

      const sizeMap = {};
      let sumSizes = 0;
      standardSizes.forEach(function(s) {
        let val = 0;
        if (pSizeCols[s] !== undefined) {
          const raw = String(row[pSizeCols[s]] || "").replace(/,/g, "").trim();
          val = Number(raw) || 0;
        }
        sizeMap[s] = val;
        sumSizes += val;
      });

      let totalVal = 0;
      if (pIdxTotal >= 0) {
        const rawTotal = String(row[pIdxTotal] || "").replace(/,/g, "").trim();
        totalVal = Number(rawTotal) || 0;
      }
      if (totalVal === 0) totalVal = sumSizes;

      const rawNote = pIdxNote >= 0 ? String(row[pIdxNote] || "").trim() : "";
      const cleanNote = deduplicateNoteString_(rawNote);
      if (cleanNote && pIdxNote >= 0 && cleanNote !== rawNote) {
        try {
          prodSheet.getRange(r + 1, pIdxNote + 1).setValue(cleanNote);
        } catch (eNote) {}
      }

      const entry = {
        no: pIdxNo >= 0 ? String(row[pIdxNo] || r).trim() : String(r),
        recordId: pIdxRecord >= 0 ? String(row[pIdxRecord] || "").trim() : "PRD-" + r,
        planningCode: planCode,
        productDate: pDate,
        shift: shift, // Ca A hoặc Ca B
        total: totalVal,
        sizes: sizeMap,
        note: cleanNote,
        rowIndex: r + 1
      };

      if (!prodEntriesMap.has(planKey)) {
        prodEntriesMap.set(planKey, []);
      }
      prodEntriesMap.get(planKey).push(entry);
    }
  }

  // 6. Gom nhóm Order theo Planning Code từ ORDER_LIST (lấy toàn bộ Order Type)
  const planMap = new Map();
  const modelStatsMap = new Map();

  for (let r = 1; r < orderData.length; r++) {
    const row = orderData[r];
    const orderType = oIdxOrderType >= 0 ? String(row[oIdxOrderType] || "").trim() : "";

    // Lọc theo Period (Kỳ đơn hàng)
    if (oIdxPeriod >= 0 && (periodFrom || periodTo)) {
      const pNorm = normalizePeriod_(row[oIdxPeriod]);
      if (!pNorm) continue;
      if (periodFrom && pNorm < periodFrom) continue;
      if (periodTo && pNorm > periodTo) continue;
    }

    const planningCode = oIdxPlanning >= 0 ? String(row[oIdxPlanning] || "").trim() : "";
    if (!planningCode) continue;

    const planKey = planningCode.toUpperCase();
    const customer = oIdxCustomer >= 0 ? String(row[oIdxCustomer] || "").trim() : "";
    const model = oIdxModel >= 0 ? String(row[oIdxModel] || "").trim() : "";
    const pantone = oIdxPantone >= 0 ? String(row[oIdxPantone] || "").trim() : "";
    const separator = oIdxSeparator >= 0 ? String(row[oIdxSeparator] || "").trim() : "";
    const division = oIdxDivision >= 0 ? String(row[oIdxDivision] || "").trim() : "IP";
    const fixedETD = oIdxFixedETD >= 0 ? String(row[oIdxFixedETD] || "").trim() : "";
    const recObj = (orderRes.records && orderRes.records[r - 1]) ? orderRes.records[r - 1] : null;
    const rawStagePro = String(
      (recObj && recObj.stage_pro) ||
      (oIdxStagePro >= 0 ? row[oIdxStagePro] : "") ||
      ""
    ).trim().toUpperCase();

    if (!planMap.has(planKey)) {
      const emptyOrdSizes = {};
      standardSizes.forEach(function(s) { emptyOrdSizes[s] = 0; });

      const stageInfo = planningStageMap.get(planKey);
      let currentStage = "PRD";
      if (stageInfo && stageInfo.stage) {
        currentStage = stageInfo.stage;
      } else if (rawStagePro === "PRODUCED") {
        currentStage = "COMP";
      } else if (rawStagePro === "CLS") {
        currentStage = "CLS";
      }

      planMap.set(planKey, {
        planningCode: planningCode,
        customerName: customer,
        modelCode: model,
        pantoneCode: pantone,
        separator: separator,
        orderType: orderType || "NRM",
        division: division || "IP",
        fixedETD: fixedETD,
        stage: currentStage,
        orderTotal: 0,
        orderedBySize: emptyOrdSizes,
        totalOrderRows: 0,
        completedOrderRows: 0,
        completedOrderTotal: 0,
        completedOrderedBySize: Object.assign({}, emptyOrdSizes),
        fixedETDSet: new Set(),
        pantoneSet: new Set(),
        customerSet: new Set()
      });
    }

    const planRec = planMap.get(planKey);
    const isRowProduced = (rawStagePro === 'PRODUCED');
    planRec.totalOrderRows++;

    if (fixedETD) planRec.fixedETDSet.add(fixedETD);
    if (pantone) planRec.pantoneSet.add(pantone);
    if (customer) planRec.customerSet.add(customer);
    if (!planRec.modelCode && model) planRec.modelCode = model;

    let rowSizeSum = 0;
    standardSizes.forEach(function(s) {
      if (oSizeCols[s] !== undefined) {
        const col = oSizeCols[s];
        const valStr = String(row[col] ?? "").replace(/,/g, "").trim();
        const val = (valStr === "-" || valStr === "") ? 0 : (Number(valStr) || 0);
        if (val > 0) {
          planRec.orderedBySize[s] = (planRec.orderedBySize[s] || 0) + val;
          if (isRowProduced) {
            planRec.completedOrderedBySize[s] = (planRec.completedOrderedBySize[s] || 0) + val;
          }
          rowSizeSum += val;
        }
      }
    });

    let rowTotal = 0;
    if (oIdxTotal >= 0) {
      const totalStr = String(row[oIdxTotal] ?? "").replace(/,/g, "").trim();
      rowTotal = (totalStr === "-" || totalStr === "") ? 0 : (Number(totalStr) || 0);
    }
    const actualRowTotal = (rowTotal > 0 ? rowTotal : rowSizeSum);
    planRec.orderTotal += actualRowTotal;
    if (isRowProduced) {
      planRec.completedOrderRows++;
      planRec.completedOrderTotal += actualRowTotal;
    }
  }

  // 7. Tính toán Matrix: ORDER, SẢN XUẤT (Ca A, Ca B theo ngày), REMAIN
  const allGroups = [];
  const kpi = {
    totalModels: 0,
    totalPlannings: 0,
    prdCount: 0,
    compCount: 0,
    clsCount: 0,
    totalOrdered: 0,
    totalProduced: 0,
    totalRemain: 0,
    overallRate: 0
  };

  // Đọc số lượng điều chỉnh từ IP_PLANNING_ADJUSTMENT (nếu có)
  const adjMap = getIpPlanningAdjustmentMap_();
  const lossMap = getIpPlanningLossMap_();

  planMap.forEach(function(planRec, planKey) {
    planRec.pantoneCode = Array.from(planRec.pantoneSet).filter(Boolean).join(", ") || planRec.pantoneCode || "-";
    planRec.customerName = Array.from(planRec.customerSet).filter(Boolean).join(", ") || planRec.customerName || "-";
    planRec.fixedETD = Array.from(planRec.fixedETDSet).filter(Boolean).sort().join(", ") || planRec.fixedETD || "-";
    delete planRec.pantoneSet;
    delete planRec.customerSet;
    delete planRec.fixedETDSet;

    // Danh sách các ca sản xuất
    const entries = prodEntriesMap.get(planKey) || [];
    entries.sort(function(a, b) {
      const d = (a.productDate || "").localeCompare(b.productDate || "");
      if (d !== 0) return d;
      return (a.shift || "").localeCompare(b.shift || "");
    });

    const emptyProdSizes = {};
    const emptyRemainSizes = {};
    standardSizes.forEach(function(s) {
      emptyProdSizes[s] = 0;
      emptyRemainSizes[s] = 0;
    });

    let totalProduced = 0;
    entries.forEach(function(entry) {
      totalProduced += (entry.total || 0);
      standardSizes.forEach(function(s) {
        emptyProdSizes[s] += (entry.sizes[s] || 0);
      });
    });

    const origOrderSizes = Object.assign({}, planRec.orderedBySize);
    const origOrderTotal = planRec.orderTotal;

    if (adjMap.has(planKey)) {
      const adj = adjMap.get(planKey);
      let adjSizeSum = 0;
      let needSheetUpdate = false;
      if (adj.sizes) {
        for (const s in adj.sizes) {
          let val = Number(adj.sizes[s]) || 0;
          const origVal = origOrderSizes[s] || 0;
          const prdVal = emptyProdSizes[s] || 0;

          // Nếu val < prdVal (làm cho remain < 0) nhưng origVal >= prdVal:
          // Đây là số lượng adjust điều chỉnh tăng thêm so với đơn gốc (ví dụ 50 khi gốc 590, sản xuất 590)
          // Công thức người dùng: New Order = origVal + val (590 + 50 = 640)
          if (val > 0 && prdVal > 0 && val < prdVal && origVal >= prdVal) {
            val = origVal + val;
            adj.sizes[s] = val;
            needSheetUpdate = true;
          }
          adjSizeSum += val;
        }
      }
      if (adjSizeSum > 0) {
        adj.total = adjSizeSum;
        planRec.orderTotal = adjSizeSum;
        planRec.orderedBySize = Object.assign({}, adj.sizes);
        planRec.isAdjusted = true;

        if (needSheetUpdate) {
          try {
            syncAdjustedOrderBackToSheet_(planKey, adj.sizes, adj.total);
          } catch (e) {
            Logger.log("syncAdjustedOrderBackToSheet_ error: " + e.message);
          }
        }
      }
    }

    // Tỷ lệ Hao hụt (Loss): ưu tiên từ IP_PLANNING_LOSS, mặc định 10%
    const defaultLossRate = lossMap.has(planKey) ? Number(lossMap.get(planKey)) : 10;
    const lossBySize = {};
    let totalLoss = 0;
    standardSizes.forEach(function(s) {
      const ordQty = planRec.orderedBySize[s] || 0;
      const lossQty = ordQty > 0 ? Math.round(ordQty * (defaultLossRate / 100)) : 0;
      lossBySize[s] = lossQty;
      totalLoss += lossQty;
    });

    planRec.lossRate = defaultLossRate;
    planRec.lossTotal = totalLoss;
    planRec.lossBySize = lossBySize;
    planRec.targetTotal = planRec.orderTotal + totalLoss;

    const isAllProduced = (planRec.completedOrderRows === planRec.totalOrderRows && planRec.totalOrderRows > 0);
    const hasSomeProduced = (planRec.completedOrderRows > 0);

    // Lưu ip_production thực tế từ các ca để client có thể tính lại
    planRec.ipProdTotal = totalProduced;
    planRec.ipProdBySize = Object.assign({}, emptyProdSizes);

    // Tính target của các đơn đã hoàn tất (stage_pro = PRODUCED)
    const completedLossBySize = {};
    const completedTargetBySize = {};
    let completedLossTotal = 0;
    standardSizes.forEach(function(s) {
      const cOrd = planRec.completedOrderedBySize[s] || 0;
      const cLoss = cOrd > 0 ? Math.round(cOrd * (defaultLossRate / 100)) : 0;
      completedLossBySize[s] = cLoss;
      completedTargetBySize[s] = cOrd + cLoss;
      completedLossTotal += cLoss;
    });
    const completedTargetTotal = planRec.completedOrderTotal + completedLossTotal;

    const remainBySize = {};
    let totalRemain = 0;
    const effectiveProdBySize = {};
    let effectiveProdTotal = 0;

    if (isAllProduced) {
      // 1. TẤT CẢ ĐƠN CỦA PLANNING CODE ĐỀU LÀ PRODUCED -> REMAIN = 0!
      totalRemain = 0;
      standardSizes.forEach(function(s) {
        remainBySize[s] = 0;
        effectiveProdBySize[s] = Math.max((planRec.orderedBySize[s] || 0) + (lossBySize[s] || 0), emptyProdSizes[s] || 0);
      });
      effectiveProdTotal = Math.max(planRec.targetTotal, totalProduced);
      planRec.completionRate = 100;
      if (!planningStageMap.has(planKey)) {
        planRec.stage = "COMP";
      }
    } else if (hasSomeProduced) {
      // 2. MỘT SỐ ĐƠN HOÀN TẤT: CỘNG ĐƠN ĐÓ + IP_PRODUCTION ĐỂ TÍNH REMAIN
      standardSizes.forEach(function(s) {
        const cTarget = (planRec.completedOrderedBySize[s] || 0) + (completedLossBySize[s] || 0);
        const eff = cTarget + (emptyProdSizes[s] || 0);
        effectiveProdBySize[s] = eff;
        const targetS = (planRec.orderedBySize[s] || 0) + (lossBySize[s] || 0);
        const rem = Math.max(0, targetS - eff);
        remainBySize[s] = rem;
        totalRemain += rem;
      });
      effectiveProdTotal = completedTargetTotal + totalProduced;
      planRec.completionRate = planRec.targetTotal > 0
        ? Math.min(100, Math.round((effectiveProdTotal / planRec.targetTotal) * 1000) / 10)
        : 0;
    } else {
      // 3. KHÔNG CÓ ĐƠN NÀO HOÀN TẤT THEO STAGE_PRO: TÍNH THEO IP_PRODUCTION
      standardSizes.forEach(function(s) {
        effectiveProdBySize[s] = emptyProdSizes[s] || 0;
        const targetS = (planRec.orderedBySize[s] || 0) + (lossBySize[s] || 0);
        remainBySize[s] = Math.max(0, targetS - (emptyProdSizes[s] || 0));
      });
      effectiveProdTotal = totalProduced;
      totalRemain = Math.max(0, planRec.targetTotal - effectiveProdTotal);
      planRec.completionRate = planRec.targetTotal > 0
        ? Math.round((effectiveProdTotal / planRec.targetTotal) * 1000) / 10
        : 0;
    }

    planRec.isAllProduced = isAllProduced;
    planRec.hasSomeProduced = hasSomeProduced;
    planRec.completedTargetTotal = completedTargetTotal;
    planRec.completedTargetBySize = completedTargetBySize;
    planRec.productionTotal = effectiveProdTotal;
    planRec.productionBySize = effectiveProdBySize;
    planRec.remainTotal = totalRemain;
    planRec.remainBySize = remainBySize;
    planRec.entries = entries;

    const model = planRec.modelCode || "(No Model)";
    modelStatsMap.set(model, (modelStatsMap.get(model) || 0) + 1);

    kpi.totalPlannings++;
    if (planRec.stage === "CLS") kpi.clsCount++;
    else if (planRec.stage === "COMP") kpi.compCount++;
    else kpi.prdCount++;
    kpi.totalOrdered += planRec.orderTotal;
    kpi.totalProduced += effectiveProdTotal;
    kpi.totalRemain += totalRemain;

    allGroups.push(planRec);
  });

  kpi.totalModels = modelStatsMap.size;
  const totalTargetAll = kpi.totalOrdered + allGroups.reduce((acc, g) => acc + (g.lossTotal || 0), 0);
  kpi.overallRate = totalTargetAll > 0
    ? Math.min(100, Math.round((kpi.totalProduced / totalTargetAll) * 1000) / 10)
    : 0;

  // 8. Tạo danh sách Model Tabs
  const modelTabs = [{ modelCode: "ALL", label: "Tất Cả", count: allGroups.length }];
  Array.from(modelStatsMap.keys()).sort().forEach(function(m) {
    modelTabs.push({
      modelCode: m,
      label: m,
      count: modelStatsMap.get(m) || 0
    });
  });

  // 9. Lọc theo Điều kiện Người Dùng
  const firstActualIpTab = modelTabs.find(t => t.modelCode !== "ALL");
  const resolvedIpModel = (modelFilter === "FIRST")
    ? (firstActualIpTab ? firstActualIpTab.modelCode : "")
    : modelFilter;

  const filteredGroups = allGroups.filter(function(group) {
    if (resolvedIpModel !== "ALL" && (!resolvedIpModel || group.modelCode.toUpperCase() !== resolvedIpModel.toUpperCase())) {
      return false;
    }
    if (stageFilter !== "ALL" && group.stage.toUpperCase() !== stageFilter) {
      return false;
    }
    if (search) {
      const searchTarget = [
        group.planningCode,
        group.customerName,
        group.modelCode,
        group.pantoneCode,
        group.separator,
        group.orderType,
        group.fixedETD
      ].join(" ").toLowerCase();

      if (!searchTarget.includes(search)) return false;
    }
    return true;
  });

  // Sắp xếp tăng dần theo Model Code -> Pantone Code -> Fixed ETD -> Planning Code
  function comparePlanningsAscending(a, b) {
    const cModel = String(a.modelCode || "").localeCompare(String(b.modelCode || ""));
    if (cModel !== 0) return cModel;
    const cPantone = String(a.pantoneCode || "").localeCompare(String(b.pantoneCode || ""));
    if (cPantone !== 0) return cPantone;
    const cEtd = String(a.fixedETD || "").localeCompare(String(b.fixedETD || ""));
    if (cEtd !== 0) return cEtd;
    return String(a.planningCode || "").localeCompare(String(b.planningCode || ""));
  }

  allGroups.sort(comparePlanningsAscending);
  filteredGroups.sort(comparePlanningsAscending);

  return {
    status: true,
    data: {
      activeModel: resolvedIpModel,
      summary: kpi,
      modelTabs: modelTabs,
      currentModelFilter: resolvedIpModel,
      currentStageFilter: stageFilter,
      periodFrom: periodFrom,
      periodTo: periodTo,
      standardSizes: standardSizes,
      groups: filteredGroups,
      allGroups: resolvedIpModel === "ALL" ? allGroups : filteredGroups,
      totalGroups: filteredGroups.length
    }
  };
}

/**
 * ============================================================
 * LƯU SẢN XUẤT HÀNG NGÀY (BAO GỒM CẢ CA A VÀ CA B)
 * ============================================================
 */
function saveIpDailyProduction(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  payload = payload || {};
  const planningCode = String(payload.planningCode || "").trim();
  const productDate = String(payload.productDate || "").trim();

  if (!planningCode) {
    return { status: false, message: "Planning Code không được để trống." };
  }
  if (!productDate) {
    return { status: false, message: "Ngày sản xuất không được để trống." };
  }

  setupIpProductionTable();
  const sheet = getIpProductionSheet_();
  const data = sheet.getDataRange().getValues();
  if (!data || data.length < 1) {
    return { status: false, message: "Bảng dữ liệu IP_PRODUCTION chưa được cấu hình header." };
  }

  const headers = data[0];
  const pIdxNo = findColumnIndex_(headers, ["NO", "STT"]);
  const pIdxRecord = findColumnIndex_(headers, ["RECORD_ID", "ID"]);
  const pIdxPlan = findColumnIndex_(headers, ["PLANNING CODE", "PLANNING_CODE"]);
  const pIdxOrderType = findColumnIndex_(headers, ["ORDER TYPE"]);
  const pIdxDivision = findColumnIndex_(headers, ["DIVISION"]);
  const pIdxStage = findColumnIndex_(headers, ["STAGE"]);
  const pIdxCustomer = findColumnIndex_(headers, ["CUSTOMER NAME"]);
  const pIdxModel = findColumnIndex_(headers, ["MODEL CODE"]);
  const pIdxPantone = findColumnIndex_(headers, ["PANTONE CODE"]);
  const pIdxSeparator = findColumnIndex_(headers, ["SEPARATOR"]);
  const pIdxFixedETD = findColumnIndex_(headers, ["FIXED ETD"]);
  const pIdxDate = findColumnIndex_(headers, ["PRODUCT DATE"]);
  const pIdxShift = findColumnIndex_(headers, ["SHIFT"]);
  const pIdxTotal = findColumnIndex_(headers, ["TOTAL"]);
  const pIdxNote = findColumnIndex_(headers, ["NOTE"]);
  const pIdxCreated = findColumnIndex_(headers, ["CREATED_AT"]);
  const pIdxUser = findColumnIndex_(headers, ["CREATED_BY"]);

  const pSizeCols = {};
  for (let c = 0; c < headers.length; c++) {
    const sNorm = normalizeIpSizeHeader_(headers[c]);
    if (sNorm) pSizeCols[sNorm] = c;
  }

  const userFullName = (session.user && (session.user.fullName || session.user.username)) || "Planning Production";
  const userEmail = userFullName;
  const nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");

  // Hỗ trợ cả 2 ca: Ca A và Ca B
  const shiftsList = payload.shifts || [];
  if (shiftsList.length === 0 && payload.shift) {
    shiftsList.push({
      shift: payload.shift,
      sizes: payload.sizes || {},
      note: payload.note || ""
    });
  }

  let savedCount = 0;

  shiftsList.forEach(function(shiftItem) {
    const shiftName = String(shiftItem.shift || "Ca A").trim();
    const sizesInput = shiftItem.sizes || {};
    let shiftTotal = 0;
    for (const s in sizesInput) {
      const q = Number(sizesInput[s]) || 0;
      if (q > 0) shiftTotal += q;
    }

    // Nếu ca này có số lượng > 0 hoặc đang sửa dòng có recordId
    if (shiftTotal === 0 && !payload.recordId) return;

    // Tìm xem đã có dòng với cùng planningCode + productDate + shift chưa
    let existingRowIndex = -1;
    for (let r = 1; r < data.length; r++) {
      const rowPlan = pIdxPlan >= 0 ? String(data[r][pIdxPlan] || "").trim().toUpperCase() : "";
      const rowDate = pIdxDate >= 0 ? String(data[r][pIdxDate] || "").trim() : "";
      const rowShift = pIdxShift >= 0 ? String(data[r][pIdxShift] || "").trim().toUpperCase() : "";

      if (rowPlan === planningCode.toUpperCase() && rowDate === productDate && rowShift === shiftName.toUpperCase()) {
        existingRowIndex = r + 1;
        break;
      }
    }

    if (existingRowIndex > 0) {
      // Cập nhật dòng cũ
      if (pIdxTotal >= 0) sheet.getRange(existingRowIndex, pIdxTotal + 1).setValue(shiftTotal);
      if (pIdxNote >= 0 && shiftItem.note) sheet.getRange(existingRowIndex, pIdxNote + 1).setValue(shiftItem.note);

      for (const s in pSizeCols) {
        const colIdx = pSizeCols[s];
        const val = Number(sizesInput[s]) || 0;
        sheet.getRange(existingRowIndex, colIdx + 1).setValue(val > 0 ? val : "");
      }
      savedCount++;
    } else {
      // Thêm dòng mới
      const recordId = "PRD-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss") + "-" + Math.floor(Math.random() * 1000);
      const nextNo = sheet.getLastRow();

      const newRow = [];
      for (let c = 0; c < headers.length; c++) newRow.push("");

      if (pIdxNo >= 0) newRow[pIdxNo] = nextNo;
      if (pIdxRecord >= 0) newRow[pIdxRecord] = recordId;
      if (pIdxPlan >= 0) newRow[pIdxPlan] = planningCode;
      if (pIdxOrderType >= 0) newRow[pIdxOrderType] = payload.orderType || "NRM";
      if (pIdxDivision >= 0) newRow[pIdxDivision] = payload.division || "IP";
      if (pIdxStage >= 0) newRow[pIdxStage] = payload.stage || "PRD";
      if (pIdxCustomer >= 0) newRow[pIdxCustomer] = payload.customerName || "";
      if (pIdxModel >= 0) newRow[pIdxModel] = payload.modelCode || "";
      if (pIdxPantone >= 0) newRow[pIdxPantone] = payload.pantoneCode || "";
      if (pIdxSeparator >= 0) newRow[pIdxSeparator] = payload.separator || "";
      if (pIdxFixedETD >= 0) newRow[pIdxFixedETD] = payload.fixedETD || "";
      if (pIdxDate >= 0) newRow[pIdxDate] = productDate;
      if (pIdxShift >= 0) newRow[pIdxShift] = shiftName;
      if (pIdxTotal >= 0) newRow[pIdxTotal] = shiftTotal;
      if (pIdxNote >= 0) newRow[pIdxNote] = shiftItem.note || payload.note || "";
      if (pIdxCreated >= 0) newRow[pIdxCreated] = nowStr;
      if (pIdxUser >= 0) newRow[pIdxUser] = userEmail;

      for (const s in pSizeCols) {
        const colIdx = pSizeCols[s];
        const val = Number(sizesInput[s]) || 0;
        newRow[colIdx] = val > 0 ? val : "";
      }

      if (isSupabaseIpEnabled_()) {
        try {
          const rowObj = {
            planning_code: planningCode,
            order_type: payload.orderType || "NRM",
            division: payload.division || "IP",
            stage: payload.stage || "PRD",
            customer_name: payload.customerName || "",
            model_code: payload.modelCode || "",
            pantone_code: payload.pantoneCode || "",
            separator: payload.separator || "",
            fixed_etd: payload.fixedETD || "",
            product_date: productDate,
            shift: shiftName,
            total: shiftTotal,
            note: shiftItem.note || payload.note || "",
            created_by: userEmail,
            created_at: nowStr,
            record_id: recordId
          };
          IP_STANDARD_SIZES.forEach(function(s) {
            rowObj["size_" + s.replace('.', '_')] = Number(sizesInput[s]) || 0;
          });
          supabaseFetch_("/rest/v1/ip_production", {
            method: "post",
            payload: rowObj
          });
        } catch (eSupPrd) {
          Logger.log("saveIpDailyProduction Supabase error: " + eSupPrd.message);
        }
      }
      sheet.appendRow(newRow);
      savedCount++;
    }
  });

  if (savedCount === 0) {
    return { status: false, message: "Vui lòng nhập số lượng sản xuất cho ít nhất một size trong Ca A hoặc Ca B." };
  }

  return {
    status: true,
    message: "Đã lưu thành công số lượng sản xuất ngày " + productDate + " cho " + planningCode + "!"
  };
}

/**
 * ============================================================
 * LƯU BẢN GHI ĐƠN LẺ (SINGLE ENTRY COMPATIBILITY)
 * ============================================================
 */
function saveIpProductionEntry(sessionToken, payload) {
  return saveIpDailyProduction(sessionToken, payload);
}

/**
 * ============================================================
 * XÓA BẢN GHI SẢN XUẤT (DELETE PRODUCTION ENTRY)
 * ============================================================
 */
function deleteIpProductionEntry(sessionToken, recordId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  if (!recordId) {
    return { status: false, message: "Thiếu mã bản ghi cần xóa." };
  }

  if (isSupabaseIpEnabled_()) {
    try {
      supabaseFetch_("/rest/v1/ip_production?record_id=eq." + encodeURIComponent(recordId), {
        method: "delete"
      });
    } catch (eSupDel) {
      Logger.log("deleteIpProductionEntry Supabase error: " + eSupDel.message);
    }
  }

  const sheet = getIpProductionSheet_();
  const data = sheet.getDataRange().getValues();
  if (!data || data.length < 2) {
    return { status: false, message: "Không tìm thấy dữ liệu để xóa." };
  }

  const pIdxRecord = findColumnIndex_(data[0], ["RECORD_ID", "ID"]);
  if (pIdxRecord === -1) {
    return { status: false, message: "Không xác định được cột RECORD_ID." };
  }

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][pIdxRecord] || "").trim() === String(recordId).trim()) {
      sheet.deleteRow(r + 1);
      return { status: true, message: "Đã xóa ca sản xuất thành công." };
    }
  }

  return { status: false, message: "Không tìm thấy bản ghi có mã: " + recordId };
}

/**
 * ============================================================
 * CHUYỂN ĐỔI TRẠNG THÁI STAGE (PRD <-> CLS)
 * ============================================================
 */
function togglePlanningStage(sessionToken, planningCode, newStage, note) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  planningCode = String(planningCode || "").trim();
  if (!planningCode) {
    return { status: false, message: "Thiếu mã Planning Code." };
  }

  newStage = String(newStage || "").trim().toUpperCase();
  if (newStage !== "PRD" && newStage !== "CLS" && newStage !== "COMP") {
    newStage = "PRD";
  }

  const stageSheet = getIpPlanningStageSheet_();
  const data = stageSheet.getDataRange().getValues();
  const nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");
  const userEmail = (session.user && (session.user.fullName || session.user.username)) || "system";

  if (isSupabaseIpEnabled_()) {
    try {
      supabaseFetch_("/rest/v1/ip_planning_stage?on_conflict=planning_code", {
        method: "post",
        payload: [{
          planning_code: planningCode.toUpperCase(),
          stage: newStage,
          note: note || "",
          updated_at: new Date().toISOString(),
          updated_by: userEmail
        }],
        prefer: "resolution=merge-duplicates"
      });
      const stageProVal = (newStage === "COMP" || newStage === "PRODUCED") ? "PRODUCED" : newStage;
      supabaseFetch_("/rest/v1/order_list?planning_code=eq." + encodeURIComponent(planningCode.toUpperCase()), {
        method: "patch",
        payload: { stage_pro: stageProVal }
      });
    } catch (eSup) {
      Logger.log("togglePlanningStage Supabase error: " + eSup.message);
    }
  }

  let foundRow = -1;
  let idxPlan = 0;
  let idxStg = 1;
  let idxUpd = 2;
  let idxUser = 3;
  let idxNote = 4;

  if (data && data.length > 0) {
    const sHeaders = data[0].map(function(h) { return String(h || "").trim().toUpperCase(); });
    const pIdx = findColumnIndex_(sHeaders, ["PLANNING_CODE", "PLANNING CODE", "PLANNING", "MÃ KẾ HOẠCH"]);
    const sIdx = findColumnIndex_(sHeaders, ["STAGE", "STATUS", "TRẠNG THÁI"]);
    const uIdx = findColumnIndex_(sHeaders, ["UPDATED_AT", "UPDATED AT", "NGÀY CẬP NHẬT"]);
    const usrIdx = findColumnIndex_(sHeaders, ["UPDATED_BY", "UPDATED BY", "NGƯỜI CẬP NHẬT"]);
    const nIdx = findColumnIndex_(sHeaders, ["NOTE", "GHI CHÚ"]);

    if (pIdx >= 0) idxPlan = pIdx;
    if (sIdx >= 0) idxStg = sIdx;
    if (uIdx >= 0) idxUpd = uIdx;
    if (usrIdx >= 0) idxUser = usrIdx;
    if (nIdx >= 0) idxNote = nIdx;

    if (pIdx >= 0) {
      for (let r = 1; r < data.length; r++) {
        if (String(data[r][idxPlan] || "").trim().toUpperCase() === planningCode.toUpperCase()) {
          foundRow = r + 1;
          break;
        }
      }
    }
  }

  if (foundRow > 0) {
    stageSheet.getRange(foundRow, idxStg + 1).setValue(newStage);
    if (idxUpd >= 0) stageSheet.getRange(foundRow, idxUpd + 1).setValue(nowStr);
    if (idxUser >= 0) stageSheet.getRange(foundRow, idxUser + 1).setValue(userEmail);
    if (idxNote >= 0 && note) stageSheet.getRange(foundRow, idxNote + 1).setValue(note);
  } else {
    const totalCols = Math.max(stageSheet.getLastColumn(), 5);
    const newRow = new Array(totalCols).fill("");
    newRow[idxPlan] = planningCode;
    newRow[idxStg] = newStage;
    if (idxUpd >= 0) newRow[idxUpd] = nowStr;
    if (idxUser >= 0) newRow[idxUser] = userEmail;
    if (idxNote >= 0) newRow[idxNote] = note || "";
    stageSheet.appendRow(newRow);
  }

  // Đồng bộ trạng thái sang ORDER_LIST nếu có cột STAGE
  try {
    const orderSheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
    if (orderSheet) {
      const oData = orderSheet.getDataRange().getValues();
      if (oData && oData.length > 1) {
        const oHeaders = oData[0].map(function(h) { return String(h || "").trim().toUpperCase(); });
        const oPlanIdx = findColumnIndex_(oHeaders, ["PLANNING CODE", "PLANNING_CODE", "PLANNING"]);
        const oStageIdx = findColumnIndex_(oHeaders, ["STAGE", "STATUS", "TRẠNG THÁI"]);
        if (oPlanIdx >= 0 && oStageIdx >= 0) {
          const targetKey = planningCode.toUpperCase();
          for (let r = 1; r < oData.length; r++) {
            if (String(oData[r][oPlanIdx] || "").trim().toUpperCase() === targetKey) {
              orderSheet.getRange(r + 1, oStageIdx + 1).setValue(newStage);
            }
          }
        }
      }
    }
  } catch (syncErr) {
    Logger.log("Lỗi đồng bộ stage vào ORDER_LIST: " + syncErr.message);
  }

  let stageDisplayName = "Đang Sản Xuất (PRD)";
  if (newStage === "COMP") stageDisplayName = "Hoàn Thành (COMP)";
  else if (newStage === "CLS") stageDisplayName = "Đã Đóng (CLS)";

  return {
    status: true,
    message: "Đã cập nhật trạng thái Planning Code sang " + stageDisplayName,
    newStage: newStage
  };
}

/**
 * Tạo đối tượng tóm tắt KPI trống cho IP Sản Xuất
 */
function createEmptyIpSummary_() {
  return {
    totalModels: 0,
    totalPlannings: 0,
    prdCount: 0,
    compCount: 0,
    clsCount: 0,
    totalOrdered: 0,
    totalProduced: 0,
    totalRemain: 0,
    overallRate: 0
  };
}

/**
 * ============================================================
 * LẤY DỮ LIỆU ĐIỀU ĐỘ & KẾ HOẠCH SẢN XUẤT (PRODUCTION PLANNING)
 * - Gom nhóm theo Pantone Code dưới từng Model Code
 * - Sắp xếp tăng dần theo Fixed ETD và theo Thứ tự ưu tiên (Priority)
 * - Dòng 1 là ĐẶT HÀNG (PANTONE)
 * - Các dòng sau là từng Planning Code hiển thị số lượng CÒN LẠI (REMAIN)
 * ============================================================
 */
function getIpPlanningScheduleData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại."
    };
  }

  options = options || {};
  const modelFilter = String(options.modelFilter || "ALL").trim();
  const search = String(options.search || "").trim().toLowerCase();
  const periodFrom = String(options.periodFrom || "").trim();
  const periodTo = String(options.periodTo || "").trim();

  // Đảm bảo cấu trúc sheet đầy đủ
  if (!isSupabaseIpEnabled_()) {
    const ss = getIpProductionSpreadsheet_();
    ensureIpProductionSheetStructure_(ss);
  }

  // 1. Mở ORDER_LIST từ Supabase Cloud (hoặc fallback Google Sheets)
  const orderRes = getIpOrderListData_();
  const orderData = orderRes.rows;
  if (!orderData || orderData.length < 2) {
    return {
      status: true,
      data: {
        summary: { totalModels: 0, totalPantones: 0, totalPlannings: 0, totalOrderQty: 0, totalRemainDemand: 0, totalPlans: 0 },
        modelTabs: [{ modelCode: "ALL", label: "Tất Cả", count: 0 }],
        pantoneGroups: [],
        standardSizes: IP_STANDARD_SIZES,
        periodFrom: periodFrom,
        periodTo: periodTo,
        defaultMachines: getIpMachinesList_()
      }
    };
  }

  const oHeaders = orderData[0];
  const oIdxCustomer = findColumnIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
  const oIdxModel = findColumnIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
  const oIdxPantone = findColumnIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
  const oIdxSeparator = findColumnIndex_(oHeaders, ['SEPARATOR']);
  const oIdxOrderType = findColumnIndex_(oHeaders, ['ORDER TYPE', 'ORDER_TYPE']);
  const oIdxDivision = findColumnIndex_(oHeaders, ['DIVISION', 'IP']);
  const oIdxPlanning = findColumnIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
  const oIdxFixedETD = findColumnIndex_(oHeaders, ['FIXED ETD', 'ETD']);
  const oIdxPeriod = findColumnIndex_(oHeaders, ['PERIOD', 'KỲ', 'KY']);
  const oIdxTotal = findColumnIndex_(oHeaders, ['TOTAL']);
  const oIdxStage = findColumnIndex_(oHeaders, ['STAGE', 'STATUS', 'TRẠNG THÁI']);
  const oIdxStagePro = findColumnIndex_(oHeaders, ['STAGE_PRO', 'STAGE PRO', 'STAGEPRO', 'PRODUCTION_STAGE']);

  const oSizeCols = getIpOrderSizeCols_(oHeaders, oIdxTotal);

  // 2. Đọc sản xuất thực tế từ Supabase IP_PRODUCTION (hoặc fallback Google Sheets)
  const prodRes = getIpProductionRecords_();
  const prodData = prodRes.rows;
  const prodProducedMap = new Map(); // planningKey -> { total: number, bySize: {} }

  if (prodData && prodData.length > 1) {
    const pHeaders = prodData[0];
    const pIdxPlan = findColumnIndex_(pHeaders, ["PLANNING CODE", "PLANNING_CODE"]);
    const pIdxTotal = findColumnIndex_(pHeaders, ["TOTAL"]);
    const pSizeCols = {};
    for (let c = 0; c < pHeaders.length; c++) {
      const sNorm = normalizeIpSizeHeader_(pHeaders[c]);
      if (sNorm) pSizeCols[sNorm] = c;
    }

    for (let r = 1; r < prodData.length; r++) {
      const row = prodData[r];
      const pCode = pIdxPlan >= 0 ? String(row[pIdxPlan] || "").trim() : "";
      if (!pCode) continue;
      const pKey = pCode.toUpperCase();

      if (!prodProducedMap.has(pKey)) {
        const initSizes = {};
        IP_STANDARD_SIZES.forEach(function(s) { initSizes[s] = 0; });
        prodProducedMap.set(pKey, { total: 0, bySize: initSizes });
      }

      const rec = prodProducedMap.get(pKey);
      let rowSum = 0;
      IP_STANDARD_SIZES.forEach(function(s) {
        if (pSizeCols[s] !== undefined) {
          const val = Number(String(row[pSizeCols[s]] || "").replace(/,/g, "").trim()) || 0;
          if (val > 0) {
            rec.bySize[s] += val;
            rowSum += val;
          }
        }
      });

      let tVal = pIdxTotal >= 0 ? Number(String(row[pIdxTotal] || "").replace(/,/g, "").trim()) || 0 : 0;
      rec.total += (tVal > 0 ? tVal : rowSum);
    }
  }

  // 3. Đọc Thứ Tự Ưu Tiên từ IP_PLANNING_PRIORITY (Supabase & fallback)
  const priorityMap = getIpPlanningPriorityMap_();

  // 4. Đọc Kế Hoạch / Tờ Gạch Đã Lập từ Supabase IP_PRODUCTION_PLAN (hoặc fallback Google Sheets)
  const planRes = getIpProductionPlanRows_();
  const planData = planRes.rows;
  const planSheet = isSupabaseIpEnabled_() ? null : getIpProductionPlanSheet_();
  const activePlansMap = new Map(); // planningCode -> [ planObj ]
  const plansList = [];
  let totalPlansCount = 0;

  if (planData && planData.length > 1) {
    const plHeaders = planData[0].map(h => String(h || "").trim().toUpperCase());
    const idxPlanId = findIpColIndex_(plHeaders, ["PLAN_ID", "PLAN ID", "ID", "MÃ TỜ GẠCH"]);
    const idxPlanDate = findIpColIndex_(plHeaders, ["PLAN_DATE", "PLAN DATE", "DATE", "NGÀY DỰ KIẾN", "NGÀY SX"]);
    const idxShift = findIpColIndex_(plHeaders, ["SHIFT", "CA", "CA LÀM VIỆC", "CA SX"]);
    const idxModel = findIpColIndex_(plHeaders, ["MODEL_CODE", "MODEL CODE", "MODEL", "MÃ MODEL"]);
    const idxPantone = findIpColIndex_(plHeaders, ["PANTONE_CODE", "PANTONE CODE", "PANTONE", "MÃ MÀU"]);
    const idxPlCodes = findIpColIndex_(plHeaders, ["PLANNING_CODES", "PLANNING CODES", "PLANNING_CODE"]);
    const idxMachines = findIpColIndex_(plHeaders, ["MACHINES", "MACHINE", "MÁY SẢN XUẤT", "MÁY"]);
    const idxPriority = findIpColIndex_(plHeaders, ["PRIORITY", "ĐỘ ƯU TIÊN", "ƯU TIÊN"]);
    const idxStatus = findIpColIndex_(plHeaders, ["STATUS", "TRẠNG THÁI"]);
    const idxTotalMolds = findIpColIndex_(plHeaders, ["TOTAL_MOLDS", "TOTAL MOLDS", "TỔNG KHUÔN"]);
    const idxTotalPlanQty = findIpColIndex_(plHeaders, ["TOTAL_PLAN_QTY", "TOTAL PLAN QTY", "TỔNG SL KẾ HOẠCH"]);
    const idxNote = findIpColIndex_(plHeaders, ["NOTE", "GHI CHÚ", "GHI_CHÚ"]);
    const idxCreatedAt = findIpColIndex_(plHeaders, ["CREATED_AT", "CREATED AT", "THỜI GIAN LẬP"]);
    const idxCreatedBy = findIpColIndex_(plHeaders, ["CREATED_BY", "CREATED BY", "NGƯỜI LẬP"]);

    const moldCols = {};
    for (let c = 0; c < plHeaders.length; c++) {
      const sNorm = normalizeIpSizeHeader_(plHeaders[c]);
      if (sNorm && plHeaders[c].startsWith("MOLD")) moldCols[sNorm] = c;
    }

    totalPlansCount = planData.length - 1;

    for (let r = 1; r < planData.length; r++) {
      const row = planData[r];
      const planId = idxPlanId >= 0 ? String(row[idxPlanId] || "").trim() : "";
      if (!planId) continue;

      const planDate = idxPlanDate >= 0 ? String(row[idxPlanDate] || "").trim() : "";
      const shift = idxShift >= 0 ? String(row[idxShift] || "").trim() : "Ca A";
      const pCodesStr = idxPlCodes >= 0 ? String(row[idxPlCodes] || "").trim() : "";
      const machines = idxMachines >= 0 ? String(row[idxMachines] || "").trim() : "";
      const prio = idxPriority >= 0 ? String(row[idxPriority] || "1").trim() : "1";
      const stat = idxStatus >= 0 ? String(row[idxStatus] || "PLANNED").trim() : "PLANNED";
      const molds = idxTotalMolds >= 0 ? Number(row[idxTotalMolds]) || 0 : 0;
      const planQty = idxTotalPlanQty >= 0 ? Number(row[idxTotalPlanQty]) || 0 : 0;
      const model = idxModel >= 0 ? String(row[idxModel] || "").trim() : "";
      const pantone = idxPantone >= 0 ? String(row[idxPantone] || "").trim() : "";
      const note = idxNote >= 0 ? String(row[idxNote] || "").trim() : "";
      const createdAt = idxCreatedAt >= 0 ? String(row[idxCreatedAt] || "").trim() : "";
      const rawCreatedBy = idxCreatedBy >= 0 ? String(row[idxCreatedBy] || "").trim() : "";
      const uObj = rawCreatedBy ? getUserById_(rawCreatedBy) : null;
      const createdBy = (uObj && uObj.fullName) ? uObj.fullName : (rawCreatedBy || ((session.user && session.user.fullName) || "Planning Production"));

      const moldsBySize = {};
      IP_STANDARD_SIZES.forEach(function(s) {
        moldsBySize[s] = moldCols[s] !== undefined ? (Number(row[moldCols[s]]) || 0) : 0;
      });

      const planObj = {
        planId: planId,
        planDate: planDate,
        shift: shift || "Ca A",
        modelCode: model,
        pantoneCode: pantone,
        planningCodes: pCodesStr,
        machines: machines,
        priority: prio,
        status: stat,
        totalMolds: molds,
        totalPlanQty: planQty,
        moldsBySize: moldsBySize,
        note: note,
        createdAt: createdAt,
        createdBy: createdBy
      };

      plansList.push(planObj);

      const splittedCodes = pCodesStr.split(",").map(c => c.trim().toUpperCase()).filter(Boolean);
      splittedCodes.forEach(function(code) {
        if (!activePlansMap.has(code)) activePlansMap.set(code, []);
        activePlansMap.get(code).push(planObj);
      });
    }
  }

  // Sắp xếp danh sách tờ gạch mới nhất lên đầu
  plansList.sort(function(a, b) {
    const da = a.createdAt || a.planDate || "";
    const db = b.createdAt || b.planDate || "";
    return db.localeCompare(da);
  });

  // 5. Đọc Stage từ Supabase IP_PLANNING_STAGE (hoặc fallback Google Sheets)
  const stageMapDirect = getIpPlanningStageMap_();
  const stageMap = new Map();
  stageMapDirect.forEach(function(val, key) {
    stageMap.set(key, val.stage || "PRD");
  });

  // 6. Tập hợp Planning Code từ ORDER_LIST (lấy toàn bộ Order Type)
  const planningRecordsMap = new Map(); // planningKey -> planRec
  const modelStatsMap = new Map();

  for (let r = 1; r < orderData.length; r++) {
    const row = orderData[r];
    const orderType = oIdxOrderType >= 0 ? String(row[oIdxOrderType] || "").trim() : "";

    // Lọc theo Period (Kỳ đơn hàng)
    if (oIdxPeriod >= 0 && (periodFrom || periodTo)) {
      const pNorm = normalizePeriod_(row[oIdxPeriod]);
      if (!pNorm) continue;
      if (periodFrom && pNorm < periodFrom) continue;
      if (periodTo && pNorm > periodTo) continue;
    }

    const planningCode = oIdxPlanning >= 0 ? String(row[oIdxPlanning] || "").trim() : "";
    if (!planningCode) continue;

    const planKey = planningCode.toUpperCase();

    // 1. Kiểm tra trạng thái stage_pro (Production Stage) từ ORDER_LIST:
    // Nếu là 'PRODUCED' thì KHÔNG hiển thị trong Production Planning
    const recObj = (orderRes.records && orderRes.records[r - 1]) ? orderRes.records[r - 1] : null;
    const rawStagePro = String(
      (recObj && recObj.stage_pro) ||
      (oIdxStagePro >= 0 ? row[oIdxStagePro] : "") ||
      ""
    ).trim().toUpperCase();

    if (rawStagePro === "PRODUCED") {
      continue; // Đơn đã hoàn tất sản xuất (PRODUCED) -> loại trừ khỏi Production Planning
    }

    // 2. Kiểm tra nếu đã đóng thủ công trong IP_PLANNING_STAGE (CLS / COMP)
    const customStage = stageMap.get(planKey) || "";
    if (customStage === "CLS" || customStage === "COMP" || customStage === "PRODUCED") {
      continue;
    }

    const customer = oIdxCustomer >= 0 ? String(row[oIdxCustomer] || "").trim() : "";
    const model = oIdxModel >= 0 ? String(row[oIdxModel] || "").trim() : "";
    const pantone = oIdxPantone >= 0 ? String(row[oIdxPantone] || "").trim() : "";
    const separator = oIdxSeparator >= 0 ? String(row[oIdxSeparator] || "").trim() : "";
    const division = oIdxDivision >= 0 ? String(row[oIdxDivision] || "IP").trim() : "IP";
    const fixedETD = oIdxFixedETD >= 0 ? String(row[oIdxFixedETD] || "").trim() : "";

    if (!planningRecordsMap.has(planKey)) {
      const initOrdSizes = {};
      IP_STANDARD_SIZES.forEach(function(s) { initOrdSizes[s] = 0; });

      planningRecordsMap.set(planKey, {
        planningCode: planningCode,
        customerName: customer,
        modelCode: model,
        pantoneCode: pantone,
        separator: separator,
        division: division,
        orderType: orderType || "NRM",
        fixedETD: fixedETD,
        stage: "PRD",
        priorityOrder: priorityMap.get(planKey) !== undefined ? priorityMap.get(planKey) : 999,
        orderTotal: 0,
        orderedBySize: initOrdSizes,
        fixedETDSet: new Set(),
        pantoneSet: new Set(),
        customerSet: new Set()
      });
    }

    const rec = planningRecordsMap.get(planKey);
    if (fixedETD) rec.fixedETDSet.add(fixedETD);
    if (pantone) rec.pantoneSet.add(pantone);
    if (customer) rec.customerSet.add(customer);
    if (!rec.modelCode && model) rec.modelCode = model;

    let rowSizeSum = 0;
    IP_STANDARD_SIZES.forEach(function(s) {
      if (oSizeCols[s] !== undefined) {
        const valStr = String(row[oSizeCols[s]] ?? "").replace(/,/g, "").trim();
        const val = (valStr === "-" || valStr === "") ? 0 : (Number(valStr) || 0);
        if (val > 0) {
          rec.orderedBySize[s] = (rec.orderedBySize[s] || 0) + val;
          rowSizeSum += val;
        }
      }
    });

    let rTot = oIdxTotal >= 0 ? Number(String(row[oIdxTotal] ?? "").replace(/,/g, "").trim()) || 0 : 0;
    rec.orderTotal += (rTot > 0 ? rTot : rowSizeSum);
  }

  // 7. Tính Toán Remain cho từng Planning Code và Gom nhóm theo Model -> Pantone
  const modelPantoneTree = new Map();
  let totalAllOrder = 0;
  let totalAllRemain = 0;
  const pantoneSetGlobal = new Set();

  // Đọc số lượng điều chỉnh từ IP_PLANNING_ADJUSTMENT (nếu có) & Tỷ lệ Loss từ IP_PLANNING_LOSS
  const adjMap = getIpPlanningAdjustmentMap_();
  const lossMap = getIpPlanningLossMap_();

  planningRecordsMap.forEach(function(rec, planKey) {
    rec.pantoneCode = Array.from(rec.pantoneSet).filter(Boolean).join(", ") || rec.pantoneCode || "(No Pantone)";
    rec.customerName = Array.from(rec.customerSet).filter(Boolean).join(", ") || rec.customerName || "-";
    rec.fixedETD = Array.from(rec.fixedETDSet).filter(Boolean).sort().join(", ") || rec.fixedETD || "-";
    delete rec.pantoneSet;
    delete rec.customerSet;
    delete rec.fixedETDSet;

    // Lấy thông tin sản xuất đã làm
    const prodInfo = prodProducedMap.get(planKey) || { total: 0, bySize: {} };
    rec.producedTotal = prodInfo.total;
    rec.producedBySize = prodInfo.bySize;

    const origOrderSizes = Object.assign({}, rec.orderedBySize);
    const origOrderTotal = rec.orderTotal;

    if (adjMap.has(planKey)) {
      const adj = adjMap.get(planKey);
      let adjSizeSum = 0;
      let needSheetUpdate = false;
      if (adj.sizes) {
        for (const s in adj.sizes) {
          let val = Number(adj.sizes[s]) || 0;
          const origVal = origOrderSizes[s] || 0;
          const prdVal = (prodInfo.bySize && prodInfo.bySize[s]) || 0;

          // Nếu val < prdVal (làm cho remain < 0) nhưng origVal >= prdVal:
          // Đây là số lượng adjust điều chỉnh tăng thêm so với đơn gốc (ví dụ 50 khi gốc 590, sản xuất 590)
          // Công thức người dùng: New Order = origVal + val (590 + 50 = 640)
          if (val > 0 && prdVal > 0 && val < prdVal && origVal >= prdVal) {
            val = origVal + val;
            adj.sizes[s] = val;
            needSheetUpdate = true;
          }
          adjSizeSum += val;
        }
      }
      if (adjSizeSum > 0) {
        adj.total = adjSizeSum;
        rec.orderTotal = adjSizeSum;
        rec.orderedBySize = Object.assign({}, adj.sizes);
        rec.isAdjusted = true;

        if (needSheetUpdate) {
          try {
            syncAdjustedOrderBackToSheet_(planKey, adj.sizes, adj.total);
          } catch (e) {
            Logger.log("syncAdjustedOrderBackToSheet_ error: " + e.message);
          }
        }
      }
    }

    // Tỷ lệ Hao hụt (Loss): ưu tiên từ IP_PLANNING_LOSS, mặc định 10%
    const planLossRate = lossMap.has(planKey) ? Number(lossMap.get(planKey)) : 10;
    const lossBySize = {};
    let totalLoss = 0;
    IP_STANDARD_SIZES.forEach(function(s) {
      const ordQty = rec.orderedBySize[s] || 0;
      const lossQty = ordQty > 0 ? Math.round(ordQty * (planLossRate / 100)) : 0;
      lossBySize[s] = lossQty;
      totalLoss += lossQty;
    });

    rec.lossRate = planLossRate;
    rec.lossBySize = lossBySize;
    rec.lossTotal = totalLoss;
    rec.targetTotal = rec.orderTotal + totalLoss;

    // Tính REMAIN = (ORDER + LOSS) - PRODUCED
    const remainBySize = {};
    let remainTotal = 0;
    IP_STANDARD_SIZES.forEach(function(s) {
      const rem = (rec.orderedBySize[s] || 0) + (lossBySize[s] || 0) - (prodInfo.bySize[s] || 0);
      remainBySize[s] = rem;
      if (rem > 0) remainTotal += rem;
    });
    rec.remainTotal = rec.targetTotal - rec.producedTotal;
    rec.remainBySize = remainBySize;

    // Gán kế hoạch đang liên kết
    rec.plans = activePlansMap.get(planKey) || [];

    totalAllOrder += rec.orderTotal;
    totalAllRemain += (rec.remainTotal > 0 ? rec.remainTotal : 0);

    const mCode = rec.modelCode || "(No Model)";
    const pCode = rec.pantoneCode || "(No Pantone)";
    pantoneSetGlobal.add(mCode + "__" + pCode);
    modelStatsMap.set(mCode, (modelStatsMap.get(mCode) || 0) + 1);

    if (!modelPantoneTree.has(mCode)) {
      modelPantoneTree.set(mCode, new Map());
    }
    const pantoneMap = modelPantoneTree.get(mCode);

    if (!pantoneMap.has(pCode)) {
      const initPOrdSizes = {};
      const initPLossSizes = {};
      const initPRemSizes = {};
      IP_STANDARD_SIZES.forEach(function(s) {
        initPOrdSizes[s] = 0;
        initPLossSizes[s] = 0;
        initPRemSizes[s] = 0;
      });

      pantoneMap.set(pCode, {
        pantoneCode: pCode,
        modelCode: mCode,
        customerNames: new Set(),
        earliestFixedETD: "9999/99/99",
        fixedETDList: new Set(),
        pantoneOrderTotal: 0,
        pantoneOrderedBySize: initPOrdSizes,
        pantoneLossTotal: 0,
        pantoneLossBySize: initPLossSizes,
        pantoneRemainTotal: 0,
        pantoneRemainBySize: initPRemSizes,
        plannings: []
      });
    }

    const pGroup = pantoneMap.get(pCode);
    if (rec.customerName && rec.customerName !== "-") pGroup.customerNames.add(rec.customerName);
    if (rec.fixedETD && rec.fixedETD !== "-") {
      pGroup.fixedETDList.add(rec.fixedETD);
      if (rec.fixedETD < pGroup.earliestFixedETD) {
        pGroup.earliestFixedETD = rec.fixedETD;
      }
    }

    pGroup.pantoneOrderTotal += rec.orderTotal;
    pGroup.pantoneLossTotal = (pGroup.pantoneLossTotal || 0) + (rec.lossTotal || 0);
    pGroup.pantoneRemainTotal += rec.remainTotal;
    IP_STANDARD_SIZES.forEach(function(s) {
      pGroup.pantoneOrderedBySize[s] += (rec.orderedBySize[s] || 0);
      pGroup.pantoneLossBySize[s] = (pGroup.pantoneLossBySize[s] || 0) + (rec.lossBySize[s] || 0);
      pGroup.pantoneRemainBySize[s] += (rec.remainBySize[s] || 0);
    });

    pGroup.plannings.push(rec);
  });

  // 8. Chuyển đổi sang danh sách và Sắp Xếp theo Fixed ETD và Priority
  const allPantoneGroups = [];

  modelPantoneTree.forEach(function(pantoneMap, mCode) {
    pantoneMap.forEach(function(pGroup) {
      pGroup.customerName = Array.from(pGroup.customerNames).join(", ") || "-";
      pGroup.fixedETD = Array.from(pGroup.fixedETDList).sort().join(", ") || "-";
      if (pGroup.earliestFixedETD === "9999/99/99") pGroup.earliestFixedETD = pGroup.fixedETD;
      delete pGroup.customerNames;
      delete pGroup.fixedETDList;

      // Sắp xếp các Planning Code trong nhóm Pantone:
      // 1. Theo priorityOrder ASC
      // 2. Theo fixedETD ASC
      pGroup.plannings.sort(function(a, b) {
        if (a.priorityOrder !== b.priorityOrder) {
          return a.priorityOrder - b.priorityOrder;
        }
        const etdComp = (a.fixedETD || "").localeCompare(b.fixedETD || "");
        if (etdComp !== 0) return etdComp;
        return (a.planningCode || "").localeCompare(b.planningCode || "");
      });

      allPantoneGroups.push(pGroup);
    });
  });

  // Sắp xếp các nhóm Pantone tăng dần theo: Model Code -> Pantone Code -> Fixed ETD
  allPantoneGroups.sort(function(a, b) {
    const cModel = String(a.modelCode || "").localeCompare(String(b.modelCode || ""));
    if (cModel !== 0) return cModel;
    const cPantone = String(a.pantoneCode || "").localeCompare(String(b.pantoneCode || ""));
    if (cPantone !== 0) return cPantone;
    const etdA = a.earliestFixedETD || a.fixedETD || "9999/99/99";
    const etdB = b.earliestFixedETD || b.fixedETD || "9999/99/99";
    return etdA.localeCompare(etdB);
  });

  // 9. Lọc theo Model Tabs và Search
  const modelTabs = [{ modelCode: "ALL", label: "Tất Cả", count: planningRecordsMap.size }];
  Array.from(modelStatsMap.keys()).sort().forEach(function(m) {
    modelTabs.push({
      modelCode: m,
      label: m,
      count: modelStatsMap.get(m) || 0
    });
  });

  const firstActualTab = modelTabs.find(t => t.modelCode !== "ALL");
  const resolvedModelFilter = (modelFilter === "FIRST")
    ? (firstActualTab ? firstActualTab.modelCode : "")
    : modelFilter;

  const filteredGroups = allPantoneGroups.filter(function(group) {
    if (resolvedModelFilter !== "ALL" && (!resolvedModelFilter || group.modelCode.toUpperCase() !== resolvedModelFilter.toUpperCase())) {
      return false;
    }
    if (search) {
      const searchTarget = [
        group.modelCode,
        group.pantoneCode,
        group.customerName,
        group.fixedETD,
        group.plannings.map(p => p.planningCode + " " + p.customerName).join(" ")
      ].join(" ").toLowerCase();
      if (searchTarget.indexOf(search) === -1) return false;
    }
    return true;
  });

  return {
    status: true,
    data: {
      activeModel: resolvedModelFilter,
      summary: {
        totalModels: modelStatsMap.size,
        totalPantones: pantoneSetGlobal.size,
        totalPlannings: planningRecordsMap.size,
        totalOrderQty: totalAllOrder,
        totalRemainDemand: totalAllRemain,
        totalPlans: totalPlansCount
      },
      modelTabs: modelTabs,
      pantoneGroups: filteredGroups,
      allPantoneGroups: resolvedModelFilter === "ALL" ? allPantoneGroups : filteredGroups,
      plansList: plansList,
      standardSizes: IP_STANDARD_SIZES,
      periodFrom: periodFrom,
      periodTo: periodTo,
      defaultMachines: getIpMachinesList_()
    }
  };
}

/**
 * ============================================================
 * LƯU TỜ GẠCH KẾ HOẠCH SẢN XUẤT (MULTI PLANNING CODE & MACHINES)
 * ============================================================
 */
function saveProductionPlanBatch(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  payload = payload || {};
  const planningCodes = payload.planningCodes || [];
  if (!planningCodes || planningCodes.length === 0) {
    return { status: false, message: "Vui lòng chọn ít nhất 1 Planning Code để lập kế hoạch." };
  }

  const machines = payload.machines || [];
  if (!machines || machines.length === 0) {
    return { status: false, message: "Vui lòng chọn ít nhất 1 Máy sản xuất." };
  }

  const moldsInput = payload.molds || {};
  let totalMolds = 0;
  for (const s in moldsInput) {
    const q = Number(moldsInput[s]) || 0;
    if (q > 0) totalMolds += q;
  }

  const userDisplayName = (session.user && (session.user.fullName || session.user.name || session.user.username || session.user.email)) || "Planning Production";
  const userEmail = userDisplayName;
  const nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");
  const planDate = String(payload.planDate || Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd")).trim();
  const planId = String(payload.planId || "").trim() || ("PLN-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss") + "-" + Math.floor(Math.random() * 1000));
  const machinesStr = Array.isArray(machines) && machines.length > 0 ? machines.join(", ") : String(payload.machine || machines || "Máy 01");
  const planningQuantities = payload.planningQuantities || {};
  let totalAllPlanQty = 0;
  for (const pcKey in planningQuantities) {
    const qIt = planningQuantities[pcKey];
    if (!qIt) continue;
    let pt = Number(qIt.total) || 0;
    if (pt === 0 && qIt.sizes) {
      for (const sKey in qIt.sizes) pt += Number(qIt.sizes[sKey]) || 0;
    }
    totalAllPlanQty += pt;
  }

  if (!isSupabaseIpEnabled_()) {
  const planSheet = getIpProductionPlanSheet_();
  const data = planSheet.getDataRange().getValues();
  const headers = (data && data.length > 0) ? data[0] : [];
  const normHeaders = headers.map(h => String(h || "").trim().toUpperCase());

  const idxPlanId = findIpColIndex_(normHeaders, ["PLAN_ID", "PLAN ID", "ID", "MÃ TỜ GẠCH"]);
  const idxPlanDate = findIpColIndex_(normHeaders, ["PLAN_DATE", "PLAN DATE", "DATE", "NGÀY DỰ KIẾN", "NGÀY SX"]);
  const idxShift = findIpColIndex_(normHeaders, ["SHIFT", "CA", "CA LÀM VIỆC", "CA SX"]);
  const idxModel = findIpColIndex_(normHeaders, ["MODEL_CODE", "MODEL CODE", "MODEL", "MÃ MODEL"]);
  const idxPantone = findIpColIndex_(normHeaders, ["PANTONE_CODE", "PANTONE CODE", "PANTONE", "MÃ MÀU"]);
  const idxPlCodes = findIpColIndex_(normHeaders, ["PLANNING_CODES", "PLANNING CODES", "PLANNING_CODE", "PLANNING CODE", "PLANNING"]);
  const idxMachines = findIpColIndex_(normHeaders, ["MACHINES", "MACHINE", "MÁY SẢN XUẤT", "MÁY", "MAY SAN XUAT", "MAY"]);
  const idxPriority = findIpColIndex_(normHeaders, ["PRIORITY", "ĐỘ ƯU TIÊN", "ƯU TIÊN"]);
  const idxStatus = findIpColIndex_(normHeaders, ["STATUS", "TRẠNG THÁI"]);
  const idxTotalMolds = findIpColIndex_(normHeaders, ["TOTAL_MOLDS", "TOTAL MOLDS", "TỔNG KHUÔN", "TONG KHUON"]);
  const idxTotalPlanQty = findIpColIndex_(normHeaders, ["TOTAL_PLAN_QTY", "TOTAL PLAN QTY", "TỔNG SL KẾ HOẠCH", "TỔNG KẾ HOẠCH"]);
  const idxNote = findIpColIndex_(normHeaders, ["NOTE", "GHI CHÚ", "GHI_CHÚ", "GHICHU", "REMARK", "REMARKS"]);
  const idxCreatedAt = findIpColIndex_(normHeaders, ["CREATED_AT", "CREATED AT", "THỜI GIAN LẬP", "NGÀY TẠO", "TIME"]);
  const idxCreatedBy = findIpColIndex_(normHeaders, ["CREATED_BY", "CREATED BY", "NGƯỜI LẬP", "USER"]);

  const moldCols = {};
  for (let c = 0; c < headers.length; c++) {
    const str = String(headers[c] || "").trim().toUpperCase();
    const sNorm = normalizeIpSizeHeader_(str);
    if (sNorm && (str.indexOf("MOLD") !== -1 || str.indexOf("KHUÔN") !== -1 || !isNaN(parseFloat(str)))) {
      moldCols[sNorm] = c;
    }
  }

  const userDisplayName = (session.user && (session.user.fullName || session.user.name || session.user.username || session.user.email)) || "Planning Production";
  const userEmail = userDisplayName;
  const nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");
  const planDate = String(payload.planDate || Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd")).trim();
  const planId = String(payload.planId || "").trim() || ("PLN-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss") + "-" + Math.floor(Math.random() * 1000));
  const machinesStr = Array.isArray(machines) && machines.length > 0 ? machines.join(", ") : String(payload.machine || machines || "Máy 01");

  // 1. Lưu số lượng điều chỉnh từng Planning Code vào IP_PLANNING_ADJUSTMENT
  const planningQuantities = payload.planningQuantities || {};
  let totalAllPlanQty = 0;

  const adjSheet = getIpPlanningAdjustmentSheet_();
  const adjData = adjSheet.getDataRange().getValues();
  const adjHeaders = (adjData && adjData.length > 0) ? adjData[0].map(h => String(h || "").trim().toUpperCase()) : [];
  const adjIdxPlan = findIpColIndex_(adjHeaders, ["PLANNING_CODE", "PLANNING CODE"]);
  const adjIdxTotal = findIpColIndex_(adjHeaders, ["TOTAL", "TỔNG SL"]);
  const adjIdxPlanId = findIpColIndex_(adjHeaders, ["PLAN_ID", "PLAN ID"]);
  const adjIdxNote = findIpColIndex_(adjHeaders, ["NOTE", "GHI CHÚ"]);
  const adjIdxUpdAt = findIpColIndex_(adjHeaders, ["UPDATED_AT", "UPDATED AT"]);
  const adjIdxUpdBy = findIpColIndex_(adjHeaders, ["UPDATED_BY", "UPDATED BY"]);

  const adjSizeCols = {};
  for (let c = 0; c < adjHeaders.length; c++) {
    const sNorm = normalizeIpSizeHeader_(adjHeaders[c]);
    if (sNorm) adjSizeCols[sNorm] = c;
  }

  // Tạo map tìm dòng cũ trong IP_PLANNING_ADJUSTMENT
  const adjRowMap = new Map();
  if (adjIdxPlan >= 0 && adjData.length > 1) {
    for (let r = 1; r < adjData.length; r++) {
      const pc = String(adjData[r][adjIdxPlan] || "").trim().toUpperCase();
      if (pc) adjRowMap.set(pc, r + 1);
    }
  }

  // Đảm bảo cột PLAN_QUANTITIES_JSON tồn tại trong IP_PRODUCTION_PLAN
  let idxPlanQuantitiesJson = findIpColIndex_(normHeaders, ["PLAN_QUANTITIES_JSON", "QUANTITIES_JSON", "SIZES_JSON"]);
  if (idxPlanQuantitiesJson === -1) {
    idxPlanQuantitiesJson = headers.length;
    headers.push("PLAN_QUANTITIES_JSON");
    normHeaders.push("PLAN_QUANTITIES_JSON");
    planSheet.getRange(1, idxPlanQuantitiesJson + 1).setValue("PLAN_QUANTITIES_JSON")
      .setFontWeight("bold")
      .setBackground("#1e3a8a")
      .setFontColor("#ffffff")
      .setHorizontalAlignment("center");
  }

  for (const pc in planningQuantities) {
    const qItem = planningQuantities[pc];
    if (!qItem) continue;
    const pKey = pc.trim().toUpperCase();

    // 1. Số lượng tờ gạch (phiếu sản xuất) cho lần lập này
    const planSizesObj = qItem.sizes || {};
    let planItemTotal = Number(qItem.total) || 0;
    if (planItemTotal === 0) {
      for (const s in planSizesObj) {
        planItemTotal += Number(planSizesObj[s]) || 0;
      }
    }
    totalAllPlanQty += planItemTotal;

    // 2. Số lượng Đặt Hàng đã điều chỉnh (Adjusted Order) để ghi vào IP_PLANNING_ADJUSTMENT
    // Quy tắc: planVal trừ Loss rate (ví dụ 20 - 2 = 18) để khi IP Production cộng Loss vào sẽ đúng bằng 20
    let orderSizesObj = qItem.adjustedOrderSizes;
    let orderItemTotal = Number(qItem.adjustedOrderTotal) || 0;

    // Fallback nếu frontend chưa gửi adjustedOrderSizes
    if (!orderSizesObj) {
      orderSizesObj = {};
      orderItemTotal = 0;
      const lossRate = Number(qItem.lossRate !== undefined ? qItem.lossRate : (lossMap.has(pKey) ? lossMap.get(pKey) : 10));
      const prdInfo = prodProducedMap.get(pKey) || { total: 0, bySize: {} };
      const prdSizes = prdInfo.bySize || {};
      IP_STANDARD_SIZES.forEach(function(s) {
        const planVal = Number(planSizesObj[s]) || 0;
        const prdVal = Number(prdSizes[s]) || 0;
        let newOrder = 0;
        if (planVal > 0) {
          const targetVal = prdVal + planVal;
          const lossVal = (lossRate > 0) ? Math.round(targetVal * (lossRate / 100)) : 0;
          newOrder = Math.max(0, targetVal - lossVal);
        } else if (prdVal > 0) {
          newOrder = prdVal;
        }
        orderSizesObj[s] = newOrder;
        orderItemTotal += newOrder;
      });
    }

    if (orderItemTotal === 0) {
      for (const s in orderSizesObj) {
        orderItemTotal += Number(orderSizesObj[s]) || 0;
      }
    }

    if (adjRowMap.has(pKey)) {
      const rowIdx = adjRowMap.get(pKey);
      if (adjIdxTotal >= 0) adjSheet.getRange(rowIdx, adjIdxTotal + 1).setValue(orderItemTotal);
      if (adjIdxPlanId >= 0) adjSheet.getRange(rowIdx, adjIdxPlanId + 1).setValue(planId);
      if (adjIdxNote >= 0 && payload.note) adjSheet.getRange(rowIdx, adjIdxNote + 1).setValue(payload.note);
      if (adjIdxUpdAt >= 0) adjSheet.getRange(rowIdx, adjIdxUpdAt + 1).setValue(nowStr);
      if (adjIdxUpdBy >= 0) adjSheet.getRange(rowIdx, adjIdxUpdBy + 1).setValue(userEmail);

      for (const s in adjSizeCols) {
        const val = Number(orderSizesObj[s]) || 0;
        adjSheet.getRange(rowIdx, adjSizeCols[s] + 1).setValue(val > 0 ? val : "");
      }
    } else {
      const newAdjRow = [];
      for (let c = 0; c < adjHeaders.length; c++) newAdjRow.push("");
      if (adjIdxPlan >= 0) newAdjRow[adjIdxPlan] = pc.trim();
      if (adjIdxTotal >= 0) newAdjRow[adjIdxTotal] = orderItemTotal;
      if (adjIdxPlanId >= 0) newAdjRow[adjIdxPlanId] = planId;
      if (adjIdxNote >= 0) newAdjRow[adjIdxNote] = payload.note || "";
      if (adjIdxUpdAt >= 0) newAdjRow[adjIdxUpdAt] = nowStr;
      if (adjIdxUpdBy >= 0) newAdjRow[adjIdxUpdBy] = userEmail;

      for (const s in adjSizeCols) {
        const val = Number(orderSizesObj[s]) || 0;
        newAdjRow[adjSizeCols[s]] = val > 0 ? val : "";
      }
      adjSheet.appendRow(newAdjRow);
    }
  }

  // 2. Lưu vào bảng IP_PRODUCTION_PLAN
  let existingRow = -1;
  if (idxPlanId >= 0 && payload.planId) {
    for (let r = 1; r < data.length; r++) {
      if (String(data[r][idxPlanId] || "").trim() === payload.planId.trim()) {
        existingRow = r + 1;
        break;
      }
    }
  }

  const shiftVal = String(payload.shift || "Ca A").trim() || "Ca A";
  const planQuantitiesJsonStr = JSON.stringify(planningQuantities);

  if (existingRow > 0) {
    if (idxPlanDate >= 0) planSheet.getRange(existingRow, idxPlanDate + 1).setValue(planDate);
    if (idxShift >= 0) planSheet.getRange(existingRow, idxShift + 1).setValue(shiftVal);
    if (idxModel >= 0) planSheet.getRange(existingRow, idxModel + 1).setValue(payload.modelCode || "");
    if (idxPantone >= 0) planSheet.getRange(existingRow, idxPantone + 1).setValue(payload.pantoneCode || "");
    if (idxPlCodes >= 0) planSheet.getRange(existingRow, idxPlCodes + 1).setValue(planningCodes.join(", "));
    if (idxMachines >= 0) planSheet.getRange(existingRow, idxMachines + 1).setValue(machinesStr);
    if (idxPriority >= 0) planSheet.getRange(existingRow, idxPriority + 1).setValue(payload.priority || "1");
    if (idxStatus >= 0) planSheet.getRange(existingRow, idxStatus + 1).setValue(payload.status || "PLANNED");
    if (idxTotalMolds >= 0) planSheet.getRange(existingRow, idxTotalMolds + 1).setValue(totalMolds);
    if (idxTotalPlanQty >= 0) planSheet.getRange(existingRow, idxTotalPlanQty + 1).setValue(totalAllPlanQty);
    if (idxNote >= 0) planSheet.getRange(existingRow, idxNote + 1).setValue(payload.note || "");
    if (idxCreatedAt >= 0) planSheet.getRange(existingRow, idxCreatedAt + 1).setValue(nowStr);
    if (idxCreatedBy >= 0) planSheet.getRange(existingRow, idxCreatedBy + 1).setValue(userEmail);
    if (idxPlanQuantitiesJson >= 0) planSheet.getRange(existingRow, idxPlanQuantitiesJson + 1).setValue(planQuantitiesJsonStr);

    for (const s in moldCols) {
      const val = Number(moldsInput[s]) || 0;
      planSheet.getRange(existingRow, moldCols[s] + 1).setValue(val > 0 ? val : "");
    }
  } else {
    const newRow = [];
    for (let c = 0; c < headers.length; c++) newRow.push("");
    if (idxPlanId >= 0) newRow[idxPlanId] = planId;
    if (idxPlanDate >= 0) newRow[idxPlanDate] = planDate;
    if (idxShift >= 0) newRow[idxShift] = shiftVal;
    if (idxModel >= 0) newRow[idxModel] = payload.modelCode || "";
    if (idxPantone >= 0) newRow[idxPantone] = payload.pantoneCode || "";
    if (idxPlCodes >= 0) newRow[idxPlCodes] = planningCodes.join(", ");
    if (idxMachines >= 0) newRow[idxMachines] = machinesStr;
    if (idxPriority >= 0) newRow[idxPriority] = payload.priority || "1";
    if (idxStatus >= 0) newRow[idxStatus] = payload.status || "PLANNED";
    if (idxTotalMolds >= 0) newRow[idxTotalMolds] = totalMolds;
    if (idxTotalPlanQty >= 0) newRow[idxTotalPlanQty] = totalAllPlanQty;
    if (idxNote >= 0) newRow[idxNote] = payload.note || "";
    if (idxCreatedAt >= 0) newRow[idxCreatedAt] = nowStr;
    if (idxCreatedBy >= 0) newRow[idxCreatedBy] = userEmail;
    if (idxPlanQuantitiesJson >= 0) newRow[idxPlanQuantitiesJson] = planQuantitiesJsonStr;

    for (const s in moldCols) {
      const val = Number(moldsInput[s]) || 0;
      newRow[moldCols[s]] = val > 0 ? val : "";
    }

    planSheet.appendRow(newRow);
  }
  } // end if (!isSupabaseIpEnabled_())

  if (isSupabaseIpEnabled_()) {
    try {
      // 1. Lưu điều chỉnh vào ip_planning_adjustment
      const adjRecords = [];
      for (const pc in planningQuantities) {
        const qItem = planningQuantities[pc];
        if (!qItem) continue;
        const pKey = pc.trim().toUpperCase();
        let ordSizesObj = qItem.adjustedOrderSizes || qItem.sizes || {};
        let ordTot = Number(qItem.adjustedOrderTotal) || Number(qItem.total) || 0;
        const adjRec = {
          planning_code: pKey,
          total: ordTot,
          plan_id: planId,
          note: payload.note || "",
          updated_at: new Date().toISOString(),
          updated_by: userEmail
        };
        IP_STANDARD_SIZES.forEach(function(s) {
          adjRec["size_" + s.replace('.', '_')] = Number(ordSizesObj[s]) || 0;
        });
        adjRecords.push(adjRec);
      }
      if (adjRecords.length > 0) {
        supabaseFetch_("/rest/v1/ip_planning_adjustment?on_conflict=planning_code", {
          method: "post",
          payload: adjRecords,
          prefer: "resolution=merge-duplicates"
        });
      }

      // 2. Lưu tờ gạch vào ip_production_plan
      const planRec = {
        plan_id: planId,
        plan_date: planDate,
        shift: payload.shift || "Ca A",
        model_code: String(payload.modelCode || "").trim().toUpperCase(),
        pantone_code: String(payload.pantoneCode || "").trim(),
        separator: String(payload.separator || "").trim(),
        planning_codes: planningCodes.join(", "),
        machines: machinesStr,
        priority: Number(payload.priority) || 1,
        status: payload.status || "PLANNED",
        total_molds: totalMolds,
        total_plan_qty: totalAllPlanQty,
        plan_quantities_json: planningQuantities,
        note: payload.note || "",
        created_at: nowStr,
        created_by: userEmail
      };
      IP_STANDARD_SIZES.forEach(function(s) {
        planRec["mold_" + s.replace('.', '_')] = Number(moldsInput[s]) || 0;
      });
      supabaseFetch_("/rest/v1/ip_production_plan?on_conflict=plan_id", {
        method: "post",
        payload: [planRec],
        prefer: "resolution=merge-duplicates"
      });
    } catch (eSupPlan) {
      Logger.log("saveProductionPlanBatch Supabase error: " + eSupPlan.message);
    }
  }

  return {
    status: true,
    planId: planId,
    totalPlanQty: totalAllPlanQty,
    shift: shiftVal,
    message: "Đã lập thành công tờ gạch sản xuất " + planId + " (" + shiftVal + ", " + totalMolds + " khuôn, máy: " + machinesStr + ", " + totalAllPlanQty + " đôi)!"
  };
}

/**
 * ============================================================
 * LẤY CHI TIẾT TỜ GẠCH SẢN XUẤT ĐỂ XEM / IN PDF
 * ============================================================
 */
function getProductionPlanDetail(sessionToken, planId) {
  try {
    const session = validateSession(sessionToken);
    if (!session || session.status !== true) {
      return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
    }

    planId = String(planId || "").trim();
    if (!planId) return { status: false, message: "Thiếu mã tờ gạch." };

    const planSheet = getIpProductionPlanSheet_();
    const planData = planSheet.getDataRange().getValues();
    if (!planData || planData.length < 2) return { status: false, message: "Không tìm thấy dữ liệu tờ gạch." };

    const plHeaders = planData[0].map(h => String(h || "").trim().toUpperCase());
    const idxPlanId = findIpColIndex_(plHeaders, ["PLAN_ID", "PLAN ID", "ID", "MÃ TỜ GẠCH"]);
    if (idxPlanId === -1) return { status: false, message: "Không tìm thấy cột PLAN_ID." };

    let foundRow = null;
    for (let r = 1; r < planData.length; r++) {
      const rPlanId = String(planData[r][idxPlanId] || "").trim();
      if (rPlanId.toUpperCase() === planId.toUpperCase()) {
        foundRow = planData[r];
        planId = rPlanId;
        break;
      }
    }

    if (!foundRow) return { status: false, message: "Không tìm thấy tờ gạch có mã: " + planId };

    const idxPlanDate = findIpColIndex_(plHeaders, ["PLAN_DATE", "PLAN DATE", "DATE", "NGÀY DỰ KIẾN", "NGÀY SX"]);
    const idxShift = findIpColIndex_(plHeaders, ["SHIFT", "CA", "CA LÀM VIỆC", "CA SX"]);
    const idxModel = findIpColIndex_(plHeaders, ["MODEL_CODE", "MODEL CODE", "MODEL", "MÃ MODEL"]);
    const idxPantone = findIpColIndex_(plHeaders, ["PANTONE_CODE", "PANTONE CODE", "PANTONE", "MÃ MÀU"]);
    const idxPlCodes = findIpColIndex_(plHeaders, ["PLANNING_CODES", "PLANNING CODES", "PLANNING_CODE", "PLANNING CODE", "PLANNING"]);
    const idxMachines = findIpColIndex_(plHeaders, ["MACHINES", "MACHINE", "MÁY SẢN XUẤT", "MÁY", "MAY SAN XUAT", "MAY"]);
    const idxPriority = findIpColIndex_(plHeaders, ["PRIORITY", "ĐỘ ƯU TIÊN", "ƯU TIÊN"]);
    const idxStatus = findIpColIndex_(plHeaders, ["STATUS", "TRẠNG THÁI"]);
    const idxTotalMolds = findIpColIndex_(plHeaders, ["TOTAL_MOLDS", "TOTAL MOLDS", "TỔNG KHUÔN", "TONG KHUON"]);
    const idxTotalPlanQty = findIpColIndex_(plHeaders, ["TOTAL_PLAN_QTY", "TOTAL PLAN QTY", "TỔNG SL KẾ HOẠCH", "TỔNG KẾ HOẠCH"]);
    const idxNote = findIpColIndex_(plHeaders, ["NOTE", "GHI CHÚ", "GHI_CHÚ", "GHICHU", "REMARK", "REMARKS"]);
    const idxCreatedAt = findIpColIndex_(plHeaders, ["CREATED_AT", "CREATED AT", "THỜI GIAN LẬP", "NGÀY TẠO", "TIME"]);
    const idxCreatedBy = findIpColIndex_(plHeaders, ["CREATED_BY", "CREATED BY", "NGƯỜI LẬP", "USER"]);
    const idxPlanQuantitiesJson = findIpColIndex_(plHeaders, ["PLAN_QUANTITIES_JSON", "QUANTITIES_JSON", "SIZES_JSON"]);

    let savedPlanQuantities = null;
    if (idxPlanQuantitiesJson >= 0 && foundRow[idxPlanQuantitiesJson]) {
      try {
        const rawJson = String(foundRow[idxPlanQuantitiesJson] || "").trim();
        if (rawJson && (rawJson.startsWith("{") || rawJson.startsWith("["))) {
          savedPlanQuantities = JSON.parse(rawJson);
        }
      } catch (e) {
        savedPlanQuantities = null;
      }
    }

    const moldCols = {};
    for (let c = 0; c < plHeaders.length; c++) {
      const sNorm = normalizeIpSizeHeader_(plHeaders[c]);
      if (sNorm && (plHeaders[c].indexOf("MOLD") !== -1 || plHeaders[c].indexOf("KHUÔN") !== -1 || !isNaN(parseFloat(plHeaders[c])))) {
        moldCols[sNorm] = c;
      }
    }

    const moldsBySize = {};
    let computedTotalMolds = 0;
    IP_STANDARD_SIZES.forEach(function(s) {
      const mVal = moldCols[s] !== undefined ? (Number(foundRow[moldCols[s]]) || 0) : 0;
      moldsBySize[s] = mVal;
      if (mVal > 0) computedTotalMolds += mVal;
    });

    const pCodesStr = idxPlCodes >= 0 ? String(foundRow[idxPlCodes] || "").trim() : "";
    const splittedCodes = pCodesStr.split(",").map(c => c.trim()).filter(Boolean);
    const targetCodesSet = new Set(splittedCodes.map(c => c.toUpperCase()));

    const planObjModel = idxModel >= 0 ? String(foundRow[idxModel] || "").trim() : "";
    const planObjPantone = idxPantone >= 0 ? String(foundRow[idxPantone] || "").trim() : "";

    // Lấy chi tiết số lượng của từng planning code từ IP_PLANNING_ADJUSTMENT & Order info từ ORDER_LIST
    const adjMap = getIpPlanningAdjustmentMap_();
    const orderMap = new Map();
    if (targetCodesSet.size > 0) {
      try {
        const orderSheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
        const orderData = orderSheet.getDataRange().getValues();
        if (orderData && orderData.length > 1) {
          const oHeaders = orderData[0].map(h => String(h || "").trim().toUpperCase());
          const oIdxPlan = findIpColIndex_(oHeaders, ["PLANNING CODE", "PLANNING_CODE", "PLANNING"]);
          const oIdxCust = findIpColIndex_(oHeaders, ["CUSTOMER NAME", "CUSTOMER"]);
          const oIdxModel = findIpColIndex_(oHeaders, ["MODEL CODE", "MODEL"]);
          const oIdxPantone = findIpColIndex_(oHeaders, ["PANTONE CODE", "PANTONE"]);
          const oIdxEtd = findIpColIndex_(oHeaders, ["FIXED ETD", "ETD", "FIXED_ETD"]);
          const oIdxTotal = findIpColIndex_(oHeaders, ["TOTAL"]);

          const oSizeCols = getIpOrderSizeCols_(oHeaders, oIdxTotal);

          for (let r = 1; r < orderData.length; r++) {
            const pc = oIdxPlan >= 0 ? String(orderData[r][oIdxPlan] || "").trim().toUpperCase() : "";
            if (pc && targetCodesSet.has(pc)) {
              if (!orderMap.has(pc)) {
                const initSizes = {};
                IP_STANDARD_SIZES.forEach(function(s) { initSizes[s] = 0; });
                orderMap.set(pc, {
                  customer: oIdxCust >= 0 ? String(orderData[r][oIdxCust] || "").trim() : "-",
                  modelCode: oIdxModel >= 0 ? String(orderData[r][oIdxModel] || "").trim() : "",
                  pantoneCode: oIdxPantone >= 0 ? String(orderData[r][oIdxPantone] || "").trim() : "",
                  fixedETD: oIdxEtd >= 0 ? (formatSheetDate_(orderData[r][oIdxEtd]) || String(orderData[r][oIdxEtd] || "").trim()) : "-",
                  total: 0,
                  sizes: initSizes
                });
              }

              const ord = orderMap.get(pc);
              let rRowSum = 0;
              IP_STANDARD_SIZES.forEach(function(s) {
                if (oSizeCols[s] !== undefined) {
                  const val = Number(String(orderData[r][oSizeCols[s]] || "").replace(/,/g, "").trim()) || 0;
                  if (val > 0) {
                    ord.sizes[s] = (ord.sizes[s] || 0) + val;
                    rRowSum += val;
                  }
                }
              });

              let rTotal = oIdxTotal >= 0 ? (Number(String(orderData[r][oIdxTotal] || "").replace(/,/g, "").trim()) || 0) : 0;
              ord.total += (rTotal > 0 ? rTotal : rRowSum);
            }
          }
        }
      } catch (e) {
        Logger.log("Order info lookup error: " + e.message);
      }
    }

    let totalFromPlannings = 0;
    const planningsDetail = [];
    splittedCodes.forEach(function(pc) {
      const pKey = pc.toUpperCase();
      const savedItem = (savedPlanQuantities && (savedPlanQuantities[pc] || savedPlanQuantities[pKey])) || null;
      const adj = adjMap.get(pKey) || { total: 0, sizes: {} };
      const ord = orderMap.get(pKey) || { customer: "-", modelCode: "", pantoneCode: "", fixedETD: "-", total: 0, sizes: {} };

      let finalSizes = {};
      let finalTotal = 0;

      if (savedItem && savedItem.sizes) {
        finalSizes = savedItem.sizes;
        finalTotal = Number(savedItem.total) || 0;
        if (finalTotal === 0) {
          for (const s in finalSizes) finalTotal += Number(finalSizes[s]) || 0;
        }
      } else {
        let adjSizeSum = 0;
        if (adj.sizes) {
          for (const s in adj.sizes) {
            adjSizeSum += Number(adj.sizes[s]) || 0;
          }
        }

        if (adjSizeSum > 0) {
          finalSizes = adj.sizes;
          finalTotal = adj.total > 0 ? adj.total : adjSizeSum;
        } else if (ord.total > 0) {
          finalSizes = ord.sizes;
          finalTotal = ord.total;
        } else {
          finalSizes = ord.sizes || adj.sizes || {};
          finalTotal = adj.total || 0;
        }
      }
      totalFromPlannings += finalTotal;

      planningsDetail.push({
        planningCode: pc,
        customerName: ord.customer,
        modelCode: ord.modelCode || planObjModel || "-",
        pantoneCode: ord.pantoneCode || planObjPantone || "-",
        fixedETD: ord.fixedETD,
        total: finalTotal,
        totalQty: finalTotal,
        totalPlanQty: finalTotal,
        sizes: finalSizes
      });
    });

    const rawPlanDate = idxPlanDate >= 0 ? foundRow[idxPlanDate] : "";
    const rawShift = idxShift >= 0 ? String(foundRow[idxShift] || "").trim() : "Ca A";
    const rawCreatedAt = idxCreatedAt >= 0 ? foundRow[idxCreatedAt] : "";
    const rawMachines = idxMachines >= 0 ? String(foundRow[idxMachines] || "").trim() : "";
    const rawTotalMolds = idxTotalMolds >= 0 ? (Number(foundRow[idxTotalMolds]) || 0) : 0;
    const rawTotalPlanQty = idxTotalPlanQty >= 0 ? (Number(foundRow[idxTotalPlanQty]) || 0) : 0;

    const planObj = {
      planId: planId,
      planDate: formatSheetDate_(rawPlanDate),
      shift: rawShift || "Ca A",
      modelCode: planObjModel,
      pantoneCode: planObjPantone,
      planningCodes: pCodesStr,
      machines: rawMachines || "Máy 01",
      priority: idxPriority >= 0 ? String(foundRow[idxPriority] || "1").trim() : "1",
      status: idxStatus >= 0 ? String(foundRow[idxStatus] || "PLANNED").trim() : "PLANNED",
      totalMolds: rawTotalMolds > 0 ? rawTotalMolds : computedTotalMolds,
      totalPlanQty: rawTotalPlanQty > 0 ? rawTotalPlanQty : totalFromPlannings,
      moldsBySize: moldsBySize,
      planningsDetail: planningsDetail,
      plannings: planningsDetail,
      note: idxNote >= 0 ? String(foundRow[idxNote] || "").trim() : "",
      createdAt: formatSheetDateTime_(rawCreatedAt),
      createdBy: (function() {
        const rawCreatedBy = idxCreatedBy >= 0 ? String(foundRow[idxCreatedBy] || "").trim() : "";
        const uObj = rawCreatedBy ? getUserById_(rawCreatedBy) : null;
        return (uObj && uObj.fullName) ? uObj.fullName : (rawCreatedBy || ((session.user && (session.user.fullName || session.user.username)) || "Planning Production"));
      })(),
      standardSizes: IP_STANDARD_SIZES
    };

    return {
      status: true,
      data: planObj
    };
  } catch (err) {
    Logger.log("getProductionPlanDetail fatal error: " + err.message + "\n" + err.stack);
    return {
      status: false,
      message: "Lỗi khi lấy chi tiết tờ gạch: " + err.message
    };
  }
}

/**
 * ============================================================
 * CẬP NHẬT ĐỘ ƯU TIÊN PLANNING CODE (KÉO THẢ / SẮP XẾP)
 * ============================================================
 */
function updatePlanningPriorities(sessionToken, priorityItems) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  priorityItems = priorityItems || [];
  if (priorityItems.length === 0) {
    return { status: true, message: "Không có thay đổi thứ tự." };
  }

  const prioritySheet = getIpPlanningPrioritySheet_();
  const data = prioritySheet.getDataRange().getValues();
  const headers = (data && data.length > 0) ? data[0].map(h => String(h || "").trim().toUpperCase()) : [];
  const idxPCode = headers.indexOf("PLANNING_CODE");
  const idxPOrder = headers.indexOf("PRIORITY_ORDER");
  const idxUpdAt = headers.indexOf("UPDATED_AT");
  const idxUpdBy = headers.indexOf("UPDATED_BY");

  const existingMap = new Map();
  if (idxPCode >= 0 && data.length > 1) {
    for (let r = 1; r < data.length; r++) {
      const code = String(data[r][idxPCode] || "").trim().toUpperCase();
      if (code) existingMap.set(code, r + 1);
    }
  }

  const nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");
  const userEmail = (session.user && (session.user.fullName || session.user.username)) || "system";

  if (isSupabaseIpEnabled_()) {
    try {
      const records = priorityItems.map(function(item) {
        return {
          planning_code: String(item.planningCode || "").trim().toUpperCase(),
          priority_order: Number(item.priorityOrder) || 1,
          updated_at: new Date().toISOString(),
          updated_by: userEmail
        };
      }).filter(r => r.planning_code);
      if (records.length > 0) {
        supabaseFetch_("/rest/v1/ip_planning_priority?on_conflict=planning_code", {
          method: "post",
          payload: records,
          prefer: "resolution=merge-duplicates"
        });
      }
    } catch (eSup) {
      Logger.log("updatePlanningPriorities Supabase error: " + eSup.message);
    }
  }

  priorityItems.forEach(function(item) {
    const code = String(item.planningCode || "").trim().toUpperCase();
    const order = Number(item.priorityOrder) || 1;
    if (!code) return;

    if (existingMap.has(code)) {
      const rowIdx = existingMap.get(code);
      if (idxPOrder >= 0) prioritySheet.getRange(rowIdx, idxPOrder + 1).setValue(order);
      if (idxUpdAt >= 0) prioritySheet.getRange(rowIdx, idxUpdAt + 1).setValue(nowStr);
      if (idxUpdBy >= 0) prioritySheet.getRange(rowIdx, idxUpdBy + 1).setValue(userEmail);
    } else {
      const newRow = [code, order, nowStr, userEmail];
      prioritySheet.appendRow(newRow);
    }
  });

  return { status: true, message: "Đã lưu độ ưu tiên thành công!" };
}

/**
 * ============================================================
 * XÓA TỜ GẠCH KẾ HOẠCH SẢN XUẤT
 * ============================================================
 */
function deleteProductionPlan(sessionToken, planId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  planId = String(planId || "").trim();
  if (!planId) return { status: false, message: "Thiếu mã tờ gạch kế hoạch." };

  if (isSupabaseIpEnabled_()) {
    try {
      supabaseFetch_("/rest/v1/ip_production_plan?plan_id=eq." + encodeURIComponent(planId), {
        method: "delete"
      });
      return { status: true, message: "Đã xóa tờ gạch kế hoạch: " + planId };
    } catch (eSupDelPlan) {
      Logger.log("deleteProductionPlan Supabase error: " + eSupDelPlan.message);
      return { status: false, message: "Lỗi xóa kế hoạch Supabase: " + eSupDelPlan.message };
    }
  }

  const planSheet = getIpProductionPlanSheet_();
  const data = planSheet.getDataRange().getValues();
  if (!data || data.length < 2) return { status: false, message: "Không tìm thấy kế hoạch để xóa." };

  const headers = data[0].map(h => String(h || "").trim().toUpperCase());
  const idxPlanId = headers.indexOf("PLAN_ID");
  if (idxPlanId === -1) return { status: false, message: "Cột PLAN_ID không tồn tại." };

  for (let r = 1; r < data.length; r++) {
    if (String(data[r][idxPlanId] || "").trim() === planId) {
      planSheet.deleteRow(r + 1);
      return { status: true, message: "Đã xóa tờ gạch kế hoạch: " + planId };
    }
  }

  return { status: false, message: "Không tìm thấy kế hoạch: " + planId };
}

/**
 * ============================================================
 * LẤY DỮ LIỆU THÔNG TIN KHUÔN SẢN XUẤT (THEO MÁY & GỘP THEO MODEL)
 * ============================================================
 */
function getProductionMoldInfoData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  try {
    options = options || {};
    if (options.metaOnly === true) {
      const machinesListMeta = getIpMachinesList_();
      const mRes = supabaseFetch_("/rest/v1/master_mapping?category=eq.model&select=code&order=sort_order.asc,code.asc&limit=2000");
      const mSet = new Set();
      ((mRes && mRes.json) || []).forEach(function(r) {
        const mc = String(r.code || "").trim();
        if (mc) mSet.add(mc);
      });
      const modelsListMeta = Array.from(mSet).sort(function(a, b) {
        return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
      });
      return {
        status: true,
        data: {
          detailedList: [],
          aggregatedList: [],
          standardSizes: IP_STANDARD_SIZES,
          machinesList: machinesListMeta,
          modelsList: modelsListMeta,
          datesList: [],
          latestDate: "",
          stats: { totalMachines: 0, totalModels: 0, totalPantones: 0, totalMolds: 0, totalPlans: 0 }
        }
      };
    }

    const planRes = getIpProductionPlanRows_();
    const planData = planRes.rows;
    const planSheet = isSupabaseIpEnabled_() ? null : getIpProductionPlanSheet_();

    if (!planData || planData.length < 2) {
      return {
        status: true,
        data: {
          detailedList: [],
          aggregatedList: [],
          standardSizes: IP_STANDARD_SIZES,
          machinesList: [],
          modelsList: [],
          stats: {
            totalMachines: 0,
            totalModels: 0,
            totalPantones: 0,
            totalMolds: 0,
            totalPlans: 0
          }
        }
      };
    }

    const plHeaders = planData[0].map(h => String(h || "").trim().toUpperCase());
    const idxPlanId = findIpColIndex_(plHeaders, ["PLAN_ID", "PLAN ID", "ID", "MÃ TỜ GẠCH"]);
    const idxPlanDate = findIpColIndex_(plHeaders, ["PLAN_DATE", "PLAN DATE", "DATE", "NGÀY DỰ KIẾN", "NGÀY SX"]);
    const idxModel = findIpColIndex_(plHeaders, ["MODEL_CODE", "MODEL CODE", "MODEL", "MÃ MODEL"]);
    const idxPantone = findIpColIndex_(plHeaders, ["PANTONE_CODE", "PANTONE CODE", "PANTONE", "MÃ MÀU"]);
    const idxPlCodes = findIpColIndex_(plHeaders, ["PLANNING_CODES", "PLANNING CODES", "PLANNING_CODE"]);
    const idxMachines = findIpColIndex_(plHeaders, ["MACHINES", "MACHINE", "MÁY SẢN XUẤT", "MÁY", "MAY SAN XUAT", "MAY"]);
    const idxPriority = findIpColIndex_(plHeaders, ["PRIORITY", "ĐỘ ƯU TIÊN", "ƯU TIÊN"]);
    const idxStatus = findIpColIndex_(plHeaders, ["STATUS", "TRẠNG THÁI"]);
    const idxTotalMolds = findIpColIndex_(plHeaders, ["TOTAL_MOLDS", "TOTAL MOLDS", "TỔNG KHUÔN"]);
    const idxTotalPlanQty = findIpColIndex_(plHeaders, ["TOTAL_PLAN_QTY", "TOTAL PLAN QTY"]);
    const idxNote = findIpColIndex_(plHeaders, ["NOTE", "GHI CHÚ", "GHI_CHÚ", "GHICHU", "REMARK"]);
    const idxCreatedBy = findIpColIndex_(plHeaders, ["CREATED_BY", "CREATED BY", "NGƯỜI LẬP"]);
    const idxCreatedAt = findIpColIndex_(plHeaders, ["CREATED_AT", "CREATED AT", "THỜI GIAN LẬP"]);

    const moldCols = {};
    for (let c = 0; c < plHeaders.length; c++) {
      const sNorm = normalizeIpSizeHeader_(plHeaders[c]);
      if (sNorm && (plHeaders[c].indexOf("MOLD") !== -1 || plHeaders[c].indexOf("KHUÔN") !== -1 || !isNaN(parseFloat(plHeaders[c])))) {
        moldCols[sNorm] = c;
      }
    }

    const detailedList = [];
    const groupMap = new Map(); // key: modelCode + '|||' + machine
    const uniqueMachinesSet = new Set();
    const uniqueModelsSet = new Set();
    const uniquePantonesSet = new Set();
    const datesMap = new Map(); // dateStr -> timestamp
    let grandTotalMolds = 0;
    let validPlansCount = 0;

    function parseComparableDate_(val) {
      if (!val) return 0;
      if (val instanceof Date) return val.getTime();
      const str = String(val).trim();
      const m1 = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
      if (m1) return new Date(Number(m1[3]), Number(m1[2]) - 1, Number(m1[1])).getTime();
      const m2 = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (m2) return new Date(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3])).getTime();
      const d = new Date(str);
      return isNaN(d.getTime()) ? 0 : d.getTime();
    }

    for (let r = 1; r < planData.length; r++) {
      const row = planData[r];
      const planId = idxPlanId >= 0 ? String(row[idxPlanId] || "").trim() : "";
      const status = idxStatus >= 0 ? String(row[idxStatus] || "").trim() : "";
      if (status.toUpperCase() === "CANCELLED" || status.toUpperCase() === "ĐÃ HỦY") {
        continue;
      }

      const modelCode = idxModel >= 0 ? String(row[idxModel] || "").trim() : "";
      const pantoneCode = idxPantone >= 0 ? String(row[idxPantone] || "").trim() : "";
      const rawMachines = idxMachines >= 0 ? String(row[idxMachines] || "").trim() : "";
      const rawPlanDate = idxPlanDate >= 0 ? row[idxPlanDate] : "";
      const planDate = idxPlanDate >= 0 ? formatSheetDate_(rawPlanDate) : "";
      const dateTimestamp = parseComparableDate_(rawPlanDate);
      const note = idxNote >= 0 ? String(row[idxNote] || "").trim() : "";
      const rawCreatedBy = idxCreatedBy >= 0 ? String(row[idxCreatedBy] || "").trim() : "";
      const uObj = rawCreatedBy ? getUserById_(rawCreatedBy) : null;
      const createdBy = (uObj && uObj.fullName) ? uObj.fullName : (rawCreatedBy || ((session.user && session.user.fullName) || "Planning Production"));
      const planningCodes = idxPlCodes >= 0 ? String(row[idxPlCodes] || "").trim() : "";

      if (!planId && !modelCode && !rawMachines) continue;
      validPlansCount++;

      if (modelCode) uniqueModelsSet.add(modelCode);
      if (pantoneCode) uniquePantonesSet.add(pantoneCode);
      if (planDate) {
        if (!datesMap.has(planDate) || (datesMap.get(planDate) < dateTimestamp)) {
          datesMap.set(planDate, dateTimestamp);
        }
      }

      const moldsBySize = {};
      let rowMoldsSum = 0;
      IP_STANDARD_SIZES.forEach(function(s) {
        const m = moldCols[s] !== undefined ? (Number(row[moldCols[s]]) || 0) : 0;
        moldsBySize[s] = m;
        rowMoldsSum += m;
      });
      const totalMolds = rowMoldsSum > 0 ? rowMoldsSum : (idxTotalMolds >= 0 ? (Number(row[idxTotalMolds]) || 0) : 0);

      let machineList = rawMachines.split(/[,;\n]+/).map(m => m.trim()).filter(Boolean);
      if (machineList.length === 0) {
        machineList = ["Chưa chỉ định"];
      }

      machineList.forEach(function(mName) {
        uniqueMachinesSet.add(mName);
        grandTotalMolds += totalMolds;

        // Tab 1: Detailed record
        detailedList.push({
          machine: mName,
          modelCode: modelCode || "-",
          pantoneCode: pantoneCode || "-",
          moldsBySize: Object.assign({}, moldsBySize),
          totalMolds: totalMolds,
          planId: planId,
          planDate: planDate,
          dateTimestamp: dateTimestamp,
          planningCodes: planningCodes,
          note: note,
          status: status || "ACTIVE",
          createdBy: createdBy
        });

        // Tab 2: Grouped by Model Code & Machine
        const grpKey = (modelCode || "-") + "|||" + mName;
        if (!groupMap.has(grpKey)) {
          const initMolds = {};
          IP_STANDARD_SIZES.forEach(function(s) { initMolds[s] = moldsBySize[s] || 0; });
          groupMap.set(grpKey, {
            modelCode: modelCode || "-",
            machine: mName,
            pantones: pantoneCode ? [pantoneCode] : [],
            planIds: planId ? [planId] : [],
            planCount: 1,
            moldsBySize: initMolds,
            totalMolds: totalMolds
          });
        } else {
          const g = groupMap.get(grpKey);
          if (pantoneCode && g.pantones.indexOf(pantoneCode) === -1) {
            g.pantones.push(pantoneCode);
          }
          if (planId && g.planIds.indexOf(planId) === -1) {
            g.planIds.push(planId);
          }
          g.planCount++;
          IP_STANDARD_SIZES.forEach(function(s) {
            g.moldsBySize[s] = (g.moldsBySize[s] || 0) + (moldsBySize[s] || 0);
          });
          g.totalMolds += totalMolds;
        }
      });
    }

    const aggregatedList = Array.from(groupMap.values());

    // Sắp xếp tự nhiên (Natural sort)
    function naturalSort_(a, b) {
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
    }

    detailedList.sort(function(a, b) {
      const cmpMach = naturalSort_(a.machine, b.machine);
      if (cmpMach !== 0) return cmpMach;
      const cmpModel = naturalSort_(a.modelCode, b.modelCode);
      if (cmpModel !== 0) return cmpModel;
      return naturalSort_(a.pantoneCode, b.pantoneCode);
    });

    aggregatedList.sort(function(a, b) {
      const cmpModel = naturalSort_(a.modelCode, b.modelCode);
      if (cmpModel !== 0) return cmpModel;
      return naturalSort_(a.machine, b.machine);
    });

    // Lấy danh sách Máy từ Sheet IP_MACHINES (STATUS = ACTIVE)
    const masterMachines = getIpMachinesList_();
    const finalMachinesSet = new Set(masterMachines);
    uniqueMachinesSet.forEach(function(m) {
      if (m && m !== "Chưa chỉ định") finalMachinesSet.add(m);
    });
    const machinesList = Array.from(finalMachinesSet).sort(naturalSort_);

    // Lấy danh sách Model Code từ Sheet MAPPING (Cột B - Model Code)
    const masterModels = getMappingModelCodesList_();
    const finalModelsSet = new Set(masterModels);
    uniqueModelsSet.forEach(function(m) {
      if (m && m !== "-") finalModelsSet.add(m);
    });
    const modelsList = Array.from(finalModelsSet).sort(naturalSort_);

    // Sắp xếp danh sách ngày giảm dần (Mới nhất lên đầu)
    const datesList = Array.from(datesMap.keys()).sort(function(a, b) {
      return (datesMap.get(b) || 0) - (datesMap.get(a) || 0);
    });
    const latestDate = datesList.length > 0 ? datesList[0] : "";

    return {
      status: true,
      data: {
        detailedList: detailedList,
        aggregatedList: aggregatedList,
        standardSizes: IP_STANDARD_SIZES,
        machinesList: machinesList,
        modelsList: modelsList,
        datesList: datesList,
        latestDate: latestDate,
        stats: {
          totalMachines: machinesList.length,
          totalModels: modelsList.length,
          totalPantones: uniquePantonesSet.size,
          totalMolds: grandTotalMolds,
          totalPlans: validPlansCount
        }
      }
    };
  } catch (err) {
    Logger.log("Lỗi getProductionMoldInfoData: " + err.message);
    return {
      status: false,
      message: "Lỗi khi lấy dữ liệu thông tin khuôn sản xuất: " + err.message
    };
  }
}

/**
 * Trả về Map: planningCode(upper) -> { total: số, bySize: { size: số } }
 * Đọc toàn bộ dữ liệu đã sản xuất từ sheet IP_PRODUCTION
 */
function getIpProductionProducedMap_() {
  const producedMap = new Map();
  try {
    const prodRes = getIpProductionRecords_();
    const data = prodRes.rows;
    if (!data || data.length < 2) return producedMap;

    const headers = data[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
    const idxPlan  = findColumnIndex_(headers, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
    const idxTotal = findColumnIndex_(headers, ['TOTAL']);
    if (idxPlan < 0) return producedMap;

    // Nhận diện cột size từ headers
    const sizeCols = {};
    for (let c = 0; c < headers.length; c++) {
      const sNorm = normalizeIpSizeHeader_(headers[c]);
      if (sNorm) sizeCols[sNorm] = c;
    }

    for (let r = 1; r < data.length; r++) {
      const row = data[r];
      const pCode = String(row[idxPlan] || '').trim();
      if (!pCode) continue;
      const pKey = pCode.toUpperCase();

      let existing = producedMap.get(pKey);
      if (!existing) {
        existing = { total: 0, bySize: {} };
        IP_STANDARD_SIZES.forEach(function(s) { existing.bySize[s] = 0; });
        producedMap.set(pKey, existing);
      }

      // Cộng dồn số lượng từng size
      let rowSizeSum = 0;
      IP_STANDARD_SIZES.forEach(function(s) {
        if (sizeCols[s] !== undefined) {
          const v = Number(String(row[sizeCols[s]] || '').replace(/,/g, '').trim()) || 0;
          if (v > 0) {
            existing.bySize[s] += v;
            rowSizeSum += v;
          }
        }
      });

      // Cộng dồn total (ưu tiên cột TOTAL, fallback sang tổng size)
      const rowTotal = idxTotal >= 0 ? (Number(String(row[idxTotal] || '').replace(/,/g, '').trim()) || 0) : 0;
      existing.total += (rowTotal > 0 ? rowTotal : rowSizeSum);
    }
  } catch(e) {
    Logger.log('getIpProductionProducedMap_ error: ' + e.message);
  }
  return producedMap;
}

/**
 * Danh sách 29 kích thước chuẩn SD (160 -> 300 bước 5)
 */
const SD_STANDARD_SIZES = (function() {
  const list = [];
  for (let s = 160; s <= 300; s += 5) {
    list.push(String(s));
  }
  return list;
})();

/**
 * ============================================================
 * LẤY / KHỞI TẠO SHEET IP_BARCODE_LOG (LƯU LỊCH SỬ TEM & TRẠNG THÁI QUÉT)
 * ============================================================
 */

/**
 * ============================================================
 * LẤY SHEET MAPPING TRONG CORE DATABASE (ERP_SYSTEM)
 * GID: 2025417131 / 2009922416 / Sheet Name 'MAPPING'
 * ============================================================
 */
function getBarcodeMappingSheet_() {
  try {
    try {
      const s = getDataSheet("ERP_SYSTEM", "MAPPING");
      if (s) return s;
    } catch(e) {}

    try {
      const ss = SpreadsheetApp.openById(CORE_DATABASE_ID);
      let sheet = ss.getSheetByName('MAPPING');
      if (sheet) return sheet;
      const sheets = ss.getSheets();
      for (let i = 0; i < sheets.length; i++) {
        const name = sheets[i].getName().trim().toUpperCase();
        const gid = sheets[i].getSheetId();
        if (name === 'MAPPING' || name.indexOf('MAPPING') !== -1 || gid === 2025417131 || gid === 2009922416) {
          return sheets[i];
        }
      }
    } catch(e) {}
  } catch (err) {
    Logger.log('getBarcodeMappingSheet_ error: ' + err.message);
  }
  return null;
}

/**
 * ============================================================
 * API LẤY DANH SÁCH MODEL CODE, PANTONE CODE, DIVISION TỪ MAPPING
 * ============================================================
 */
function getBarcodeMappingData(sessionToken) {
  if (isSupabaseIpEnabled_()) {
    try {
      const mappingRes = getSupabaseMappingAllData(sessionToken);
      if (mappingRes && mappingRes.status && mappingRes.data) {
        const mData = mappingRes.data;
        const modelsList = (mData.model || []).map(m => m.code).filter(Boolean);
        const pantonesList = (mData.pantone || []).map(p => p.code).filter(Boolean);
        const separatorsList = (mData.separator || []).map(s => s.code).filter(Boolean);
        const divisionsList = (mData.division && mData.division.length > 0)
          ? mData.division.map(d => d.code).filter(Boolean)
          : ['IP', 'SD'];

        // Lấy liên kết Model - Pantone từ order_list trong Supabase
        const modelPantones = {};
        try {
          const orderRows = fetchAllSupabaseRows_("order_list", "model_code,pantone_code");
          (orderRows || []).forEach(function(o) {
            const m = String(o.model_code || "").trim();
            const p = String(o.pantone_code || "").trim();
            if (m && p) {
              if (!modelPantones[m]) modelPantones[m] = [];
              if (modelPantones[m].indexOf(p) === -1) modelPantones[m].push(p);
            }
          });
        } catch (eOrd) {}

        return {
          status: true,
          source: "SUPABASE",
          data: {
            modelsList: modelsList,
            pantonesList: pantonesList,
            separatorsList: separatorsList,
            modelPantones: modelPantones,
            divisionsList: divisionsList
          }
        };
      }
    } catch (e) {
      Logger.log("getBarcodeMappingData Supabase error: " + e.message);
    }
  }

  try {
    const sheet = getBarcodeMappingSheet_();
    if (!sheet) {
      return {
        status: false,
        message: 'Không tìm thấy sheet MAPPING trong Core Database'
      };
    }

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      return {
        status: true,
        data: {
          modelsList: [],
          pantonesList: [],
          modelPantones: {},
          divisionsList: ['IP', 'SD']
        }
      };
    }

    const numCols = Math.max(sheet.getLastColumn(), 16);
    const headers = sheet.getRange(1, 1, 1, numCols).getValues()[0].map(function(h) {
      return String(h || '').trim().toUpperCase();
    });

    const maxCol = Math.max(sheet.getLastColumn(), 16);
    const values = sheet.getRange(2, 1, lastRow - 1, maxCol).getDisplayValues();

    const modelsSet = new Set();
    const pantonesSet = new Set();
    const separatorsSet = new Set();
    const modelPantones = {};
    const divisionsSet = new Set();

    values.forEach(function(row) {
      const p = String(row[0] || '').trim();
      const m = String(row[1] || '').trim();
      const s = String(row[4] || '').trim();
      const d = String(row[8] || '').trim().toUpperCase();

      if (m) modelsSet.add(m);
      if (p) pantonesSet.add(p);
      if (s) separatorsSet.add(s);
      if (d) divisionsSet.add(d);

      if (m && p) {
        if (!modelPantones[m]) modelPantones[m] = [];
        if (modelPantones[m].indexOf(p) === -1) {
          modelPantones[m].push(p);
        }
      }
    });

    const modelsList = Array.from(modelsSet).sort(function(a, b) { return String(a).localeCompare(String(b)); });
    const pantonesList = Array.from(pantonesSet).sort(function(a, b) { return String(a).localeCompare(String(b)); });
    const separatorsList = Array.from(separatorsSet).sort(function(a, b) { return String(a).localeCompare(String(b)); });
    const divisionsList = divisionsSet.size > 0 ? Array.from(divisionsSet).sort() : ['IP', 'SD'];

    return {
      status: true,
      data: {
        modelsList: modelsList,
        pantonesList: pantonesList,
        separatorsList: separatorsList,
        modelPantones: modelPantones,
        divisionsList: divisionsList
      }
    };
  } catch (err) {
    Logger.log('getBarcodeMappingData error: ' + err.message);
    return {
      status: false,
      message: 'Lỗi đọc dữ liệu MAPPING: ' + err.message
    };
  }
}

function getIpBarcodeLogSheet_() {
  let ss = null;
  try {
    ss = SpreadsheetApp.openById(IP_PROD_DATABASE_ID);
  } catch (err) {
    ss = getIpProductionSpreadsheet_();
  }
  let sheet = ss.getSheetByName('IP_BARCODE_LOG');
  if (!sheet) {
    const sheets = ss.getSheets();
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].getSheetId() === IP_BARCODE_LOG_SHEET_GID || sheets[i].getName().trim().toUpperCase() === 'IP_BARCODE_LOG') {
        sheet = sheets[i];
        break;
      }
    }
  }
  if (!sheet) {
    sheet = ss.insertSheet('IP_BARCODE_LOG');
  }
  ensureIpBarcodeLogSheetSchema_(sheet);
  return sheet;
}

function ensureIpBarcodeLogSheetSchema_(sheet) {
  const canonicalHeaders = [
    'BARCODE_ID', 'BARCODE_PAYLOAD', 'PLANNING_CODE', 'CUSTOMER_NAME',
    'MODEL_CODE', 'PANTONE_CODE', 'SEPARATOR', 'DIVISION', 'SIZE', 'PRODUCED_QTY',
    'SHIFT', 'PRODUCT_DATE', 'FIXED_ETD', 'SOURCE_TYPE', 'BARCODE_FORMAT', 'STATUS',
    'CREATED_AT', 'CREATED_BY', 'SCANNED_AT', 'SCANNED_BY'
  ];

  if (sheet.getLastRow() === 0) {
    sheet.appendRow(canonicalHeaders);
    sheet.getRange(1, 1, 1, canonicalHeaders.length)
      .setFontWeight('bold')
      .setBackground('#1e40af')
      .setFontColor('#ffffff')
      .setHorizontalAlignment('center');
    sheet.setFrozenRows(1);
    return;
  }

  const data = sheet.getDataRange().getValues();
  if (!data || data.length === 0) return;

  const currentHeaders = data[0].map(function(h) { return String(h || '').trim().toUpperCase(); });

  // Kiểm tra nếu thiếu cột SEPARATOR thì chèn vào trước DIVISION
  const idxSepExisting = findIpColIndex_(currentHeaders, ['SEPARATOR', 'MÀU NGĂN', 'SEP']);
  if (idxSepExisting === -1 && currentHeaders.length > 0) {
    const idxDiv = currentHeaders.indexOf('DIVISION');
    const insertCol = idxDiv >= 0 ? idxDiv + 1 : currentHeaders.length + 1;
    sheet.insertColumnBefore(insertCol);
    sheet.getRange(1, insertCol).setValue('SEPARATOR')
      .setFontWeight('bold')
      .setBackground('#1e40af')
      .setFontColor('#ffffff')
      .setHorizontalAlignment('center');
    currentHeaders.splice(insertCol - 1, 0, 'SEPARATOR');
  }

  // Kiểm tra nếu thiếu cột BARCODE_FORMAT thì chèn cột vào trước STATUS
  const idxFormatExisting = findIpColIndex_(currentHeaders, ['BARCODE_FORMAT', 'BARCODE_TYPE', 'CODE_TYPE', 'FORMAT']);
  if (idxFormatExisting === -1 && currentHeaders.length > 0) {
    const idxStatus = currentHeaders.indexOf('STATUS');
    if (idxStatus >= 0) {
      sheet.insertColumnBefore(idxStatus + 1);
      sheet.getRange(1, idxStatus + 1).setValue('BARCODE_FORMAT')
        .setFontWeight('bold')
        .setBackground('#1e40af')
        .setFontColor('#ffffff')
        .setHorizontalAlignment('center');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, idxStatus + 1, sheet.getLastRow() - 1, 1).setValue('CODE128');
      }
      currentHeaders.splice(idxStatus, 0, 'BARCODE_FORMAT');
    } else {
      const nextCol = currentHeaders.length + 1;
      sheet.getRange(1, nextCol).setValue('BARCODE_FORMAT')
        .setFontWeight('bold')
        .setBackground('#1e40af')
        .setFontColor('#ffffff')
        .setHorizontalAlignment('center');
      if (sheet.getLastRow() > 1) {
        sheet.getRange(2, nextCol, sheet.getLastRow() - 1, 1).setValue('CODE128');
      }
      currentHeaders.push('BARCODE_FORMAT');
    }
  }
}

/**
 * ============================================================
 * LẤY DỮ LIỆU ĐIỀU ĐỘ & TỜ GẠCH PHỤC VỤ TẠO MÃ VẠCH (BARCODE / QR)
 * Lọc theo NGÀY TẠO TỜ GẠCH (CREATED_AT), fallback sang PLAN_DATE
 * ============================================================
 */
function getBarcodeScheduleData(sessionToken, filterDate) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  try {
    filterDate = String(filterDate || '').trim();
    if (filterDate.match(/^\d{4}-\d{1,2}-\d{1,2}$/)) {
      filterDate = formatSheetDate_(filterDate);
    }

    // 1. Đọc danh sách tờ gạch từ Supabase IP_PRODUCTION_PLAN (hoặc fallback Google Sheets)
    const planRes = getIpProductionPlanRows_();
    const planData = planRes.rows;
    const planSheet = isSupabaseIpEnabled_() ? null : getIpProductionPlanSheet_();

    const datesMap = new Map();
    const plansList = [];
    const targetPlanningsSet = new Set();
    const planHeaders = (planData && planData.length > 0) ? planData[0].map(h => String(h || '').trim().toUpperCase()) : [];

    const idxPlanId = findIpColIndex_(planHeaders, ['PLAN_ID', 'PLAN ID', 'ID', 'MÃ TỜ GẠCH']);
    const idxPlanDate = findIpColIndex_(planHeaders, ['PLAN_DATE', 'PLAN DATE', 'DATE', 'NGÀY DỰ KIẾN', 'NGÀY SX']);
    const idxShift = findIpColIndex_(planHeaders, ['SHIFT', 'CA', 'CA LÀM VIỆC', 'CA SX']);
    const idxModel = findIpColIndex_(planHeaders, ['MODEL_CODE', 'MODEL CODE', 'MODEL', 'MÃ MODEL']);
    const idxPantone = findIpColIndex_(planHeaders, ['PANTONE_CODE', 'PANTONE CODE', 'PANTONE', 'MÃ MÀU']);
    const idxPlCodes = findIpColIndex_(planHeaders, ['PLANNING_CODES', 'PLANNING CODES', 'PLANNING_CODE', 'PLANNING CODE']);
    const idxTotalPlanQty = findIpColIndex_(planHeaders, ['TOTAL_PLAN_QTY', 'TOTAL PLAN QTY', 'TỔNG SL KẾ HOẠCH']);
    const idxCreatedAt = findIpColIndex_(planHeaders, ['CREATED_AT', 'CREATED AT', 'THỜI GIAN LẬP', 'NGÀY TẠO', 'TIME']);

    if (planData && planData.length > 1) {
      for (let r = 1; r < planData.length; r++) {
        const row = planData[r];
        const pId = idxPlanId >= 0 ? String(row[idxPlanId] || '').trim() : '';
        if (!pId) continue;

        const rawPlanDate = idxPlanDate >= 0 ? row[idxPlanDate] : '';
        let pDate = '';
        if (rawPlanDate) {
          pDate = (rawPlanDate instanceof Date) 
            ? Utilities.formatDate(rawPlanDate, 'GMT+7', 'dd/MM/yyyy')
            : formatSheetDate_(rawPlanDate);
        }

        let pCreatedDate = '';
        if (idxCreatedAt >= 0 && row[idxCreatedAt]) {
          const rawC = row[idxCreatedAt];
          pCreatedDate = (rawC instanceof Date)
            ? Utilities.formatDate(rawC, 'GMT+7', 'dd/MM/yyyy')
            : formatSheetDate_(rawC);
        }
        if (!pCreatedDate) pCreatedDate = pDate;
        if (!pDate) pDate = pCreatedDate;
        if (!pDate && !pCreatedDate) continue;

        if (pCreatedDate) datesMap.set(pCreatedDate, (datesMap.get(pCreatedDate) || 0) + 1);
        if (pDate) datesMap.set(pDate, (datesMap.get(pDate) || 0) + 1);

        const pShift = idxShift >= 0 ? (String(row[idxShift] || '').trim() || 'Ca A') : 'Ca A';
        const pModel = idxModel >= 0 ? String(row[idxModel] || '').trim() : '';
        const pPantone = idxPantone >= 0 ? String(row[idxPantone] || '').trim() : '';
        const pCodesStr = idxPlCodes >= 0 ? String(row[idxPlCodes] || '').trim() : '';
        const splitted = pCodesStr.split(',').map(c => c.trim()).filter(Boolean);
        const pQty = idxTotalPlanQty >= 0 ? (Number(row[idxTotalPlanQty]) || 0) : 0;

        plansList.push({
          planId: pId,
          createdDate: pCreatedDate,
          planDate: pDate,
          shift: pShift,
          modelCode: pModel,
          pantoneCode: pPantone,
          planningCodes: splitted,
          totalPlanQty: pQty
        });
      }
    }

    // Danh sách ngày có tờ gạch giảm dần
    const datesList = Array.from(datesMap.keys()).sort(function(a, b) {
      function toSortable(d) {
        var m = String(d).match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
        return m ? (m[3] + m[2] + m[1]) : d;
      }
      return toSortable(b).localeCompare(toSortable(a));
    });

    const hadRequestedDate = Boolean(filterDate);
    let filterDateYMD = '';
    let filterDateDMY = '';
    if (filterDate) {
      const mY = filterDate.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (mY) {
        filterDateYMD = mY[1] + '-' + ('0' + mY[2]).slice(-2) + '-' + ('0' + mY[3]).slice(-2);
        filterDateDMY = ('0' + mY[3]).slice(-2) + '/' + ('0' + mY[2]).slice(-2) + '/' + mY[1];
      }
      const mD = filterDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
      if (mD) {
        filterDateDMY = ('0' + mD[1]).slice(-2) + '/' + ('0' + mD[2]).slice(-2) + '/' + mD[3];
        filterDateYMD = mD[3] + '-' + ('0' + mD[2]).slice(-2) + '-' + ('0' + mD[1]).slice(-2);
      }
    }

    if (!filterDate) {
      filterDate = datesList.length > 0 ? datesList[0] : Utilities.formatDate(new Date(), 'GMT+7', 'dd/MM/yyyy');
      filterDateDMY = filterDate;
    }

    // Lọc theo NGÀY TẠO TỜ GẠCH HOẶC NGÀY KẾ HOẠCH
    let filteredPlans = plansList.filter(function(p) {
      return (filterDateDMY && (p.createdDate === filterDateDMY || p.planDate === filterDateDMY)) ||
             (filterDateYMD && (p.createdDate === filterDateYMD || p.planDate === filterDateYMD)) ||
             p.createdDate === filterDate || p.planDate === filterDate;
    });

    // NẾU NGÀY NÀY KHÔNG CÓ TỜ GẠCH NÀO TRONG IP_PRODUCTION_PLAN -> TRẢ VỀ RỖNG NGAY LẬP TỨC
    if (filteredPlans.length === 0) {
      return {
        status: true,
        data: {
          filterDate: filterDateDMY || filterDate,
          filterDateYMD: filterDateYMD || filterDate,
          datesList: datesList,
          filteredPlans: [],
          availablePlannings: [],
          modelsList: [],
          modelPantones: {},
          standardSizes: IP_STANDARD_SIZES
        }
      };
    }

    const modelsSet = new Set();
    const pantonesMap = new Map();

    filteredPlans.forEach(function(p) {
      p.planningCodes.forEach(function(pc) {
        if (pc) targetPlanningsSet.add(pc.toUpperCase());
      });
      if (p.modelCode) modelsSet.add(p.modelCode);
      if (p.modelCode && p.pantoneCode) {
        if (!pantonesMap.has(p.modelCode)) pantonesMap.set(p.modelCode, new Set());
        pantonesMap.get(p.modelCode).add(p.pantoneCode);
      }
    });

    // 2. Tra cứu chi tiết Order từ Supabase Cloud (hoặc fallback Google Sheets)
    const orderRes = getIpOrderListData_();
    const orderData = orderRes.rows;
    const planningsMap = new Map();
    if (orderData && orderData.length > 1) {
      if (orderData && orderData.length > 1) {
        const oHeaders = orderData[0].map(h => String(h || '').trim().toUpperCase());
        const oIdxPlan = findIpColIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
        const oIdxCust = findIpColIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
        const oIdxModel = findIpColIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
        const oIdxPantone = findIpColIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
        const oIdxEtd = findIpColIndex_(oHeaders, ['FIXED ETD', 'ETD', 'FIXED_ETD']);
        const oIdxTotal = findIpColIndex_(oHeaders, ['TOTAL']);
        const oSizeCols = getIpOrderSizeCols_(oHeaders, oIdxTotal);

        for (let r = 1; r < orderData.length; r++) {
          const pc = oIdxPlan >= 0 ? String(orderData[r][oIdxPlan] || '').trim() : '';
          if (!pc) continue;
          const pKey = pc.toUpperCase();

          if (!planningsMap.has(pKey)) {
            const emptyOrd = {};
            IP_STANDARD_SIZES.forEach(function(s) { emptyOrd[s] = 0; });
            planningsMap.set(pKey, {
              planningCode: pc,
              customerName: oIdxCust >= 0 ? String(orderData[r][oIdxCust] || '').trim() : '-',
              modelCode: oIdxModel >= 0 ? String(orderData[r][oIdxModel] || '').trim() : '',
              pantoneCode: oIdxPantone >= 0 ? String(orderData[r][oIdxPantone] || '').trim() : '',
              fixedETD: oIdxEtd >= 0 ? (formatSheetDate_(orderData[r][oIdxEtd]) || String(orderData[r][oIdxEtd] || '').trim()) : '-',
              orderTotal: 0,
              orderedBySize: emptyOrd
            });
          }

          const rec = planningsMap.get(pKey);
          let rowSum = 0;
          IP_STANDARD_SIZES.forEach(function(s) {
            if (oSizeCols[s] !== undefined) {
              const v = Number(String(orderData[r][oSizeCols[s]] || '').replace(/,/g, '').trim()) || 0;
              if (v > 0) {
                rec.orderedBySize[s] += v;
                rowSum += v;
              }
            }
          });
          let rTot = oIdxTotal >= 0 ? (Number(String(orderData[r][oIdxTotal] || '').replace(/,/g, '').trim()) || 0) : 0;
          rec.orderTotal += (rTot > 0 ? rTot : rowSum);
        }
      }
    }

    // 3. Đọc dữ liệu sản xuất đã làm từ IP_PRODUCTION & Điều chỉnh
    const prodProducedMap = getIpProductionProducedMap_();
    const adjMap = getIpPlanningAdjustmentMap_();

    // 4. Tính Remain cho các Planning thuộc tờ gạch ngày này
    const availablePlannings = [];

    planningsMap.forEach(function(rec, pKey) {
      const matchPlan = targetPlanningsSet.size > 0 ? targetPlanningsSet.has(pKey) : false;
      const matchModel = modelsSet.size > 0 ? modelsSet.has(rec.modelCode) : false;

      if (!matchPlan && !matchModel) {
        return;
      }

      const prodInfo = prodProducedMap.get(pKey) || { total: 0, bySize: {} };
      rec.producedTotal = prodInfo.total;
      rec.producedBySize = prodInfo.bySize;

      if (adjMap.has(pKey)) {
        const adj = adjMap.get(pKey);
        let adjSizeSum = 0;
        if (adj.sizes) {
          for (const s in adj.sizes) {
            let val = Number(adj.sizes[s]) || 0;
            const origVal = rec.orderedBySize[s] || 0;
            const prdVal = (prodInfo.bySize && prodInfo.bySize[s]) || 0;
            if (val > 0 && prdVal > 0 && val < prdVal && origVal >= prdVal) {
              val = origVal + val;
            }
            adjSizeSum += val;
          }
        }
        if (adjSizeSum > 0) {
          rec.orderTotal = adjSizeSum;
          rec.orderedBySize = Object.assign({}, adj.sizes);
          rec.isAdjusted = true;
        }
      }

      const remainBySize = {};
      let remainTotal = 0;
      IP_STANDARD_SIZES.forEach(function(s) {
        const rem = (rec.orderedBySize[s] || 0) - ((prodInfo.bySize && prodInfo.bySize[s]) || 0);
        remainBySize[s] = Math.max(0, rem);
        remainTotal += remainBySize[s];
      });
      rec.remainBySize = remainBySize;
      rec.remainTotal = remainTotal;

      if (rec.modelCode) modelsSet.add(rec.modelCode);
      if (rec.modelCode && rec.pantoneCode) {
        if (!pantonesMap.has(rec.modelCode)) pantonesMap.set(rec.modelCode, new Set());
        pantonesMap.get(rec.modelCode).add(rec.pantoneCode);
      }

      availablePlannings.push(rec);
    });

    // Sắp xếp Plannings tăng dần theo Fixed ETD (gần nhất trước)
    availablePlannings.sort(function(a, b) {
      const etdA = String(a.fixedETD || '').trim();
      const etdB = String(b.fixedETD || '').trim();
      if (etdA === '-' || !etdA) return 1;
      if (etdB === '-' || !etdB) return -1;
      return etdA.localeCompare(etdB);
    });

    const modelPantonesObj = {};
    pantonesMap.forEach(function(pSet, m) {
      modelPantonesObj[m] = Array.from(pSet).sort();
    });

    return {
      status: true,
      data: {
        filterDate: filterDateDMY || filterDate,
        filterDateYMD: filterDateYMD || filterDate,
        datesList: datesList,
        filteredPlans: filteredPlans,
        availablePlannings: availablePlannings,
        modelsList: Array.from(modelsSet).sort(function(a, b) { return String(a).localeCompare(String(b)); }),
        modelPantones: modelPantonesObj,
        standardSizes: IP_STANDARD_SIZES
      }
    };
  } catch (err) {
    Logger.log('Lỗi getBarcodeScheduleData: ' + err.message);
    return {
      status: false,
      message: 'Lỗi khi lấy dữ liệu tạo mã vạch: ' + err.message
    };
  }
}

/**
 * ============================================================
 * LẤY DỮ LIỆU ĐƠN HÀNG NGOÀI TỜ GẠCH
 * Giống Production Planning: Lấy những đơn còn Remain (> 0)
 * Không cần chọn Division, không nạp tự do từ MAPPING
 * ============================================================
 */
function getOutsideBarcodeRemainData(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  try {
    const orderRes = getIpOrderListData_();
    const orderData = orderRes.rows;
    if (!orderData || orderData.length < 2) {
      return { status: true, data: { division: 'IP', modelsList: [], modelPantones: {}, availablePlannings: [], standardSizes: IP_STANDARD_SIZES } };
    }

    const oHeaders = orderData[0].map(h => String(h || '').trim().toUpperCase());
    const oIdxPlan = findIpColIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
    const oIdxCust = findIpColIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
    const oIdxModel = findIpColIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
    const oIdxPantone = findIpColIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
    const oIdxDiv = findIpColIndex_(oHeaders, ['DIVISION', 'BỘ PHẬN', 'DIV']);
    const oIdxEtd = findIpColIndex_(oHeaders, ['FIXED ETD', 'ETD', 'FIXED_ETD']);
    const oIdxTotal = findIpColIndex_(oHeaders, ['TOTAL']);
    const oIdxStagePro = findIpColIndex_(oHeaders, ['STAGE_PRO', 'STAGE PRO', 'STAGEPRO', 'PRODUCTION_STAGE']);
    const oSizeCols = getIpOrderSizeCols_(oHeaders, oIdxTotal);

    const planningsMap = new Map();
    for (let r = 1; r < orderData.length; r++) {
      const pc = oIdxPlan >= 0 ? String(orderData[r][oIdxPlan] || '').trim() : '';
      if (!pc) continue;

      const recObj = (orderRes.records && orderRes.records[r - 1]) ? orderRes.records[r - 1] : null;
      const rawStagePro = String(
        (recObj && recObj.stage_pro) ||
        (oIdxStagePro >= 0 ? orderData[r][oIdxStagePro] : '') ||
        ''
      ).trim().toUpperCase();

      if (rawStagePro === 'PRODUCED') {
        continue;
      }

      const rDiv = oIdxDiv >= 0 ? String(orderData[r][oIdxDiv] || '').trim().toUpperCase() : 'IP';
      const pKey = pc.toUpperCase();
      if (!planningsMap.has(pKey)) {
        const emptyOrd = {};
        IP_STANDARD_SIZES.forEach(function(s) { emptyOrd[s] = 0; });
        planningsMap.set(pKey, {
          planningCode: pc,
          division: rDiv || 'IP',
          customerName: oIdxCust >= 0 ? String(orderData[r][oIdxCust] || '').trim() : '-',
          modelCode: oIdxModel >= 0 ? String(orderData[r][oIdxModel] || '').trim() : '',
          pantoneCode: oIdxPantone >= 0 ? String(orderData[r][oIdxPantone] || '').trim() : '',
          fixedETD: oIdxEtd >= 0 ? (formatSheetDate_(orderData[r][oIdxEtd]) || String(orderData[r][oIdxEtd] || '').trim()) : '-',
          orderTotal: 0,
          orderedBySize: emptyOrd
        });
      }

      const rec = planningsMap.get(pKey);
      let rowSum = 0;
      IP_STANDARD_SIZES.forEach(function(s) {
        if (oSizeCols[s] !== undefined) {
          const v = Number(String(orderData[r][oSizeCols[s]] || '').replace(/,/g, '').trim()) || 0;
          if (v > 0) {
            rec.orderedBySize[s] += v;
            rowSum += v;
          }
        }
      });
      let rTot = oIdxTotal >= 0 ? (Number(String(orderData[r][oIdxTotal] || '').replace(/,/g, '').trim()) || 0) : 0;
      rec.orderTotal += (rTot > 0 ? rTot : rowSum);
    }

    const prodProducedMap = getIpProductionProducedMap_();
    const adjMap = getIpPlanningAdjustmentMap_();

    const availablePlannings = [];
    const modelsSet = new Set();
    const pantonesMap = new Map();

    planningsMap.forEach(function(rec, pKey) {
      const prodInfo = prodProducedMap.get(pKey) || { total: 0, bySize: {} };
      rec.producedTotal = prodInfo.total;
      rec.producedBySize = prodInfo.bySize;

      if (adjMap.has(pKey)) {
        const adj = adjMap.get(pKey);
        let adjSizeSum = 0;
        if (adj.sizes) {
          for (const s in adj.sizes) {
            let val = Number(adj.sizes[s]) || 0;
            const origVal = rec.orderedBySize[s] || 0;
            const prdVal = (prodInfo.bySize && prodInfo.bySize[s]) || 0;
            if (val > 0 && prdVal > 0 && val < prdVal && origVal >= prdVal) {
              val = origVal + val;
            }
            adjSizeSum += val;
          }
        }
        if (adjSizeSum > 0) {
          rec.orderTotal = adjSizeSum;
          rec.orderedBySize = Object.assign({}, adj.sizes);
          rec.isAdjusted = true;
        }
      }

      // Tính Remain theo chuẩn Production Planning
      const remainBySize = {};
      let remainTotal = 0;
      IP_STANDARD_SIZES.forEach(function(s) {
        const rem = (rec.orderedBySize[s] || 0) - ((prodInfo.bySize && prodInfo.bySize[s]) || 0);
        const remVal = Math.max(0, rem);
        remainBySize[s] = remVal;
        remainTotal += remVal;
      });

      rec.remainBySize = remainBySize;
      rec.remainTotal = remainTotal;

      // CHỈ LẤY CÁC ĐƠN CÒN REMAIN > 0 (GIỐNG PRODUCTION PLANNING)
      if (remainTotal > 0) {
        availablePlannings.push(rec);
        if (rec.modelCode) modelsSet.add(rec.modelCode);
        if (rec.modelCode && rec.pantoneCode) {
          if (!pantonesMap.has(rec.modelCode)) pantonesMap.set(rec.modelCode, new Set());
          pantonesMap.get(rec.modelCode).add(rec.pantoneCode);
        }
      }
    });

    // Sắp xếp Plannings tăng dần theo Fixed ETD
    availablePlannings.sort(function(a, b) {
      const etdA = String(a.fixedETD || '').trim();
      const etdB = String(b.fixedETD || '').trim();
      if (etdA === '-' || !etdA) return 1;
      if (etdB === '-' || !etdB) return -1;
      return etdA.localeCompare(etdB);
    });

    const modelPantonesObj = {};
    pantonesMap.forEach(function(pSet, m) {
      modelPantonesObj[m] = Array.from(pSet).sort();
    });

    return {
      status: true,
      data: {
        division: 'IP',
        modelsList: Array.from(modelsSet).sort(),
        modelPantones: modelPantonesObj,
        availablePlannings: availablePlannings,
        standardSizes: IP_STANDARD_SIZES
      }
    };
  } catch (err) {
    Logger.log('Lỗi getOutsideBarcodeRemainData: ' + err.message);
    return {
      status: false,
      message: 'Lỗi khi lấy dữ liệu đơn hàng ngoài tờ gạch: ' + err.message
    };
  }
}

/**
 * ============================================================
 * TẠO MÃ VẠCH SẢN XUẤT TỰ DO (IP) - TƯƠNG TỰ CP BARCODE
 * ============================================================
 */
function generateIpFreeBarcodeBatches(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  payload = payload || {};
  const modelCode = String(payload.modelCode || '').trim().toUpperCase();
  const pantoneCode = String(payload.pantoneCode || '').trim().toUpperCase();
  const separator = String(payload.separator || '').trim().toUpperCase();
  const size = String(payload.size || '').trim();
  const shift = String(payload.shift || 'Ca A').trim();
  const prodDate = payload.prodDate ? normalizeIpProductionDate_(payload.prodDate) : Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');
  const producedQty = Number(payload.producedQty || payload.qtyPerTag || payload.qty || 30) || 30;
  const numTags = Number(payload.numTags || payload.tagCount || payload.qtyTags || 1) || 1;
  const codeFormat = String(payload.codeFormat || payload.codeType || 'CODE128').trim().toUpperCase() === 'QR' ? 'QR' : 'CODE128';
  let division = String(payload.division || '').trim().toUpperCase();
  const numSize = parseFloat(size);
  if (!division || division === 'ALL') {
    if (!isNaN(numSize) && numSize >= 160 && numSize <= 300) {
      division = 'SD';
    } else {
      division = 'IP';
    }
  }
  const note = String(payload.note || '').trim();

  if (!modelCode) {
    return { status: false, message: 'Vui lòng nhập Model Code.' };
  }
  if (!size) {
    return { status: false, message: 'Vui lòng chọn Size (Cỡ).' };
  }
  if (producedQty <= 0) {
    return { status: false, message: 'SL sản xuất / tem phải lớn hơn 0.' };
  }
  if (numTags <= 0) {
    return { status: false, message: 'Số lượng tem cần tạo phải lớn hơn 0.' };
  }

  const now = new Date();
  const yy = Utilities.formatDate(now, 'GMT+7', 'yy');
  const mm = Utilities.formatDate(now, 'GMT+7', 'MM');
  const dd = Utilities.formatDate(now, 'GMT+7', 'dd');
  const datePrefix = yy + mm + dd;
  const randomHex = Math.floor(Math.random() * 0xFFFF).toString(16).toUpperCase().padStart(4, '0');

  const labels = [];
  for (let i = 1; i <= numTags; i++) {
    const serialStr = ('000' + i).slice(-4);
    const barcodeId = 'BC' + datePrefix + '-' + randomHex + '-' + serialStr;
    const cleanPayload = division + '|' + modelCode + '|' + size + '|' + shift + '|' + prodDate + '|' + producedQty + '|' + barcodeId + '|' + (pantoneCode || '-') + '|' + (separator || '-');

    labels.push({
      barcodeId: barcodeId,
      barcode: barcodeId,
      barcodePayload: cleanPayload,
      qrData: cleanPayload,
      barcodeType: codeFormat,
      codeFormat: codeFormat,
      planningCode: modelCode,
      customerName: '-',
      modelCode: modelCode,
      pantoneCode: pantoneCode || '-',
      separator: separator || '-',
      division: division,
      size: size,
      producedQty: producedQty,
      shift: shift,
      productDate: prodDate,
      prodDate: prodDate,
      fixedETD: '-',
      sourceType: 'FREE',
      serial: i,
      bagIndex: i,
      totalSerial: numTags,
      totalBags: numTags,
      note: note
    });
  }

  const saveRes = saveGeneratedBarcodeLogs(sessionToken, labels);
  if (!saveRes || !saveRes.status) {
    return { status: false, message: saveRes ? saveRes.message : 'Lỗi khi lưu tem vào IP_BARCODE_LOG.' };
  }

  return {
    status: true,
    barcodes: labels,
    count: labels.length
  };
}

/**
 * ============================================================
 * LẤY THỐNG KÊ TEM MÃ VẠCH IP HÔM NAY (CHO KPI CARDS)
 * ============================================================
 */
function getIpBarcodeTodayStats(sessionToken, filterDate) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED' };
  }
  const targetDate = filterDate ? normalizeIpProductionDate_(filterDate) : Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');

  try {
    const records = fetchAllSupabaseRows_("ip_barcode_log", "product_date,created_at,produced_qty,status");
    let todayCount = 0;
    let todayPairs = 0;
    let scannedCount = 0;
    let scannedPairs = 0;

    if (records && records.length > 0) {
      records.forEach(function(r) {
        const rDate = normalizeIpProductionDate_(r.product_date || r.created_at);
        if (!targetDate || rDate === targetDate) {
          const qty = Number(r.produced_qty) || 0;
          const status = String(r.status || "").trim().toUpperCase();
          todayCount++;
          todayPairs += qty;
          if (status === 'SCANNED') {
            scannedCount++;
            scannedPairs += qty;
          }
        }
      });
    }

    return {
      status: true,
      source: "SUPABASE",
      data: {
        todayCount: todayCount,
        todayPairs: todayPairs,
        scannedCount: scannedCount,
        scannedPairs: scannedPairs
      }
    };
  } catch (err) {
    Logger.log("getIpBarcodeTodayStats Supabase error: " + err.message);
    return {
      status: true,
      source: "SUPABASE",
      data: { todayCount: 0, todayPairs: 0, scannedCount: 0, scannedPairs: 0 }
    };
  }
}

/**
 * ============================================================
 * LƯU CÁC TEM ĐÃ TẠO VÀO BẢNG IP_BARCODE_LOG (STATUS = 'CREATED') - 100% SUPABASE
 * ============================================================
 */
function saveGeneratedBarcodeLogs(sessionToken, labels) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' };
  }
  if (!Array.isArray(labels) || labels.length === 0) {
    return { status: true, count: 0 };
  }

  try {
    const userDisplayName = (session.user && (session.user.fullName || session.user.username)) || 'Barcode Generator';
    const nowIso = new Date().toISOString();

    const supBarLogs = [];
    labels.forEach(function(lbl) {
      const bId = String(lbl.barcodeId || '').trim();
      if (!bId) return;

      let cleanPlan = String(lbl.planningCode || lbl.modelCode || '').trim();
      cleanPlan = cleanPlan.replace(/^(IP\||SD\|)+/gi, '').split('|')[0].trim();
      if (!cleanPlan) cleanPlan = String(lbl.modelCode || '').trim();

      const div = String(lbl.division || 'IP').trim().toUpperCase();
      const sz = String(lbl.size || '').trim();
      const sh = String(lbl.shift || 'Ca A').trim();
      const pDate = String(lbl.productDate || lbl.prodDate || '').trim();
      const qty = Number(lbl.producedQty) || 1;
      const bFormat = String(lbl.barcodeType || 'CODE128').trim().toUpperCase() === 'QR' ? 'QR' : 'CODE128';
      const cleanPayload = lbl.barcodePayload || (div + '|' + cleanPlan + '|' + sz + '|' + sh + '|' + pDate + '|' + qty + '|' + bId + '|' + (lbl.pantoneCode || '-') + '|' + (lbl.separator || '-'));

      let cleanEtd = String(lbl.fixedETD || '-').trim();
      if (cleanEtd.indexOf('GMT') !== -1 || cleanEtd.length > 20) {
        cleanEtd = formatSheetDate_(lbl.fixedETD) || '-';
      }

      supBarLogs.push({
        barcode_id: bId,
        barcode_payload: cleanPayload,
        planning_code: cleanPlan,
        customer_name: String(lbl.customerName || '-').trim(),
        model_code: String(lbl.modelCode || '').trim().toUpperCase(),
        pantone_code: String(lbl.pantoneCode || '-').trim().toUpperCase(),
        separator: String(lbl.separator || '-').trim(),
        division: div,
        size: sz,
        produced_qty: qty,
        shift: sh,
        product_date: pDate,
        fixed_etd: cleanEtd,
        source_type: String(lbl.sourceType || 'FREE').trim().toUpperCase(),
        barcode_format: bFormat,
        status: 'CREATED',
        created_at: nowIso,
        created_by: userDisplayName
      });
    });

    if (supBarLogs.length > 0) {
      sendSupabaseBatchPost_("ip_barcode_log", supBarLogs, 100);
    }

    return { status: true, savedCount: supBarLogs.length };
  } catch (err) {
    Logger.log('Lỗi saveGeneratedBarcodeLogs Supabase: ' + err.message);
    return { status: false, message: 'Lỗi khi lưu tem mã vạch vào Supabase: ' + err.message };
  }
}

/**
 * ============================================================
 * KIỂM TRA MÃ VẠCH KHI QUÉT (SCAN VERIFY) - CHỐNG QUÉT TRÙNG - 100% SUPABASE
 * ============================================================
 */
function verifyBarcodeScan(sessionToken, barcodeId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }

  barcodeId = String(barcodeId || '').trim();
  if (!barcodeId) {
    return { status: true };
  }

  try {
    const res = supabaseFetch_("/rest/v1/ip_barcode_log?barcode_id=eq." + encodeURIComponent(barcodeId) + "&select=barcode_id,status,scanned_at,scanned_by&limit=1");
    if (res && res.json && res.json.length > 0) {
      const item = res.json[0];
      if (String(item.status || "").trim().toUpperCase() === "SCANNED") {
        return {
          status: false,
          code: 'ALREADY_SCANNED',
          message: 'Mã tem [' + barcodeId + '] đã được quét lúc ' + (item.scanned_at || '') + (item.scanned_by ? ' bởi ' + item.scanned_by : '') + '! Không được quét lại.',
          data: { barcodeId: barcodeId, scannedAt: item.scanned_at || '', scannedBy: item.scanned_by || '' }
        };
      }
      return { status: true };
    }
    return { status: true };
  } catch (eSupVer) {
    Logger.log("verifyBarcodeScan Supabase error: " + eSupVer.message);
    return { status: true };
  }
}

/**
 * Chuẩn hóa ngày về dạng chuẩn yyyy-MM-dd để so sánh chính xác giữa Date object và string
 */
function normalizeIpProductionDate_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'GMT+7', 'yyyy-MM-dd');
  }
  const s = String(val).trim();
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) {
    return m[3] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2);
  }
  return s;
}

/**
 * Chuẩn hóa ca làm việc về 'CA A' hoặc 'CA B'
 */
function normalizeIpShift_(val) {
  if (!val) return 'CA A';
  const s = String(val).trim().toUpperCase();
  if (s.indexOf('B') >= 0) return 'CA B';
  return 'CA A';
}

/**
 * Chuẩn hóa FIXED ETD về đúng định dạng yyyy/mm/dd (ví dụ: 2026/09/28)
 */
function formatFixedEtd_(val) {
  if (!val) return '';
  if (val instanceof Date) {
    return Utilities.formatDate(val, 'GMT+7', 'yyyy/MM/dd');
  }
  const s = String(val).trim();
  if (!s || s === '-') return '';
  if (s.indexOf('GMT') !== -1 || s.indexOf('00:00:00') !== -1 || /^[A-Za-z]{3}\s+[A-Za-z]{3}/.test(s) || /^\d{4}-\d{2}-\d{2}T/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, 'GMT+7', 'yyyy/MM/dd');
    }
  }
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (m) {
    return m[1] + '/' + ('0' + m[2]).slice(-2) + '/' + ('0' + m[3]).slice(-2);
  }
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (m) {
    return m[3] + '/' + ('0' + m[2]).slice(-2) + '/' + ('0' + m[1]).slice(-2);
  }
  return s;
}

/**
 * Chuẩn hóa và gộp các ghi chú, loại bỏ hoàn toàn các ghi chú lặp lại (khi quét nhiều lần)
 */
function deduplicateNoteString_(rawNote) {
  if (!rawNote) return '';
  const str = String(rawNote).trim();
  if (!str) return '';
  const parts = str.split(/[;,]/).map(function(s) { return s.trim(); }).filter(Boolean);
  if (parts.length <= 1) return str;
  const uniqueList = [];
  const seen = new Set();
  parts.forEach(function(item) {
    const key = item.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      uniqueList.push(item);
    }
  });
  return uniqueList.join('; ');
}

/**
 * ============================================================
 * LƯU CÁC LƯỢT QUÉT MÃ VẠCH (SCAN ENTRIES) VÀO IP_PRODUCTION
 * QUY TẮC PHÂN BỔ THÔNG MINH (INTELLIGENT ALLOCATION):
 * 1. Gom nhóm danh sách quét theo (modelCode, pantoneCode, separator, shift, productDate)
 * 2. Ưu tiên 1 (Tờ gạch kế hoạch): Phân bổ vào IP_PRODUCTION_PLAN theo Customer,
 *    thứ tự ưu tiên (Priority) và ngày giao hàng (Fixed ETD) sớm nhất, trừ từng size.
 * 3. Ưu tiên 2 (Ngoài kế hoạch / Remain): Tự động trừ vào số lượng còn lại (REMAIN)
 *    của Production Planning (ORDER_LIST) theo Fixed ETD sớm nhất.
 * 4. Cập nhật / tạo dòng trong IP_PRODUCTION và đổi trạng thái SCANNED trong IP_BARCODE_LOG.
 * ============================================================
 */
function saveBarcodeProductionScans(sessionToken, scanEntries, explicitUsername) {
  let session = validateSession(sessionToken);
  if ((!session || session.status !== true) && explicitUsername) {
    session = { status: true, user: { username: explicitUsername, fullName: explicitUsername } };
  }
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  if (!Array.isArray(scanEntries) || scanEntries.length === 0) {
    return { status: false, message: 'Không có dữ liệu quét mã vạch để lưu.' };
  }

  const userFullName = explicitUsername || (session.user && (session.user.fullName || session.user.username)) || 'Barcode Scanner';
  const userEmail = userFullName;
  const nowStr = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd HH:mm:ss');
  const nowIso = new Date().toISOString();

  // Fallback thông minh: Phân tách Planning Code theo quy tắc Yusung
  function parsePlanningCodeSmartLocal_(pCode) {
    if (!pCode) return {};
    const res = {};
    const slashParts = String(pCode).split('/');
    const head = slashParts[0] || '';
    const tail = slashParts[1] || '';

    if (tail) {
      const typeMatch = tail.match(/^(NRM|SHORT|SAMPLE|PROMO)/i);
      if (typeMatch) res.orderType = typeMatch[1].toUpperCase();
    }

    const modelMatch = head.match(/^(\d{3})/);
    if (modelMatch) res.modelCode = 'ON' + modelMatch[1];

    if (/PW/i.test(head)) res.customerName = 'PROWELL';
    else if (/AT/i.test(head)) res.customerName = 'ATHENA';
    else if (/HW/i.test(head)) res.customerName = 'HW';

    const panMatch = head.match(/(\d{2,3}[-]?\d{4}[A-Z]{2,3}|\d{3}-\d{2}-\d{2})/i);
    if (panMatch) res.pantoneCode = panMatch[1].toUpperCase();

    const etdMatch = head.match(/(\d{2})(\d{2})(?:PW|AT|HW)/i);
    if (etdMatch) {
      const cYear = new Date().getFullYear();
      res.fixedETD = cYear + '/' + etdMatch[1] + '/' + etdMatch[2];
    }
    return res;
  }

  // 1. Chỉ mục dòng sản xuất hiện có trong IP_PRODUCTION & Số lượng đã sản xuất từ Supabase
  const existingProdRowMap = new Map(); // key: planningCode + '|' + productDate + '|' + shift -> Supabase record
  const alreadyProducedMap = new Map(); // planningCode -> { total: number, bySize: { [size]: number } }
  const planningMetaMap = new Map();   // planningCode -> metadata

  if (isSupabaseIpEnabled_()) {
    try {
      const prodRecords = fetchAllSupabaseRows_("ip_production", "*", "id.asc");
      if (prodRecords && prodRecords.length > 0) {
        prodRecords.forEach(function(rec) {
          const pc = String(rec.planning_code || '').trim();
          if (!pc) return;
          const pKey = pc.toUpperCase();
          const rowDate = normalizeIpProductionDate_(rec.product_date) || '';
          const rowShift = normalizeIpShift_(rec.shift) || 'CA A';
          const rowKey = pKey + '|' + rowDate + '|' + rowShift;
          existingProdRowMap.set(rowKey, rec);

          if (!alreadyProducedMap.has(pKey)) {
            const initSizes = {};
            IP_STANDARD_SIZES.forEach(function(s) { initSizes[s] = 0; });
            alreadyProducedMap.set(pKey, { total: 0, bySize: initSizes });
          }
          const prdObj = alreadyProducedMap.get(pKey);
          let rowSum = 0;
          IP_STANDARD_SIZES.forEach(function(s) {
            const colName = "size_" + s.replace('.', '_');
            const val = Number(rec[colName]) || 0;
            if (val > 0) {
              prdObj.bySize[s] = (prdObj.bySize[s] || 0) + val;
              rowSum += val;
            }
          });
          const rowTot = Number(rec.total) || 0;
          prdObj.total += (rowTot > 0 ? rowTot : rowSum);

          const cust = String(rec.customer_name || '').trim();
          const mdl = String(rec.model_code || '').trim();
          const pan = String(rec.pantone_code || '').trim();
          const sep = String(rec.separator || '').trim();
          const etd = formatFixedEtd_(rec.fixed_etd);
          const oType = String(rec.order_type || 'NRM').trim();
          const div = String(rec.division || 'IP').trim();

          if (cust && cust !== '-' && !planningMetaMap.has(pKey)) {
            planningMetaMap.set(pKey, {
              customerName: cust,
              modelCode: mdl,
              pantoneCode: pan,
              separator: sep,
              fixedETD: etd,
              orderType: oType,
              division: div
            });
          }
        });
      }
    } catch (eSbProd) {
      Logger.log("saveBarcodeProductionScans Supabase read ip_production error: " + eSbProd.message);
    }
  }

  // 2. Tra cứu IP_BARCODE_LOG (Nhật ký tem đã sinh) từ Supabase
  const barcodeLogMap = new Map();
  const existingBarcodeIdSet = new Set();
  const scannedBarcodeIds = [];

  if (isSupabaseIpEnabled_()) {
    try {
      const barcodeIds = scanEntries.map(function(s) { return String(s.barcodeId || '').trim(); }).filter(Boolean);
      if (barcodeIds.length > 0) {
        const filterIds = barcodeIds.map(function(id) { return '"' + id.replace(/"/g, '') + '"'; }).join(',');
        const bRes = supabaseFetch_('/rest/v1/ip_barcode_log?barcode_id=in.(' + encodeURIComponent(filterIds) + ')');
        if (bRes && bRes.json && Array.isArray(bRes.json)) {
          bRes.json.forEach(function(r) {
            const bId = String(r.barcode_id || '').trim();
            if (!bId) return;
            existingBarcodeIdSet.add(bId);
            const mdl = String(r.model_code || '').trim();
            const pan = String(r.pantone_code || '').trim();
            const sep = String(r.separator || '').trim();
            const div = String(r.division || 'IP').trim();
            const sz = String(r.size || '').trim();
            const q = Number(r.produced_qty) || 1;
            const sh = String(r.shift || 'Ca A').trim();
            const pd = normalizeIpProductionDate_(r.product_date) || '';
            const pc = String(r.planning_code || '').trim();
            const cust = String(r.customer_name || '').trim();
            const etd = formatFixedEtd_(r.fixed_etd);

            barcodeLogMap.set(bId, {
              modelCode: mdl,
              pantoneCode: pan,
              separator: sep,
              division: div,
              size: sz,
              producedQty: q,
              shift: sh,
              productDate: pd,
              planningCode: pc,
              customerName: cust,
              fixedETD: etd
            });

            if (pc && cust && cust !== '-' && !planningMetaMap.has(pc.toUpperCase())) {
              planningMetaMap.set(pc.toUpperCase(), {
                customerName: cust,
                modelCode: mdl,
                pantoneCode: pan,
                separator: sep,
                fixedETD: etd,
                orderType: 'NRM',
                division: div
              });
            }
          });
        }
      }
    } catch (eLog) {
      Logger.log("saveBarcodeProductionScans Supabase ip_barcode_log lookup error: " + eLog.message);
    }
  }

  // 3. Tra cứu ORDER_LIST & Metadata từ Supabase Cloud
  const allActiveOrders = [];
  try {
    const orderRes = getIpOrderListData_();
    const oData = orderRes.rows;
    if (oData && oData.length > 1) {
      const oHeaders = oData[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
      const oIdxPlan = findIpColIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
      const oIdxCust = findIpColIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
      const oIdxModel = findIpColIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
      const oIdxPantone = findIpColIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
      const oIdxSeparator = findIpColIndex_(oHeaders, ['SEPARATOR']);
      const oIdxFixedETD = findIpColIndex_(oHeaders, ['FIXED ETD', 'ETD', 'FIXED_ETD']);
      const oIdxOrderType = findIpColIndex_(oHeaders, ['ORDER TYPE', 'ORDER_TYPE']);
      const oIdxDiv = findIpColIndex_(oHeaders, ['DIVISION', 'BỘ PHẬN', 'DIV']);
      const oIdxStagePro = findIpColIndex_(oHeaders, ['STAGE_PRO', 'STAGE PRO', 'STAGEPRO', 'PRODUCTION_STAGE']);

      const oSizeCols = {};
      for (let c = 0; c < oHeaders.length; c++) {
        const sNorm = normalizeIpSizeHeader_(oHeaders[c]);
        if (sNorm && oSizeCols[sNorm] === undefined) oSizeCols[sNorm] = c;
      }

      // Đọc IP_PLANNING_STAGE
      const stageMap = new Map();
      try {
        const stSheet = getIpPlanningStageSheet_();
        const stData = stSheet.getDataRange().getDisplayValues();
        if (stData && stData.length > 1) {
          const stH = stData[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
          const idxP = findColumnIndex_(stH, ['PLANNING_CODE', 'PLANNING CODE', 'PLANNING']);
          const idxS = findColumnIndex_(stH, ['STAGE', 'STATUS', 'TRẠNG THÁI']);
          for (let r = 1; r < stData.length; r++) {
            const pc = idxP >= 0 ? String(stData[r][idxP] || '').trim().toUpperCase() : '';
            const rawSt = idxS >= 0 ? String(stData[r][idxS] || 'PRD').trim().toUpperCase() : 'PRD';
            let st = 'PRD';
            if (rawSt === 'CLS' || rawSt === 'CLOSED') st = 'CLS';
            else if (rawSt === 'COMP' || rawSt === 'COMPLETED') st = 'COMP';
            if (pc) stageMap.set(pc, st);
          }
        }
      } catch (eStage) {}

      // Đọc IP_PLANNING_PRIORITY
      const priorityOrderMap = new Map();
      try {
        const prSheet = getIpPlanningPrioritySheet_();
        const prData = prSheet.getDataRange().getDisplayValues();
        if (prData && prData.length > 1) {
          const prH = prData[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
          const idxP = prH.indexOf('PLANNING_CODE');
          const idxO = prH.indexOf('PRIORITY_ORDER');
          for (let r = 1; r < prData.length; r++) {
            const pc = idxP >= 0 ? String(prData[r][idxP] || '').trim().toUpperCase() : '';
            const po = idxO >= 0 ? parseInt(prData[r][idxO], 10) : 999;
            if (pc) priorityOrderMap.set(pc, isNaN(po) ? 999 : po);
          }
        }
      } catch (ePrio) {}

      const adjMap = getIpPlanningAdjustmentMap_();
      const lossMap = getIpPlanningLossMap_();

      for (let r = 1; r < oData.length; r++) {
        const row = oData[r];
        const pc = oIdxPlan >= 0 ? String(row[oIdxPlan] || '').trim() : '';
        if (!pc) continue;
        const pKey = pc.toUpperCase();

        const recObj = (orderRes.records && orderRes.records[r - 1]) ? orderRes.records[r - 1] : null;
        const rawStagePro = String(
          (recObj && recObj.stage_pro) ||
          (oIdxStagePro >= 0 ? row[oIdxStagePro] : '') ||
          ''
        ).trim().toUpperCase();
        if (rawStagePro === 'PRODUCED') continue;

        const customStage = stageMap.get(pKey) || '';
        if (customStage === 'CLS' || customStage === 'COMP' || customStage === 'PRODUCED') continue;

        const cust = oIdxCust >= 0 ? String(row[oIdxCust] || '').trim() : '';
        const mdl = oIdxModel >= 0 ? String(row[oIdxModel] || '').trim() : '';
        const pan = oIdxPantone >= 0 ? String(row[oIdxPantone] || '').trim() : '';
        const sep = oIdxSeparator >= 0 ? String(row[oIdxSeparator] || '').trim() : '';
        const etd = oIdxFixedETD >= 0 ? formatFixedEtd_(row[oIdxFixedETD]) : '';
        const oType = oIdxOrderType >= 0 ? String(row[oIdxOrderType] || 'NRM').trim() : 'NRM';
        const div = oIdxDiv >= 0 ? String(row[oIdxDiv] || 'IP').trim() : 'IP';

        if (cust && cust !== '-' && !planningMetaMap.has(pKey)) {
          planningMetaMap.set(pKey, {
            customerName: cust,
            modelCode: mdl,
            pantoneCode: pan,
            separator: sep,
            fixedETD: etd,
            orderType: oType,
            division: div
          });
        }

        const orderedBySize = {};
        const lossRate = lossMap.has(pKey) ? Number(lossMap.get(pKey)) : 10;
        const prdInfo = alreadyProducedMap.get(pKey) || { total: 0, bySize: {} };
        const remainBySize = {};
        let orderTotal = 0;
        let remainTotal = 0;

        if (adjMap.has(pKey) && adjMap.get(pKey).sizes) {
          const adj = adjMap.get(pKey);
          IP_STANDARD_SIZES.forEach(function(s) {
            const ord = Number(adj.sizes[s]) || 0;
            orderedBySize[s] = ord;
            orderTotal += ord;
            const lossVal = ord > 0 ? Math.round(ord * (lossRate / 100)) : 0;
            const prdVal = (prdInfo.bySize && prdInfo.bySize[s]) || 0;
            const rem = Math.max(0, (ord + lossVal) - prdVal);
            remainBySize[s] = rem;
            remainTotal += rem;
          });
        } else {
          IP_STANDARD_SIZES.forEach(function(s) {
            let ord = 0;
            if (oSizeCols[s] !== undefined) {
              const valStr = String(row[oSizeCols[s]] ?? '').replace(/,/g, '').trim();
              ord = (valStr === '-' || valStr === '') ? 0 : (Number(valStr) || 0);
            }
            orderedBySize[s] = ord;
            orderTotal += ord;
            const lossVal = ord > 0 ? Math.round(ord * (lossRate / 100)) : 0;
            const prdVal = (prdInfo.bySize && prdInfo.bySize[s]) || 0;
            const rem = Math.max(0, (ord + lossVal) - prdVal);
            remainBySize[s] = rem;
            remainTotal += rem;
          });
        }

        allActiveOrders.push({
          planningCode: pc,
          customerName: cust || '-',
          modelCode: mdl,
          pantoneCode: pan,
          separator: sep,
          fixedETD: etd,
          orderType: oType,
          division: div,
          priorityOrder: priorityOrderMap.get(pKey) !== undefined ? priorityOrderMap.get(pKey) : 999,
          orderedBySize: orderedBySize,
          remainBySize: remainBySize,
          remainTotal: remainTotal
        });
      }
    }
  } catch (eOrd) {
    Logger.log('saveBarcodeProductionScans Lỗi đọc ORDER_LIST: ' + eOrd.message);
  }

  // Sắp xếp danh sách Order theo Priority -> Fixed ETD -> Customer
  allActiveOrders.sort(function(a, b) {
    if (a.priorityOrder !== b.priorityOrder) return a.priorityOrder - b.priorityOrder;
    const etdA = a.fixedETD || '9999/99/99';
    const etdB = b.fixedETD || '9999/99/99';
    const cEtd = etdA.localeCompare(etdB);
    if (cEtd !== 0) return cEtd;
    return String(a.customerName || '').localeCompare(String(b.customerName || ''));
  });

  // 4. Tra cứu IP_PRODUCTION_PLAN (Tờ gạch kế hoạch từ Supabase)
  const candidatePlansList = [];
  try {
    options = options || {};
    if (options.metaOnly === true) {
      const machinesListMeta = getIpMachinesList_();
      const mRes = supabaseFetch_("/rest/v1/master_mapping?category=eq.model&select=code&order=sort_order.asc,code.asc&limit=2000");
      const mSet = new Set();
      ((mRes && mRes.json) || []).forEach(function(r) {
        const mc = String(r.code || "").trim();
        if (mc) mSet.add(mc);
      });
      const modelsListMeta = Array.from(mSet).sort(function(a, b) {
        return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
      });
      return {
        status: true,
        data: {
          detailedList: [],
          aggregatedList: [],
          standardSizes: IP_STANDARD_SIZES,
          machinesList: machinesListMeta,
          modelsList: modelsListMeta,
          datesList: [],
          latestDate: "",
          stats: { totalMachines: 0, totalModels: 0, totalPantones: 0, totalMolds: 0, totalPlans: 0 }
        }
      };
    }

    const planRes = getIpProductionPlanRows_();
    const planData = (planRes && planRes.rows) || [];
    if (planData && planData.length > 1) {
      const plHeaders = planData[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
      const idxPlanId = findIpColIndex_(plHeaders, ['PLAN_ID', 'PLAN ID', 'ID', 'MÃ TỜ GẠCH']);
      const idxPlanDate = findIpColIndex_(plHeaders, ['PLAN_DATE', 'PLAN DATE', 'DATE', 'NGÀY DỰ KIẾN', 'NGÀY SX']);
      const idxShift = findIpColIndex_(plHeaders, ['SHIFT', 'CA', 'CA LÀM VIỆC']);
      const idxModel = findIpColIndex_(plHeaders, ['MODEL_CODE', 'MODEL CODE', 'MODEL', 'MÃ MODEL']);
      const idxPantone = findIpColIndex_(plHeaders, ['PANTONE_CODE', 'PANTONE CODE', 'PANTONE', 'MÃ MÀU']);
      const idxPlCodes = findIpColIndex_(plHeaders, ['PLANNING_CODES', 'PLANNING CODES', 'PLANNING_CODE']);
      const idxPriority = findIpColIndex_(plHeaders, ['PRIORITY', 'ĐỘ ƯU TIÊN', 'ƯU TIÊN']);
      const idxStatus = findIpColIndex_(plHeaders, ['STATUS', 'TRẠNG THÁI']);
      const idxPlanQuantitiesJson = findIpColIndex_(plHeaders, ['PLAN_QUANTITIES_JSON', 'QUANTITIES_JSON', 'SIZES_JSON']);

      const moldCols = {};
      for (let c = 0; c < plHeaders.length; c++) {
        const sNorm = normalizeIpSizeHeader_(plHeaders[c]);
        if (sNorm && (plHeaders[c].indexOf('MOLD') !== -1 || plHeaders[c].indexOf('KHUON') !== -1 || !isNaN(parseFloat(plHeaders[c])))) {
          moldCols[sNorm] = c;
        }
      }

      for (let r = 1; r < planData.length; r++) {
        const row = planData[r];
        const stat = idxStatus >= 0 ? String(row[idxStatus] || 'PLANNED').trim().toUpperCase() : 'PLANNED';
        if (stat === 'CLOSED' || stat === 'DONE' || stat === 'CANCELLED') continue;

        const planId = idxPlanId >= 0 ? String(row[idxPlanId] || '').trim() : '';
        const planDate = idxPlanDate >= 0 ? String(row[idxPlanDate] || '').trim() : '';
        const shift = idxShift >= 0 ? String(row[idxShift] || 'Ca A').trim() : 'Ca A';
        const model = idxModel >= 0 ? String(row[idxModel] || '').trim().toUpperCase() : '';
        const pantone = idxPantone >= 0 ? String(row[idxPantone] || '').trim().toUpperCase() : '';
        const prio = idxPriority >= 0 ? (Number(row[idxPriority]) || 1) : 1;
        const pCodesStr = idxPlCodes >= 0 ? String(row[idxPlCodes] || '').trim() : '';
        const pCodes = pCodesStr.split(',').map(function(c) { return c.trim(); }).filter(Boolean);

        let planQuantities = null;
        if (idxPlanQuantitiesJson >= 0 && row[idxPlanQuantitiesJson]) {
          try {
            const rawJson = String(row[idxPlanQuantitiesJson] || '').trim();
            if (rawJson && (rawJson.startsWith('{') || rawJson.startsWith('['))) {
              planQuantities = JSON.parse(rawJson);
            }
          } catch (eQ) {}
        }

        pCodes.forEach(function(pc) {
          const pKey = pc.toUpperCase();
          const meta = planningMetaMap.get(pKey) || parsePlanningCodeSmartLocal_(pc);
          const prdInfo = alreadyProducedMap.get(pKey) || { total: 0, bySize: {} };

          const quota = {};
          const plannedSizes = {};

          if (planQuantities && planQuantities[pc] && planQuantities[pc].sizes) {
            const qSizes = planQuantities[pc].sizes;
            IP_STANDARD_SIZES.forEach(function(s) {
              const planVal = Number(qSizes[s]) || 0;
              plannedSizes[s] = planVal;
              const prdVal = (prdInfo.bySize && prdInfo.bySize[s]) || 0;
              quota[s] = Math.max(0, planVal - prdVal);
            });
          } else {
            IP_STANDARD_SIZES.forEach(function(s) {
              const moldVal = moldCols[s] !== undefined ? (Number(row[moldCols[s]]) || 0) : 0;
              plannedSizes[s] = moldVal;
              const prdVal = (prdInfo.bySize && prdInfo.bySize[s]) || 0;
              quota[s] = Math.max(0, moldVal - prdVal);
            });
          }

          candidatePlansList.push({
            planId: planId,
            planDate: planDate,
            shift: shift,
            priority: prio,
            planningCode: pc,
            customerName: meta.customerName || '-',
            modelCode: model || meta.modelCode || '',
            pantoneCode: pantone || meta.pantoneCode || '',
            separator: meta.separator || '',
            fixedETD: meta.fixedETD || '',
            orderType: meta.orderType || 'NRM',
            division: meta.division || 'IP',
            quota: quota,
            plannedSizes: plannedSizes
          });
        });
      }
    }
  } catch (ePlan) {
    Logger.log('saveBarcodeProductionScans Lỗi đọc IP_PRODUCTION_PLAN: ' + ePlan.message);
  }

  // Sắp xếp danh sách tờ gạch theo: Priority -> Fixed ETD sớm nhất -> Customer
  candidatePlansList.sort(function(a, b) {
    if (a.priority !== b.priority) return a.priority - b.priority;
    const etdA = a.fixedETD || '9999/99/99';
    const etdB = b.fixedETD || '9999/99/99';
    const cEtd = etdA.localeCompare(etdB);
    if (cEtd !== 0) return cEtd;
    return String(a.customerName || '').localeCompare(String(b.customerName || ''));
  });

  // 5. Gom nhóm quét theo (modelCode, pantoneCode, separator, shift, productDate)
  const scanGroupsMap = new Map();
  let totalPairsScanned = 0;

  scanEntries.forEach(function(item) {
    const bId = String(item.barcodeId || '').trim();
    if (bId) scannedBarcodeIds.push(bId);

    const logInfo = bId ? barcodeLogMap.get(bId) : null;
    let modelCode = '';
    let pantoneCode = '';
    let separator = '';
    let division = 'IP';
    let size = '';
    let qty = Number(item.qty) || 1;
    let shift = String(item.shift || 'Ca A').trim();
    let productDate = String(item.productDate || Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd')).trim();

    if (logInfo) {
      modelCode = logInfo.modelCode || item.modelCode || '';
      pantoneCode = logInfo.pantoneCode || item.pantoneCode || '';
      separator = logInfo.separator || item.separator || '';
      division = logInfo.division || item.division || 'IP';
      size = logInfo.size || item.size || '';
      if (item.qty) qty = Number(item.qty) || logInfo.producedQty || 1;
      else qty = logInfo.producedQty || 1;
      if (item.shift) shift = item.shift;
      else shift = logInfo.shift || 'Ca A';
      if (item.productDate) productDate = item.productDate;
      else productDate = logInfo.productDate || productDate;
    } else {
      const raw = String(item.rawBarcode || '').trim();
      const parts = raw.split('|');
      if (parts.length >= 6 && (parts[0].toUpperCase() === 'IP' || parts[0].toUpperCase() === 'SD')) {
        division = parts[0].toUpperCase();
        modelCode = parts[1].trim();
        size = parts[2].trim();
        shift = parts[3] ? parts[3].trim() : (item.shift || 'Ca A');
        productDate = parts[4] ? parts[4].trim() : productDate;
        qty = Number(parts[5]) || (Number(item.qty) || 1);
        if (parts.length >= 8 && parts[7]) pantoneCode = parts[7].trim();
        if (parts.length >= 9 && parts[8]) separator = parts[8].trim();
      } else {
        modelCode = item.modelCode || item.planningCode || raw;
        size = item.size || '';
        pantoneCode = item.pantoneCode || '';
        separator = item.separator || '';
        division = item.division || 'IP';
      }
    }

    modelCode = String(modelCode || '').trim().toUpperCase();
    pantoneCode = String(pantoneCode || '').trim().toUpperCase();
    separator = String(separator || '').trim().toUpperCase();
    size = String(size || '').trim();

    if (!modelCode || !size) return;

    // Chuẩn hóa SD size nếu là size milimet (160..300)
    const numSize = parseFloat(size);
    if (!isNaN(numSize) && numSize >= 160 && numSize <= 300) {
      size = String(1 + (numSize - 160) / 10);
    }

    const groupKey = modelCode + '|' + (pantoneCode || '-') + '|' + (separator || '-') + '|' + shift.toUpperCase() + '|' + productDate;
    if (!scanGroupsMap.has(groupKey)) {
      scanGroupsMap.set(groupKey, {
        modelCode: modelCode,
        pantoneCode: pantoneCode,
        separator: separator,
        shift: shift,
        productDate: productDate,
        division: division,
        sizes: {},
        groupTotal: 0,
        barcodeIds: []
      });
    }

    const grp = scanGroupsMap.get(groupKey);
    grp.sizes[size] = (grp.sizes[size] || 0) + qty;
    grp.groupTotal += qty;
    if (bId) grp.barcodeIds.push(bId);
    totalPairsScanned += qty;
  });

  if (scanGroupsMap.size === 0) {
    return { status: false, message: 'Dữ liệu quét không hợp lệ hoặc thiếu Model Code / Size.' };
  }

  // 6. THUẬT TOÁN PHÂN BỔ THÔNG MINH (ALLOCATION ENGINE)
  const productionAllocations = [];
  let totalAllocatedPlan = 0;
  let totalAllocatedRemain = 0;
  let totalAllocatedUnplanned = 0;

  scanGroupsMap.forEach(function(grp) {
    const mCode = grp.modelCode.toUpperCase();
    const panCode = (grp.pantoneCode && grp.pantoneCode !== '-') ? grp.pantoneCode.toUpperCase() : '';

    for (const sz in grp.sizes) {
      let unallocatedQty = Number(grp.sizes[sz]) || 0;
      if (unallocatedQty <= 0) continue;

      // ƯU TIÊN 1: PHÂN BỔ THEO TỜ GẠCH KẾ HOẠCH (IP_PRODUCTION_PLAN)
      const matchingPlans = candidatePlansList.filter(function(p) {
        if (p.modelCode.toUpperCase() !== mCode) return false;
        if (panCode && p.pantoneCode && p.pantoneCode !== '-' && p.pantoneCode.toUpperCase() !== panCode) return false;
        return (p.quota[sz] || 0) > 0;
      });

      for (let i = 0; i < matchingPlans.length; i++) {
        if (unallocatedQty <= 0) break;
        const targetPlan = matchingPlans[i];
        const availQuota = targetPlan.quota[sz] || 0;
        if (availQuota > 0) {
          const take = Math.min(unallocatedQty, availQuota);
          targetPlan.quota[sz] -= take;
          unallocatedQty -= take;
          totalAllocatedPlan += take;

          productionAllocations.push({
            planningCode: targetPlan.planningCode,
            customerName: targetPlan.customerName,
            modelCode: mCode,
            pantoneCode: grp.pantoneCode || targetPlan.pantoneCode,
            separator: grp.separator || targetPlan.separator,
            fixedETD: formatFixedEtd_(targetPlan.fixedETD),
            orderType: targetPlan.orderType || 'NRM',
            division: targetPlan.division || grp.division || 'IP',
            productDate: grp.productDate,
            shift: grp.shift,
            size: sz,
            qty: take,
            source: 'PLAN'
          });
        }
      }

      // ƯU TIÊN 2: TRỪ THEO REMAIN CỦA PRODUCTION PLANNING (ORDER_LIST)
      if (unallocatedQty > 0) {
        const matchingOrders = allActiveOrders.filter(function(o) {
          if (o.modelCode.toUpperCase() !== mCode) return false;
          if (panCode && o.pantoneCode && o.pantoneCode !== '-' && o.pantoneCode.toUpperCase() !== panCode) return false;
          return (o.remainBySize[sz] || 0) > 0;
        });

        for (let j = 0; j < matchingOrders.length; j++) {
          if (unallocatedQty <= 0) break;
          const targetOrder = matchingOrders[j];
          const availRemain = targetOrder.remainBySize[sz] || 0;
          if (availRemain > 0) {
            const take = Math.min(unallocatedQty, availRemain);
            targetOrder.remainBySize[sz] -= take;
            unallocatedQty -= take;
            totalAllocatedRemain += take;

            productionAllocations.push({
              planningCode: targetOrder.planningCode,
              customerName: targetOrder.customerName,
              modelCode: mCode,
              pantoneCode: grp.pantoneCode || targetOrder.pantoneCode,
              separator: grp.separator || targetOrder.separator,
              fixedETD: formatFixedEtd_(targetOrder.fixedETD),
              orderType: targetOrder.orderType || 'NRM',
              division: targetOrder.division || grp.division || 'IP',
              productDate: grp.productDate,
              shift: grp.shift,
              size: sz,
              qty: take,
              source: 'ORDER_REMAIN'
            });
          }
        }
      }

      // ƯU TIÊN 3: VƯỢT KẾ HOẠCH & VƯỢT REMAIN / HOẶC TỰ DO
      if (unallocatedQty > 0) {
        totalAllocatedUnplanned += unallocatedQty;
        const fallbackOrder = allActiveOrders.find(function(o) { return o.modelCode.toUpperCase() === mCode; });
        if (fallbackOrder) {
          productionAllocations.push({
            planningCode: fallbackOrder.planningCode,
            customerName: fallbackOrder.customerName,
            modelCode: mCode,
            pantoneCode: grp.pantoneCode || fallbackOrder.pantoneCode,
            separator: grp.separator || fallbackOrder.separator,
            fixedETD: formatFixedEtd_(fallbackOrder.fixedETD),
            orderType: fallbackOrder.orderType || 'NRM',
            division: fallbackOrder.division || grp.division || 'IP',
            productDate: grp.productDate,
            shift: grp.shift,
            size: sz,
            qty: unallocatedQty,
            source: 'OVER_REMAIN'
          });
        } else {
          productionAllocations.push({
            planningCode: mCode,
            customerName: '-',
            modelCode: mCode,
            pantoneCode: grp.pantoneCode || '-',
            separator: grp.separator || '',
            fixedETD: '',
            orderType: 'NRM',
            division: grp.division || 'IP',
            productDate: grp.productDate,
            shift: grp.shift,
            size: sz,
            qty: unallocatedQty,
            source: 'FREE'
          });
        }
        unallocatedQty = 0;
      }
    }
  });

  // 7. GỘP CÁC PHÂN BỔ THEO (planningCode + productDate + shift)
  const finalRowsMap = new Map();

  productionAllocations.forEach(function(alloc) {
    const pCode = alloc.planningCode.trim();
    const pDate = alloc.productDate;
    const pShift = alloc.shift;
    const rowKey = pCode.toUpperCase() + '|' + pDate + '|' + pShift.toUpperCase();

    if (!finalRowsMap.has(rowKey)) {
      finalRowsMap.set(rowKey, {
        planningCode: pCode,
        customerName: alloc.customerName || '-',
        modelCode: alloc.modelCode || '',
        pantoneCode: alloc.pantoneCode || '',
        separator: alloc.separator || '',
        fixedETD: formatFixedEtd_(alloc.fixedETD),
        orderType: alloc.orderType || 'NRM',
        division: alloc.division || 'IP',
        productDate: pDate,
        shift: pShift,
        sizes: {},
        rowTotal: 0,
        sources: new Set()
      });
    }

    const rowObj = finalRowsMap.get(rowKey);
    rowObj.sizes[alloc.size] = (rowObj.sizes[alloc.size] || 0) + alloc.qty;
    rowObj.rowTotal += alloc.qty;
    rowObj.sources.add(alloc.source);
  });

  // 8. LƯU DỮ LIỆU SẢN XUẤT VÀO SUPABASE (HOÀN TOÀN KHÔNG DÙNG GOOGLE SHEETS)
  let savedRowsCount = 0;
  const newSupRows = [];

  finalRowsMap.forEach(function(rowObj, rowKey) {
    const targetDate = normalizeIpProductionDate_(rowObj.productDate) || Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');
    const targetShift = normalizeIpShift_(rowObj.shift);
    const lookupKey = rowObj.planningCode.toUpperCase() + '|' + targetDate + '|' + targetShift;

    const existingRec = existingProdRowMap.get(lookupKey);

    if (existingRec && existingRec.id) {
      // Đã có dòng trong Supabase ip_production: Cập nhật cộng dồn các size
      const updatePayload = {
        updated_at: nowIso
      };
      let newTotal = Number(existingRec.total) || 0;
      for (const s in rowObj.sizes) {
        const addedQty = Number(rowObj.sizes[s]) || 0;
        if (addedQty > 0) {
          const colName = "size_" + s.replace('.', '_');
          const curSizeQty = (Number(existingRec[colName]) || 0) + addedQty;
          updatePayload[colName] = curSizeQty;
          newTotal += addedQty;
        }
      }
      updatePayload.total = newTotal;

      // Cập nhật metadata nếu bản ghi cũ còn thiếu
      if (rowObj.customerName && rowObj.customerName !== '-' && (!existingRec.customer_name || existingRec.customer_name === '-')) {
        updatePayload.customer_name = rowObj.customerName;
      }
      if (rowObj.modelCode && !existingRec.model_code) {
        updatePayload.model_code = rowObj.modelCode;
      }
      if (rowObj.pantoneCode && rowObj.pantoneCode !== '-' && (!existingRec.pantone_code || existingRec.pantone_code === '-')) {
        updatePayload.pantone_code = rowObj.pantoneCode;
      }
      if (rowObj.separator && !existingRec.separator) {
        updatePayload.separator = rowObj.separator;
      }
      if (rowObj.fixedETD && !existingRec.fixed_etd) {
        updatePayload.fixed_etd = formatFixedEtd_(rowObj.fixedETD);
      }

      const prevNote = String(existingRec.note || '').trim();
      const incomingNote = 'Quét mã vạch tự do (' + Array.from(rowObj.sources).join(', ') + ')';
      updatePayload.note = deduplicateNoteString_(prevNote ? (prevNote + '; ' + incomingNote) : incomingNote);

      try {
        supabaseFetch_("/rest/v1/ip_production?id=eq." + existingRec.id, {
          method: "patch",
          payload: updatePayload
        });
        savedRowsCount++;
      } catch (ePatch) {
        Logger.log("Lỗi patch ip_production id " + existingRec.id + ": " + ePatch.message);
      }
    } else {
      // Dòng mới hoàn toàn: Tạo bản ghi mới cho Supabase ip_production
      const recordId = 'PRD-BC-' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random() * 1000);
      const newRowObj = {
        record_id: recordId,
        planning_code: rowObj.planningCode,
        order_type: rowObj.orderType || 'NRM',
        division: rowObj.division || 'IP',
        stage: 'PRD',
        customer_name: rowObj.customerName || '-',
        model_code: rowObj.modelCode || '',
        pantone_code: rowObj.pantoneCode || '',
        separator: rowObj.separator || '',
        fixed_etd: formatFixedEtd_(rowObj.fixedETD),
        product_date: rowObj.productDate,
        shift: rowObj.shift,
        total: rowObj.rowTotal,
        note: 'Quét mã vạch tự do (' + Array.from(rowObj.sources).join(', ') + ')',
        created_at: nowStr,
        created_by: userEmail
      };
      IP_STANDARD_SIZES.forEach(function(s) {
        const colName = "size_" + s.replace('.', '_');
        const val = Number(rowObj.sizes[s]) || 0;
        newRowObj[colName] = val;
      });
      newSupRows.push(newRowObj);
      savedRowsCount++;
    }
  });

  if (newSupRows.length > 0) {
    try {
      sendSupabaseBatchPost_("ip_production", newSupRows, 100);
    } catch (eIns) {
      Logger.log("Lỗi batch insert ip_production: " + eIns.message);
    }
  }

  // 9. CẬP NHẬT TRẠNG THÁI SCANNED TRONG SUPABASE IP_BARCODE_LOG (KHÔNG DÙNG GOOGLE SHEETS)
  try {
    scanEntries.forEach(function(sc) {
      const bId = String(sc.barcodeId || "").trim();
      if (bId) {
        supabaseFetch_("/rest/v1/ip_barcode_log?barcode_id=eq." + encodeURIComponent(bId), {
          method: "patch",
          payload: {
            status: "SCANNED",
            scanned_at: nowStr,
            scanned_by: userFullName
          }
        });
      }
    });

    // Thêm các tem mới chưa từng có trong ip_barcode_log
    const newBarcodes = [];
    scanEntries.forEach(function(item) {
      const bId = String(item.barcodeId || '').trim();
      if (bId && !existingBarcodeIdSet.has(bId)) {
        newBarcodes.push({
          barcode_id: bId,
          barcode_payload: item.rawBarcode || bId,
          planning_code: item.planningCode || item.modelCode || '',
          customer_name: item.customerName || '-',
          model_code: item.modelCode || '',
          pantone_code: item.pantoneCode || '',
          separator: item.separator || '',
          division: item.division || 'IP',
          size: item.size || '',
          produced_qty: Number(item.qty) || 1,
          shift: item.shift || 'Ca A',
          product_date: item.productDate || Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd'),
          fixed_etd: item.fixedETD || '',
          source_type: 'FREE_SCAN',
          barcode_format: 'QR',
          status: 'SCANNED',
          created_at: nowStr,
          created_by: userFullName,
          scanned_at: nowStr,
          scanned_by: userFullName
        });
        existingBarcodeIdSet.add(bId);
      }
    });
    if (newBarcodes.length > 0) {
      sendSupabaseBatchPost_("ip_barcode_log", newBarcodes, 100);
    }
  } catch (eLogUpd) {
    Logger.log("Lỗi cập nhật ip_barcode_log: " + eLogUpd.message);
  }

  // Kết quả chi tiết
  const planInfo = totalAllocatedPlan > 0 ? ('Tờ gạch kế hoạch: ' + totalAllocatedPlan + ' đôi') : '';
  const remainInfo = totalAllocatedRemain > 0 ? ('Remain đơn hàng: ' + totalAllocatedRemain + ' đôi') : '';
  const unplannedInfo = totalAllocatedUnplanned > 0 ? ('Ngoài kế hoạch/Vượt remain: ' + totalAllocatedUnplanned + ' đôi') : '';
  const detailArr = [planInfo, remainInfo, unplannedInfo].filter(Boolean);
  const detailStr = detailArr.length > 0 ? (' (' + detailArr.join(' • ') + ')') : '';

  return {
    status: true,
    savedRowsCount: savedRowsCount,
    totalPairsScanned: totalPairsScanned,
    allocatedPlan: totalAllocatedPlan,
    allocatedRemain: totalAllocatedRemain,
    allocatedUnplanned: totalAllocatedUnplanned,
    message: 'Đã phân bổ và lưu thành công ' + totalPairsScanned + ' đôi sản xuất vào Supabase Cloud' + detailStr + '!'
  };
}

/**
 * ============================================================
 * TÌM KIẾM TEM MÃ VẠCH ĐÃ TẠO (PHỤC VỤ IN LẠI TEM - REPRINT)
 * ============================================================
 */
function searchBarcodeLogs(sessionToken, filterParams) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại.' };
  }

  try {
    filterParams = filterParams || {};
    const filterDate = String(filterParams.filterDate || '').trim();
    const modelCode = String(filterParams.modelCode || '').trim().toUpperCase();
    const pantoneCode = String(filterParams.pantoneCode || '').trim().toUpperCase();
    const separatorFilter = String(filterParams.separator || '').trim().toUpperCase();
    const planningCode = String(filterParams.planningCode || '').trim().toUpperCase();
    const barcodeId = String(filterParams.barcodeId || '').trim().toUpperCase();
    const statusFilter = String(filterParams.status || '').trim().toUpperCase();
    const divisionFilter = String(filterParams.division || '').trim().toUpperCase();
    const sizeFilter = String(filterParams.size || '').trim().toUpperCase();

    // Chuẩn hóa filterDate thành yyyy-MM-dd và dd/MM/yyyy
    let fYMD = '';
    let fDMY = '';
    if (filterDate) {
      const mYMD = filterDate.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
      if (mYMD) {
        const y = mYMD[1];
        const m = ('0' + mYMD[2]).slice(-2);
        const d = ('0' + mYMD[3]).slice(-2);
        fYMD = y + '-' + m + '-' + d;
        fDMY = d + '/' + m + '/' + y;
      }
      const mDMY = filterDate.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
      if (mDMY) {
        const d = ('0' + mDMY[1]).slice(-2);
        const m = ('0' + mDMY[2]).slice(-2);
        const y = mDMY[3];
        fYMD = y + '-' + m + '-' + d;
        fDMY = d + '/' + m + '/' + y;
      }
    }

    const records = fetchAllSupabaseRows_("ip_barcode_log", "*", "created_at.desc");
    const results = [];

    if (records && records.length > 0) {
      records.forEach(function(r) {
        const bId = String(r.barcode_id || "").trim();
        if (!bId) return;

        let rPlan = String(r.planning_code || "").trim();
        rPlan = rPlan.replace(/^(IP\||SD\|)+/gi, '').split('|')[0].trim().toUpperCase();

        let rModel = String(r.model_code || "").trim().toUpperCase();
        let rPantone = String(r.pantone_code || "").trim().toUpperCase();
        let rStatus = String(r.status || "CREATED").trim().toUpperCase();
        let rDiv = String(r.division || "IP").trim().toUpperCase();
        let rSize = String(r.size || "").trim().toUpperCase();
        let rCreatedAtStr = String(r.created_at || "").trim();
        let rProductDateStr = String(r.product_date || "").trim();

        if (filterDate) {
          const matchCreated = (fYMD && rCreatedAtStr.indexOf(fYMD) !== -1) ||
                               (fDMY && rCreatedAtStr.indexOf(fDMY) !== -1) ||
                               (rCreatedAtStr.indexOf(filterDate) !== -1);
          const matchProduct = (fYMD && rProductDateStr.indexOf(fYMD) !== -1) ||
                               (fDMY && rProductDateStr.indexOf(fDMY) !== -1) ||
                               (rProductDateStr.indexOf(filterDate) !== -1);
          if (!matchCreated && !matchProduct) return;
        }

        if (modelCode && rModel !== modelCode && rModel.indexOf(modelCode) === -1 && modelCode.indexOf(rModel) === -1) return;
        if (pantoneCode && rPantone !== pantoneCode && rPantone.indexOf(pantoneCode) === -1) return;
        let rSep = String(r.separator || "").trim().toUpperCase();
        if (separatorFilter && rSep !== separatorFilter && rSep.indexOf(separatorFilter) === -1) return;
        if (divisionFilter && divisionFilter !== 'ALL' && rDiv !== divisionFilter) return;
        if (sizeFilter && rSize !== sizeFilter) return;
        if (planningCode && rPlan.indexOf(planningCode) === -1) return;
        if (barcodeId && bId.toUpperCase().indexOf(barcodeId) === -1) return;
        if (statusFilter && rStatus !== statusFilter) return;

        results.push({
          barcodeId: bId,
          planningCode: String(r.planning_code || "").trim(),
          customerName: String(r.customer_name || "-").trim(),
          modelCode: rModel,
          pantoneCode: rPantone,
          separator: String(r.separator || "-").trim(),
          division: rDiv,
          size: String(r.size || "").trim(),
          shift: String(r.shift || "Ca A").trim(),
          producedQty: Number(r.produced_qty) || 1,
          productDate: rProductDateStr,
          fixedETD: String(r.fixed_etd || "-").trim(),
          sourceType: String(r.source_type || "PLAN").trim().toUpperCase(),
          barcodeFormat: String(r.barcode_format || "CODE128").trim().toUpperCase(),
          barcodeType: String(r.barcode_format || "CODE128").trim().toUpperCase(),
          codeFormat: String(r.barcode_format || "CODE128").trim().toUpperCase(),
          barcodePayload: String(r.barcode_payload || "").trim(),
          status: rStatus,
          createdAt: rCreatedAtStr,
          createdBy: String(r.created_by || "").trim(),
          scannedAt: String(r.scanned_at || "").trim(),
          scannedBy: String(r.scanned_by || "").trim()
        });
      });
    }

    return { status: true, source: "SUPABASE", data: results };
  } catch (err) {
    Logger.log("searchBarcodeLogs Supabase error: " + err.message);
    return { status: false, message: "Lỗi tra cứu tem mã vạch từ Supabase: " + err.message };
  }
}

/**
 * ============================================================
 * TỰ ĐỘNG BÙ METADATA (CUSTOMER NAME, MODEL, PANTONE, ETD)
 * CHO TẤT CẢ CÁC DÒNG ĐANG THIẾU TRONG IP_PRODUCTION
 * ============================================================
 */
function backfillMissingIpProductionMetadata_() {
  try {
    setupIpProductionTable();
    const sheet = getIpProductionSheet_();
    const data = sheet.getDataRange().getValues();
    if (!data || data.length < 2) return { status: true, count: 0, message: 'Bảng IP_PRODUCTION trống.' };

    const headers = data[0];
    const pIdxPlan = findColumnIndex_(headers, ['PLANNING CODE', 'PLANNING_CODE']);
    const pIdxCustomer = findColumnIndex_(headers, ['CUSTOMER NAME']);
    const pIdxModel = findColumnIndex_(headers, ['MODEL CODE']);
    const pIdxPantone = findColumnIndex_(headers, ['PANTONE CODE']);
    const pIdxSeparator = findColumnIndex_(headers, ['SEPARATOR']);
    const pIdxFixedETD = findColumnIndex_(headers, ['FIXED ETD']);
    const pIdxOrderType = findColumnIndex_(headers, ['ORDER TYPE']);

    if (pIdxPlan < 0) return { status: false, message: 'Không tìm thấy cột PLANNING CODE.' };

    // 1. Quét map metadata từ các dòng đã có trong IP_PRODUCTION
    const metaMap = new Map();
    for (let r = 1; r < data.length; r++) {
      const pc = String(data[r][pIdxPlan] || '').trim();
      if (!pc) continue;
      const cust = pIdxCustomer >= 0 ? String(data[r][pIdxCustomer] || '').trim() : '';
      if (cust && cust !== '-') {
        metaMap.set(pc.toUpperCase(), {
          customerName: cust,
          modelCode: pIdxModel >= 0 ? String(data[r][pIdxModel] || '').trim() : '',
          pantoneCode: pIdxPantone >= 0 ? String(data[r][pIdxPantone] || '').trim() : '',
          separator: pIdxSeparator >= 0 ? String(data[r][pIdxSeparator] || '').trim() : '',
          fixedETD: pIdxFixedETD >= 0 ? String(data[r][pIdxFixedETD] || '').trim() : '',
          orderType: pIdxOrderType >= 0 ? String(data[r][pIdxOrderType] || '').trim() : 'NRM'
        });
      }
    }

    // 2. Quét map metadata từ ORDER_LIST
    try {
      const orderSheet = getDataSheet('ERP_MASTER', 'ORDER_LIST');
      if (orderSheet) {
        const oData = orderSheet.getDataRange().getValues();
        if (oData && oData.length > 1) {
          const oHeaders = oData[0].map(h => String(h || '').trim().toUpperCase());
          const oIdxPlan = findIpColIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE']);
          const oIdxCust = findIpColIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
          const oIdxModel = findIpColIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
          const oIdxPan = findIpColIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
          const oIdxSep = findIpColIndex_(oHeaders, ['SEPARATOR']);
          const oIdxEtd = findIpColIndex_(oHeaders, ['FIXED ETD', 'ETD']);
          const oIdxType = findIpColIndex_(oHeaders, ['ORDER TYPE']);

          for (let r = 1; r < oData.length; r++) {
            const pc = oIdxPlan >= 0 ? String(oData[r][oIdxPlan] || '').trim() : '';
            if (!pc) continue;
            const cust = oIdxCust >= 0 ? String(oData[r][oIdxCust] || '').trim() : '';
            if (cust && cust !== '-') {
              metaMap.set(pc.toUpperCase(), {
                customerName: cust,
                modelCode: oIdxModel >= 0 ? String(oData[r][oIdxModel] || '').trim() : '',
                pantoneCode: oIdxPan >= 0 ? String(oData[r][oIdxPan] || '').trim() : '',
                separator: oIdxSep >= 0 ? String(oData[r][oIdxSep] || '').trim() : '',
                fixedETD: oIdxEtd >= 0 ? (formatSheetDate_(oData[r][oIdxEtd]) || String(oData[r][oIdxEtd] || '').trim()) : '',
                orderType: oIdxType >= 0 ? String(oData[r][oIdxType] || '').trim() : 'NRM'
              });
            }
          }
        }
      }
    } catch(eO) {}

    // Fallback parser thông minh
    function parseSmart(pc) {
      const slashParts = String(pc || '').split('/');
      const head = slashParts[0] || '';
      const tail = slashParts[1] || '';
      const m = { orderType: 'NRM', customerName: '-', modelCode: '', pantoneCode: '', fixedETD: '', separator: '' };
      if (tail) {
        const tm = tail.match(/^(NRM|SHORT|SAMPLE|PROMO)/i);
        if (tm) m.orderType = tm[1].toUpperCase();
      }
      const mm = head.match(/^(\d{3})/);
      if (mm) m.modelCode = 'ON' + mm[1];
      if (/PW/i.test(head)) m.customerName = 'PROWELL';
      else if (/AT/i.test(head)) m.customerName = 'ATHENA';
      else if (/HW/i.test(head)) m.customerName = 'HW';

      const pm = head.match(/(\d{2,3}[-]?\d{4}[A-Z]{2,3}|\d{3}-\d{2}-\d{2})/i);
      if (pm) m.pantoneCode = pm[1].toUpperCase();

      const em = head.match(/(\d{2})(\d{2})(?:PW|AT|HW)/i);
      if (em) {
        m.fixedETD = new Date().getFullYear() + '/' + em[1] + '/' + em[2];
      }
      return m;
    }

    // 3. Thực hiện cập nhật những dòng đang bị thiếu metadata hoặc sai định dạng FIXED ETD
    let updatedCount = 0;
    for (let r = 1; r < data.length; r++) {
      const pc = pIdxPlan >= 0 ? String(data[r][pIdxPlan] || '').trim() : '';
      if (!pc) continue;
      const meta = metaMap.get(pc.toUpperCase()) || parseSmart(pc);
      const rowNum = r + 1;
      let rowUpdated = false;

      const curCust = pIdxCustomer >= 0 ? String(data[r][pIdxCustomer] || '').trim() : '';
      if (!curCust || curCust === '-') {
        if (pIdxCustomer >= 0 && meta.customerName && meta.customerName !== '-') {
          sheet.getRange(rowNum, pIdxCustomer + 1).setValue(meta.customerName);
          rowUpdated = true;
        }
        if (pIdxModel >= 0 && meta.modelCode) { sheet.getRange(rowNum, pIdxModel + 1).setValue(meta.modelCode); rowUpdated = true; }
        if (pIdxPantone >= 0 && meta.pantoneCode) { sheet.getRange(rowNum, pIdxPantone + 1).setValue(meta.pantoneCode); rowUpdated = true; }
        if (pIdxSeparator >= 0 && meta.separator) { sheet.getRange(rowNum, pIdxSeparator + 1).setValue(meta.separator); rowUpdated = true; }
        if (pIdxOrderType >= 0 && meta.orderType) { sheet.getRange(rowNum, pIdxOrderType + 1).setValue(meta.orderType); rowUpdated = true; }
      }

      // Luôn chuẩn hóa FIXED ETD về dạng chuẩn yyyy/mm/dd cho tất cả các dòng
      if (pIdxFixedETD >= 0) {
        const rawEtd = data[r][pIdxFixedETD];
        const formattedEtd = formatFixedEtd_(rawEtd || meta.fixedETD);
        if (formattedEtd && formattedEtd !== String(rawEtd || '').trim()) {
          sheet.getRange(rowNum, pIdxFixedETD + 1).setValue(formattedEtd);
          rowUpdated = true;
        }
      }

      if (rowUpdated) updatedCount++;
    }

    SpreadsheetApp.flush();
    return { status: true, updatedCount: updatedCount, message: 'Đã chuẩn hóa FIXED ETD (yyyy/mm/dd) và bổ sung metadata cho ' + updatedCount + ' dòng trong IP_PRODUCTION.' };
  } catch (err) {
    return { status: false, message: 'Lỗi backfill: ' + err.message };
  }
}


