/**
 * ============================================================
 * ORDER LIST SERVICE
 *
 * Database:
 *   ERP_MASTER
 *
 * Sheet:
 *   ORDER_LIST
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


/**
 * ============================================================
 * GET ORDER LIST
 *
 * Client:
 *   getOrderListData(sessionToken, page, pageSize, search)
 *
 * Return:
 * {
 *   status: true,
 *   data: {
 *      headers: [],
 *      rows: [],
 *      totalRows: 0,
 *      page: 1,
 *      pageSize: 40,
 *      totalPages: 1
 *   }
 * }
 * ============================================================
 */
function getOrderListData(
  sessionToken,
  page,
  pageSize,
  search,
  filters // thêm tham số filters
) {
  // Ưu tiên sử dụng Supabase nếu đã cấu hình
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = getSupabaseOrderListData(sessionToken, page, pageSize, search, filters);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase getOrderListData failed: " + (supaRes ? supaRes.message : ""));
    } catch (e) {
      Logger.log("Supabase error in getOrderList (falling back to Sheets): " + e.message);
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

  // Chuẩn hóa filters
  filters = filters || {};
  const orderType = String(filters.orderType || "").trim();
  const customerName = String(filters.customerName || "").trim();
  const modelCode = String(filters.modelCode || "").trim();
  const pantoneCode = String(filters.pantoneCode || "").trim();
  const separator = String(filters.separator || "").trim();
  const fixedETDFromNum = toOrderDateNumber_(filters.fixedETDFrom);
  const fixedETDToNum = toOrderDateNumber_(filters.fixedETDTo);
  const period = String(filters.period || "").trim();
  const orderDateFromNum = toOrderDateNumber_(filters.orderDateFrom);
  const orderDateToNum = toOrderDateNumber_(filters.orderDateTo);

  let sheet;
  try {
    sheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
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
  // Tìm index các cột cần filter
  const idxOrderType = getColumnIndex(headers, 'ORDER TYPE');
  const idxCustomerName = getColumnIndex(headers, 'CUSTOMER NAME');
  const idxModelCode = getColumnIndex(headers, 'MODEL CODE');
  const idxPantoneCode = getColumnIndex(headers, 'PANTONE CODE');
  const idxSeparator = getColumnIndex(headers, 'SEPARATOR');
  const idxFixedETD = getColumnIndex(headers, 'FIXED ETD');
  const idxPeriod = getColumnIndex(headers, 'PERIOD');
  const idxOrderDate = getColumnIndex(headers, 'ORDER DATE');

  const matchedRows = [];

  for (let i = 1; i < displayValues.length; i++) {
    const row = displayValues[i];

    // Áp dụng search (nếu có)
    if (search) {
      const rowText = row.join(" ").toLowerCase();
      if (!rowText.includes(search)) {
        continue;
      }
    }

    // Áp dụng filters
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
    if (period && idxPeriod >= 0) {
      const val = String(row[idxPeriod] || "").trim();
      if (val.toLowerCase() !== period.toLowerCase()) continue;
    }

    // Filter Fixed ETD (range)
    if (idxFixedETD >= 0 && (fixedETDFromNum || fixedETDToNum)) {
      const valStr = String(row[idxFixedETD] || "").trim();
      if (!valStr) continue;
      const dNum = toOrderDateNumber_(valStr);
      if (!dNum) continue;
      if (fixedETDFromNum && dNum < fixedETDFromNum) continue;
      if (fixedETDToNum && dNum > fixedETDToNum) continue;
    }

    // Filter Order Date (range)
    if (idxOrderDate >= 0 && (orderDateFromNum || orderDateToNum)) {
      const valStr = String(row[idxOrderDate] || "").trim();
      if (!valStr) continue;
      const dNum = toOrderDateNumber_(valStr);
      if (!dNum) continue;
      if (orderDateFromNum && dNum < orderDateFromNum) continue;
      if (orderDateToNum && dNum > orderDateToNum) continue;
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
 * UPDATE ORDER LIST ROWS
 *
 * changes = [
 *   {
 *     rowNumber: 2,
 *     values: [...]
 *   }
 * ]
 * ============================================================
 */
function updateOrderListRows(
  sessionToken,
  changes
) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = updateSupabaseOrderListRows(sessionToken, changes);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase updateOrderListRows failed: " + (supaRes ? supaRes.message : ""));
    } catch (e) {
      Logger.log("Supabase error in updateOrderListRows (falling back to Sheets): " + e.message);
    }
  }

  const session =
    validateSession(
      sessionToken
    );


  if (
    !session ||
    session.status !== true
  ) {

    return {
      status: false,
      code: "UNAUTHORIZED",
      message:
        "Your session has expired. Please login again."
    };

  }


  if (
    !Array.isArray(changes) ||
    changes.length === 0
  ) {

    return {
      status: true,
      message: "Nothing to update."
    };

  }


  const database =
    getDatabase(
      "ERP_MASTER"
    );


  const sheet =
    database.getSheetByName(
      "ORDER_LIST"
    );


  if (!sheet) {

    return {
      status: false,
      code: "SHEET_NOT_FOUND",
      message:
        "ORDER_LIST sheet was not found."
    };

  }


  const headers =
    sheet
      .getRange(
        1,
        1,
        1,
        sheet.getLastColumn()
      )
      .getDisplayValues()[0];


  const lock =
    LockService.getScriptLock();

  lock.waitLock(30000);

  try {
    const mappingResult = getOrderListMapping(sessionToken);
    let shortNameMap = {};
    if (mappingResult.status === true && mappingResult.data && mappingResult.data.shortNameMap) {
      shortNameMap = mappingResult.data.shortNameMap;
    }

    const orderTypeIdx = getColumnIndex(headers, 'ORDER TYPE');
    const poIdx = getColumnIndex(headers, 'CUSTOMER PO NUMBER');
    const planningIdx = getColumnIndex(headers, 'PLANNING CODE');

    changes.forEach(function(change) {
      const rowNumber =
        Number(
          change.rowNumber
        );

      if (
        !Number.isInteger(rowNumber) ||
        rowNumber < 2 ||
        rowNumber > sheet.getMaxRows()
      ) {
        throw new Error(
          "Invalid sheet row: " +
          rowNumber
        );
      }

      if (
        !Array.isArray(change.values)
      ) {
        throw new Error(
          "Invalid values for row " +
          rowNumber
        );
      }

      let values =
        normalizeOrderRow_(
          headers,
          change.values
        );

      values =
        calculateOrderComputedFields_(
          headers,
          values
        );

      // Nếu Customer PO Number chứa 'Loss' thì gán Order Type = 'LOSS'
      if (poIdx >= 0) {
        const poVal = String(values[poIdx] || '').trim();
        if (/loss/i.test(poVal) && orderTypeIdx >= 0) {
          values[orderTypeIdx] = 'LOSS';
        }
      }

      // Tạo lại Planning Code khi lưu
      if (planningIdx >= 0) {
        const planningCode = generatePlanningCode_(headers, values, shortNameMap, true);
        if (planningCode) {
          values[planningIdx] = planningCode;
        }
      }

      sheet
        .getRange(
          rowNumber,
          1,
          1,
          headers.length
        )
        .setValues([
          values
        ]);

    });

    SpreadsheetApp.flush();


    return {

      status: true,

      message:
        changes.length +
        " row(s) updated successfully."

    };


  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * ADD ORDER LIST ROWS
 *
 * rows = [
 *   [...],
 *   [...]
 * ]
 *
 * No. column is generated automatically.
 * ============================================================
 */
function addOrderListRows(sessionToken, rows) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = addSupabaseOrderListRows(sessionToken, rows);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase addOrderListRows failed: " + (supaRes ? supaRes.message : ""));
    } catch (e) {
      Logger.log("Supabase error in addOrderListRows (falling back to Sheets): " + e.message);
    }
  }
  console.log('=== START addOrderListRows ===');
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    console.log('Session invalid');
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    console.log('No rows to add');
    return { status: true, message: "Nothing to add." };
  }

  const database = getDatabase("ERP_MASTER");
  const sheet = database.getSheetByName("ORDER_LIST");
  if (!sheet) {
    console.log('Sheet not found');
    return { status: false, code: "SHEET_NOT_FOUND", message: "ORDER_LIST sheet not found." };
  }

  const headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getDisplayValues()[0];
  console.log('Headers:', headers);

  const lock = LockService.getScriptLock();
  const mappingResult = getOrderListMapping(sessionToken);
  let shortNameMap = {};
  if (mappingResult.status === true && mappingResult.data && mappingResult.data.shortNameMap) {
    shortNameMap = mappingResult.data.shortNameMap;
  }
  console.log('shortNameMap keys:', Object.keys(shortNameMap));

  const modelIdx = getColumnIndex(headers, 'MODEL CODE');
  const pantoneIdx = getColumnIndex(headers, 'PANTONE CODE');
  const fixedETDIdx = getColumnIndex(headers, 'FIXED ETD');
  const customerIdx = getColumnIndex(headers, 'CUSTOMER NAME');
  const orderTypeIdx = getColumnIndex(headers, 'ORDER TYPE');
  const planningIdx = getColumnIndex(headers, 'PLANNING CODE');
  const poIdx = getColumnIndex(headers, 'CUSTOMER PO NUMBER');

  console.log('Indexes - model:', modelIdx, 'pantone:', pantoneIdx, 'fixedETD:', fixedETDIdx, 'customer:', customerIdx, 'orderType:', orderTypeIdx, 'planning:', planningIdx, 'po:', poIdx);

  lock.waitLock(30000);
  try {
    let nextNo = getNextOrderNo_(sheet);
    const output = [];
    const errors = [];

    rows.forEach(function(row, index) {
      console.log('Processing row', index+1, 'raw:', row);

      let normalized = normalizeOrderRow_(headers, row);
      console.log('After normalize:', normalized);

      normalized = calculateOrderComputedFields_(headers, normalized);
      console.log('After computed:', normalized);

      normalized[0] = nextNo++;
      console.log('After set No:', normalized[0]);

      // Nếu Customer PO Number chứa 'Loss' thì gán Order Type = 'LOSS'
      if (poIdx >= 0) {
        const poVal = String(normalized[poIdx] || '').trim();
        if (/loss/i.test(poVal) && orderTypeIdx >= 0) {
          normalized[orderTypeIdx] = 'LOSS';
        }
      }

      // Lấy các trường
      const customerName = customerIdx >= 0 ? String(normalized[customerIdx] || '').trim() : 'Unknown';
      const model = modelIdx >= 0 ? String(normalized[modelIdx] || '').trim() : '';
      const pantone = pantoneIdx >= 0 ? String(normalized[pantoneIdx] || '').trim() : '';
      const fixedETD = fixedETDIdx >= 0 ? String(normalized[fixedETDIdx] || '').trim() : '';
      const orderType = orderTypeIdx >= 0 ? String(normalized[orderTypeIdx] || '').trim() : '';

      console.log('Row', index+1, 'Model:', model, 'Pantone:', pantone, 'ETD:', fixedETD, 'Customer:', customerName, 'OrderType:', orderType);

      if (planningIdx >= 0) {
        console.log('Generating planning code...');
        const planningCode = generatePlanningCode_(headers, normalized, shortNameMap, true);
        console.log('generatePlanningCode returned:', planningCode);
        if (planningCode) {
          normalized[planningIdx] = planningCode;
          console.log('Set planning code:', planningCode);
        } else {
          if (!model || !pantone || !fixedETD || !orderType || !customerName) {
            errors.push({ rowIndex: index+1, message: 'Missing required fields (Model, Pantone, ETD, Customer, Order Type)' });
          } else {
            errors.push({ rowIndex: index+1, message: 'Short Name not found for customer "' + customerName + '"' });
          }
          console.log('Errors pushed:', errors);
        }
      } else {
        console.log('Planning idx invalid:', planningIdx);
      }
      output.push(normalized);
    });

    if (errors.length > 0) {
      console.log('Errors found, returning error:', errors);
      return {
        status: false,
        code: "VALIDATION_ERROR",
        message: "Cannot save: " + errors.map(e => "Row " + e.rowIndex + ": " + e.message).join("; "),
        errors: errors
      };
    }

    const startRow = sheet.getLastRow() + 1;
    sheet.getRange(startRow, 1, output.length, headers.length).setValues(output);
    SpreadsheetApp.flush();
    console.log('Saved', output.length, 'rows successfully.');
    return { status: true, message: output.length + " order(s) added successfully." };

  } finally {
    lock.releaseLock();
  }
}
function getColumnIndex(headers, columnName) {
  const target = columnName.trim().toUpperCase();
  for (let i = 0; i < headers.length; i++) {
    if (String(headers[i]).trim().toUpperCase() === target) {
      return i;
    }
  }
  return -1;
}

