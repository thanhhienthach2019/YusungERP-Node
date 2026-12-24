/**
 * ============================================================
 * SHIPPING LIST SERVICE
 *
 * Spreadsheet:
 *   SHIPPED_LIST (ID: 1KyqLU5ysNCU_xtpCzBHeXAgttC-HlCulxglmRkvi2V8)
 *
 * Setup:
 *   ERP_CORE_DATABASE (ID: 1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU)
 *
 * Sheet:
 *   SHIPPED_LIST (GID: 1570531026)
 *
 * CRUD:
 *   - Get
 *   - Add
 *   - Update
 *   - Delete
 *
 * All operations require a valid ERP session.
 * ============================================================
 */

const SHIPPED_LIST_SPREADSHEET_ID = "1KyqLU5ysNCU_xtpCzBHeXAgttC-HlCulxglmRkvi2V8";
const SHIPPED_LIST_SHEET_GID = 1570531026;

/**
 * Helper to obtain the SHIPPED_LIST sheet.
 * Tries:
 *  1. Database configuration via SETUP sheet in Core DB
 *  2. Search SETUP for FILE_ID matching SHIPPED_LIST_SPREADSHEET_ID
 *  3. Direct openById fallback
 */
function getShippingSheet_() {
  // Strategy 1: Check SETUP in Core Database for configured db code
  const candidateCodes = ["SHIPPED_LIST", "SHIPPING_LIST", "ERP_SHIPPING", "ERP_SHIPPED", "SHIPPING", "ERP_MASTER"];
  for (let i = 0; i < candidateCodes.length; i++) {
    try {
      const database = getDatabase(candidateCodes[i]);
      if (database) {
        let sheet = database.getSheetByName("SHIPPED_LIST");
        if (sheet) return sheet;
        const sheets = database.getSheets();
        for (let s = 0; s < sheets.length; s++) {
          if (sheets[s].getSheetId() === SHIPPED_LIST_SHEET_GID) return sheets[s];
        }
      }
    } catch (e) {
      // Ignore and continue checking next candidate
    }
  }

  // Strategy 2: Scan SETUP sheet for FILE_ID matching SHIPPED_LIST_SPREADSHEET_ID
  try {
    const setupSheet = getSystemSheet("SETUP");
    const data = setupSheet.getDataRange().getValues();
    if (data && data.length > 1) {
      const headers = data[0].map(function(h) {
        return String(h || "").trim().toUpperCase();
      });
      const fileIdCol = headers.indexOf("FILE_ID");
      if (fileIdCol !== -1) {
        for (let r = 1; r < data.length; r++) {
          const fileId = String(data[r][fileIdCol] || "").trim();
          if (fileId === SHIPPED_LIST_SPREADSHEET_ID) {
            const ss = SpreadsheetApp.openById(fileId);
            let sheet = ss.getSheetByName("SHIPPED_LIST");
            if (sheet) return sheet;
            const sheets = ss.getSheets();
            for (let s = 0; s < sheets.length; s++) {
              if (sheets[s].getSheetId() === SHIPPED_LIST_SHEET_GID) return sheets[s];
            }
            return sheets[0];
          }
        }
      }
    }
  } catch (e) {
    // Ignore and proceed to direct open
  }

  // Strategy 3: Direct open by constant ID
  try {
    const ss = SpreadsheetApp.openById(SHIPPED_LIST_SPREADSHEET_ID);
    let sheet = ss.getSheetByName("SHIPPED_LIST");
    if (sheet) return sheet;
    const sheets = ss.getSheets();
    for (let s = 0; s < sheets.length; s++) {
      if (sheets[s].getSheetId() === SHIPPED_LIST_SHEET_GID) return sheets[s];
    }
    return sheets[0];
  } catch (error) {
    throw new Error('Cannot open SHIPPED_LIST spreadsheet: ' + error.message);
  }
}

/**
 * ============================================================
 * GET SHIPPING LIST
 *
 * Client:
 *   getShippingListData(sessionToken, page, pageSize, search, filters)
 * ============================================================
 */
function getShippingListData(
  sessionToken,
  page,
  pageSize,
  search,
  filters
) {
  // Ưu tiên sử dụng Supabase nếu đã kích hoạt
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = getSupabaseShippingListData(sessionToken, page, pageSize, search, filters);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase getShippingListData failed: " + (supaRes ? supaRes.message : ""));
    } catch(e) {
      Logger.log("Supabase error in getShippingListData: " + e.message);
    }
  }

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
  search = String(search || "").trim().toLowerCase();

  // Normalize filters
  filters = filters || {};
  const orderType = String(filters.orderType || "").trim();
  const customerName = String(filters.customerName || "").trim();
  const modelCode = String(filters.modelCode || "").trim();
  const pantoneCode = String(filters.pantoneCode || "").trim();
  const separator = String(filters.separator || "").trim();
  const shipDateFromNum = toShippingDateNumber_(filters.shipDateFrom);
  const shipDateToNum = toShippingDateNumber_(filters.shipDateTo);

  let sheet;
  try {
    sheet = getShippingSheet_();
  } catch (error) {
    return {
      status: false,
      code: "DATABASE_ERROR",
      message: error.message
    };
  }

  const range = sheet.getDataRange();
  const displayValues = range.getDisplayValues();

  if (!displayValues || displayValues.length === 0) {
    return {
      status: true,
      data: {
        headers: [],
        rows: [],
        totalRows: 0,
        page: 1,
        pageSize: pageSize,
        totalPages: 1
      }
    };
  }

  const headers = displayValues[0];
  const idxOrderType = getShippingColumnIndex_(headers, 'ORDER TYPE');
  const idxCustomerName = getShippingColumnIndex_(headers, 'CUSTOMER NAME');
  const idxModelCode = getShippingColumnIndex_(headers, 'MODEL CODE');
  const idxPantoneCode = getShippingColumnIndex_(headers, 'PANTONE CODE');
  const idxSeparator = getShippingColumnIndex_(headers, 'SEPARATOR');
  const idxShipDate = getShippingColumnIndex_(headers, 'SHIP DATE');

  const matchedRows = [];

  for (let i = 1; i < displayValues.length; i++) {
    const row = displayValues[i];

    // Search filter
    if (search) {
      const rowText = row.join(" ").toLowerCase();
      if (!rowText.includes(search)) {
        continue;
      }
    }

    // Specific filters
    if (orderType && idxOrderType >= 0) {
      const val = String(row[idxOrderType] || "").trim();
      if (val.toLowerCase() !== orderType.toLowerCase()) continue;
    }
    if (customerName && idxCustomerName >= 0) {
      const val = String(row[idxCustomerName] || "").trim();
      if (val.toLowerCase() !== customerName.toLowerCase()) continue;
    }
    if (modelCode && idxModelCode >= 0) {
      const val = String(row[idxModelCode] || "").trim();
      if (val.toLowerCase() !== modelCode.toLowerCase()) continue;
    }
    if (pantoneCode && idxPantoneCode >= 0) {
      const val = String(row[idxPantoneCode] || "").trim();
      if (val.toLowerCase() !== pantoneCode.toLowerCase()) continue;
    }
    if (separator && idxSeparator >= 0) {
      const val = String(row[idxSeparator] || "").trim();
      if (val.toLowerCase() !== separator.toLowerCase()) continue;
    }

    // Filter Ship Date (range) - so sánh dạng số nguyên YYYYMMDD chính xác
    if (idxShipDate >= 0 && (shipDateFromNum || shipDateToNum)) {
      const valStr = String(row[idxShipDate] || "").trim();
      if (!valStr) {
        continue;
      }
      const rowDateNum = toShippingDateNumber_(valStr);
      if (!rowDateNum) {
        continue;
      }
      if (shipDateFromNum && rowDateNum < shipDateFromNum) continue;
      if (shipDateToNum && rowDateNum > shipDateToNum) continue;
    }

    matchedRows.push({
      sheetRow: i + 1,
      values: row
    });
  }

  const totalRows = matchedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  if (page > totalPages) page = totalPages;
  const start = (page - 1) * pageSize;
  const rows = matchedRows.slice(start, start + pageSize);

  return {
    status: true,
    data: {
      headers: headers,
      rows: rows,
      totalRows: totalRows,
      page: page,
      pageSize: pageSize,
      totalPages: totalPages
    }
  };
}

