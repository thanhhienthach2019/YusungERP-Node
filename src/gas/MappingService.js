/**
 * ============================================================
 * MAPPING SERVICE - QUẢN LÝ MASTER DATA & THUỘC TÍNH MAPPING
 * Sheet: MAPPING (gid: 2009922416) trong Spreadsheet 1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU
 * Các cột:
 * - Col A (1): Pantone Code
 * - Col B (2): Model Code
 * - Col C & D (3, 4): Customer Name & Short Name
 * - Col E & F (5, 6): Separator & Description
 * - Col G & H (7, 8): Order Type & Description
 * - Col J & K (10, 11): Stage & Description
 * - Col L & M (12, 13): Divide & Description
 * - Col N & O (14, 15): Replacement Type & Description
 * - Col P & Q (16, 17): Sequence & Description
 * ============================================================
 */

const MAPPING_SPREADSHEET_ID_CONST = "1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU";
const MAPPING_SHEET_GID_CONST = 2009922416;

const MAPPING_CATEGORIES = {
  pantone: {
    key: "pantone",
    title: "Pantone Code",
    titleVi: "Mã Màu Pantone",
    colInfo: "Cột A",
    startCol: 1,
    numCols: 1,
    fields: ["code"],
    labels: ["Pantone Code"],
    placeholders: ["Nhập mã màu Pantone, ví dụ: 19-4052 TCX"],
    primaryKey: "code"
  },
  model: {
    key: "model",
    title: "Model Code",
    titleVi: "Mã Model",
    colInfo: "Cột B",
    startCol: 2,
    numCols: 1,
    fields: ["code"],
    labels: ["Model Code"],
    placeholders: ["Nhập mã Model, ví dụ: MD001"],
    primaryKey: "code"
  },
  customer: {
    key: "customer",
    title: "Customer",
    titleVi: "Khách Hàng (Customer)",
    colInfo: "Cột C & D",
    startCol: 3,
    numCols: 2,
    fields: ["name", "shortName"],
    labels: ["Customer Name", "Short Name"],
    placeholders: ["Tên đầy đủ khách hàng (ví dụ: YUSUNG TECH)", "Tên viết tắt (ví dụ: YS)"],
    primaryKey: "name"
  },
  separator: {
    key: "separator",
    title: "Separator",
    titleVi: "Ký Hiệu Phân Cách (Separator)",
    colInfo: "Cột E & F",
    startCol: 5,
    numCols: 2,
    fields: ["code", "description"],
    labels: ["Separator", "Description"],
    placeholders: ["Ký tự phân cách (ví dụ: -)", "Mô tả phân cách (ví dụ: Gạch ngang)"],
    primaryKey: "code"
  },
  orderType: {
    key: "orderType",
    title: "Order Type",
    titleVi: "Loại Đơn Hàng (Order Type)",
    colInfo: "Cột G & H",
    startCol: 7,
    numCols: 2,
    fields: ["code", "description"],
    labels: ["Order Type", "Description"],
    placeholders: ["Mã loại đơn (ví dụ: Normal)", "Mô tả loại đơn (ví dụ: Đơn thông thường)"],
    primaryKey: "code"
  },
  division: {
    key: "division",
    title: "Division",
    titleVi: "Bộ Phận (Division)",
    colInfo: "Cột I",
    startCol: 9,
    numCols: 1,
    fields: ["code"],
    labels: ["Division"],
    placeholders: ["Mã bộ phận (ví dụ: IP, CP, TM...)"],
    primaryKey: "code"
  },
  stage: {
    key: "stage",
    title: "Stage",
    titleVi: "Công Đoạn Sản Xuất (Stage)",
    colInfo: "Cột J & K",
    startCol: 10,
    numCols: 2,
    fields: ["code", "description"],
    labels: ["Stage", "Description"],
    placeholders: ["Mã công đoạn (ví dụ: IP)", "Mô tả công đoạn (ví dụ: Phun IP)"],
    primaryKey: "code"
  },
  divide: {
    key: "divide",
    title: "Divide",
    titleVi: "Phân Chia (Divide L/S)",
    colInfo: "Cột L & M",
    startCol: 12,
    numCols: 2,
    fields: ["code", "description"],
    labels: ["Divide", "Description"],
    placeholders: ["Mã phân chia (ví dụ: L)", "Mô tả phân chia (ví dụ: Mẻ lớn)"],
    primaryKey: "code"
  },
  replacementType: {
    key: "replacementType",
    title: "Replacement Type",
    titleVi: "Loại Thay Thế (Replacement Type)",
    colInfo: "Cột N & O",
    startCol: 14,
    numCols: 2,
    fields: ["code", "description"],
    labels: ["Replacement Type", "Description"],
    placeholders: ["Mã loại thay thế (ví dụ: REP1)", "Mô tả chi tiết"],
    primaryKey: "code"
  },
  sequence: {
    key: "sequence",
    title: "Sequence",
    titleVi: "Thứ Tự Phân Kỳ (Sequence)",
    colInfo: "Cột P & Q",
    startCol: 16,
    numCols: 2,
    fields: ["code", "description"],
    labels: ["Sequence", "Description"],
    placeholders: ["Mã thứ tự (ví dụ: SEQ1)", "Mô tả thứ tự"],
    primaryKey: "code"
  },
  orderRound: {
    key: "orderRound",
    title: "Order Round",
    titleVi: "Đợt Order (Order Round)",
    colInfo: "Cột R & S",
    startCol: 18,
    numCols: 2,
    fields: ["code", "description"],
    labels: ["Order Round", "Description"],
    placeholders: ["Mã đợt order (ví dụ: LAN 1)", "Mô tả đợt order"],
    primaryKey: "code"
  }
};