/**
 * ============================================================
 * DELETE ORDER LIST ROWS
 *
 * rowNumbers = [5, 9, 12]
 *
 * Delete from bottom -> top.
 * ============================================================
 */
function deleteOrderListRows(
  sessionToken,
  rowNumbers
) {
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const supaRes = deleteSupabaseOrderListRows(sessionToken, rowNumbers);
      if (supaRes && supaRes.status === true) {
        return supaRes;
      }
      Logger.log("Supabase deleteOrderListRows failed: " + (supaRes ? supaRes.message : ""));
    } catch (e) {
      Logger.log("Supabase error in deleteOrderListRows (falling back to Sheets): " + e.message);
    }
  }

  const session =
    validateSession(
      sessionToken
    );


  if (
    !session ||
    session.status !== true
  ) {

    return {
      status: false,
      code: "UNAUTHORIZED",
      message:
        "Your session has expired. Please login again."
    };

  }


  if (
    !Array.isArray(rowNumbers) ||
    rowNumbers.length === 0
  ) {

    return {
      status: true,
      message: "Nothing to delete."
    };

  }


  const database =
    getDatabase(
      "ERP_MASTER"
    );


  const sheet =
    database.getSheetByName(
      "ORDER_LIST"
    );


  if (!sheet) {

    return {
      status: false,
      code: "SHEET_NOT_FOUND",
      message:
        "ORDER_LIST sheet was not found."
    };

  }


  const lock =
    LockService.getScriptLock();

  lock.waitLock(30000);


  try {

    const rows =
      rowNumbers
        .map(Number)
        .filter(function(row) {

          return (
            Number.isInteger(row) &&
            row >= 2 &&
            row <= sheet.getMaxRows()
          );

        })
        .filter(function(row, index, array) {

          return (
            array.indexOf(row) === index
          );

        })
        .sort(function(a, b) {

          return b - a;

        });


    rows.forEach(function(rowNumber) {

      sheet.deleteRow(
        rowNumber
      );

    });


    SpreadsheetApp.flush();


    return {

      status: true,

      message:
        rows.length +
        " row(s) deleted successfully."

    };


  } finally {

    lock.releaseLock();

  }

}