/**
 * ============================================================
 * UPDATE SHIPPING LIST ROWS
 * ============================================================
 */
function updateShippingListRows(
  sessionToken,
  changes
) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = updateSupabaseShippingListRows(sessionToken, changes);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase updateShippingListRows failed: " + (supaRes ? supaRes.message : ""));
    } catch (e) {
      Logger.log("Supabase error in updateShippingListRows (falling back to Sheets): " + e.message);
    }
  }

  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  if (!Array.isArray(changes) || changes.length === 0) {
    return {
      status: true,
      message: "Nothing to update."
    };
  }

  let sheet;
  try {
    sheet = getShippingSheet_();
  } catch (error) {
    return {
      status: false,
      code: "DATABASE_ERROR",
      message: error.message
    };
  }

  const headers = sheet
    .getRange(1, 1, 1, sheet.getLastColumn())
    .getDisplayValues()[0];

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    changes.forEach(function(change) {
      const rowNumber = Number(change.rowNumber);

      if (
        !Number.isInteger(rowNumber) ||
        rowNumber < 2 ||
        rowNumber > sheet.getMaxRows()
      ) {
        throw new Error("Invalid sheet row: " + rowNumber);
      }

      if (!Array.isArray(change.values)) {
        throw new Error("Invalid values for row " + rowNumber);
      }

      let values = normalizeShippingRow_(headers, change.values);
      values = calculateShippingComputedFields_(headers, values);

      sheet
        .getRange(rowNumber, 1, 1, headers.length)
        .setValues([values]);
    });

    SpreadsheetApp.flush();

    return {
      status: true,
      message: changes.length + " row(s) updated successfully."
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ============================================================
 * ADD SHIPPING LIST ROWS
 *
 * Stage default is 'SHIP'.
 * No. column is generated automatically.
 * ============================================================
 */
function addShippingListRows(sessionToken, rows) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = addSupabaseShippingListRows(sessionToken, rows);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase addShippingListRows failed: " + (supaRes ? supaRes.message : ""));
    } catch (e) {
      Logger.log("Supabase error in addShippingListRows (falling back to Sheets): " + e.message);
    }
  }

  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    return { status: true, message: "Nothing to add." };
  }

  let sheet;
  try {
    sheet = getShippingSheet_();
  } catch (error) {
    return {
      status: false,
      code: "DATABASE_ERROR",
      message: error.message
    };
  }

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];

  const lock = LockService.getScriptLock();
  const stageIdx = getShippingColumnIndex_(headers, 'STAGE');
  const orderTypeIdx = getShippingColumnIndex_(headers, 'ORDER TYPE');
  const divisionIdx = getShippingColumnIndex_(headers, 'DIVISION');

  lock.waitLock(30000);
  try {
    let nextNo = getNextShippingNo_(sheet);
    const output = [];

    rows.forEach(function(row) {
      let normalized = normalizeShippingRow_(headers, row);

      // Default STAGE to SHIP if empty
      if (stageIdx >= 0) {
        const curStage = String(normalized[stageIdx] || '').trim();
        if (!curStage) {
          normalized[stageIdx] = 'SHIP';
        }
      }

      // Default ORDER TYPE to Normal if empty
      if (orderTypeIdx >= 0) {
        const curType = String(normalized[orderTypeIdx] || '').trim();
        if (!curType) {
          normalized[orderTypeIdx] = 'Normal';
        }
      }

      // Default DIVISION to IP if empty
      if (divisionIdx >= 0) {
        const curDiv = String(normalized[divisionIdx] || '').trim();
        if (!curDiv) {
          normalized[divisionIdx] = 'IP';
        }
      }

      normalized = calculateShippingComputedFields_(headers, normalized);
      normalized[0] = nextNo++;
      output.push(normalized);
    });

    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, output.length, headers.length).setValues(output);
    SpreadsheetApp.flush();

    return { status: true, message: output.length + " item(s) added to Shipping List successfully." };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ============================================================
 * DELETE SHIPPING LIST ROWS
 * ============================================================
 */