/**
 * Lấy tham chiếu Sheet MAPPING an toàn
 */
function getMappingSheetInstance_() {
  try {
    let ss = null;
    try {
      ss = SpreadsheetApp.openById(MAPPING_SPREADSHEET_ID_CONST);
    } catch(e) {
      Logger.log("openById mapping error: " + e.message);
    }
    if (!ss) {
      try {
        ss = getCoreDatabase();
      } catch(e) {}
    }
    if (!ss) return null;

    const sheets = ss.getSheets();
    for (let i = 0; i < sheets.length; i++) {
      if (sheets[i].getSheetId() === MAPPING_SHEET_GID_CONST || sheets[i].getName().trim().toUpperCase() === "MAPPING") {
        return sheets[i];
      }
    }
    return ss.getSheetByName("MAPPING");
  } catch(err) {
    Logger.log("getMappingSheetInstance_ error: " + err.message);
    return null;
  }
}

/**
 * Lấy toàn bộ dữ liệu danh mục thuộc tính (Ưu tiên Supabase, dự phòng Google Sheets)
 */
function getMappingAllData(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  // 1. TỐI ƯU SUPABASE: Ưu tiên nạp danh mục Master Data từ Supabase master_mapping
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const sbRes = getSupabaseMappingAllData(sessionToken);
      if (sbRes && sbRes.status && sbRes.data) {
        const hasRecords = Object.keys(sbRes.data).some(k => Array.isArray(sbRes.data[k]) && sbRes.data[k].length > 0);
        if (hasRecords) {
          sbRes.source = "SUPABASE";
          return sbRes;
        }
      }
    } catch(err) {
      Logger.log("getMappingAllData Supabase note, fallback to sheet: " + err.message);
    }
  }

  // 2. DỰ PHÒNG GOOGLE SHEETS
  const sheet = getMappingSheetInstance_();
  if (!sheet) {
    return { status: false, message: "Không tìm thấy Sheet MAPPING trong hệ thống." };
  }

  const lastRow = sheet.getLastRow();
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

  if (lastRow < 2) {
    return { status: true, data: result, categories: MAPPING_CATEGORIES };
  }

  // Đọc từ dòng 2 đến lastRow, tối đa 17 cột (A - Q)
  const numColsToRead = Math.max(17, sheet.getLastColumn());
  const values = sheet.getRange(2, 1, lastRow - 1, numColsToRead).getDisplayValues();

  values.forEach(function(row, idx) {
    const rowNum = idx + 2;

    // Col A (0): Pantone Code
    const p = String(row[0] || "").trim();
    if (p) result.pantone.push({ row: rowNum, code: p });

    // Col B (1): Model Code
    const m = String(row[1] || "").trim();
    if (m) result.model.push({ row: rowNum, code: m });

    // Col C & D (2, 3): Customer Name & Short Name
    const cName = String(row[2] || "").trim();
    const cShort = String(row[3] || "").trim();
    if (cName || cShort) result.customer.push({ row: rowNum, name: cName, shortName: cShort });

    // Col E & F (4, 5): Separator & Description
    const sep = String(row[4] || "").trim();
    const sepDesc = String(row[5] || "").trim();
    if (sep || sepDesc) result.separator.push({ row: rowNum, code: sep, description: sepDesc });

    // Col G & H (6, 7): Order Type & Description
    const ot = String(row[6] || "").trim();
    const otDesc = String(row[7] || "").trim();
    if (ot || otDesc) result.orderType.push({ row: rowNum, code: ot, description: otDesc });

    // Col I (8): Division
    const divCol = String(row[8] || "").trim();
    if (divCol) result.division.push({ row: rowNum, code: divCol });

    // Col J & K (9, 10): Stage & Description
    const stg = String(row[9] || "").trim();
    const stgDesc = String(row[10] || "").trim();
    if (stg || stgDesc) result.stage.push({ row: rowNum, code: stg, description: stgDesc });

    // Col L & M (11, 12): Divide & Description
    const div = String(row[11] || "").trim();
    const divDesc = String(row[12] || "").trim();
    if (div || divDesc) result.divide.push({ row: rowNum, code: div, description: divDesc });

    // Col N & O (13, 14): Replacement Type & Description
    const rep = String(row[13] || "").trim();
    const repDesc = String(row[14] || "").trim();
    if (rep || repDesc) result.replacementType.push({ row: rowNum, code: rep, description: repDesc });

    // Col P & Q (15, 16): Sequence & Description
    const seq = String(row[15] || "").trim();
    const seqDesc = String(row[16] || "").trim();
    if (seq || seqDesc) result.sequence.push({ row: rowNum, code: seq, description: seqDesc });

    // Col R & S (17, 18): Order Round & Description
    const ornd = String(row[17] || "").trim();
    const orndDesc = String(row[18] || "").trim();
    if (ornd || orndDesc) result.orderRound.push({ row: rowNum, code: ornd, description: orndDesc });
  });

  return {
    status: true,
    source: "GOOGLE_SHEETS",
    data: result,
    categories: MAPPING_CATEGORIES,
    totalCount: {
      pantone: result.pantone.length,
      model: result.model.length,
      customer: result.customer.length,
      separator: result.separator.length,
      orderType: result.orderType.length,
      division: result.division.length,
      stage: result.stage.length,
      divide: result.divide.length,
      replacementType: result.replacementType.length,
      sequence: result.sequence.length,
      orderRound: result.orderRound.length
    }
  };
}