/**
 * ============================================================
 * NEXT ORDER NUMBER
 * ============================================================
 */
function getNextOrderNo_(sheet) {

  if (
    sheet.getLastRow() <= 1
  ) {

    return 1;

  }


  const values =
    sheet
      .getRange(
        2,
        1,
        sheet.getLastRow() - 1,
        1
      )
      .getValues();


  let maxNo = 0;


  values.forEach(function(row) {

    const n =
      Number(
        row[0]
      );


    if (
      !isNaN(n) &&
      n > maxNo
    ) {

      maxNo = n;

    }

  });


  return maxNo + 1;

}


/**
 * ============================================================
 * NORMALIZE ROW
 *
 * Convert:
 *   - Number columns -> Number
 *   - Date columns   -> Date
 *   - Others         -> String
 * ============================================================
 */
function normalizeOrderRow_(headers, row) {
  const result = [];
  for (let i = 0; i < headers.length; i++) {
    const header = String(headers[i] || "").trim().toUpperCase();
    let value = row[i] !== undefined && row[i] !== null ? String(row[i]) : "";

    // Loại bỏ ký tự xuống dòng và tab (dùng cho mọi cột)
    value = value.replace(/[\n\r\t]/g, '');

    // Cột số
    if (isOrderNumberColumn_(header)) {
      const cleanVal = String(value || '').replace(/,/g, "").trim();
      if (cleanVal === '-' || cleanVal === '0' || cleanVal === '') {
        result.push('-');
        continue;
      }
      const numberValue = Number(cleanVal);
      result.push(isNaN(numberValue) ? value : numberValue);
      continue;
    }

    // Cột ngày
    if (isOrderDateColumn_(header)) {
      const parsed = parseOrderDate_(value);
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

    // Cột CUSTOMER NAME: chỉ trim, giữ nguyên khoảng trắng giữa
    if (header === 'CUSTOMER NAME') {
      result.push(value.trim());
      continue;
    }
    // Các cột cần loại bỏ hoàn toàn khoảng trắng và xuống dòng
    if (isOrderCleanSpacesColumn_(header)) {
      // Xóa tất cả khoảng trắng (space, tab đã xóa ở trên)
      value = value.replace(/\s/g, '');
      result.push(value);
      continue;
    }

    // Mặc định: trim
    result.push(value.trim());
  }
  return result;
}


/**
 * ============================================================
 * NUMBER COLUMN DETECTOR
 * ============================================================
 */
function isOrderNumberColumn_(header) {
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
 * ============================================================
 * DATE COLUMN DETECTOR
 * ============================================================
 */
function isOrderDateColumn_(header) {

  const h =
    String(header || '')
      .trim()
      .toUpperCase();

  return (

    h === 'ETD(1)' ||
    h === 'ETD(2)' ||
    h === 'ETD(3)' ||

    h === 'FIXED ETD' ||

    h === 'ORDER DATE'

  );

}

function isOrderCleanSpacesColumn_(header) {
  var h = header.trim().toUpperCase();
  // Các cột SIZE (1, 1.5, 2, ...)
  if (/^SIZE\s+\d+(\.\d+)?$/.test(h)) {
    return true;
  }
  var cleanHeaders = [
    'ORDER TYPE',
    'DIVISION',
    'STAGE',
    'CUSTOMER PO NUMBER',
    'MODEL CODE',
    'PANTONE CODE',
    'SEPARATOR',
    'SEQ',
    'PAYMENT CODE',
    'DIVIDE'
  ];
  return cleanHeaders.indexOf(h) !== -1;
}

function calculateOrderComputedFields_(
  headers,
  row
) {

  const getCol = function(name) {

    const target =
      String(name || '')
        .trim()
        .toUpperCase();

    return headers.findIndex(
      function(header) {

        return String(header || '')
          .trim()
          .toUpperCase() === target;

      }
    );

  };


  /*
   * =========================
   * FIXED ETD
   * =========================
   */

  const etdCols = [
    getCol('ETD (1)'),
    getCol('ETD (2)'),
    getCol('ETD (3)')
  ];

  const dateStrings = [];

  etdCols.forEach(function(col) {

    if (col < 0) return;

    const value = row[col];

    // Expect string in yyyy/mm/dd format
    if (
      value &&
      typeof value === 'string' &&
      /^\d{4}\/\d{2}\/\d{2}$/.test(value.trim())
    ) {

      dateStrings.push(value.trim());

    }

  });

  const fixedETDCol = getCol('FIXED ETD');

  if (fixedETDCol >= 0) {

    if (dateStrings.length) {

      // Sort lexicographically (works for yyyy/mm/dd)
      dateStrings.sort();

      row[fixedETDCol] = dateStrings[dateStrings.length - 1];

    } else {

      row[fixedETDCol] = '';

    }

  }


  /*
   * =========================
   * TOTAL
   * =========================
   */

  const totalCol = getCol('TOTAL');

  if (totalCol >= 0) {

    let total = 0;

    headers.forEach(function(header, col) {

      const h =
        String(header || '')
          .trim()
          .toUpperCase();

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

/**
 * ============================================================
 * PARSE DATE
 *
 * Accept:
 *   yyyy-mm-dd
 *   dd/mm/yyyy
 *   yyyy/mm/dd
 * ============================================================
 */
function parseOrderDate_(
  value
) {

  let match;


  // yyyy-mm-dd
  match =
    value.match(
      /^(\d{4})-(\d{1,2})-(\d{1,2})$/
    );


  if (match) {

    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    );

  }


  // yyyy/mm/dd
  match =
    value.match(
      /^(\d{4})\/(\d{1,2})\/(\d{1,2})$/
    );


  if (match) {

    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3])
    );

  }


  // dd/mm/yyyy
  match =
    value.match(
      /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/
    );


  if (match) {

    return new Date(
      Number(match[3]),
      Number(match[2]) - 1,
      Number(match[1])
    );

  }


  // dd-mm-yyyy
  match = value.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);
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
function toOrderDateNumber_(val) {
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

function generatePlanningCode_(headers, row, shortNameMap, forceRegenerate) {
  // Tìm index các cột cần thiết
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

  // Nếu thiếu cột PLANNING CODE
  if (planningIdx < 0) return null;
  // Nếu đã có giá trị và không ép buộc tạo lại -> không tạo
  if (!forceRegenerate && row[planningIdx] && String(row[planningIdx]).trim() !== '') return null;

  // Các trường bắt buộc
  if (modelIdx < 0 || pantoneIdx < 0 || fixedETDIdx < 0 || customerIdx < 0 || orderTypeIdx < 0) return null;

  let model = String(row[modelIdx] || '').trim();
  let pantone = String(row[pantoneIdx] || '').trim();
  let separator = separatorIdx >= 0 ? String(row[separatorIdx] || '').trim() : '';
  let fixedETD = String(row[fixedETDIdx] || '').trim();
  let customer = String(row[customerIdx] || '').trim();
  let orderType = String(row[orderTypeIdx] || '').trim();

  if (!model || !pantone || !fixedETD || !customer || !orderType) return null;

  // 1. Xử lý Model
  let processedModel = model;
  if (model.toUpperCase().startsWith('ON')) {
    processedModel = model.substring(2);
  }
  processedModel = processedModel.replace(/[^a-zA-Z0-9]/g, '');

  // 2. Xử lý Separator
  let processedSeparator = separator.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

  // 3. Xử lý Pantone
  let processedPantone = pantone.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();

  // 4. Xử lý Fixed ETD -> MMYY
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

  // 5. Xử lý Customer -> Short Name
  let shortName = '';
  if (customer) {
    const upperCustomer = customer.toUpperCase();
    let foundShort = shortNameMap ? shortNameMap[upperCustomer] : null;
    if (!foundShort) {      
      return null;
    }
    shortName = foundShort;
  }

  // Xây dựng Planning Code
  let planningCode = '';
  planningCode += processedModel;
  if (processedSeparator) {
    planningCode += processedSeparator;
  }
  planningCode += processedPantone;
  planningCode += etdMMDD;
  planningCode += shortName;
  planningCode += '/' + orderType.toUpperCase();
  planningCode += '-' + shortYear
  console.log('Generated planningCode:', planningCode);
  return planningCode;
}

/**
 * ============================================================
 * GET ORDER LIST MAPPING
 *
 * Database:
 *   ERP_SYSTEM
 *
 * Sheet:
 *   MAPPING
 *
 * Mapping:
 *   A = Pantone Code
 *   B = Model Code
 *   E = Separator
 *   G = Order Type
 *   I = Division
 *   J = Stage
 *   L = Divide
 * ============================================================
 */
function getOrderListMapping(sessionToken) {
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
      Logger.log("getOrderListMapping Supabase note, fallback to sheet: " + err.message);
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

  // Đọc từ cột A đến P (16 cột)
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
    shortNameMap: {}  // thêm shortNameMap
  };

  values.forEach(function(row) {
    // Các cột A, B, C, E, G, I, J, L, P (index 0,1,2,4,6,8,9,11,15)
    addUniqueMappingValue_(mapping.pantoneCode, row[0]);   // A
    addUniqueMappingValue_(mapping.modelCode, row[1]);     // B
    addUniqueMappingValue_(mapping.customerName, row[2]);  // C
    addUniqueMappingValue_(mapping.separator, row[4]);     // E
    addUniqueMappingValue_(mapping.orderType, row[6]);     // G
    addUniqueMappingValue_(mapping.division, row[8]);      // I
    addUniqueMappingValue_(mapping.stage, row[9]);         // J
    addUniqueMappingValue_(mapping.divide, row[11]);       // L
    addUniqueMappingValue_(mapping.sequence, row[15]);     // P

    // Lấy Customer Name (C) và Short Name (D)
    const customerName = String(row[2] || '').trim();
    const shortName = String(row[3] || '').trim();          // D
    if (customerName && shortName) {
      mapping.shortNameMap[customerName.toUpperCase()] = shortName;
    }
  });

  return {
    status: true,
    data: mapping
  };
}


/**
 * ============================================================
 * ADD UNIQUE MAPPING VALUE
 * ============================================================
 */
function addUniqueMappingValue_(
  array,
  value
) {

  value =
    String(
      value === undefined ||
      value === null
        ? ""
        : value
    ).trim();


  if (!value) {
    return;
  }


  if (
    array.indexOf(value) === -1
  ) {

    array.push(value);

  }

}