function deleteShippingListRows(
  sessionToken,
  rowNumbers
) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = deleteSupabaseShippingListRows(sessionToken, rowNumbers);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase deleteShippingListRows failed: " + (supaRes ? supaRes.message : ""));
    } catch (e) {
      Logger.log("Supabase error in deleteShippingListRows (falling back to Sheets): " + e.message);
    }
  }

  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  if (!Array.isArray(rowNumbers) || rowNumbers.length === 0) {
    return {
      status: true,
      message: "Nothing to delete."
    };
  }

  let sheet;
  try {
    sheet = getShippingSheet_();
  } catch (error) {
    return {
      status: false,
      code: "DATABASE_ERROR",
      message: error.message
    };
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const rows = rowNumbers
      .map(Number)
      .filter(function(row) {
        return (
          Number.isInteger(row) &&
          row >= 2 &&
          row <= sheet.getMaxRows()
        );
      })
      .filter(function(row, index, array) {
        return array.indexOf(row) === index;
      })
      .sort(function(a, b) {
        return b - a;
      });

    rows.forEach(function(rowNumber) {
      sheet.deleteRow(rowNumber);
    });

    SpreadsheetApp.flush();

    return {
      status: true,
      message: rows.length + " row(s) deleted successfully."
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * ============================================================
 * GET NEXT SHIPPING NUMBER
 * ============================================================
 */
function getNextShippingNo_(sheet) {
  if (sheet.getLastRow() <= 1) {
    return 1;
  }

  const values = sheet
    .getRange(2, 1, sheet.getLastRow() - 1, 1)
    .getValues();

  let maxNo = 0;
  values.forEach(function(row) {
    const n = Number(row[0]);
    if (!isNaN(n) && n > maxNo) {
      maxNo = n;
    }
  });

  return maxNo + 1;
}

/**
 * ============================================================
 * NORMALIZE ROW
 * ============================================================
 */
function normalizeShippingRow_(headers, row) {
  const result = [];
  for (let i = 0; i < headers.length; i++) {
    const header = String(headers[i] || "").trim().toUpperCase();
    let value = row[i] !== undefined && row[i] !== null ? String(row[i]) : "";

    // Remove line breaks and tabs
    value = value.replace(/[\n\r\t]/g, '');

    // Number columns
    if (isShippingNumberColumn_(header)) {
      const cleanVal = String(value || '').replace(/,/g, "").trim();
      if (cleanVal === '-' || cleanVal === '0' || cleanVal === '') {
        result.push('-');
        continue;
      }
      const numberValue = Number(cleanVal);
      result.push(isNaN(numberValue) ? value : numberValue);
      continue;
    }

    // Date columns
    if (isShippingDateColumn_(header)) {
      const parsed = parseShippingDate_(value);
      if (parsed && parsed instanceof Date && !isNaN(parsed.getTime())) {
        const year = parsed.getFullYear();
        const month = String(parsed.getMonth() + 1).padStart(2, '0');
        const day = String(parsed.getDate()).padStart(2, '0');
        result.push(`${year}/${month}/${day}`);
      } else {
        result.push(value);
      }
      continue;
    }

    // Customer Name column: trim only, keep internal spaces
    if (header === 'CUSTOMER NAME') {
      result.push(value.trim());
      continue;
    }

    // Clean spaces columns
    if (isShippingCleanSpacesColumn_(header)) {
      value = value.replace(/\s/g, '');
      result.push(value);
      continue;
    }

    // Default: trim
    result.push(value.trim());
  }
  return result;
}

/**
 * Number column detector
 */
function isShippingNumberColumn_(header) {
  const h = String(header || '').trim().toUpperCase();
  return (
    h === "NO ." ||
    h === "NO." ||
    h === "NO" ||
    h === "TOTAL" ||
    /^SIZE\s*\d+(\.\d+)?$/i.test(h) ||
    /^(1[0-5]|[1-9])(\.5)?$/.test(h)
  );
}

/**
 * Date column detector
 */
function isShippingDateColumn_(header) {
  const h = String(header || '').trim().toUpperCase();
  return (
    h === 'ETD(1)' ||
    h === 'ETD (1)' ||
    h === 'ETD(2)' ||
    h === 'ETD (2)' ||
    h === 'ETD(3)' ||
    h === 'ETD (3)' ||
    h === 'FIXED ETD' ||
    h === 'ORDER DATE' ||
    h === 'SHIP DATE' ||
    h === 'SHIPPING DATE' ||
    h === 'SHIP_DATE' ||
    h === 'ETD'
  );
}

function isShippingCleanSpacesColumn_(header) {
  const h = header.trim().toUpperCase();
  if (/^SIZE\s*\d+(\.\d+)?$/i.test(h) || /^(1[0-5]|[1-9])(\.5)?$/.test(h)) {
    return true;
  }
  const cleanHeaders = [
    'ORDER TYPE',
    'DIVISION',
    'IP',
    'STAGE',
    'CUSTOMER PO NUMBER',
    'MODEL CODE',
    'PANTONE CODE',
    'SEPARATOR',
    'PAYMENT CODE'
  ];
  return cleanHeaders.indexOf(h) !== -1;
}

function calculateShippingComputedFields_(headers, row) {
  const getCol = function(name) {
    const target = String(name || '').trim().toUpperCase();
    return headers.findIndex(function(header) {
      return String(header || '').trim().toUpperCase() === target;
    });
  };

  /*
   * TOTAL
   */
  const totalCol = getCol('TOTAL');
  if (totalCol >= 0) {
    let total = 0;
    headers.forEach(function(header, col) {
      const h = String(header || '').trim().toUpperCase();
      if (/^SIZE\s*\d+(\.\d+)?$/i.test(h) || (totalCol >= 0 && col > totalCol && col <= totalCol + 29)) {
        const raw = String(row[col] ?? '').replace(/,/g, '').trim();
        if (raw === '-' || raw === '') return;
        const number = Number(raw);
        if (!isNaN(number) && number > 0) {
          total += number;
        }
      }
    });
    row[totalCol] = total === 0 ? '-' : total;
  }

  return row;
}

function parseShippingDate_(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  let match;

  // yyyy-mm-dd
  match = String(value).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  // yyyy/mm/dd
  match = String(value).match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (match) {
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  }

  // dd/mm/yyyy
  match = String(value).match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (match) {
    return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  }

  // dd-mm-yyyy
  match = String(value).match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
  if (match) {
    return new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  }

  const parsed = new Date(value);
  if (!isNaN(parsed.getTime())) return parsed;

  return null;
}

/**
 * Chuyển đổi mọi định dạng ngày thành số nguyên YYYYMMDD để so sánh chính xác tuyệt đối
 */
function toShippingDateNumber_(val) {
  if (!val) return null;
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    return val.getFullYear() * 10000 + (val.getMonth() + 1) * 100 + val.getDate();
  }
  const s = String(val).trim();
  if (!s) return null;

  // 1. YYYY-MM-DD, YYYY/MM/DD, YYYY.MM.DD
  let match = s.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    return y * 10000 + m * 100 + d;
  }

  // 2. DD/MM/YYYY, DD-MM-YYYY, DD.MM.YYYY (hoặc MM/DD/YYYY nếu part2 > 12)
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

  // 3. Fallback dùng Date
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return parsed.getFullYear() * 10000 + (parsed.getMonth() + 1) * 100 + parsed.getDate();
  }

  return null;
}