/**
 * Tìm dòng cuối cùng có dữ liệu của một danh mục trong cột cụ thể
 */
function getCategoryLastRow_(sheet, startCol, numCols) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return 1;

  const vals = sheet.getRange(2, startCol, lastRow - 1, numCols).getDisplayValues();
  let lastNonEmpty = 1;
  for (let i = 0; i < vals.length; i++) {
    let hasVal = false;
    for (let c = 0; c < numCols; c++) {
      if (String(vals[i][c] || "").trim() !== "") {
        hasVal = true;
        break;
      }
    }
    if (hasVal) {
      lastNonEmpty = i + 2;
    }
  }
  return lastNonEmpty;
}

/**
 * Thêm mới một phần tử vào danh mục (Ưu tiên Supabase, dự phòng Google Sheets)
 */
function addMappingItem(sessionToken, categoryKey, itemData) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      return addSupabaseMappingItem(sessionToken, categoryKey, itemData);
    } catch(err) {
      Logger.log("addMappingItem Supabase error, fallback to sheet: " + err.message);
    }
  }
  return addMappingItemToSheet_(categoryKey, itemData, sessionToken);
}

/**
 * Ghi mới vào Google Sheets (Dự phòng / Dual-write)
 */
function addMappingItemToSheet_(categoryKey, itemData, sessionToken) {
  if (sessionToken) {
    const session = validateSession(sessionToken);
    if (!session || session.status !== true) {
      return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
    }
  }

  const cfg = MAPPING_CATEGORIES[categoryKey];
  if (!cfg) {
    return { status: false, message: "Danh mục không hợp lệ: " + categoryKey };
  }

  if (!itemData || typeof itemData !== "object") {
    return { status: false, message: "Dữ liệu nhập không hợp lệ." };
  }

  const sheet = getMappingSheetInstance_();
  if (!sheet) {
    return { status: false, message: "Không tìm thấy Sheet MAPPING." };
  }

  // Chuẩn hóa dữ liệu
  let val1 = "";
  let val2 = "";
  if (cfg.numCols === 1) {
    val1 = String(itemData.code || "").trim();
    if (!val1) return { status: false, message: cfg.labels[0] + " không được để trống!" };
  } else {
    if (categoryKey === "customer") {
      val1 = String(itemData.name || "").trim();
      val2 = String(itemData.shortName || "").trim();
      if (!val1) return { status: false, message: "Tên khách hàng không được để trống!" };
    } else {
      val1 = String(itemData.code || "").trim();
      val2 = String(itemData.description || "").trim();
      if (!val1) return { status: false, message: cfg.labels[0] + " không được để trống!" };
    }
  }

  // 1. KIỂM TRA TRÙNG LẶP (Duplicate Check)
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const existingVals = sheet.getRange(2, cfg.startCol, lastRow - 1, cfg.numCols).getDisplayValues();
    const val1Lower = val1.toLowerCase();
    const val2Lower = val2.toLowerCase();

    for (let i = 0; i < existingVals.length; i++) {
      const e1 = String(existingVals[i][0] || "").trim().toLowerCase();
      if (e1 && e1 === val1Lower) {
        return {
          status: false,
          code: "DUPLICATE",
          message: "Giá trị '" + val1 + "' đã tồn tại trong danh mục hệ thống (Bản ghi #" + (i + 2) + ")!"
        };
      }
      if (cfg.numCols === 2 && categoryKey === "customer" && val2) {
        const e2 = String(existingVals[i][1] || "").trim().toLowerCase();
        if (e2 && e2 === val2Lower) {
          return {
            status: false,
            code: "DUPLICATE",
            message: "Tên viết tắt '" + val2 + "' đã tồn tại trong danh mục Khách Hàng (Bản ghi #" + (i + 2) + ")!"
          };
        }
      }
    }
  }

  // 2. GHI VÀO DÒNG TIẾP THEO CỦA CỘT NÀY
  const lastCategoryRow = getCategoryLastRow_(sheet, cfg.startCol, cfg.numCols);
  const targetRow = lastCategoryRow + 1;

  if (cfg.numCols === 1) {
    sheet.getRange(targetRow, cfg.startCol, 1, 1).setValues([[val1]]);
  } else {
    sheet.getRange(targetRow, cfg.startCol, 1, 2).setValues([[val1, val2]]);
  }

  SpreadsheetApp.flush();

  return {
    status: true,
    message: "Thêm mới bản ghi vào danh mục thành công!",
    data: {
      categoryKey: categoryKey,
      row: targetRow,
      item: cfg.numCols === 1 ? { row: targetRow, code: val1 } : (categoryKey === "customer" ? { row: targetRow, name: val1, shortName: val2 } : { row: targetRow, code: val1, description: val2 })
    }
  };
}