function generateShippingPlanningCode_(headers, row, shortNameMap) {
  const idx = function(name) {
    const target = String(name || '').trim().toUpperCase();
    return headers.findIndex(h => String(h || '').trim().toUpperCase() === target);
  };

  const modelIdx = idx('MODEL CODE');
  const pantoneIdx = idx('PANTONE CODE');
  const separatorIdx = idx('SEPARATOR');
  const fixedETDIdx = idx('FIXED ETD');
  const customerIdx = idx('CUSTOMER NAME');
  const orderTypeIdx = idx('ORDER TYPE');
  const planningIdx = idx('PLANNING CODE');

  if (planningIdx < 0) return null;
  if (row[planningIdx] && String(row[planningIdx]).trim() !== '') return null;

  if (modelIdx < 0 || pantoneIdx < 0 || fixedETDIdx < 0 || customerIdx < 0 || orderTypeIdx < 0) return null;

  let model = String(row[modelIdx] || '').trim();
  let pantone = String(row[pantoneIdx] || '').trim();
  let separator = String(row[separatorIdx] || '').trim();
  let fixedETD = String(row[fixedETDIdx] || '').trim();
  let customer = String(row[customerIdx] || '').trim();
  let orderType = String(row[orderTypeIdx] || '').trim();

  if (!model || !pantone || !fixedETD || !customer || !orderType) return null;

  // 1. Process Model (strip prefix ON and special chars)
  let processedModel = model;
  if (model.toUpperCase().startsWith('ON')) {
    processedModel = model.substring(2);
  }
  processedModel = processedModel.replace(/[^a-zA-Z0-9]/g, '');

  // 2. Process Separator
  let processedSeparator = separator.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

  // 3. Process Pantone
  let processedPantone = pantone.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

  // 4. Process Fixed ETD -> mmdd and short year
  let etdMMDD = '';
  let shortYear = '';
  if (fixedETD) {
    const parts = fixedETD.split(/[\/-]/);
    if (parts.length === 3) {
      const year = parts[0];
      const month = parts[1].padStart(2, '0');
      const day = parts[2].padStart(2, '0');
      shortYear = year.slice(-2);
      etdMMDD = month + day;
    }
  }

  // 5. Customer Short Name
  let shortName = '';
  if (customer) {
    const upperCustomer = customer.toUpperCase();
    let foundShort = shortNameMap ? shortNameMap[upperCustomer] : null;
    if (!foundShort) {
      return null;
    }
    shortName = foundShort;
  }

  let planningCode = '';
  planningCode += processedModel;
  if (processedSeparator) {
    planningCode += processedSeparator;
  }
  planningCode += processedPantone;
  planningCode += etdMMDD;
  planningCode += shortName;
  planningCode += '/' + orderType.toUpperCase();
  planningCode += '-' + shortYear;

  return planningCode;
}

/**
 * ============================================================
 * GET SHIPPING LIST MAPPING
 * Reads from ERP_SYSTEM MAPPING sheet
 * ============================================================
 */
function getShippingListMapping(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  // TỐI ƯU SUPABASE: Đọc master_mapping từ Supabase nếu khả dụng
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const sbData = getSupabaseMappingAllData(sessionToken);
      if (sbData && sbData.status && sbData.data) {
        const d = sbData.data;
        const mapping = {
          pantoneCode: (d.pantone || []).map(it => it.code).filter(Boolean),
          modelCode: (d.model || []).map(it => it.code).filter(Boolean),
          customerName: (d.customer || []).map(it => it.name).filter(Boolean),
          separator: (d.separator || []).map(it => it.code).filter(Boolean),
          orderType: (d.orderType || []).map(it => it.code).filter(Boolean),
          division: (d.division || []).map(it => it.code).filter(Boolean),
          stage: (d.stage || []).map(it => it.code).filter(Boolean),
          divide: (d.divide || []).map(it => it.code).filter(Boolean),
          sequence: (d.sequence || []).map(it => it.code).filter(Boolean),
          shortNameMap: {}
        };
        (d.customer || []).forEach(function(c) {
          if (c.name && c.shortName) {
            mapping.shortNameMap[String(c.name).toUpperCase().trim()] = String(c.shortName).trim();
          }
        });
        if (mapping.customerName.length > 0 || mapping.modelCode.length > 0) {
          return { status: true, data: mapping };
        }
      }
    } catch(err) {
      Logger.log("getShippingListMapping Supabase note, fallback to sheet: " + err.message);
    }
  }

  let sheet;
  try {
    sheet = getDataSheet("ERP_SYSTEM", "MAPPING");
  } catch (error) {
    return {
      status: false,
      code: "DATABASE_ERROR",
      message: error.message
    };
  }

  if (!sheet) {
    return {
      status: false,
      code: "SHEET_NOT_FOUND",
      message: "MAPPING sheet was not found."
    };
  }

  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return {
      status: true,
      data: {
        pantoneCode: [],
        modelCode: [],
        customerName: [],
        separator: [],
        orderType: [],
        division: [],
        stage: [],
        divide: [],
        sequence: [],
        shortNameMap: {}
      }
    };
  }

  const values = sheet.getRange(2, 1, lastRow - 1, 16).getDisplayValues();

  const mapping = {
    pantoneCode: [],
    modelCode: [],
    customerName: [],
    separator: [],
    orderType: [],
    division: [],
    stage: [],
    divide: [],
    sequence: [],
    shortNameMap: {}
  };

  values.forEach(function(row) {
    addUniqueMappingValue_(mapping.pantoneCode, row[0]);
    addUniqueMappingValue_(mapping.modelCode, row[1]);
    addUniqueMappingValue_(mapping.customerName, row[2]);
    addUniqueMappingValue_(mapping.separator, row[4]);
    addUniqueMappingValue_(mapping.orderType, row[6]);
    addUniqueMappingValue_(mapping.division, row[8]);
    addUniqueMappingValue_(mapping.stage, row[9]);
    addUniqueMappingValue_(mapping.divide, row[11]);
    addUniqueMappingValue_(mapping.sequence, row[15]);

    const customerName = String(row[2] || '').trim();
    const shortName = String(row[3] || '').trim();
    if (customerName && shortName) {
      mapping.shortNameMap[customerName.toUpperCase()] = shortName;
    }
  });

  addUniqueMappingValue_(mapping.stage, 'SHIP');
  addUniqueMappingValue_(mapping.division, 'IP');
  addUniqueMappingValue_(mapping.orderType, 'Normal');

  return {
    status: true,
    data: mapping
  };
}