/**
 * Cập nhật một phần tử trong danh mục (Ưu tiên Supabase, dự phòng Google Sheets)
 */
function updateMappingItem(sessionToken, categoryKey, rowNumber, itemData) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      return updateSupabaseMappingItem(sessionToken, categoryKey, rowNumber, itemData);
    } catch(err) {
      Logger.log("updateMappingItem Supabase error, fallback to sheet: " + err.message);
    }
  }
  return updateMappingItemInSheet_(categoryKey, rowNumber, itemData, sessionToken);
}

/**
 * Cập nhật bản ghi trong Google Sheets (Dự phòng / Dual-write)
 */
function updateMappingItemInSheet_(categoryKey, rowNumber, itemData, sessionToken) {
  if (sessionToken) {
    const session = validateSession(sessionToken);
    if (!session || session.status !== true) {
      return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
    }
  }

  rowNumber = Number(rowNumber);
  if (isNaN(rowNumber) || rowNumber < 2) {
    return { status: false, message: "Mã bản ghi chỉnh sửa không hợp lệ." };
  }

  const cfg = MAPPING_CATEGORIES[categoryKey];
  if (!cfg) {
    return { status: false, message: "Phân nhóm danh mục không hợp lệ: " + categoryKey };
  }

  const sheet = getMappingSheetInstance_();
  if (!sheet) {
    return { status: false, message: "Không thể kết nối đến cơ sở dữ liệu danh mục hệ thống." };
  }

  // Chuẩn hóa dữ liệu
  let val1 = "";
  let val2 = "";
  if (cfg.numCols === 1) {
    val1 = String(itemData.code || "").trim();
    if (!val1) return { status: false, message: cfg.labels[0] + " không được để trống!" };
  } else {
    if (categoryKey === "customer") {
      val1 = String(itemData.name || "").trim();
      val2 = String(itemData.shortName || "").trim();
      if (!val1) return { status: false, message: "Tên khách hàng không được để trống!" };
    } else {
      val1 = String(itemData.code || "").trim();
      val2 = String(itemData.description || "").trim();
      if (!val1) return { status: false, message: cfg.labels[0] + " không được để trống!" };
    }
  }

  // 1. KIỂM TRA TRÙNG LẶP (Loại trừ chính dòng đang sửa)
  const lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    const existingVals = sheet.getRange(2, cfg.startCol, lastRow - 1, cfg.numCols).getDisplayValues();
    const val1Lower = val1.toLowerCase();
    const val2Lower = val2.toLowerCase();

    for (let i = 0; i < existingVals.length; i++) {
      const curRow = i + 2;
      if (curRow === rowNumber) continue;

      const e1 = String(existingVals[i][0] || "").trim().toLowerCase();
      if (e1 && e1 === val1Lower) {
        return {
          status: false,
          code: "DUPLICATE",
          message: "Giá trị '" + val1 + "' đã tồn tại trong danh mục hệ thống (Bản ghi #" + curRow + ")!"
        };
      }
      if (cfg.numCols === 2 && categoryKey === "customer" && val2) {
        const e2 = String(existingVals[i][1] || "").trim().toLowerCase();
        if (e2 && e2 === val2Lower) {
          return {
            status: false,
            code: "DUPLICATE",
            message: "Tên viết tắt '" + val2 + "' đã tồn tại trong Khách Hàng (Bản ghi #" + curRow + ")!"
          };
        }
      }
    }
  }

  // 2. GHI CẬP NHẬT
  if (cfg.numCols === 1) {
    sheet.getRange(rowNumber, cfg.startCol, 1, 1).setValues([[val1]]);
  } else {
    sheet.getRange(rowNumber, cfg.startCol, 1, 2).setValues([[val1, val2]]);
  }

  SpreadsheetApp.flush();

  return {
    status: true,
    message: "Cập nhật thông tin bản ghi thành công!",
    data: {
      categoryKey: categoryKey,
      row: rowNumber,
      item: cfg.numCols === 1 ? { row: rowNumber, code: val1 } : (categoryKey === "customer" ? { row: rowNumber, name: val1, shortName: val2 } : { row: rowNumber, code: val1, description: val2 })
    }
  };
}

/**
 * Xoá một phần tử khỏi danh mục (Ưu tiên Supabase, dự phòng Google Sheets)
 */
function deleteMappingItem(sessionToken, categoryKey, rowNumber, targetValue) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      return deleteSupabaseMappingItem(sessionToken, categoryKey, rowNumber, targetValue);
    } catch(err) {
      Logger.log("deleteMappingItem Supabase error, fallback to sheet: " + err.message);
    }
  }
  return deleteMappingItemFromSheet_(categoryKey, rowNumber, targetValue, sessionToken);
}

/**
 * Xoá bản ghi trong Google Sheets (Dự phòng / Dual-write)
 */
function deleteMappingItemFromSheet_(categoryKey, rowNumber, targetValue, sessionToken) {
  if (sessionToken) {
    const session = validateSession(sessionToken);
    if (!session || session.status !== true) {
      return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
    }
  }

  const cfg = MAPPING_CATEGORIES[categoryKey];
  if (!cfg) {
    return { status: false, message: "Phân nhóm danh mục không hợp lệ: " + categoryKey };
  }

  const sheet = getMappingSheetInstance_();
  if (!sheet) {
    return { status: false, message: "Không thể kết nối đến cơ sở dữ liệu danh mục hệ thống." };
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return { status: false, message: "Danh mục hiện tại chưa có dữ liệu để xoá." };
  }

  let targetRow = -1;
  const targetValStr = String(targetValue || "").trim().toLowerCase();

  // 1. Tìm chính xác dòng cần xoá dựa trên targetValue nếu được truyền
  if (targetValStr) {
    const colVals = sheet.getRange(2, cfg.startCol, lastRow - 1, 1).getDisplayValues();
    for (let i = 0; i < colVals.length; i++) {
      const v = String(colVals[i][0] || "").trim().toLowerCase();
      if (v === targetValStr) {
        targetRow = i + 2;
        break;
      }
    }
    // Nếu là customer mà chưa thấy trong name, tìm trong shortName
    if (targetRow === -1 && categoryKey === "customer" && cfg.numCols >= 2) {
      const shortVals = sheet.getRange(2, cfg.startCol + 1, lastRow - 1, 1).getDisplayValues();
      for (let i = 0; i < shortVals.length; i++) {
        const v = String(shortVals[i][0] || "").trim().toLowerCase();
        if (v === targetValStr) {
          targetRow = i + 2;
          break;
        }
      }
    }
  }

  // 2. Nếu không tìm thấy qua targetValue, sử dụng rowNumber
  if (targetRow === -1) {
    const parsedRow = Number(rowNumber);
    if (!isNaN(parsedRow) && parsedRow >= 2 && parsedRow <= lastRow) {
      targetRow = parsedRow;
    }
  }

  if (targetRow === -1) {
    return { status: false, message: "Không tìm thấy bản ghi cần xoá trong hệ thống." };
  }

  // 3. Xác định dòng cuối cùng có dữ liệu của phân nhóm này
  const lastCategoryRow = getCategoryLastRow_(sheet, cfg.startCol, cfg.numCols);
  if (targetRow > lastCategoryRow) {
    return { status: false, message: "Bản ghi không tồn tại hoặc đã được xoá trước đó." };
  }

  // 4. Dịch chuyển các dòng phía sau lên để duy trì tính liên tục của dữ liệu
  if (targetRow < lastCategoryRow) {
    const countToShift = lastCategoryRow - targetRow;
    const valuesToShift = sheet.getRange(targetRow + 1, cfg.startCol, countToShift, cfg.numCols).getValues();
    sheet.getRange(targetRow, cfg.startCol, countToShift, cfg.numCols).setValues(valuesToShift);
    sheet.getRange(lastCategoryRow, cfg.startCol, 1, cfg.numCols).clearContent();
  } else {
    sheet.getRange(targetRow, cfg.startCol, 1, cfg.numCols).clearContent();
  }

  SpreadsheetApp.flush();

  return {
    status: true,
    message: "Đã xoá bản ghi khỏi hệ thống thành công!",
    data: {
      categoryKey: categoryKey,
      deletedRow: targetRow,
      targetValue: targetValue
    }
  };
}