function getShippingColumnIndex_(headers, columnName) {
  const target = columnName.trim().toUpperCase();
  for (let i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim().toUpperCase() === target) {
      return i;
    }
  }
  // Fallbacks for aliases
  if (target === 'DIVISION') {
    for (let i = 0; i < headers.length; i++) {
      if (String(headers[i]).trim().toUpperCase() === 'IP') return i;
    }
  }
  if (target === 'SHIP DATE') {
    for (let i = 0; i < headers.length; i++) {
      const h = String(headers[i]).trim().toUpperCase();
      if (h === 'SHIPPING DATE' || h === 'SHIP_DATE' || h === 'ORDER DATE') return i;
    }
  }
  return -1;
}

function addUniqueMappingValue_(array, value) {
  value = String(value === undefined || value === null ? "" : value).trim();
  if (!value) return;
  if (array.indexOf(value) === -1) {
    array.push(value);
  }
}

/**
 * ============================================================
 * VALIDATE SHIPPING AGAINST ORDER LIST
 *
 * Rules:
 * 1. Customer PO Number must exist in ORDER_LIST.
 * 2. Order combination (8 fields: Order Type - Division/IP - Customer PO -
 *    Customer Name - Model Code - Pantone Code - Separator - Payment Code)
 *    must exist in ORDER_LIST.
 * 3. Size quantities for each size (1 -> 15) must not exceed
 *    the ordered quantity in ORDER_LIST.
 * ============================================================
 */
function normalizeSizeHeader_(header) {
  if (!header) return null;
  const str = String(header).trim().toUpperCase();
  const m = str.match(/^(?:SIZE\s*)?(\d+(\.\d+)?)$/i);
  if (m) {
    const num = parseFloat(m[1]);
    if (!isNaN(num) && num >= 1 && num <= 15 && (num * 10) % 5 === 0) {
      return String(num);
    }
  }
  return null;
}

function normalizeOrderKeyPart_(val) {
  return String(val ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
}

function normalizeSeparatorKeyPart_(val) {
  const s = normalizeOrderKeyPart_(val);
  if (s === '-' || s === '--' || s === 'NONE' || s === 'N/A' || s === 'NA') return '';
  return s;
}

function buildOrderBalanceSpecKey_(poNumber, customerName, modelCode, pantoneCode, separator) {
  return [
    normalizeOrderKeyPart_(poNumber),
    normalizeOrderKeyPart_(customerName),
    normalizeOrderKeyPart_(modelCode),
    normalizeOrderKeyPart_(pantoneCode),
    normalizeSeparatorKeyPart_(separator)
  ].join('__||__');
}

function buildOrderTupleKey_(orderType, division, poNumber, customerName, modelCode, pantoneCode, separator, paymentCode) {
  return [
    normalizeOrderKeyPart_(orderType),
    normalizeOrderKeyPart_(division),
    normalizeOrderKeyPart_(poNumber),
    normalizeOrderKeyPart_(customerName),
    normalizeOrderKeyPart_(modelCode),
    normalizeOrderKeyPart_(pantoneCode),
    normalizeOrderKeyPart_(separator),
    normalizeOrderKeyPart_(paymentCode)
  ].join('__||__');
}

function validateShippingAgainstOrders(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  if (!payload || !payload.rows || !payload.rows.length) {
    return {
      status: true,
      valid: true,
      errors: []
    };
  }

  // 1. Lấy dữ liệu ORDER_LIST & SHIPPED_LIST (Ưu tiên song song từ Supabase)
  let orderData = null;
  let shippedData = null;
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      if (typeof getAllSupabaseOrderAndShippingRowsParallel === 'function') {
        const parallelData = getAllSupabaseOrderAndShippingRowsParallel();
        orderData = parallelData.orderRows;
        shippedData = parallelData.shippingRows;
      } else {
        orderData = getAllSupabaseOrderRows();
      }
    } catch (e) {
      Logger.log("validateShippingAgainstOrders Supabase error: " + e.message);
      orderData = null;
      shippedData = null;
    }
  }

  if (!orderData) {
    let orderSheet;
    try {
      orderSheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
    } catch (error) {
      return {
        status: false,
        code: "DATABASE_ERROR",
        message: "Cannot read ORDER_LIST: " + error.message
      };
    }
    orderData = orderSheet.getDataRange().getDisplayValues();
  }

  if (!orderData || orderData.length < 2) {
    return {
      status: false,
      code: "NO_ORDERS",
      message: "ORDER_LIST is empty. Cannot validate shipping items."
    };
  }

  const orderHeaders = orderData[0];
  const oIdxOrderType = getShippingColumnIndex_(orderHeaders, 'ORDER TYPE');
  let oIdxDivision = getShippingColumnIndex_(orderHeaders, 'DIVISION');
  if (oIdxDivision < 0) oIdxDivision = getShippingColumnIndex_(orderHeaders, 'IP');
  let oIdxPO = getShippingColumnIndex_(orderHeaders, 'CUSTOMER PO NUMBER');
  if (oIdxPO < 0) oIdxPO = getShippingColumnIndex_(orderHeaders, 'PO NUMBER');
  if (oIdxPO < 0) oIdxPO = getShippingColumnIndex_(orderHeaders, 'PO');
  const oIdxCustomer = getShippingColumnIndex_(orderHeaders, 'CUSTOMER NAME');
  const oIdxModel = getShippingColumnIndex_(orderHeaders, 'MODEL CODE');
  const oIdxPantone = getShippingColumnIndex_(orderHeaders, 'PANTONE CODE');
  const oIdxSeparator = getShippingColumnIndex_(orderHeaders, 'SEPARATOR');
  const oIdxPayment = getShippingColumnIndex_(orderHeaders, 'PAYMENT CODE');

  // Map size -> index trong ORDER_LIST
  const orderSizeCols = {};
  for (let c = 0; c < orderHeaders.length; c++) {
    const sNorm = normalizeSizeHeader_(orderHeaders[c]);
    if (sNorm) {
      orderSizeCols[sNorm] = c;
    }
  }

  // Cấu trúc tra cứu Order List:
  // existingPOs: tập hợp các Customer PO
  // ordersByPO: poNorm -> Array<{ customer, customerRaw, model, modelRaw, pantone, pantoneRaw, separator, quantitiesBySize }>
  const existingPOs = new Set();
  const ordersByPO = new Map();
  const ordersMap = new Map();

  for (let r = 1; r < orderData.length; r++) {
    const oRow = orderData[r];
    const poRaw = oIdxPO >= 0 ? String(oRow[oIdxPO] || '').trim() : '';
    const poNorm = normalizeOrderKeyPart_(poRaw);
    if (!poNorm) continue;

    existingPOs.add(poNorm);

    const custRaw = oIdxCustomer >= 0 ? String(oRow[oIdxCustomer] || '').trim() : '';
    const custNorm = normalizeOrderKeyPart_(custRaw);

    const modelRaw = oIdxModel >= 0 ? String(oRow[oIdxModel] || '').trim() : '';
    const modelNorm = normalizeOrderKeyPart_(modelRaw);

    const pantoneRaw = oIdxPantone >= 0 ? String(oRow[oIdxPantone] || '').trim() : '';
    const pantoneNorm = normalizeOrderKeyPart_(pantoneRaw);

    const sepRaw = oIdxSeparator >= 0 ? String(oRow[oIdxSeparator] || '').trim() : '';
    const sepNorm = normalizeOrderKeyPart_(sepRaw);

    if (!ordersByPO.has(poNorm)) {
      ordersByPO.set(poNorm, []);
    }

    const oKey = buildOrderBalanceSpecKey_(
      poRaw,
      custRaw,
      modelRaw,
      pantoneRaw,
      sepRaw
    );

    let orderRec = ordersMap.get(oKey);
    if (!orderRec) {
      orderRec = {
        po: poNorm,
        poRaw: poRaw,
        customer: custNorm,
        customerRaw: custRaw,
        model: modelNorm,
        modelRaw: modelRaw,
        pantone: pantoneNorm,
        pantoneRaw: pantoneRaw,
        separator: sepNorm,
        separatorRaw: sepRaw,
        quantitiesBySize: {}
      };
      ordersMap.set(oKey, orderRec);
      ordersByPO.get(poNorm).push(orderRec);
    }

    for (const sNorm in orderSizeCols) {
      const c = orderSizeCols[sNorm];
      const valStr = String(oRow[c] ?? '').replace(/,/g, '').trim();
      const val = (valStr === '-' || valStr === '') ? 0 : (Number(valStr) || 0);
      orderRec.quantitiesBySize[sNorm] = (orderRec.quantitiesBySize[sNorm] || 0) + val;
    }
  }

  // Shipping headers từ client payload
  const shippingHeaders = payload.headers || [];
  const sIdxOrderType = getShippingColumnIndex_(shippingHeaders, 'ORDER TYPE');
  let sIdxDivision = getShippingColumnIndex_(shippingHeaders, 'DIVISION');
  if (sIdxDivision < 0) sIdxDivision = getShippingColumnIndex_(shippingHeaders, 'IP');
  let sIdxPO = getShippingColumnIndex_(shippingHeaders, 'CUSTOMER PO NUMBER');
  if (sIdxPO < 0) sIdxPO = getShippingColumnIndex_(shippingHeaders, 'PO NUMBER');
  if (sIdxPO < 0) sIdxPO = getShippingColumnIndex_(shippingHeaders, 'PO');
  const sIdxCustomer = getShippingColumnIndex_(shippingHeaders, 'CUSTOMER NAME');
  const sIdxModel = getShippingColumnIndex_(shippingHeaders, 'MODEL CODE');
  const sIdxPantone = getShippingColumnIndex_(shippingHeaders, 'PANTONE CODE');
  const sIdxSeparator = getShippingColumnIndex_(shippingHeaders, 'SEPARATOR');
  const sIdxPayment = getShippingColumnIndex_(shippingHeaders, 'PAYMENT CODE');

  const shipSizeCols = {};
  for (let c = 0; c < shippingHeaders.length; c++) {
    const sNorm = normalizeSizeHeader_(shippingHeaders[c]);
    if (sNorm) {
      shipSizeCols[sNorm] = c;
    }
  }

  // 2. Lấy dữ liệu SHIPPED_LIST hiện có để cộng dồn số lượng đã xuất
  const existingShippedMap = new Map();
  try {
    if (!shippedData) {
      if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
        try {
          shippedData = getAllSupabaseShippingRows();
        } catch (e) {
          shippedData = null;
        }
      }
    }
    if (!shippedData) {
      const shippedSheet = getDataSheet("ERP_MASTER", "SHIPPED_LIST");
      shippedData = shippedSheet ? shippedSheet.getDataRange().getDisplayValues() : [];
    }

    if (shippedData && shippedData.length > 1) {
      const shHeaders = shippedData[0];
      const shIdxOrderType = getShippingColumnIndex_(shHeaders, 'ORDER TYPE');
      let shIdxDivision = getShippingColumnIndex_(shHeaders, 'DIVISION');
      if (shIdxDivision < 0) shIdxDivision = getShippingColumnIndex_(shHeaders, 'IP');
      let shIdxPO = getShippingColumnIndex_(shHeaders, 'CUSTOMER PO NUMBER');
      if (shIdxPO < 0) shIdxPO = getShippingColumnIndex_(shHeaders, 'PO NUMBER');
      if (shIdxPO < 0) shIdxPO = getShippingColumnIndex_(shHeaders, 'PO');
      const shIdxCustomer = getShippingColumnIndex_(shHeaders, 'CUSTOMER NAME');
      const shIdxModel = getShippingColumnIndex_(shHeaders, 'MODEL CODE');
      const shIdxPantone = getShippingColumnIndex_(shHeaders, 'PANTONE CODE');
      const shIdxSeparator = getShippingColumnIndex_(shHeaders, 'SEPARATOR');
      const shIdxPayment = getShippingColumnIndex_(shHeaders, 'PAYMENT CODE');

      const shSizeCols = {};
      for (let c = 0; c < shHeaders.length; c++) {
        const sNorm = normalizeSizeHeader_(shHeaders[c]);
        if (sNorm) shSizeCols[sNorm] = c;
      }

      const updatedSheetRows = new Set();
      payload.rows.forEach(function(r) {
        if (!r.isNew && r.sheetRow) {
          updatedSheetRows.add(Number(r.sheetRow));
        }
      });

      for (let r = 1; r < shippedData.length; r++) {
        const sheetRowNum = r + 1;
        if (updatedSheetRows.has(sheetRowNum)) continue;

        const row = shippedData[r];
        const key = buildOrderBalanceSpecKey_(
          shIdxPO >= 0 ? row[shIdxPO] : '',
          shIdxCustomer >= 0 ? row[shIdxCustomer] : '',
          shIdxModel >= 0 ? row[shIdxModel] : '',
          shIdxPantone >= 0 ? row[shIdxPantone] : '',
          shIdxSeparator >= 0 ? row[shIdxSeparator] : ''
        );

        if (!existingShippedMap.has(key)) {
          existingShippedMap.set(key, {});
        }
        const rec = existingShippedMap.get(key);
        for (const sNorm in shSizeCols) {
          const c = shSizeCols[sNorm];
          const valStr = String(row[c] ?? '').replace(/,/g, '').trim();
          const val = (valStr === '-' || valStr === '') ? 0 : (Number(valStr) || 0);
          rec[sNorm] = (rec[sNorm] || 0) + val;
        }
      }
    }
  } catch (err) {
    Logger.log("Notice: could not read existing SHIPPED_LIST: " + err.message);
  }

  // 3. Tiến hành kiểm tra chi tiết từng dòng xuất hàng
  const errors = [];
  const batchShippedMap = new Map();

  payload.rows.forEach(function(item) {
    const rowId = item.rowId;
    const isNew = item.isNew;
    const newRowIndex = item.newRowIndex;
    const sheetRow = item.sheetRow;
    const values = item.values || [];

    const poRaw = sIdxPO >= 0 ? String(values[sIdxPO] || '').trim() : '';
    const poNorm = normalizeOrderKeyPart_(poRaw);

    const custRaw = sIdxCustomer >= 0 ? String(values[sIdxCustomer] || '').trim() : '';
    const custNorm = normalizeOrderKeyPart_(custRaw);

    const modelRaw = sIdxModel >= 0 ? String(values[sIdxModel] || '').trim() : '';
    const modelNorm = normalizeOrderKeyPart_(modelRaw);

    const pantoneRaw = sIdxPantone >= 0 ? String(values[sIdxPantone] || '').trim() : '';
    const pantoneNorm = normalizeOrderKeyPart_(pantoneRaw);

    const sepRaw = sIdxSeparator >= 0 ? String(values[sIdxSeparator] || '').trim() : '';
    const sepNorm = normalizeOrderKeyPart_(sepRaw);

    // BƯỚC 1: Kiểm tra Customer PO Number
    if (!poNorm) {
      errors.push({
        rowId: rowId,
        sheetRow: sheetRow,
        newRowIndex: newRowIndex,
        isNew: isNew,
        colIndex: sIdxPO,
        header: 'CUSTOMER PO NUMBER',
        code: 'PO_REQUIRED',
        type: 'PO_REQUIRED',
        message: 'Vui lòng nhập Customer PO Number!'
      });
      return;
    }

    if (!existingPOs.has(poNorm)) {
      errors.push({
        rowId: rowId,
        sheetRow: sheetRow,
        newRowIndex: newRowIndex,
        isNew: isNew,
        colIndex: sIdxPO,
        header: 'CUSTOMER PO NUMBER',
        code: 'PO_NOT_FOUND',
        type: 'PO_NOT_FOUND',
        params: { po: poRaw },
        message: 'Customer PO Number "' + poRaw + '" không tồn tại trong Order List!'
      });
      return;
    }

    // BƯỚC 2: PO có tồn tại -> Kiểm tra chi tiết Customer Name, Model Code, Pantone Code đối chiếu theo PO
    const poOrders = ordersByPO.get(poNorm) || [];
    let rowHasMismatch = false;

    // A. Kiểm tra Customer Name
    const hasCustomer = poOrders.some(function(o) {
      return !custNorm || o.customer === custNorm;
    });
    if (!hasCustomer && sIdxCustomer >= 0) {
      errors.push({
        rowId: rowId,
        sheetRow: sheetRow,
        newRowIndex: newRowIndex,
        isNew: isNew,
        colIndex: sIdxCustomer,
        header: 'CUSTOMER NAME',
        code: 'CUSTOMER_MISMATCH',
        type: 'CUSTOMER_MISMATCH',
        params: { customer: custRaw, po: poRaw },
        message: 'Tên khách hàng "' + custRaw + '" không khớp với PO "' + poRaw + '" trong Order List!'
      });
      rowHasMismatch = true;
    }

    // B. Kiểm tra Model Code
    const hasModel = poOrders.some(function(o) {
      return !modelNorm || o.model === modelNorm;
    });
    if (!hasModel && sIdxModel >= 0) {
      errors.push({
        rowId: rowId,
        sheetRow: sheetRow,
        newRowIndex: newRowIndex,
        isNew: isNew,
        colIndex: sIdxModel,
        header: 'MODEL CODE',
        code: 'MODEL_MISMATCH',
        type: 'MODEL_MISMATCH',
        params: { model: modelRaw, po: poRaw },
        message: 'Model Code "' + modelRaw + '" không khớp với PO "' + poRaw + '" trong Order List!'
      });
      rowHasMismatch = true;
    }

    // C. Kiểm tra Pantone Code
    const hasPantone = poOrders.some(function(o) {
      if (modelNorm && o.model !== modelNorm) return false;
      return !pantoneNorm || o.pantone === pantoneNorm;
    });
    if (!hasPantone && sIdxPantone >= 0) {
      errors.push({
        rowId: rowId,
        sheetRow: sheetRow,
        newRowIndex: newRowIndex,
        isNew: isNew,
        colIndex: sIdxPantone,
        header: 'PANTONE CODE',
        code: 'PANTONE_MISMATCH',
        type: 'PANTONE_MISMATCH',
        params: { pantone: pantoneRaw, po: poRaw, model: modelRaw },
        message: 'Pantone Code "' + pantoneRaw + '" không khớp với PO "' + poRaw + '" và Model "' + modelRaw + '" trong Order List!'
      });
      rowHasMismatch = true;
    }

    // D. Kiểm tra Separator
    const hasSeparator = poOrders.some(function(o) {
      if (custNorm && o.customer !== custNorm) return false;
      if (modelNorm && o.model !== modelNorm) return false;
      if (pantoneNorm && o.pantone !== pantoneNorm) return false;
      return !sepNorm || o.separator === sepNorm;
    });
    if (!hasSeparator && sIdxSeparator >= 0) {
      errors.push({
        rowId: rowId,
        sheetRow: sheetRow,
        newRowIndex: newRowIndex,
        isNew: isNew,
        colIndex: sIdxSeparator,
        header: 'SEPARATOR',
        code: 'SEPARATOR_MISMATCH',
        type: 'SEPARATOR_MISMATCH',
        params: { separator: sepRaw || '-', po: poRaw },
        message: 'Separator "' + (sepRaw || '-') + '" không khớp với PO "' + poRaw + '" trong Order List!'
      });
      rowHasMismatch = true;
    }

    // E. Kiểm tra kết hợp đầy đủ nếu cả 4 trường đơn lẻ đều khớp
    if (!rowHasMismatch) {
      const matchOrders = poOrders.filter(function(o) {
        if (custNorm && o.customer !== custNorm) return false;
        if (modelNorm && o.model !== modelNorm) return false;
        if (pantoneNorm && o.pantone !== pantoneNorm) return false;
        if (sepNorm && o.separator && o.separator !== sepNorm) return false;
        return true;
      });

      if (matchOrders.length === 0) {
        if (sIdxModel >= 0) {
          errors.push({
            rowId: rowId,
            sheetRow: sheetRow,
            newRowIndex: newRowIndex,
            isNew: isNew,
            colIndex: sIdxModel,
            header: 'MODEL CODE',
            code: 'ORDER_SPEC_NOT_FOUND',
            type: 'ORDER_SPEC_NOT_FOUND',
            params: { po: poRaw, customer: custRaw, model: modelRaw, pantone: pantoneRaw },
            message: 'Không tìm thấy đơn hàng kết hợp (PO: ' + poRaw + ', Khách: ' + custRaw + ', Model: ' + modelRaw + ', Pantone: ' + pantoneRaw + ') trong Order List!'
          });
        }
        if (sIdxPantone >= 0) {
          errors.push({
            rowId: rowId,
            sheetRow: sheetRow,
            newRowIndex: newRowIndex,
            isNew: isNew,
            colIndex: sIdxPantone,
            header: 'PANTONE CODE',
            code: 'ORDER_SPEC_NOT_FOUND',
            type: 'ORDER_SPEC_NOT_FOUND',
            params: { po: poRaw, customer: custRaw, model: modelRaw, pantone: pantoneRaw },
            message: 'Không tìm thấy đơn hàng kết hợp (PO: ' + poRaw + ', Khách: ' + custRaw + ', Model: ' + modelRaw + ', Pantone: ' + pantoneRaw + ') trong Order List!'
          });
        }
        return;
      }

      // E. Kiểm tra số lượng size xuất
      const oKey = buildOrderBalanceSpecKey_(
        poRaw,
        custRaw,
        modelRaw,
        pantoneRaw,
        sepRaw
      );

      const orderRec = ordersMap.get(oKey) || matchOrders[0];
      if (!batchShippedMap.has(oKey)) {
        batchShippedMap.set(oKey, {});
      }
      const bRec = batchShippedMap.get(oKey);
      const prevShippedRec = existingShippedMap.get(oKey) || {};

      for (const sNorm in shipSizeCols) {
        const colIdx = shipSizeCols[sNorm];
        const rawVal = String(values[colIdx] ?? '').replace(/,/g, '').trim();
        if (rawVal === '-' || rawVal === '') continue;
        const shipQty = Number(rawVal);
        if (isNaN(shipQty) || shipQty <= 0) continue;

        const orderQty = orderRec.quantitiesBySize[sNorm] || 0;
        const alreadyShipped = prevShippedRec[sNorm] || 0;
        const priorBatchShipped = bRec[sNorm] || 0;
        const totalShipped = alreadyShipped + priorBatchShipped + shipQty;

        if (totalShipped > orderQty) {
          const sizeName = shippingHeaders[colIdx] || sNorm;
          const remainingBalance = Math.max(0, orderQty - alreadyShipped - priorBatchShipped);
          errors.push({
            rowId: rowId,
            sheetRow: sheetRow,
            newRowIndex: newRowIndex,
            isNew: isNew,
            colIndex: colIdx,
            header: sizeName,
            code: 'QTY_EXCEEDED',
            type: 'SIZE_EXCEEDED',
            size: sNorm,
            shipQty: shipQty,
            remaining: remainingBalance,
            orderQty: orderQty,
            params: { size: sizeName, shipQty: shipQty, remaining: remainingBalance, qty: totalShipped, orderQty: orderQty },
            message: 'Số lượng xuất cho Size ' + sizeName + ' (' + shipQty + ') vượt quá số lượng còn lại (' + remainingBalance + ')!'
          });
        } else {
          bRec[sNorm] = priorBatchShipped + shipQty;
        }
      }
    }
  });

  return {
    status: true,
    valid: errors.length === 0,
    errors: errors
  };
}

/**
 * Lookup Period from Order List by (Customer PO, Model Code, Pantone Code, Separator).
 * Returns { status: true, period: 'YYYY-MM' } or { status: true, period: '' } when not found.
 */
function lookupOrderPeriodForShipping(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Your session has expired. Please login again." };
  }

  payload = payload || {};
  const po = normalizeOrderKeyPart_(payload.customerPo);
  const model = normalizeOrderKeyPart_(payload.modelCode);
  const pantone = normalizeOrderKeyPart_(payload.pantoneCode);
  const sep = normalizeSeparatorKeyPart_(payload.separator);

  if (!po || !model || !pantone) {
    return { status: true, period: "" };
  }

  try {
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled() && typeof supabaseFetch_ === 'function') {
      const q = [
        "select=customer_po,model_code,pantone_code,separator,period",
        "customer_po=ilike." + encodeURIComponent(po),
        "model_code=ilike." + encodeURIComponent(model),
        "pantone_code=ilike." + encodeURIComponent(pantone),
        "order=id.asc",
        "limit=20"
      ].join("&");
      const res = supabaseFetch_("/rest/v1/order_list?" + q);
      const rows = (res && Array.isArray(res.json)) ? res.json : [];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        if (
          normalizeOrderKeyPart_(r.customer_po) === po &&
          normalizeOrderKeyPart_(r.model_code) === model &&
          normalizeOrderKeyPart_(r.pantone_code) === pantone &&
          normalizeSeparatorKeyPart_(r.separator) === sep
        ) {
          const p = String(r.period || "").trim();
          if (p) return { status: true, period: p };
        }
      }
      return { status: true, period: "" };
    }

    // Fallback to Google Sheets ORDER_LIST
    const orderSheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
    const data = orderSheet.getDataRange().getDisplayValues();
    if (!data || data.length < 2) return { status: true, period: "" };
    const headers = data[0];
    const idxPo = getShippingColumnIndex_(headers, 'CUSTOMER PO NUMBER');
    const idxModel = getShippingColumnIndex_(headers, 'MODEL CODE');
    const idxPantone = getShippingColumnIndex_(headers, 'PANTONE CODE');
    const idxSep = getShippingColumnIndex_(headers, 'SEPARATOR');
    const idxPeriod = getShippingColumnIndex_(headers, 'PERIOD');
    if (idxPo < 0 || idxModel < 0 || idxPantone < 0 || idxPeriod < 0) return { status: true, period: "" };

    for (let i = 1; i < data.length; i++) {
      const r = data[i];
      if (
        normalizeOrderKeyPart_(r[idxPo]) === po &&
        normalizeOrderKeyPart_(r[idxModel]) === model &&
        normalizeOrderKeyPart_(r[idxPantone]) === pantone &&
        normalizeSeparatorKeyPart_(idxSep >= 0 ? r[idxSep] : "") === sep
      ) {
        const p = String(r[idxPeriod] || "").trim();
        if (p) return { status: true, period: p };
      }
    }
    return { status: true, period: "" };
  } catch (e) {
    Logger.log("lookupOrderPeriodForShipping error: " + e.message);
    return { status: true, period: "" };
  }
}



