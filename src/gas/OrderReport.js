/**
 * ============================================================
 * ORDER REPORT SERVICE (ORDER BALANCE & REMAINING REPORT)
 *
 * Database:
 *   ERP_MASTER
 *
 * Sheets:
 *   - ORDER_LIST
 *   - SHIPPED_LIST
 *   - MAPPING
 *
 * Rules:
 *   1. 1 Đơn hàng = Customer PO Number - Customer Name - Model Code - Pantone Code - Separator
 *   2. Số lượng còn lại (Balance) = Số lượng Order - Số lượng Xuất hàng
 *   3. Tính toán cho 29 size (1 -> 15) và Total
 *   4. Xem theo 3 góc nhìn:
 *      - By Item (Từng đơn)
 *      - By PO (Từng Customer PO)
 *      - By Planning Code (Từng Planning Code)
 * ============================================================
 */

/**
 * Lấy dữ liệu báo cáo Order Balance
 */
function getOrderFilterDropdownOptions(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  const sets = {
    customerNames: new Set(),
    modelCodes: new Set(),
    pantoneCodes: new Set(),
    separators: new Set(),
    orderTypes: new Set(),
    divisions: new Set()
  };

  if (typeof getSupabaseMappingAllData === 'function') {
    try {
      const sbMap = getSupabaseMappingAllData(sessionToken);
      if (sbMap && sbMap.status && sbMap.data) {
        const d = sbMap.data;
        (d.customer || []).forEach(function(it) { if (it.name) sets.customerNames.add(String(it.name).trim()); });
        (d.model || []).forEach(function(it) { if (it.code) sets.modelCodes.add(String(it.code).trim()); });
        (d.pantone || []).forEach(function(it) { if (it.code) sets.pantoneCodes.add(String(it.code).trim()); });
        (d.separator || []).forEach(function(it) { if (it.code) sets.separators.add(String(it.code).trim()); });
        (d.orderType || []).forEach(function(it) { if (it.code) sets.orderTypes.add(String(it.code).trim()); });
        (d.division || []).forEach(function(it) { if (it.code) sets.divisions.add(String(it.code).trim()); });
      }
    } catch (e) {
      Logger.log("getOrderFilterDropdownOptions mapping note: " + e.message);
    }
  }

  const sortArr = function(s) {
    return Array.from(s).filter(Boolean).sort(function(a, b) {
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
    });
  };

  return {
    status: true,
    data: {
      customerNames: sortArr(sets.customerNames),
      modelCodes: sortArr(sets.modelCodes),
      pantoneCodes: sortArr(sets.pantoneCodes),
      separators: sortArr(sets.separators),
      orderTypes: sortArr(sets.orderTypes),
      divisions: sortArr(sets.divisions)
    }
  };
}

function getOrderBalanceReportData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  options = options || {};
  const viewMode = options.viewMode || 'items'; // 'items' | 'po' | 'planning'
  let page = Math.max(1, Number(options.page || 1));
  let pageSize = Math.min(200, Math.max(10, Number(options.pageSize || 40)));
  const search = String(options.search || '').trim().toLowerCase();
  const filters = options.filters || {};

  let orderData = null;
  let shippedData = [];
  let supabaseModelTabs = null;
  let activeModel = String(options.modelCode || filters.modelCode || 'ALL').trim() || 'ALL';

  // Ưu tiên đọc từ Supabase nếu đã kích hoạt: mặc định tab ALL (page 1) hoặc chỉ load tab Model đang chọn
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      if (typeof getSupabaseOrderModelTabs_ === 'function') {
        supabaseModelTabs = getSupabaseOrderModelTabs_();
      }
      if (activeModel.toUpperCase() !== 'ALL' && typeof getSupabaseOrderAndShippingRowsByModelParallel_ === 'function') {
        const modelData = getSupabaseOrderAndShippingRowsByModelParallel_(activeModel);
        orderData = modelData.orderRows;
        shippedData = modelData.shippingRows;
      } else if (typeof getAllSupabaseOrderAndShippingRowsParallel === 'function') {
        const parallelData = getAllSupabaseOrderAndShippingRowsParallel();
        orderData = parallelData.orderRows;
        shippedData = parallelData.shippingRows;
      }
    } catch (e) {
      Logger.log("OrderReport Supabase error, fallback to Sheet: " + e.message);
      orderData = null;
      shippedData = [];
    }
  }

  // Fallback đọc từ Google Sheets
  if (!orderData) {
    let orderSheet, shippedSheet;
    try {
      orderSheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
    } catch (err) {
      return {
        status: false,
        code: "DATABASE_ERROR",
        message: "Cannot open ORDER_LIST: " + err.message
      };
    }

    try {
      shippedSheet = getDataSheet("ERP_MASTER", "SHIPPED_LIST");
    } catch (err) {
      Logger.log("Notice: SHIPPED_LIST could not be opened: " + err.message);
    }

    orderData = orderSheet.getDataRange().getDisplayValues();
    shippedData = (shippedSheet) ? shippedSheet.getDataRange().getDisplayValues() : [];
  }
  if (!orderData || orderData.length < 2) {
    return {
      status: true,
      data: {
        summary: createEmptySummary_(),
        viewMode: viewMode,
        rows: [],
        totalRows: 0,
        page: 1,
        pageSize: pageSize,
        totalPages: 1,
        mapping: { customerNames: [], modelCodes: [], pantoneCodes: [], separators: [], planningCodes: [], orderTypes: [] }
      }
    };
  }

  if (!shippedData || shippedData.length === 0) {
    shippedData = shippedSheet ? shippedSheet.getDataRange().getDisplayValues() : [];
  }

  // 1. Nhận diện tiêu đề & chỉ mục cột của ORDER_LIST
  const oHeaders = orderData[0];
  const oIdxPO = findColumnIndex_(oHeaders, ['CUSTOMER PO NUMBER', 'PO NUMBER', 'PO']);
  const oIdxCustomer = findColumnIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
  const oIdxModel = findColumnIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
  const oIdxPantone = findColumnIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
  const oIdxSeparator = findColumnIndex_(oHeaders, ['SEPARATOR']);
  const oIdxOrderType = findColumnIndex_(oHeaders, ['ORDER TYPE', 'ORDER_TYPE']);
  const oIdxDivision = findColumnIndex_(oHeaders, ['DIVISION', 'IP']);
  const oIdxStage = findColumnIndex_(oHeaders, ['STAGE']);
  const oIdxPlanning = findColumnIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
  const oIdxFixedETD = findColumnIndex_(oHeaders, ['FIXED ETD', 'ETD']);
  const oIdxPeriod = findColumnIndex_(oHeaders, ['PERIOD']);
  const oIdxOrderDate = findColumnIndex_(oHeaders, ['ORDER DATE', 'ORDER_DATE']);
  const oIdxTotal = findColumnIndex_(oHeaders, ['TOTAL']);

  // Map 29 size của ORDER_LIST: key "1", "1.5", ..., "15" -> colIndex
  const oSizeCols = {};
  for (let c = 0; c < oHeaders.length; c++) {
    const sNorm = normalizeSizeHeader_(oHeaders[c]);
    if (sNorm) oSizeCols[sNorm] = c;
  }

  // 2. Nhận diện tiêu đề & chỉ mục cột của SHIPPED_LIST
  const sHeaders = shippedData.length > 0 ? shippedData[0] : [];
  const sIdxOrderType = findColumnIndex_(sHeaders, ['ORDER TYPE', 'ORDER_TYPE']);
  const sIdxDivision = findColumnIndex_(sHeaders, ['DIVISION', 'IP']);
  const sIdxPO = findColumnIndex_(sHeaders, ['CUSTOMER PO NUMBER', 'PO NUMBER', 'PO']);
  const sIdxCustomer = findColumnIndex_(sHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
  const sIdxModel = findColumnIndex_(sHeaders, ['MODEL CODE', 'MODEL']);
  const sIdxPantone = findColumnIndex_(sHeaders, ['PANTONE CODE', 'PANTONE']);
  const sIdxSeparator = findColumnIndex_(sHeaders, ['SEPARATOR']);
  const sIdxShipDate = findColumnIndex_(sHeaders, ['SHIP DATE', 'SHIPPING DATE', 'SHIP_DATE', 'ORDER DATE']);
  const sIdxTotal = findColumnIndex_(sHeaders, ['TOTAL']);

  const sSizeCols = {};
  for (let c = 0; c < sHeaders.length; c++) {
    const sNorm = normalizeSizeHeader_(sHeaders[c]);
    if (sNorm) sSizeCols[sNorm] = c;
  }

  // 3. Khởi tạo danh sách kích thước chuẩn (29 size: 1 -> 15 bước 0.5)
  const STANDARD_SIZES = [];
  for (let s = 1; s <= 15; s += 0.5) {
    STANDARD_SIZES.push(String(s));
  }

  // 4. Tập hợp dữ liệu Đặt hàng (ORDER_LIST) theo quy cách 6 trường (gồm Order Type)
  // Key: PO__||__Customer__||__Model__||__Pantone__||__Separator__||__OrderType
  const itemsMap = new Map();
  const lossItemKeys = new Set();
  const filterMappings = {
    customerNames: new Set(),
    modelCodes: new Set(),
    pantoneCodes: new Set(),
    separators: new Set(),
    planningCodes: new Set(),
    orderTypes: new Set()
  };

  // Nạp danh mục Master Data từ Supabase master_mapping để danh sách Filter luôn đầy đủ
  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
    try {
      const sbMap = getSupabaseMappingAllData(sessionToken);
      if (sbMap && sbMap.status && sbMap.data) {
        const d = sbMap.data;
        (d.customer || []).forEach(function(it) { if (it.name) filterMappings.customerNames.add(it.name); });
        (d.model || []).forEach(function(it) { if (it.code) filterMappings.modelCodes.add(it.code); });
        (d.pantone || []).forEach(function(it) { if (it.code) filterMappings.pantoneCodes.add(it.code); });
        (d.separator || []).forEach(function(it) { if (it.code) filterMappings.separators.add(it.code); });
        (d.orderType || []).forEach(function(it) { if (it.code) filterMappings.orderTypes.add(it.code); });
      }
    } catch(err) {
      Logger.log("OrderReport mapping load from Supabase note: " + err.message);
    }
  }

  for (let r = 1; r < orderData.length; r++) {
    const row = orderData[r];
    const po = oIdxPO >= 0 ? String(row[oIdxPO] || '').trim() : '';
    const customer = oIdxCustomer >= 0 ? String(row[oIdxCustomer] || '').trim() : '';
    const model = oIdxModel >= 0 ? String(row[oIdxModel] || '').trim() : '';
    const pantone = oIdxPantone >= 0 ? String(row[oIdxPantone] || '').trim() : '';
    const separator = oIdxSeparator >= 0 ? String(row[oIdxSeparator] || '').trim() : '';
    const orderType = (oIdxOrderType >= 0 ? String(row[oIdxOrderType] || '').trim() : '') || 'Normal';
    const planningCode = oIdxPlanning >= 0 ? String(row[oIdxPlanning] || '').trim() : '';

    if (!po && !customer && !model) continue; // dòng rỗng

    const itemKey = buildBalanceKey_(po, customer, model, pantone, separator, orderType);

    if (!itemsMap.has(itemKey)) {
      const emptyOrderedSizes = {};
      const emptyShippedSizes = {};
      STANDARD_SIZES.forEach(function(s) {
        emptyOrderedSizes[s] = 0;
        emptyShippedSizes[s] = 0;
      });

      itemsMap.set(itemKey, {
        itemKey: itemKey,
        poNumber: po,
        customerName: customer,
        modelCode: model,
        pantoneCode: pantone,
        separator: separator,
        orderType: orderType,
        division: oIdxDivision >= 0 ? String(row[oIdxDivision] || '').trim() : '',
        stage: oIdxStage >= 0 ? String(row[oIdxStage] || '').trim() : '',
        planningCode: planningCode,
        fixedETD: oIdxFixedETD >= 0 ? normalizeOrderReportDate_(row[oIdxFixedETD]) : '',
        period: oIdxPeriod >= 0 ? String(row[oIdxPeriod] || '').trim() : '',
        orderDate: oIdxOrderDate >= 0 ? normalizeOrderReportDate_(row[oIdxOrderDate]) : '',
        orderTotal: 0,
        orderedBySize: emptyOrderedSizes,
        shippedTotal: 0,
        shippedBySize: emptyShippedSizes,
        balanceTotal: 0,
        balanceBySize: {},
        latestShipDate: '',
        shipCount: 0,
        orderRowsCount: 0
      });
    }

    const itemRec = itemsMap.get(itemKey);
    itemRec.orderRowsCount++;

    // Cập nhật metadata nếu dòng trước thiếu
    if (!itemRec.planningCode && planningCode) itemRec.planningCode = planningCode;
    if (!itemRec.fixedETD && oIdxFixedETD >= 0) itemRec.fixedETD = normalizeOrderReportDate_(row[oIdxFixedETD]);
    if (!itemRec.orderDate && oIdxOrderDate >= 0) itemRec.orderDate = normalizeOrderReportDate_(row[oIdxOrderDate]);
    if (!itemRec.period && oIdxPeriod >= 0) itemRec.period = String(row[oIdxPeriod] || '').trim();

    // Cộng số lượng từng size
    let rowSizeSum = 0;
    for (const sNorm in oSizeCols) {
      const col = oSizeCols[sNorm];
      const valStr = String(row[col] ?? '').replace(/,/g, '').trim();
      const val = (valStr === '-' || valStr === '') ? 0 : (Number(valStr) || 0);
      if (val > 0) {
        itemRec.orderedBySize[sNorm] = (itemRec.orderedBySize[sNorm] || 0) + val;
        rowSizeSum += val;
      }
    }

    // Cột Total
    let rowTotal = 0;
    if (oIdxTotal >= 0) {
      const totalStr = String(row[oIdxTotal] ?? '').replace(/,/g, '').trim();
      rowTotal = (totalStr === '-' || totalStr === '') ? 0 : (Number(totalStr) || 0);
    }
    itemRec.orderTotal += (rowTotal > 0 ? rowTotal : rowSizeSum);
  }

  // 5. Tập hợp số lượng Xuất hàng (SHIPPED_LIST) theo quy cách 6 trường (gồm Order Type)
  if (shippedData.length > 1) {
    for (let r = 1; r < shippedData.length; r++) {
      const row = shippedData[r];
      const shipOrderType = (sIdxOrderType >= 0 ? String(row[sIdxOrderType] || '').trim() : '') || 'Normal';
      const shipDivision = (sIdxDivision >= 0 ? String(row[sIdxDivision] || '').trim() : '') || 'IP';
      const po = sIdxPO >= 0 ? String(row[sIdxPO] || '').trim() : '';
      const customer = sIdxCustomer >= 0 ? String(row[sIdxCustomer] || '').trim() : '';
      const model = sIdxModel >= 0 ? String(row[sIdxModel] || '').trim() : '';
      const pantone = sIdxPantone >= 0 ? String(row[sIdxPantone] || '').trim() : '';
      const separator = sIdxSeparator >= 0 ? String(row[sIdxSeparator] || '').trim() : '';

      if (!po && !customer && !model) continue;

      const itemKey = buildBalanceKey_(po, customer, model, pantone, separator, shipOrderType);

      // Nếu đơn chưa có trong Order List (xuất ngoài order), vẫn tạo bản ghi để theo dõi
      if (!itemsMap.has(itemKey)) {
        const emptyOrderedSizes = {};
        const emptyShippedSizes = {};
        STANDARD_SIZES.forEach(function(s) {
          emptyOrderedSizes[s] = 0;
          emptyShippedSizes[s] = 0;
        });

        itemsMap.set(itemKey, {
          itemKey: itemKey,
          poNumber: po,
          customerName: customer,
          modelCode: model,
          pantoneCode: pantone,
          separator: separator,
          orderType: shipOrderType,
          division: shipDivision,
          stage: 'SHIP',
          planningCode: '',
          fixedETD: '',
          period: '',
          orderDate: '',
          orderTotal: 0,
          orderedBySize: emptyOrderedSizes,
          shippedTotal: 0,
          shippedBySize: emptyShippedSizes,
          balanceTotal: 0,
          balanceBySize: {},
          latestShipDate: '',
          shipCount: 0,
          orderRowsCount: 0
        });
      }

      const itemRec = itemsMap.get(itemKey);
      itemRec.shipCount++;

      const shipDate = sIdxShipDate >= 0 ? normalizeOrderReportDate_(row[sIdxShipDate]) : '';
      if (shipDate) {
        if (!itemRec.latestShipDate || shipDate > itemRec.latestShipDate) {
          itemRec.latestShipDate = shipDate;
        }
      }

      let rowShipSizeSum = 0;
      for (const sNorm in sSizeCols) {
        const col = sSizeCols[sNorm];
        const valStr = String(row[col] ?? '').replace(/,/g, '').trim();
        const val = (valStr === '-' || valStr === '') ? 0 : (Number(valStr) || 0);
        if (val > 0) {
          itemRec.shippedBySize[sNorm] = (itemRec.shippedBySize[sNorm] || 0) + val;
          rowShipSizeSum += val;
        }
      }

      let rowShipTotal = 0;
      if (sIdxTotal >= 0) {
        const totalStr = String(row[sIdxTotal] ?? '').replace(/,/g, '').trim();
        rowShipTotal = (totalStr === '-' || totalStr === '') ? 0 : (Number(totalStr) || 0);
      }
      itemRec.shippedTotal += (rowShipTotal > 0 ? rowShipTotal : rowShipSizeSum);
    }
  }

  // 6. Tính toán Balance & Trạng thái cho từng Item
  const allItems = [];
  const kpi = createEmptySummary_();
  const now = new Date();
  const todayNum = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();

  itemsMap.forEach(function(item) {
    item.balanceTotal = item.orderTotal - item.shippedTotal;
    item.balanceBySize = {};

    STANDARD_SIZES.forEach(function(s) {
      const ord = item.orderedBySize[s] || 0;
      const shp = item.shippedBySize[s] || 0;
      item.balanceBySize[s] = ord - shp;
    });

    if (item.orderTotal > 0) {
      item.completionRate = Math.round((item.shippedTotal / item.orderTotal) * 1000) / 10;
    } else {
      item.completionRate = item.shippedTotal > 0 ? 100 : 0;
    }

    if (item.shippedTotal === 0) {
      item.status = 'PENDING';
      item.statusText = 'Chưa xuất';
    } else if (item.shippedTotal < item.orderTotal) {
      item.status = 'PARTIAL';
      item.statusText = 'Đang xuất';
    } else if (item.shippedTotal === item.orderTotal) {
      item.status = 'COMPLETED';
      item.statusText = 'Đã xuất đủ';
    } else {
      item.status = 'OVER_SHIPPED';
      item.statusText = 'Xuất vượt';
    }

    // Trễ tiến độ (Delayed): Còn hàng cần xuất (balance > 0) và Fixed ETD trước ngày hôm nay
    const etdNum = toOrderDateNumber_(item.fixedETD);
    item.isDelayed = item.balanceTotal > 0 && etdNum > 0 && etdNum < todayNum;

    allItems.push(item);
  });

  // 7. Áp dụng Bộ lọc (Filters) & Search
  const matchBalanceBase = function(item, opts) {
    opts = opts || {};
    if (search) {
      const matchSearch =
        item.poNumber.toLowerCase().indexOf(search) !== -1 ||
        item.customerName.toLowerCase().indexOf(search) !== -1 ||
        item.modelCode.toLowerCase().indexOf(search) !== -1 ||
        item.pantoneCode.toLowerCase().indexOf(search) !== -1 ||
        item.separator.toLowerCase().indexOf(search) !== -1 ||
        item.planningCode.toLowerCase().indexOf(search) !== -1 ||
        item.orderType.toLowerCase().indexOf(search) !== -1;
      if (!matchSearch) return false;
    }

    if (filters.orderType && item.orderType.toUpperCase() !== String(filters.orderType).trim().toUpperCase()) {
      return false;
    }
    if (filters.customerName && item.customerName.toUpperCase() !== String(filters.customerName).trim().toUpperCase()) {
      return false;
    }
    if (!opts.ignoreModel && filters.modelCode && item.modelCode.toUpperCase() !== String(filters.modelCode).trim().toUpperCase()) {
      return false;
    }
    if (filters.pantoneCode && item.pantoneCode.toUpperCase() !== String(filters.pantoneCode).trim().toUpperCase()) {
      return false;
    }
    if (filters.separator && String(item.separator || '').trim().toUpperCase() !== String(filters.separator).trim().toUpperCase()) {
      return false;
    }
    if (filters.planningCode && String(item.planningCode || '').toUpperCase().indexOf(String(filters.planningCode).trim().toUpperCase()) === -1) {
      return false;
    }
    if (filters.customerPO && String(item.poNumber || '').toUpperCase().indexOf(String(filters.customerPO).trim().toUpperCase()) === -1) {
      return false;
    }

    // Status filter
    if (!opts.ignoreStatus && filters.status) {
      const st = String(filters.status).trim().toUpperCase();
      if (st === 'REMAINING') {
        if (item.balanceTotal <= 0) return false;
      } else if (st === 'DELAYED' || st === 'OVERDUE') {
        if (!item.isDelayed) return false;
      } else if (st !== 'ALL' && item.status !== st) {
        return false;
      }
    }

    // Date filters (dùng số nguyên YYYYMMDD loại bỏ lệch múi giờ)
    if (filters.fixedETDFrom || filters.fixedETDTo) {
      const etdNum = toOrderDateNumber_(item.fixedETD);
      const fromNum = toOrderDateNumber_(filters.fixedETDFrom);
      const toNum = toOrderDateNumber_(filters.fixedETDTo);
      if (fromNum && (!etdNum || etdNum < fromNum)) return false;
      if (toNum && (!etdNum || etdNum > toNum)) return false;
    }

    if (filters.orderDateFrom || filters.orderDateTo) {
      const oDateNum = toOrderDateNumber_(item.orderDate);
      const fromNum = toOrderDateNumber_(filters.orderDateFrom);
      const toNum = toOrderDateNumber_(filters.orderDateTo);
      if (fromNum && (!oDateNum || oDateNum < fromNum)) return false;
      if (toNum && (!oDateNum || oDateNum > toNum)) return false;
    }

    if (filters.period) {
      const filterPeriod = String(filters.period).trim().toLowerCase();
      if (item.period.toLowerCase().indexOf(filterPeriod) === -1) return false;
    }

    return true;
  };

  const filteredItems = allItems.filter(function(item) { return matchBalanceBase(item, {}); });
  const itemsForStatusPills = allItems.filter(function(item) { return matchBalanceBase(item, { ignoreStatus: true }); });
  const itemsForModelTabs = allItems.filter(function(item) { return matchBalanceBase(item, { ignoreModel: true }); });

  // Tính KPI & số lượng Status Pills theo kết quả đã lọc
  itemsForStatusPills.forEach(function(item) {
    kpi.totalOrders++;
    if (item.isDelayed) kpi.delayedCount++;
    if (item.status === 'PENDING') kpi.pendingCount++;
    else if (item.status === 'PARTIAL') kpi.partialCount++;
    else if (item.status === 'COMPLETED') kpi.completedCount++;
    else if (item.status === 'OVER_SHIPPED') kpi.overShippedCount++;
  });
  filteredItems.forEach(function(item) {
    kpi.totalOrderedQty += item.orderTotal;
    kpi.totalShippedQty += item.shippedTotal;
    kpi.totalBalanceQty += item.balanceTotal;
  });
  kpi.totalPOs = new Set(filteredItems.map(function(it) { return it.poNumber; }).filter(Boolean)).size;
  kpi.totalPlanningCodes = new Set(filteredItems.map(function(it) { return it.planningCode; }).filter(Boolean)).size;
  kpi.overallCompletionRate = kpi.totalOrderedQty > 0
    ? Math.round((kpi.totalShippedQty / kpi.totalOrderedQty) * 1000) / 10
    : 0;

  // Build Model Code Tabs với count theo bộ lọc hiện tại
  const modelCountMap = new Map();
  itemsForModelTabs.forEach(function(it) {
    const m = String(it.modelCode || '').trim();
    if (m) modelCountMap.set(m, (modelCountMap.get(m) || 0) + 1);
  });
  const modelTabs = [{ modelCode: 'ALL', label: 'Tất Cả Model', count: itemsForModelTabs.length }];
  Array.from(modelCountMap.keys()).sort(function(a, b) {
    return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
  }).forEach(function(m) {
    modelTabs.push({
      modelCode: m,
      label: m,
      count: modelCountMap.get(m) || 0
    });
  });

  // 8. Chế độ xem (Perspective): Items vs By PO vs By Planning Code
  let resultRows = [];

  if (viewMode === 'po') {
    // Gom nhóm theo PO
    const poGroupMap = new Map();
    filteredItems.forEach(function(item) {
      const poKey = item.poNumber.toUpperCase() || 'NO_PO';
      if (!poGroupMap.has(poKey)) {
        const emptyOrd = {};
        const emptyShp = {};
        const emptyBal = {};
        STANDARD_SIZES.forEach(function(s) {
          emptyOrd[s] = 0; emptyShp[s] = 0; emptyBal[s] = 0;
        });

        poGroupMap.set(poKey, {
          groupId: 'po_' + poKey,
          poNumber: item.poNumber || '(No PO)',
          customerName: item.customerName,
          orderType: item.orderType,
          modelSet: new Set(),
          pantoneSet: new Set(),
          separatorSet: new Set(),
          fixedETDSet: new Set(),
          itemCount: 0,
          orderTotal: 0,
          shippedTotal: 0,
          balanceTotal: 0,
          orderedBySize: emptyOrd,
          shippedBySize: emptyShp,
          balanceBySize: emptyBal,
          latestShipDate: '',
          delayedCount: 0,
          isDelayed: false,
          items: []
        });
      }

      const poRec = poGroupMap.get(poKey);
      poRec.itemCount++;
      if (item.modelCode) poRec.modelSet.add(item.modelCode);
      if (item.pantoneCode) poRec.pantoneSet.add(item.pantoneCode);
      if (item.separator) poRec.separatorSet.add(item.separator);
      if (item.fixedETD) poRec.fixedETDSet.add(item.fixedETD);
      poRec.orderTotal += item.orderTotal;
      poRec.shippedTotal += item.shippedTotal;
      poRec.balanceTotal += item.balanceTotal;
      if (item.isDelayed) poRec.delayedCount++;
      if (item.latestShipDate && (!poRec.latestShipDate || item.latestShipDate > poRec.latestShipDate)) {
        poRec.latestShipDate = item.latestShipDate;
      }
      STANDARD_SIZES.forEach(function(s) {
        poRec.orderedBySize[s] += (item.orderedBySize[s] || 0);
        poRec.shippedBySize[s] += (item.shippedBySize[s] || 0);
        poRec.balanceBySize[s] += (item.balanceBySize[s] || 0);
      });
      poRec.items.push(item);
    });

    poGroupMap.forEach(function(group) {
      group.modelCode = Array.from(group.modelSet).filter(Boolean).sort().join(', ') || '-';
      delete group.modelSet;
      group.pantoneCode = Array.from(group.pantoneSet).filter(Boolean).sort().join(', ') || '-';
      delete group.pantoneSet;
      group.separator = Array.from(group.separatorSet).filter(Boolean).sort().join(', ') || '-';
      delete group.separatorSet;
      group.fixedETD = Array.from(group.fixedETDSet).filter(Boolean).sort().join(', ') || '-';
      delete group.fixedETDSet;

      group.isDelayed = (group.delayedCount || 0) > 0;
      if (group.orderTotal > 0) {
        group.completionRate = Math.round((group.shippedTotal / group.orderTotal) * 1000) / 10;
      } else {
        group.completionRate = group.shippedTotal > 0 ? 100 : 0;
      }
      if (group.shippedTotal === 0) {
        group.status = 'PENDING';
        group.statusText = 'Chưa xuất';
      } else if (group.shippedTotal < group.orderTotal) {
        group.status = 'PARTIAL';
        group.statusText = 'Đang xuất';
      } else if (group.shippedTotal === group.orderTotal) {
        group.status = 'COMPLETED';
        group.statusText = 'Đã xuất đủ';
      } else {
        group.status = 'OVER_SHIPPED';
        group.statusText = 'Xuất vượt';
      }

      // Sắp xếp các đơn hàng con bên trong PO tăng dần theo Model Code, Pantone Code, Fixed ETD
      if (group.items && group.items.length > 1) {
        group.items.sort(sortCompareModelPantoneEtd_);
      }

      resultRows.push(group);
    });

    // Sắp xếp các PO tăng dần theo Model Code, Pantone Code, Fixed ETD
    resultRows.sort(sortCompareModelPantoneEtd_);

  } else if (viewMode === 'planning') {
    // Gom nhóm theo Planning Code
    const planGroupMap = new Map();
    filteredItems.forEach(function(item) {
      const planKey = (item.planningCode || 'NO_PLANNING').toUpperCase();
      if (!planGroupMap.has(planKey)) {
        const emptyOrd = {};
        const emptyShp = {};
        const emptyBal = {};
        STANDARD_SIZES.forEach(function(s) {
          emptyOrd[s] = 0; emptyShp[s] = 0; emptyBal[s] = 0;
        });

        planGroupMap.set(planKey, {
          groupId: 'plan_' + planKey,
          planningCode: item.planningCode || '(No Planning Code)',
          customerName: item.customerName,
          modelCode: item.modelCode,
          orderType: item.orderType,
          pantoneSet: new Set(),
          separatorSet: new Set(),
          fixedETDSet: new Set(),
          itemCount: 0,
          orderTotal: 0,
          shippedTotal: 0,
          balanceTotal: 0,
          orderedBySize: emptyOrd,
          shippedBySize: emptyShp,
          balanceBySize: emptyBal,
          latestShipDate: '',
          poList: new Set(),
          delayedCount: 0,
          isDelayed: false,
          items: []
        });
      }

      const planRec = planGroupMap.get(planKey);
      planRec.itemCount++;
      if (item.pantoneCode) planRec.pantoneSet.add(item.pantoneCode);
      if (item.separator) planRec.separatorSet.add(item.separator);
      if (item.fixedETD) planRec.fixedETDSet.add(item.fixedETD);
      if (item.poNumber) planRec.poList.add(item.poNumber);
      if (item.isDelayed) planRec.delayedCount++;
      planRec.orderTotal += item.orderTotal;
      planRec.shippedTotal += item.shippedTotal;
      planRec.balanceTotal += item.balanceTotal;
      if (item.latestShipDate && (!planRec.latestShipDate || item.latestShipDate > planRec.latestShipDate)) {
        planRec.latestShipDate = item.latestShipDate;
      }
      STANDARD_SIZES.forEach(function(s) {
        planRec.orderedBySize[s] += (item.orderedBySize[s] || 0);
        planRec.shippedBySize[s] += (item.shippedBySize[s] || 0);
        planRec.balanceBySize[s] += (item.balanceBySize[s] || 0);
      });
      planRec.items.push(item);
    });

    planGroupMap.forEach(function(group) {
      group.poSummary = Array.from(group.poList).join(', ');
      delete group.poList;
      group.pantoneCode = Array.from(group.pantoneSet).filter(Boolean).join(', ') || '-';
      delete group.pantoneSet;
      group.separator = Array.from(group.separatorSet).filter(Boolean).sort().join(', ') || '-';
      delete group.separatorSet;
      group.fixedETD = Array.from(group.fixedETDSet).filter(Boolean).sort().join(', ') || '-';
      delete group.fixedETDSet;
      group.isDelayed = (group.delayedCount || 0) > 0;

      if (group.orderTotal > 0) {
        group.completionRate = Math.round((group.shippedTotal / group.orderTotal) * 1000) / 10;
      } else {
        group.completionRate = group.shippedTotal > 0 ? 100 : 0;
      }
      if (group.shippedTotal === 0) {
        group.status = 'PENDING';
        group.statusText = 'Chưa xuất';
      } else if (group.shippedTotal < group.orderTotal) {
        group.status = 'PARTIAL';
        group.statusText = 'Đang xuất';
      } else if (group.shippedTotal === group.orderTotal) {
        group.status = 'COMPLETED';
        group.statusText = 'Đã xuất đủ';
      } else {
        group.status = 'OVER_SHIPPED';
        group.statusText = 'Xuất vượt';
      }

      // Sắp xếp các đơn hàng con bên trong Planning tăng dần theo Model Code, Pantone Code, Fixed ETD
      if (group.items && group.items.length > 1) {
        group.items.sort(sortCompareModelPantoneEtd_);
      }

      resultRows.push(group);
    });

    // Sắp xếp các Planning Code tăng dần theo Model Code, Pantone Code, Fixed ETD
    resultRows.sort(sortCompareModelPantoneEtd_);

  } else {
    // Mặc định: Gộp theo Model Code, Pantone Code, Separator
    const itemGroupMap = new Map();
    filteredItems.forEach(function(item) {
      const m = (item.modelCode || '').trim();
      const p = (item.pantoneCode || '').trim();
      const sep = (item.separator || '').trim();
      const itemKey = (m || 'NO_MODEL').toUpperCase() + '___' + (p || 'NO_PANTONE').toUpperCase() + '___' + (sep || 'NO_SEP').toUpperCase();

      if (!itemGroupMap.has(itemKey)) {
        const emptyOrd = {};
        const emptyShp = {};
        const emptyBal = {};
        STANDARD_SIZES.forEach(function(s) {
          emptyOrd[s] = 0; emptyShp[s] = 0; emptyBal[s] = 0;
        });

        itemGroupMap.set(itemKey, {
          groupId: 'item_' + encodeURIComponent(itemKey),
          modelCode: m || '-',
          pantoneCode: p || '-',
          separator: sep || '-',
          customerSet: new Set(),
          poSet: new Set(),
          planningSet: new Set(),
          fixedETDSet: new Set(),
          orderTypeSet: new Set(),
          itemCount: 0,
          orderTotal: 0,
          shippedTotal: 0,
          balanceTotal: 0,
          orderedBySize: emptyOrd,
          shippedBySize: emptyShp,
          balanceBySize: emptyBal,
          delayedCount: 0,
          isDelayed: false,
          items: []
        });
      }

      const itemRec = itemGroupMap.get(itemKey);
      itemRec.itemCount++;
      if (item.customerName) itemRec.customerSet.add(item.customerName);
      if (item.poNumber) itemRec.poSet.add(item.poNumber);
      if (item.planningCode) itemRec.planningSet.add(item.planningCode);
      if (item.fixedETD) itemRec.fixedETDSet.add(item.fixedETD);
      if (item.orderType) itemRec.orderTypeSet.add(item.orderType);
      if (item.isDelayed) itemRec.delayedCount++;
      itemRec.orderTotal += (item.orderTotal || 0);
      itemRec.shippedTotal += (item.shippedTotal || 0);
      itemRec.balanceTotal += (item.balanceTotal || 0);
      STANDARD_SIZES.forEach(function(s) {
        itemRec.orderedBySize[s] += (item.orderedBySize[s] || 0);
        itemRec.shippedBySize[s] += (item.shippedBySize[s] || 0);
        itemRec.balanceBySize[s] += (item.balanceBySize[s] || 0);
      });
      itemRec.items.push(item);
    });

    itemGroupMap.forEach(function(group) {
      group.customerName = Array.from(group.customerSet).filter(Boolean).sort().join(', ') || '-';
      delete group.customerSet;
      group.poNumber = Array.from(group.poSet).filter(Boolean).sort().join(', ') || '-';
      delete group.poSet;
      group.planningCode = Array.from(group.planningSet).filter(Boolean).sort().join(', ') || '-';
      delete group.planningSet;
      group.fixedETD = Array.from(group.fixedETDSet).filter(Boolean).sort().join(', ') || '-';
      delete group.fixedETDSet;
      group.orderType = Array.from(group.orderTypeSet).filter(Boolean).sort().join(', ') || '-';
      delete group.orderTypeSet;
      group.isDelayed = (group.delayedCount || 0) > 0;
      if (group.orderTotal > 0) {
        group.completionRate = Math.round((group.shippedTotal / group.orderTotal) * 1000) / 10;
      } else {
        group.completionRate = group.shippedTotal > 0 ? 100 : 0;
      }
      if (group.shippedTotal === 0) {
        group.status = 'PENDING';
        group.statusText = 'Chưa xuất';
      } else if (group.shippedTotal < group.orderTotal) {
        group.status = 'PARTIAL';
        group.statusText = 'Đang xuất';
      } else if (group.shippedTotal === group.orderTotal) {
        group.status = 'COMPLETED';
        group.statusText = 'Đã xuất đủ';
      } else {
        group.status = 'OVER_SHIPPED';
        group.statusText = 'Xuất vượt';
      }
      if (group.items && group.items.length > 1) {
        group.items.sort(sortCompareModelPantoneEtd_);
      }
      resultRows.push(group);
    });
    resultRows.sort(sortCompareModelPantoneEtd_);
  }

  // 9. Tính tổng Grand Totals & Phân trang
  const grandTotals = {
    totalRows: resultRows.length,
    orderTotal: 0,
    shippedTotal: 0,
    balanceTotal: 0,
    orderedBySize: {},
    shippedBySize: {},
    balanceBySize: {}
  };
  STANDARD_SIZES.forEach(function(s) {
    grandTotals.orderedBySize[s] = 0;
    grandTotals.shippedBySize[s] = 0;
    grandTotals.balanceBySize[s] = 0;
  });
  resultRows.forEach(function(r) {
    grandTotals.orderTotal += (Number(r.orderTotal) || 0);
    grandTotals.shippedTotal += (Number(r.shippedTotal) || 0);
    grandTotals.balanceTotal += (Number(r.balanceTotal) || 0);
    STANDARD_SIZES.forEach(function(s) {
      grandTotals.orderedBySize[s] += ((r.orderedBySize && Number(r.orderedBySize[s])) || 0);
      grandTotals.shippedBySize[s] += ((r.shippedBySize && Number(r.shippedBySize[s])) || 0);
      grandTotals.balanceBySize[s] += ((r.balanceBySize && Number(r.balanceBySize[s])) || 0);
    });
  });

  const totalFilteredRows = resultRows.length;
  const totalPages = Math.max(1, Math.ceil(totalFilteredRows / pageSize));
  if (page > totalPages) page = totalPages;
  const startIndex = (page - 1) * pageSize;
  const paginatedRows = options.exportAll ? resultRows : resultRows.slice(startIndex, startIndex + pageSize);

  // Filter KPI theo dữ liệu đang hiển thị sau lọc
  const filteredSummary = {
    totalItems: filteredItems.length,
    totalOrdered: filteredItems.reduce(function(sum, it) { return sum + it.orderTotal; }, 0),
    totalShipped: filteredItems.reduce(function(sum, it) { return sum + it.shippedTotal; }, 0),
    totalBalance: filteredItems.reduce(function(sum, it) { return sum + it.balanceTotal; }, 0)
  };
  filteredSummary.completionRate = filteredSummary.totalOrdered > 0
    ? Math.round((filteredSummary.totalShipped / filteredSummary.totalOrdered) * 1000) / 10
    : 0;

  return {
    status: true,
    data: {
      summary: kpi,
      filteredSummary: filteredSummary,
      grandTotals: grandTotals,
      viewMode: viewMode,
      standardSizes: STANDARD_SIZES,
      rows: paginatedRows,
      totalRows: totalFilteredRows,
      page: page,
      pageSize: pageSize,
      totalPages: totalPages,
      modelTabs: modelTabs,
      activeModel: activeModel,
      mapping: {
        customerNames: Array.from(filterMappings.customerNames).sort(),
        modelCodes: Array.from(filterMappings.modelCodes).sort(),
        pantoneCodes: Array.from(filterMappings.pantoneCodes).sort(),
        separators: Array.from(filterMappings.separators).sort(),
        planningCodes: Array.from(filterMappings.planningCodes).sort(),
        orderTypes: Array.from(filterMappings.orderTypes).sort()
      }
    }
  };
}

/**
 */
function createEmptySummary_() {
  return {
    totalOrders: 0,
    totalPOs: 0,
    totalPlanningCodes: 0,
    totalOrderedQty: 0,
    totalShippedQty: 0,
    totalBalanceQty: 0,
    overallCompletionRate: 0,
    pendingCount: 0,
    partialCount: 0,
    completedCount: 0,
    overShippedCount: 0,
    delayedCount: 0
  };
}

/**
 * API: Dữ liệu Báo Cáo Xuất Hàng (Shipping Report) - có phân trang & lọc phía Server
 */
function getShippingReportData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  options = options || {};
  const viewMode = String(options.viewMode || 'items').trim().toLowerCase(); // 'items' | 'model' | 'planning' | 'customer' | 'shipdate' | 'period'
  let page = Math.max(1, Number(options.page || 1));
  let pageSize = (viewMode === 'period') ? 99999 : Math.min(500, Math.max(10, Number(options.pageSize || 40)));
  const includeLossSample = (options.includeLossSample !== false);
  const sortBy = String(options.sortBy || 'model_pantone').trim();
  const filters = options.filters || {};
  const exportAll = (options.exportAll === true);

  let shippedData = null;
  let rawShippingRecords = null;
  let orderMetaRecords = null;
  let activeModel = String(options.modelCode || filters.modelCode || 'ALL').trim() || 'ALL';

  const STANDARD_SIZES = [];
  for (let s = 1; s <= 15; s += 0.5) {
    STANDARD_SIZES.push(String(s));
  }

  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled() && typeof fetchAllSupabaseRows_ === 'function') {
    try {
      const modelFilter = activeModel.toUpperCase() !== 'ALL' ? ('model_code=ilike.' + encodeURIComponent(activeModel)) : '';
      rawShippingRecords = fetchAllSupabaseRows_("shipped_list", "*", "no.asc,id.asc", modelFilter);
      try {
        orderMetaRecords = fetchAllSupabaseRows_(
          "order_list",
          "customer_po,customer_name,model_code,pantone_code,separator,order_type,planning_code,order_date,fixed_etd,period",
          "id.asc",
          modelFilter
        );
      } catch (oe) {
        Logger.log("getShippingReportData order_list lookup note: " + oe.message);
      }
    } catch (e) {
      Logger.log("getShippingReportData Supabase error, fallback to Sheet: " + e.message);
      rawShippingRecords = null;
    }
  }

  if (!rawShippingRecords) {
    try {
      const shippedSheet = (typeof getShippedListSheet === 'function')
        ? getShippedListSheet()
        : getDataSheet("ERP_MASTER", "SHIPPED_LIST");
      shippedData = shippedSheet.getDataRange().getDisplayValues();
    } catch (err) {
      return {
        status: false,
        code: "DATABASE_ERROR",
        message: "Cannot open SHIPPED_LIST: " + err.message
      };
    }
  }

  const hasRaw = Array.isArray(rawShippingRecords) && rawShippingRecords.length > 0;
  const hasSheet = Array.isArray(shippedData) && shippedData.length >= 2;
  if (!hasRaw && !hasSheet) {
    return {
      status: true,
      data: {
        standardSizes: STANDARD_SIZES,
        activeModel: activeModel,
        modelTabs: [{ modelCode: 'ALL', label: 'ALL', count: 0 }],
        viewMode: viewMode,
        kpis: {
          totalShipments: 0, totalPOs: 0, totalPlanningCodes: 0, totalShippedQty: 0, avgPerShipment: 0,
          activeCustomers: 0, topCustomer: '-', topCustomerPct: 0,
          modelCount: 0, colorwayCount: 0, shipDateRange: '-', shipMonthCount: 0, periodCount: 0
        },
        orderTypeCounts: {},
        rows: [],
        totalRows: 0,
        filteredItemCount: 0,
        page: 1,
        pageSize: pageSize,
        totalPages: 1,
        grandTotalQty: 0,
        sizeTotals: {},
        periodData: null,
        analytics: { topCustomers: [], topModels: [], byShipMonth: [] },
        allItems: [],
        mapping: {
          customerNames: [], modelCodes: [], pantoneCodes: [], separators: [],
          planningCodes: [], orderTypes: [], divisions: [], periods: []
        }
      }
    };
  }

  const filterMappings = {
    customerNames: new Set(),
    modelCodes: new Set(),
    pantoneCodes: new Set(),
    separators: new Set(),
    planningCodes: new Set(),
    orderTypes: new Set(),
    divisions: new Set(),
    periods: new Set()
  };

  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled() && typeof getSupabaseMappingAllData === 'function') {
    try {
      const sbMap = getSupabaseMappingAllData(sessionToken);
      if (sbMap && sbMap.status && sbMap.data) {
        const d = sbMap.data;
        (d.customer || []).forEach(function(it) { if (it.name) filterMappings.customerNames.add(it.name); });
        (d.model || []).forEach(function(it) { if (it.code) filterMappings.modelCodes.add(it.code); });
        (d.pantone || []).forEach(function(it) { if (it.code) filterMappings.pantoneCodes.add(it.code); });
        (d.separator || []).forEach(function(it) { if (it.code) filterMappings.separators.add(it.code); });
        (d.orderType || []).forEach(function(it) { if (it.code) filterMappings.orderTypes.add(it.code); });
        (d.division || []).forEach(function(it) { if (it.code) filterMappings.divisions.add(it.code); });
      }
    } catch (err) {
      Logger.log("getShippingReportData mapping note: " + err.message);
    }
  }

  // Build fast lookup from order_list to enrich planning_code / period / order_date / fixed_etd
  const orderMetaFullMap = new Map();
  const orderMetaPoModelPanMap = new Map();
  const normSepClean = function(s) {
    const v = String(s || '').trim().toUpperCase();
    return (v === '-' || v === '--' || v === 'NONE' || v === 'N/A') ? '' : v;
  };
  if (Array.isArray(orderMetaRecords)) {
    orderMetaRecords.forEach(function(o) {
      const poK = String(o.customer_po || '').trim().toUpperCase();
      const modK = String(o.model_code || '').trim().toUpperCase();
      const panK = String(o.pantone_code || '').trim().toUpperCase();
      const sepK = normSepClean(o.separator);
      const fullK = poK + '|' + modK + '|' + panK + '|' + sepK;
      const shortK = poK + '|' + modK + '|' + panK;
      if (poK && !orderMetaFullMap.has(fullK)) orderMetaFullMap.set(fullK, o);
      if (poK && !orderMetaPoModelPanMap.has(shortK)) orderMetaPoModelPanMap.set(shortK, o);
    });
  }

  const allItems = [];
  const pushEnrichedItem = function(rawItem) {
    const poK = String(rawItem.poNumber || '').trim().toUpperCase();
    const modK = String(rawItem.modelCode || '').trim().toUpperCase();
    const panK = String(rawItem.pantoneCode || '').trim().toUpperCase();
    const sepK = normSepClean(rawItem.separator);
    const matchedOrder = poK
      ? (orderMetaFullMap.get(poK + '|' + modK + '|' + panK + '|' + sepK) || orderMetaPoModelPanMap.get(poK + '|' + modK + '|' + panK) || null)
      : null;

    if (matchedOrder) {
      if (!rawItem.planningCode && matchedOrder.planning_code) rawItem.planningCode = String(matchedOrder.planning_code).trim();
      if (!rawItem.period && matchedOrder.period) rawItem.period = String(matchedOrder.period).trim();
      if (!rawItem.orderDate && matchedOrder.order_date) rawItem.orderDate = normalizeOrderReportDate_(matchedOrder.order_date);
      if (!rawItem.fixedETD && matchedOrder.fixed_etd) rawItem.fixedETD = normalizeOrderReportDate_(matchedOrder.fixed_etd);
    }

    if (rawItem.planningCode) filterMappings.planningCodes.add(rawItem.planningCode);
    if (rawItem.period) filterMappings.periods.add(rawItem.period);
    if (rawItem.customerName) filterMappings.customerNames.add(rawItem.customerName);
    if (rawItem.modelCode) filterMappings.modelCodes.add(rawItem.modelCode);
    if (rawItem.pantoneCode) filterMappings.pantoneCodes.add(rawItem.pantoneCode);
    if (rawItem.separator) filterMappings.separators.add(rawItem.separator);
    if (rawItem.orderType) filterMappings.orderTypes.add(rawItem.orderType);
    if (rawItem.division) filterMappings.divisions.add(rawItem.division);

    allItems.push(rawItem);
  };

  if (hasRaw) {
    const sbSizeList = (typeof SUPABASE_SIZE_COLS !== 'undefined' && Array.isArray(SUPABASE_SIZE_COLS))
      ? SUPABASE_SIZE_COLS
      : STANDARD_SIZES.map(function(sz) { return { size: sz, col: 'size_' + sz.replace('.', '_') }; });

    rawShippingRecords.forEach(function(rec, idx) {
      const po = String(rec.customer_po || '').trim();
      const customer = String(rec.customer_name || '').trim();
      const model = String(rec.model_code || '').trim();
      const pantone = String(rec.pantone_code || '').trim();
      const separator = String(rec.separator || '').trim();
      const orderType = String(rec.order_type || '').trim();
      const division = String(rec.division || '').trim();
      const stage = String(rec.stage || '').trim();
      const paymentCode = String(rec.payment_code || '').trim();
      const planningCode = String(rec.planning_code || '').trim();
      const period = String(rec.period || '').trim();
      const shipDate = normalizeOrderReportDate_(rec.ship_date);

      const shippedBySize = {};
      let rowSum = 0;
      sbSizeList.forEach(function(item) {
        const q = parseQty_(rec[item.col]);
        if (q > 0) {
          shippedBySize[item.size] = q;
          rowSum += q;
        } else {
          shippedBySize[item.size] = 0;
        }
      });

      const totalCell = parseQty_(rec.total);
      const shippedTotal = rowSum > 0 ? rowSum : totalCell;
      if (shippedTotal <= 0 && !po && !model) return;

      pushEnrichedItem({
        id: 'SHP_' + (rec.id || idx + 1),
        poNumber: po,
        customerName: customer,
        modelCode: model,
        pantoneCode: pantone,
        separator: separator,
        planningCode: planningCode,
        orderType: orderType || 'Normal',
        division: division,
        stage: stage,
        paymentCode: paymentCode,
        shipDate: shipDate,
        period: period,
        orderDate: '',
        fixedETD: '',
        shippedTotal: shippedTotal,
        shippedBySize: shippedBySize
      });
    });
  } else {
    const headers = shippedData[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
    const idxOrderType = findColumnIndex_(headers, ["ORDER TYPE", "ORDERTYPE"]);
    const idxDivision = findColumnIndex_(headers, ["DIVISION"]);
    const idxStage = findColumnIndex_(headers, ["STAGE"]);
    const idxPlanning = findColumnIndex_(headers, ["PLANNING CODE", "PLANNING_CODE", "PLANNING"]);
    const idxPO = findColumnIndex_(headers, ["CUSTOMER PO NUMBER", "CUSTOMER PO", "PO#", "PO"]);
    const idxCustomer = findColumnIndex_(headers, ["CUSTOMER NAME", "CUSTOMER"]);
    const idxModel = findColumnIndex_(headers, ["MODEL CODE", "MODEL"]);
    const idxPantone = findColumnIndex_(headers, ["PANTONE CODE", "PANTONE", "COLOR"]);
    const idxSep = findColumnIndex_(headers, ["SEPARATOR", "SEP"]);
    const idxPayment = findColumnIndex_(headers, ["PAYMENT CODE", "PAYMENT"]);
    const idxShipDate = findColumnIndex_(headers, ["SHIP DATE", "SHIPPED DATE", "DATE"]);
    const idxPeriod = findColumnIndex_(headers, ["PERIOD"]);
    const idxTotal = findColumnIndex_(headers, ["TOTAL", "TOTAL QTY", "QTY"]);

    const sizeColMap = {};
    if (typeof normalizeSizeHeader_ === 'function') {
      for (let c = 0; c < headers.length; c++) {
        const sNorm = normalizeSizeHeader_(headers[c]);
        if (sNorm && sizeColMap[sNorm] === undefined) sizeColMap[sNorm] = c;
      }
    } else {
      STANDARD_SIZES.forEach(function(sz) {
        const idx = headers.indexOf(sz);
        if (idx !== -1) sizeColMap[sz] = idx;
      });
    }

    for (let i = 1; i < shippedData.length; i++) {
      const row = shippedData[i];
      if (!row || row.join('').trim() === '') continue;

      const po = idxPO >= 0 ? String(row[idxPO] || '').trim() : '';
      const customer = idxCustomer >= 0 ? String(row[idxCustomer] || '').trim() : '';
      const model = idxModel >= 0 ? String(row[idxModel] || '').trim() : '';
      const pantone = idxPantone >= 0 ? String(row[idxPantone] || '').trim() : '';
      const separator = idxSep >= 0 ? String(row[idxSep] || '').trim() : '';
      const planningCode = idxPlanning >= 0 ? String(row[idxPlanning] || '').trim() : '';
      const orderType = idxOrderType >= 0 ? String(row[idxOrderType] || '').trim() : '';
      const division = idxDivision >= 0 ? String(row[idxDivision] || '').trim() : '';
      const stage = idxStage >= 0 ? String(row[idxStage] || '').trim() : '';
      const paymentCode = idxPayment >= 0 ? String(row[idxPayment] || '').trim() : '';
      const shipDate = idxShipDate >= 0 ? normalizeOrderReportDate_(row[idxShipDate]) : '';
      const period = idxPeriod >= 0 ? String(row[idxPeriod] || '').trim() : '';

      const shippedBySize = {};
      let rowSum = 0;
      STANDARD_SIZES.forEach(function(sz) {
        const cIdx = sizeColMap[sz];
        const q = cIdx !== undefined ? parseQty_(row[cIdx]) : 0;
        if (q > 0) {
          shippedBySize[sz] = q;
          rowSum += q;
        } else {
          shippedBySize[sz] = 0;
        }
      });

      const totalCell = idxTotal >= 0 ? parseQty_(row[idxTotal]) : 0;
      const shippedTotal = rowSum > 0 ? rowSum : totalCell;
      if (shippedTotal <= 0 && !po && !model) continue;

      pushEnrichedItem({
        id: 'SHP_' + i,
        poNumber: po,
        customerName: customer,
        modelCode: model,
        pantoneCode: pantone,
        separator: separator,
        planningCode: planningCode,
        orderType: orderType || 'Normal',
        division: division,
        stage: stage,
        paymentCode: paymentCode,
        shipDate: shipDate,
        period: period,
        orderDate: '',
        fixedETD: '',
        shippedTotal: shippedTotal,
        shippedBySize: shippedBySize
      });
    }
  }

  allItems.sort(sortCompareModelPantoneEtd_);

  const sortNat = function(setObj) {
    return Array.from(setObj).filter(Boolean).sort(function(a, b) {
      return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
    });
  };

  const matchBase = function(item, opts) {
    opts = opts || {};
    if (!includeLossSample) {
      const otUp = String(item.orderType || '').trim().toUpperCase();
      const plUp = String(item.planningCode || '').trim().toUpperCase();
      const poUp = String(item.poNumber || '').trim().toUpperCase();
      if (otUp.indexOf('LOSS') !== -1 || plUp.indexOf('/LOSS') !== -1 || poUp.indexOf('LOSS') !== -1 ||
          otUp.indexOf('SAMPLE') !== -1 || otUp === 'SMP' || plUp.indexOf('/SAMPLE') !== -1) {
        return false;
      }
    }
    if (!opts.ignoreOrderTypePill && filters.orderTypePill && filters.orderTypePill !== 'ALL') {
      if (String(item.orderType || '').trim().toUpperCase() !== String(filters.orderTypePill).toUpperCase()) return false;
    }
    if (filters.orderType && String(item.orderType || '').trim().toUpperCase() !== String(filters.orderType).trim().toUpperCase()) return false;
    if (filters.customerName && String(item.customerName || '').trim().toUpperCase() !== String(filters.customerName).trim().toUpperCase()) return false;
    if (!opts.ignoreModel && activeModel && activeModel.toUpperCase() !== 'ALL' && String(item.modelCode || '').trim().toUpperCase() !== activeModel.toUpperCase()) return false;
    if (filters.pantoneCode && String(item.pantoneCode || '').trim().toUpperCase() !== String(filters.pantoneCode).trim().toUpperCase()) return false;
    if (filters.separator && String(item.separator || '').trim().toUpperCase() !== String(filters.separator).trim().toUpperCase()) return false;
    if (filters.planningCode && String(item.planningCode || '').trim().toUpperCase() !== String(filters.planningCode).trim().toUpperCase()) return false;
    if (filters.customerPO && String(item.poNumber || '').toUpperCase().indexOf(String(filters.customerPO).trim().toUpperCase()) === -1) return false;
    if (filters.division && String(item.division || '').trim().toUpperCase() !== String(filters.division).trim().toUpperCase()) return false;

    if (filters.periodFrom || filters.periodTo) {
      const parsePeriodNum = function(val) {
        const s = String(val || '').trim();
        if (!s) return null;
        let m = s.match(/^(\d{4})[\/\-\.](\d{1,2})/);
        if (m) return Number(m[1]) * 100 + Number(m[2]);
        m = s.match(/^(\d{1,2})[\/\-\.](\d{4})/);
        if (m) return Number(m[2]) * 100 + Number(m[1]);
        return null;
      };
      const pNum = parsePeriodNum(item.period) || parsePeriodNum(item.shipDate);
      const fromP = parsePeriodNum(filters.periodFrom);
      const toP = parsePeriodNum(filters.periodTo);
      if (fromP && (!pNum || pNum < fromP)) return false;
      if (toP && (!pNum || pNum > toP)) return false;
    }

    if (filters.shipDateFrom || filters.shipDateTo) {
      const sdNum = toOrderDateNumber_(item.shipDate);
      const fromNum = toOrderDateNumber_(filters.shipDateFrom);
      const toNum = toOrderDateNumber_(filters.shipDateTo);
      if (fromNum && (!sdNum || sdNum < fromNum)) return false;
      if (toNum && (!sdNum || sdNum > toNum)) return false;
    }
    return true;
  };

  const itemsForModelTabs = allItems.filter(function(it) { return matchBase(it, { ignoreModel: true }); });
  const srModelCountMap = new Map();
  itemsForModelTabs.forEach(function(it) {
    const m = String(it.modelCode || '').trim();
    if (m) srModelCountMap.set(m, (srModelCountMap.get(m) || 0) + 1);
  });
  const modelTabs = [{ modelCode: 'ALL', label: 'ALL', count: itemsForModelTabs.length }];
  sortNat(Array.from(srModelCountMap.keys())).forEach(function(m) {
    modelTabs.push({ modelCode: m, label: m, count: srModelCountMap.get(m) || 0 });
  });

  const itemsForTypePills = allItems.filter(function(it) { return matchBase(it, { ignoreOrderTypePill: true }); });
  const orderTypeCounts = {};
  itemsForTypePills.forEach(function(it) {
    const ot = String(it.orderType || 'Normal').trim();
    orderTypeCounts[ot] = (orderTypeCounts[ot] || 0) + 1;
  });

  const filteredItems = allItems.filter(function(it) { return matchBase(it, {}); });

  let kpiGrandQty = 0;
  const kpiPoSet = new Set();
  const kpiPlanSet = new Set();
  const kpiCustTotals = {};
  const kpiModelTotals = {};
  const kpiMonthTotals = {};
  const kpiModelSet = new Set();
  const kpiColorwaySet = new Set();
  const kpiPeriodSet = new Set();
  const kpiDateList = [];

  const getShipMonthKey = function(dateStr) {
    const n = toOrderDateNumber_(dateStr);
    if (!n) return 'N/A';
    const y = Math.floor(n / 10000);
    const m = Math.floor((n % 10000) / 100);
    return y + '-' + String(m).padStart(2, '0');
  };

  filteredItems.forEach(function(it) {
    const qty = Number(it.shippedTotal) || 0;
    kpiGrandQty += qty;
    if (it.poNumber) kpiPoSet.add(it.poNumber);
    if (it.planningCode) kpiPlanSet.add(it.planningCode);
    const cKey = it.customerName || '(No Customer)';
    kpiCustTotals[cKey] = (kpiCustTotals[cKey] || 0) + qty;
    const mKey = it.modelCode || '(No Model)';
    kpiModelTotals[mKey] = (kpiModelTotals[mKey] || 0) + qty;
    const moKey = getShipMonthKey(it.shipDate);
    kpiMonthTotals[moKey] = (kpiMonthTotals[moKey] || 0) + qty;
    if (it.modelCode) kpiModelSet.add(it.modelCode);
    kpiColorwaySet.add((it.modelCode || '') + '|' + (it.pantoneCode || '') + '|' + (it.separator || ''));
    if (it.period) kpiPeriodSet.add(it.period);
    const sdN = toOrderDateNumber_(it.shipDate);
    if (sdN > 0) kpiDateList.push({ num: sdN, str: it.shipDate });
  });

  kpiDateList.sort(function(a, b) { return a.num - b.num; });
  const custKeys = Object.keys(kpiCustTotals).sort(function(a, b) { return kpiCustTotals[b] - kpiCustTotals[a]; });
  const topCustomer = custKeys.length > 0 ? custKeys[0] : '-';
  const topCustomerPct = (custKeys.length > 0 && kpiGrandQty > 0) ? Math.round((kpiCustTotals[topCustomer] / kpiGrandQty) * 1000) / 10 : 0;
  let shipDateRange = '-';
  if (kpiDateList.length === 1) shipDateRange = kpiDateList[0].str;
  else if (kpiDateList.length > 1) {
    shipDateRange = (kpiDateList[0].str === kpiDateList[kpiDateList.length - 1].str)
      ? kpiDateList[0].str
      : (kpiDateList[0].str + ' → ' + kpiDateList[kpiDateList.length - 1].str);
  }

  const toAnalyticsList = function(obj) {
    return Object.keys(obj).map(function(k) { return { label: k, qty: obj[k] }; }).sort(function(a, b) { return b.qty - a.qty; });
  };
  const analyticsData = {
    topCustomers: toAnalyticsList(kpiCustTotals),
    topModels: toAnalyticsList(kpiModelTotals),
    byShipMonth: Object.keys(kpiMonthTotals).sort().reverse().map(function(k) { return { label: k, qty: kpiMonthTotals[k] }; })
  };

  const kpis = {
    totalShipments: filteredItems.length,
    totalPOs: kpiPoSet.size,
    totalPlanningCodes: kpiPlanSet.size,
    totalShippedQty: kpiGrandQty,
    avgPerShipment: filteredItems.length > 0 ? Math.round(kpiGrandQty / filteredItems.length) : 0,
    activeCustomers: Object.keys(kpiCustTotals).length,
    topCustomer: topCustomer,
    topCustomerPct: topCustomerPct,
    modelCount: kpiModelSet.size,
    colorwayCount: kpiColorwaySet.size,
    shipDateRange: shipDateRange,
    shipMonthCount: Object.keys(kpiMonthTotals).filter(function(k) { return k !== 'N/A'; }).length,
    periodCount: kpiPeriodSet.size
  };

  const sizeTotals = {};
  STANDARD_SIZES.forEach(function(sz) { sizeTotals[sz] = 0; });
  let grandTotalQty = 0;
  let groupedRows = [];
  let periodData = null;

  if (viewMode !== 'period') {
    const map = new Map();
    filteredItems.forEach(function(it) {
      let key = '';
      if (viewMode === 'model') {
        key = (String(it.modelCode || '').trim() || '(NO MODEL)').toUpperCase();
      } else if (viewMode === 'planning') {
        key = (String(it.planningCode || '').trim() || '(NO PLANNING CODE)').toUpperCase();
      } else if (viewMode === 'customer') {
        key = (String(it.customerName || '').trim() || '(NO CUSTOMER)').toUpperCase();
      } else if (viewMode === 'shipdate') {
        key = (String(it.shipDate || '').trim() || '(NO DATE)').toUpperCase();
      } else {
        key = [
          (it.modelCode || '-').toUpperCase(),
          (it.pantoneCode || '-').toUpperCase(),
          (it.separator || '-').toUpperCase()
        ].join('|');
      }

      if (!map.has(key)) {
        const sizesObj = {};
        STANDARD_SIZES.forEach(function(sz) { sizesObj[sz] = 0; });
        map.set(key, {
          groupId: viewMode + '_' + encodeURIComponent(key),
          modelCode: (viewMode === 'items' || viewMode === 'model') ? (it.modelCode || (viewMode === 'model' ? '(No Model)' : '-')) : '',
          pantoneCode: viewMode === 'items' ? (it.pantoneCode || '-') : '',
          separator: viewMode === 'items' ? (it.separator || '-') : '',
          planningCode: viewMode === 'planning' ? (it.planningCode || '(No Planning Code)') : '',
          poNumber: '',
          customerName: viewMode === 'customer' ? (it.customerName || '(No Customer)') : '',
          shipDate: viewMode === 'shipdate' ? (it.shipDate || '(No Date)') : '',
          customerSet: new Set(),
          modelSet: new Set(),
          pantoneSet: new Set(),
          separatorSet: new Set(),
          planningSet: new Set(),
          poSet: new Set(),
          shipDateSet: new Set(),
          orderTypeSet: new Set(),
          divisionSet: new Set(),
          itemCount: 0,
          shippedTotal: 0,
          shippedBySize: sizesObj,
          items: []
        });
      }

      const rec = map.get(key);
      rec.itemCount++;
      if (it.customerName) rec.customerSet.add(it.customerName);
      if (it.modelCode) rec.modelSet.add(it.modelCode);
      if (it.pantoneCode) rec.pantoneSet.add(it.pantoneCode);
      if (it.separator) rec.separatorSet.add(it.separator);
      if (it.planningCode) rec.planningSet.add(it.planningCode);
      if (it.poNumber) rec.poSet.add(it.poNumber);
      if (it.shipDate) rec.shipDateSet.add(it.shipDate);
      if (it.orderType) rec.orderTypeSet.add(it.orderType);
      if (it.division) rec.divisionSet.add(it.division);

      const qty = Number(it.shippedTotal) || 0;
      rec.shippedTotal += qty;
      grandTotalQty += qty;

      STANDARD_SIZES.forEach(function(sz) {
        const sq = Number(it.shippedBySize[sz] || 0);
        if (sq > 0) {
          rec.shippedBySize[sz] += sq;
          sizeTotals[sz] += sq;
        }
      });
      rec.items.push(it);
    });

    map.forEach(function(g) {
      const custArr = sortNat(g.customerSet);
      const modArr = sortNat(g.modelSet);
      const panArr = sortNat(g.pantoneSet);
      const sepArr = sortNat(g.separatorSet);
      const poArr = sortNat(g.poSet);
      const sdArr = Array.from(g.shipDateSet).filter(Boolean).sort(function(a, b) { return toOrderDateNumber_(b) - toOrderDateNumber_(a); });

      if (viewMode !== 'customer') g.customerName = custArr.join(', ') || '-';
      if (viewMode !== 'items' && viewMode !== 'model') g.modelCode = modArr.join(', ') || '-';
      if (viewMode !== 'items') {
        g.pantoneCode = panArr.join(', ') || '-';
        g.separator = sepArr.join(', ') || '-';
      }
      if (viewMode !== 'planning') g.planningCode = sortNat(g.planningSet).join(', ') || '-';
      g.poNumber = poArr.join(', ') || '-';
      if (viewMode !== 'shipdate') {
        g.shipDate = sdArr.length > 2 ? (sdArr[sdArr.length - 1] + ' → ' + sdArr[0]) : (sdArr.join(', ') || '-');
      }
      g.latestShipDateNum = sdArr.length > 0 ? toOrderDateNumber_(sdArr[0]) : 0;
      g.poCount = g.poSet.size;
      g.modelCount = modArr.length;
      g.pantoneCount = panArr.length;
      g.customerCount = custArr.length;
      g.planningCount = g.planningSet.size;
      g.orderType = sortNat(g.orderTypeSet).join(', ') || '-';
      g.division = sortNat(g.divisionSet).join(', ') || '-';
      g.sharePct = kpiGrandQty > 0 ? Math.round((g.shippedTotal / kpiGrandQty) * 1000) / 10 : 0;

      delete g.customerSet; delete g.modelSet; delete g.pantoneSet; delete g.separatorSet;
      delete g.planningSet; delete g.poSet; delete g.shipDateSet; delete g.orderTypeSet; delete g.divisionSet;

      groupedRows.push(g);
    });

    groupedRows.sort(function(a, b) {
      if (sortBy === 'model_pantone') {
        if (viewMode === 'shipdate') return (b.latestShipDateNum - a.latestShipDateNum) || (b.shippedTotal - a.shippedTotal);
        if (viewMode === 'customer') return (b.shippedTotal - a.shippedTotal) || String(a.customerName || '').localeCompare(String(b.customerName || ''));
        const ma = String(a.modelCode || '').trim().toUpperCase();
        const mb = String(b.modelCode || '').trim().toUpperCase();
        if (ma !== mb) return ma < mb ? -1 : 1;
        const pa = String(a.pantoneCode || '').trim().toUpperCase();
        const pb = String(b.pantoneCode || '').trim().toUpperCase();
        if (pa !== pb) return pa < pb ? -1 : 1;
        return b.latestShipDateNum - a.latestShipDateNum;
      }
      if (sortBy === 'qty_desc') return (b.shippedTotal - a.shippedTotal) || String(a.modelCode || '').localeCompare(String(b.modelCode || ''));
      if (sortBy === 'qty_asc') return (a.shippedTotal - b.shippedTotal) || String(a.modelCode || '').localeCompare(String(b.modelCode || ''));
      if (sortBy === 'shipdate_desc') return (b.latestShipDateNum - a.latestShipDateNum) || (b.shippedTotal - a.shippedTotal);
      if (sortBy === 'shipdate_asc') return (a.latestShipDateNum - b.latestShipDateNum) || (b.shippedTotal - a.shippedTotal);
      if (sortBy === 'customer_asc') {
        const cComp = String(a.customerName || '').localeCompare(String(b.customerName || ''), undefined, { numeric: true, sensitivity: 'base' });
        if (cComp !== 0) return cComp;
        return b.shippedTotal - a.shippedTotal;
      }
      if (viewMode === 'shipdate') return (b.latestShipDateNum - a.latestShipDateNum) || (b.shippedTotal - a.shippedTotal);
      if (viewMode === 'customer') return (b.shippedTotal - a.shippedTotal) || String(a.customerName || '').localeCompare(String(b.customerName || ''));
      const mComp = String(a.modelCode || '').localeCompare(String(b.modelCode || ''), undefined, { numeric: true, sensitivity: 'base' });
      if (mComp !== 0) return mComp;
      return String(a.pantoneCode || '').localeCompare(String(b.pantoneCode || ''), undefined, { numeric: true, sensitivity: 'base' });
    });
  } else {
    // 3 Most Recent Periods grouped by Customer Name + Model Code
    const parsePeriodKey_ = function(item) {
      let raw = String((item && item.period) || '').trim();
      if (!raw && item) raw = String(item.shipDate || item.fixedETD || '').trim();
      if (!raw) return '';
      let m = raw.match(/^(\d{4})[\/-](\d{1,2})/);
      if (m) return m[1] + '-' + String(Number(m[2])).padStart(2, '0');
      m = raw.match(/^(\d{1,2})[\/-](\d{4})$/);
      if (m) return m[2] + '-' + String(Number(m[1])).padStart(2, '0');
      m = raw.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
      if (m) return m[3] + '-' + String(Number(m[2])).padStart(2, '0');
      return raw;
    };
    const formatPeriodDisplay_ = function(ymKey) {
      if (!ymKey) return '-';
      const m = String(ymKey).match(/^(\d{4})-(\d{2})$/);
      return m ? (m[2] + '-' + m[1]) : String(ymKey);
    };
    const shiftMonthKey_ = function(ymKey, delta) {
      const m = String(ymKey || '').match(/^(\d{4})-(\d{2})$/);
      let y, mo;
      if (m) { y = Number(m[1]); mo = Number(m[2]) - 1; }
      else { const now = new Date(); y = now.getFullYear(); mo = now.getMonth(); }
      const d = new Date(y, mo + delta, 1);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    };

    const periodMap = new Map();
    filteredItems.forEach(function(it) {
      const pk = parsePeriodKey_(it);
      if (!pk) return;
      if (!periodMap.has(pk)) periodMap.set(pk, []);
      periodMap.get(pk).push(it);
    });

    const sortedKeys = Array.from(periodMap.keys()).sort(function(a, b) { return b.localeCompare(a); });
    let targetKeys = sortedKeys.slice(0, 3);
    if (targetKeys.length === 0) {
      const now = new Date();
      const curYm = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
      targetKeys = [curYm, shiftMonthKey_(curYm, -1), shiftMonthKey_(curYm, -2)];
    } else {
      const baseYm = targetKeys[targetKeys.length - 1];
      let step = -1;
      while (targetKeys.length < 3) {
        const prevYm = shiftMonthKey_(baseYm, step);
        if (targetKeys.indexOf(prevYm) === -1) targetKeys.push(prevYm);
        step--;
        if (step < -12) break;
      }
    }

    const sections = [];
    let pGrandOrderCount = 0;
    let pGrandGroupCount = 0;

    targetKeys.forEach(function(pk, pIdx) {
      const pItems = periodMap.get(pk) || [];
      const pDisplay = formatPeriodDisplay_(pk);
      const pGroupMap = new Map();
      let pTotalQty = 0;

      pItems.forEach(function(it) {
        const cName = String(it.customerName || '').trim() || '(No Customer)';
        const mCode = String(it.modelCode || '').trim() || '(No Model)';
        const gKey = cName.toUpperCase() + '___' + mCode.toUpperCase() + '___' + pk;
        if (!pGroupMap.has(gKey)) {
          pGroupMap.set(gKey, {
            groupId: 'period_' + encodeURIComponent(gKey),
            customerName: cName,
            modelCode: mCode,
            periodKey: pk,
            periodDisplay: pDisplay,
            itemCount: 0,
            shippedTotal: 0,
            items: []
          });
        }
        const rec = pGroupMap.get(gKey);
        rec.itemCount++;
        const q = Number(it.shippedTotal) || 0;
        rec.shippedTotal += q;
        pTotalQty += q;
        rec.items.push(it);
      });

      const pRows = Array.from(pGroupMap.values()).sort(function(a, b) {
        if (sortBy === 'qty_desc') return (b.shippedTotal - a.shippedTotal) || a.customerName.localeCompare(b.customerName);
        if (sortBy === 'qty_asc') return (a.shippedTotal - b.shippedTotal) || a.customerName.localeCompare(b.customerName);
        const cCmp = a.customerName.localeCompare(b.customerName, undefined, { numeric: true, sensitivity: 'base' });
        if (cCmp !== 0) return cCmp;
        return a.modelCode.localeCompare(b.modelCode, undefined, { numeric: true, sensitivity: 'base' });
      });

      grandTotalQty += pTotalQty;
      pGrandOrderCount += pItems.length;
      pGrandGroupCount += pRows.length;

      sections.push({
        index: pIdx,
        periodKey: pk,
        periodDisplay: pDisplay,
        rows: pRows,
        orderCount: pItems.length,
        totalQty: pTotalQty
      });
    });

    filteredItems.forEach(function(it) {
      const szMap = it.shippedBySize || {};
      STANDARD_SIZES.forEach(function(sz) { sizeTotals[sz] += (Number(szMap[sz]) || 0); });
    });

    periodData = {
      sections: sections,
      grandTotalQty: grandTotalQty,
      grandOrderCount: pGrandOrderCount,
      grandGroupCount: pGrandGroupCount
    };
  }

  const totalRows = groupedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  if (page > totalPages) page = totalPages;
  const startIdx = (page - 1) * pageSize;
  const pageRows = exportAll ? groupedRows : groupedRows.slice(startIdx, startIdx + pageSize);

  return {
    status: true,
    data: {
      standardSizes: STANDARD_SIZES,
      activeModel: activeModel,
      modelTabs: modelTabs,
      viewMode: viewMode,
      kpis: kpis,
      orderTypeCounts: orderTypeCounts,
      rows: pageRows,
      totalRows: totalRows,
      filteredItemCount: filteredItems.length,
      page: page,
      pageSize: pageSize,
      totalPages: totalPages,
      grandTotalQty: grandTotalQty,
      sizeTotals: sizeTotals,
      periodData: periodData,
      analytics: analyticsData,
      allItems: exportAll ? filteredItems : [],
      mapping: {
        customerNames: sortNat(filterMappings.customerNames),
        modelCodes: sortNat(filterMappings.modelCodes),
        pantoneCodes: sortNat(filterMappings.pantoneCodes),
        separators: sortNat(filterMappings.separators),
        planningCodes: sortNat(filterMappings.planningCodes),
        orderTypes: sortNat(filterMappings.orderTypes),
        divisions: sortNat(filterMappings.divisions),
        periods: sortNat(filterMappings.periods)
      }
    }
  };
}

/**
 * Xây dựng khóa định danh 1 đơn hàng theo quy cách 5 trường:
 * Customer PO Number - Customer Name - Model Code - Pantone Code - Separator
 */
function buildBalanceKey_(po, customer, model, pantone, separator, orderType) {
  const norm = function(val) {
    return String(val ?? '').replace(/\s+/g, ' ').trim().toUpperCase();
  };
  return [
    norm(po),
    norm(customer),
    norm(model),
    norm(pantone),
    norm(separator),
    norm(orderType || 'Normal')
  ].join('__||__');
}

/**
 * Tìm chỉ mục cột đầu tiên khớp với một trong các tên gọi
 */
function findColumnIndex_(headers, names) {
  if (!headers || !headers.length) return -1;
  const upperNames = names.map(function(n) { return n.trim().toUpperCase(); });
  for (let i = 0; i < headers.length; i++) {
    const h = String(headers[i] || '').trim().toUpperCase();
    if (upperNames.indexOf(h) !== -1) return i;
  }
  return -1;
}

/**
 * Parse numeric quantity strings cleanly (handles commas, '-', empty cells)
 */
function parseQty_(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const s = String(val).replace(/,/g, '').trim();
  if (!s || s === '-') return 0;
  const n = Number(s);
  return isNaN(n) ? 0 : n;
}

/**
 * So sánh tăng dần theo:
 * 1. Model Code (tăng dần)
 * 2. Pantone Code (tăng dần)
 * 3. Fixed ETD (tăng dần / sớm nhất đến muộn nhất)
 */
function sortCompareModelPantoneEtd_(a, b) {
  // 1. Model Code tăng dần (A -> Z, tự nhiên 093 -> 101 -> 112)
  const aModel = String(a.modelCode || '').trim();
  const bModel = String(b.modelCode || '').trim();
  const mComp = aModel.localeCompare(bModel, undefined, { numeric: true, sensitivity: 'base' });
  if (mComp !== 0) return mComp;

  // 2. Pantone Code tăng dần
  const aPantone = String(a.pantoneCode || '').trim();
  const bPantone = String(b.pantoneCode || '').trim();
  const pComp = aPantone.localeCompare(bPantone, undefined, { numeric: true, sensitivity: 'base' });
  if (pComp !== 0) return pComp;

  // 3. Fixed ETD tăng dần (sớm nhất -> muộn nhất)
  const aDate = getEarliestDateNumber_(a.fixedETD);
  const bDate = getEarliestDateNumber_(b.fixedETD);
  if (aDate !== bDate) return aDate - bDate;

  // 4. Tiêu chí phụ: Planning Code hoặc Customer PO
  const aPlan = String(a.planningCode || a.poNumber || '');
  const bPlan = String(b.planningCode || b.poNumber || '');
  return aPlan.localeCompare(bPlan, undefined, { numeric: true, sensitivity: 'base' });
}

function getEarliestDateNumber_(val) {
  if (!val || val === '-') return 99999999;
  const str = String(val).split(',')[0].trim();
  return toOrderDateNumber_(str) || 99999999;
}

function normalizeOrderReportDate_(val) {
  if (!val) return '';
  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getFullYear();
    const m = String(val.getMonth() + 1).padStart(2, '0');
    const d = String(val.getDate()).padStart(2, '0');
    return y + '-' + m + '-' + d;
  }
  const s = String(val).trim();
  if (!s || s === '-') return '';
  let m = s.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})/);
  if (m) {
    return m[1] + '-' + String(Number(m[2])).padStart(2, '0') + '-' + String(Number(m[3])).padStart(2, '0');
  }
  m = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})/);
  if (m) {
    return m[3] + '-' + String(Number(m[2])).padStart(2, '0') + '-' + String(Number(m[1])).padStart(2, '0');
  }
  const d = new Date(s);
  if (!isNaN(d.getTime())) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  return s;
}

function toOrderDateNumber_(val) {
  if (!val) return null;
  if (val instanceof Date) {
    if (isNaN(val.getTime())) return null;
    return val.getFullYear() * 10000 + (val.getMonth() + 1) * 100 + val.getDate();
  }
  const s = String(val).trim();
  if (!s) return null;

  let match = s.match(/^(\d{4})[\/\-\.](\d{1,2})[\/\-\.](\d{1,2})/);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    return y * 10000 + m * 100 + d;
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

/**
 * ============================================================
 * SALES ORDER REPORT SERVICE (BÁO CÁO ĐƠN HÀNG - ORDER REPORT)
 *
 * Nguồn dữ liệu: Supabase public.order_list (ưu tiên) / fallback ORDER_LIST
 * Hỗ trợ 3 góc nhìn:
 *   1. By Items (Gộp theo Model Code + Pantone Code + Separator)
 *   2. By Planning Code (Gộp theo Planning Code)
 *   3. By Customer Name (Gộp theo Customer Name)
 * ============================================================
 */
var _orOrderDatasetCache = new Map();
var _orMappingCache = { ts: 0, mapping: null };
var OR_CACHE_TTL_MS = 30000;
var OR_MAPPING_TTL_MS = 60000;

function invalidateOrderReportCache_() {
  try {
    _orOrderDatasetCache.clear();
  } catch (_) {}
}

function supabaseFetchWithRetry_(path, options, maxRetries) {
  const attempts = Math.max(1, Number(maxRetries || 2));
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      return supabaseFetch_(path, options);
    } catch (err) {
      lastErr = err;
      if (i < attempts - 1 && typeof Utilities !== 'undefined' && typeof Utilities.sleep === 'function') {
        try { Utilities.sleep(300 * (i + 1)); } catch (_) {}
      }
    }
  }
  throw lastErr;
}

function fetchSupabaseOrderRowsFast_(selectCols, extraFilter) {
  const limit = 1000;
  // Use indexed PK order=id.asc and avoid Prefer: count=exact (which is ~4x slower on Supabase)
  const basePath = '/rest/v1/order_list?select=' + selectCols + '&order=id.asc' + (extraFilter ? '&' + extraFilter : '');
  const firstRes = supabaseFetchWithRetry_(basePath + '&limit=' + limit + '&offset=0', {}, 2);
  const allRows = (firstRes && Array.isArray(firstRes.json)) ? firstRes.json.slice() : [];
  if (allRows.length < limit) return allRows;

  // Fetch remaining pages in parallel batches of 3 with zero 1000-row limit
  const canFetchAll = (typeof UrlFetchApp !== 'undefined' && typeof UrlFetchApp.fetchAll === 'function');
  let offset = limit;
  const BATCH_SIZE = 3;

  while (true) {
    if (!canFetchAll) {
      const nextRes = supabaseFetchWithRetry_(basePath + '&limit=' + limit + '&offset=' + offset, {}, 2);
      const nextRows = (nextRes && Array.isArray(nextRes.json)) ? nextRes.json : [];
      if (nextRows.length > 0) Array.prototype.push.apply(allRows, nextRows);
      if (nextRows.length < limit) break;
      offset += limit;
      continue;
    }

    const reqs = [];
    const offsets = [];
    for (let b = 0; b < BATCH_SIZE; b++) {
      const off = offset + b * limit;
      offsets.push(off);
      reqs.push({
        url: SUPABASE_CONFIG.URL + basePath + '&limit=' + limit + '&offset=' + off,
        method: 'get',
        headers: {
          apikey: SUPABASE_CONFIG.API_KEY,
          Authorization: 'Bearer ' + SUPABASE_CONFIG.API_KEY,
          'Content-Type': 'application/json'
        },
        muteHttpExceptions: true
      });
    }

    const batchRes = UrlFetchApp.fetchAll(reqs);
    let done = false;
    for (let i = 0; i < batchRes.length; i++) {
      const r = batchRes[i];
      let chunk = [];
      if (r && r.getResponseCode() >= 200 && r.getResponseCode() < 300) {
        const parsed = JSON.parse(r.getContentText());
        if (Array.isArray(parsed)) chunk = parsed;
      } else {
        const retryRes = supabaseFetchWithRetry_(basePath + '&limit=' + limit + '&offset=' + offsets[i], {}, 2);
        if (retryRes && Array.isArray(retryRes.json)) chunk = retryRes.json;
      }
      if (chunk.length > 0) Array.prototype.push.apply(allRows, chunk);
      if (chunk.length < limit) {
        done = true;
        break;
      }
    }
    if (done) break;
    offset += BATCH_SIZE * limit;
  }

  return allRows;
}

function getSalesOrderReportData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return {
      status: false,
      code: "UNAUTHORIZED",
      message: "Your session has expired. Please login again."
    };
  }

  options = options || {};
  const viewMode = String(options.viewMode || 'items').trim().toLowerCase();
  let page = Math.max(1, Number(options.page || 1));
  let pageSize = (viewMode === 'period') ? 99999 : Math.min(500, Math.max(10, Number(options.pageSize || 40)));
  const search = String(options.search || '').trim().toLowerCase();
  const includeLossSample = (options.includeLossSample !== false);
  const sortBy = String(options.sortBy || 'model_pantone').trim();
  const filters = options.filters || {};
  const exportAll = (options.exportAll === true);
  const includeAllItems = (options.includeAllItems === true);
  const bypassCache = (options.bypassCache === true);

  let activeModel = String(options.modelCode || filters.modelCode || 'ALL').trim() || 'ALL';
  if (bypassCache) invalidateOrderReportCache_();

  const STANDARD_SIZES = [];
  for (let s = 1; s <= 15; s += 0.5) {
    STANDARD_SIZES.push(String(s));
  }

  const filterMappings = {
    customerNames: new Set(),
    modelCodes: new Set(),
    pantoneCodes: new Set(),
    separators: new Set(),
    planningCodes: new Set(),
    orderTypes: new Set(),
    divisions: new Set(),
    stages: new Set(),
    periods: new Set()
  };

  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled() && typeof getSupabaseMappingAllData === 'function') {
    try {
      const nowMapTs = Date.now();
      let cachedMapData = (!bypassCache && _orMappingCache.mapping && (nowMapTs - _orMappingCache.ts) < OR_MAPPING_TTL_MS)
        ? _orMappingCache.mapping
        : null;
      if (!cachedMapData) {
        const sbMap = getSupabaseMappingAllData(sessionToken);
        if (sbMap && sbMap.status && sbMap.data) {
          cachedMapData = sbMap.data;
          _orMappingCache.mapping = cachedMapData;
          _orMappingCache.ts = nowMapTs;
        }
      }
      if (cachedMapData) {
        (cachedMapData.customer || []).forEach(function(it) { if (it.name) filterMappings.customerNames.add(it.name); });
        (cachedMapData.model || []).forEach(function(it) { if (it.code) filterMappings.modelCodes.add(it.code); });
        (cachedMapData.pantone || []).forEach(function(it) { if (it.code) filterMappings.pantoneCodes.add(it.code); });
        (cachedMapData.separator || []).forEach(function(it) { if (it.code) filterMappings.separators.add(it.code); });
        (cachedMapData.orderType || []).forEach(function(it) { if (it.code) filterMappings.orderTypes.add(it.code); });
        (cachedMapData.division || []).forEach(function(it) { if (it.code) filterMappings.divisions.add(it.code); });
      }
    } catch (err) {
      Logger.log("getSalesOrderReportData mapping load note: " + err.message);
    }
  }

  let allItems = null;
  let orderData = null;
  let lastSupabaseError = '';

  if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled() && typeof fetchAllSupabaseRows_ === 'function') {
    try {
      const pushFilters = [];
      const addPushEq = function(col, val) {
        const v = String(val || '').trim();
        if (!v || /[%*]/.test(v)) return '';
        return col + '=ilike.' + encodeURIComponent(v);
      };
      if (activeModel.toUpperCase() !== 'ALL') {
        const fMod = addPushEq('model_code', activeModel);
        if (fMod) pushFilters.push(fMod);
      }
      if (filters.customerName) {
        const fCust = addPushEq('customer_name', filters.customerName);
        if (fCust) pushFilters.push(fCust);
      }
      if (filters.orderType) {
        const fOt = addPushEq('order_type', filters.orderType);
        if (fOt) pushFilters.push(fOt);
      }
      if (filters.pantoneCode) {
        const fPan = addPushEq('pantone_code', filters.pantoneCode);
        if (fPan) pushFilters.push(fPan);
      }
      if (filters.separator) {
        const fSep = addPushEq('separator', filters.separator);
        if (fSep) pushFilters.push(fSep);
      }
      if (filters.division) {
        const fDiv = addPushEq('division', filters.division);
        if (fDiv) pushFilters.push(fDiv);
      }
      const pf = String(filters.periodFrom || '').trim();
      const pt = String(filters.periodTo || '').trim();
      if (/^\d{4}-\d{2}$/.test(pf) && /^\d{4}-\d{2}$/.test(pt) && pf === pt) {
        pushFilters.push('period=eq.' + encodeURIComponent(pf));
      } else {
        if (/^\d{4}-\d{2}$/.test(pf)) pushFilters.push('period=gte.' + encodeURIComponent(pf));
        if (/^\d{4}-\d{2}$/.test(pt)) pushFilters.push('period=lte.' + encodeURIComponent(pt));
      }
      const cacheKey = pushFilters.join('&') || 'ALL';
      const nowTs = Date.now();
      const cachedEntry = (!bypassCache && _orOrderDatasetCache.get(cacheKey)) || null;
      if (cachedEntry && (nowTs - cachedEntry.ts) < OR_CACHE_TTL_MS) {
        allItems = cachedEntry.items;
      } else {
        const selectCols = 'id,no,planning_code,order_type,division,stage,customer_po,customer_name,model_code,pantone_code,separator,fixed_etd,period,order_date,divide,remark,total,size_1,size_1_5,size_2,size_2_5,size_3,size_3_5,size_4,size_4_5,size_5,size_5_5,size_6,size_6_5,size_7,size_7_5,size_8,size_8_5,size_9,size_9_5,size_10,size_10_5,size_11,size_11_5,size_12,size_12_5,size_13,size_13_5,size_14,size_14_5,size_15';
        const records = fetchSupabaseOrderRowsFast_(selectCols, pushFilters.join('&'));
        const sbSizeCols = (typeof SUPABASE_SIZE_COLS !== 'undefined' && Array.isArray(SUPABASE_SIZE_COLS))
          ? SUPABASE_SIZE_COLS
          : STANDARD_SIZES.map(function(sz) { return { size: sz, col: 'size_' + sz.replace('.', '_') }; });

        allItems = [];
        for (let i = 0; i < records.length; i++) {
          const rec = records[i];
          const po = String(rec.customer_po || '').trim();
          const customer = String(rec.customer_name || '').trim();
          const model = String(rec.model_code || '').trim();
          if (!po && !customer && !model) continue;

          const orderedBySize = {};
          let rowSizeSum = 0;
          for (let j = 0; j < sbSizeCols.length; j++) {
            const sc = sbSizeCols[j];
            const val = Number(rec[sc.col]) || 0;
            if (val > 0) {
              orderedBySize[sc.size] = val;
              rowSizeSum += val;
            }
          }
          const rowTotal = Number(rec.total) || 0;
          const finalTotal = rowTotal > 0 ? rowTotal : rowSizeSum;

          allItems.push({
            rowIndex: rec.id || (i + 1),
            poNumber: po,
            customerName: customer,
            modelCode: model,
            pantoneCode: String(rec.pantone_code || '').trim(),
            separator: String(rec.separator || '').trim(),
            orderType: String(rec.order_type || '').trim() || 'Normal',
            division: String(rec.division || '').trim(),
            stage: String(rec.stage || '').trim(),
            planningCode: String(rec.planning_code || '').trim(),
            fixedETD: normalizeOrderReportDate_(rec.fixed_etd),
            period: String(rec.period || '').trim(),
            orderDate: normalizeOrderReportDate_(rec.order_date),
            divide: String(rec.divide || '').trim(),
            remark: String(rec.remark || '').trim(),
            orderTotal: finalTotal,
            orderedBySize: orderedBySize
          });
        }
        allItems.sort(sortCompareModelPantoneEtd_);
        if (_orOrderDatasetCache.size >= 24) {
          const firstKey = _orOrderDatasetCache.keys().next().value;
          _orOrderDatasetCache.delete(firstKey);
        }
        _orOrderDatasetCache.set(cacheKey, { ts: nowTs, items: allItems });
      }
    } catch (e) {
      lastSupabaseError = (e && e.message) ? e.message : String(e);
      Logger.log("getSalesOrderReportData Supabase error: " + lastSupabaseError);
      allItems = null;
    }
  }

  if (!allItems) {
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled() && lastSupabaseError) {
      return {
        status: false,
        code: "SUPABASE_ERROR",
        message: "Lỗi kết nối dữ liệu (Supabase): " + lastSupabaseError
      };
    }
    try {
      const orderSheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
      orderData = orderSheet.getDataRange().getDisplayValues();
    } catch (err) {
      return {
        status: false,
        code: "DATABASE_ERROR",
        message: "Cannot open ORDER_LIST: " + err.message
      };
    }

    if (!orderData || orderData.length < 2) {
      return {
        status: true,
        data: {
          standardSizes: STANDARD_SIZES,
          allItems: [],
          rows: [],
          totalRows: 0,
          filteredItemCount: 0,
          page: 1,
          pageSize: pageSize,
          totalPages: 1,
          grandTotalQty: 0,
          sizeTotals: {},
          modelTabs: [{ modelCode: 'ALL', label: 'Tất Cả Model', count: 0 }],
          orderTypeCounts: {},
          kpis: { totalOrders: 0, totalPOs: 0, totalPlanningCodes: 0, totalOrderedQty: 0, avgPerOrder: 0, activeCustomers: 0, topCustomer: '-', topCustomerPct: 0, modelCount: 0, colorwayCount: 0, etdRange: '-', periodCount: 0 },
          mapping: {
            customerNames: [], modelCodes: [], pantoneCodes: [], separators: [],
            planningCodes: [], orderTypes: [], divisions: [], stages: [], periods: []
          }
        }
      };
    }

    const oHeaders = orderData[0];
    const oIdxPO = findColumnIndex_(oHeaders, ['CUSTOMER PO NUMBER', 'PO NUMBER', 'PO']);
    const oIdxCustomer = findColumnIndex_(oHeaders, ['CUSTOMER NAME', 'CUSTOMER']);
    const oIdxModel = findColumnIndex_(oHeaders, ['MODEL CODE', 'MODEL']);
    const oIdxPantone = findColumnIndex_(oHeaders, ['PANTONE CODE', 'PANTONE']);
    const oIdxSeparator = findColumnIndex_(oHeaders, ['SEPARATOR']);
    const oIdxOrderType = findColumnIndex_(oHeaders, ['ORDER TYPE', 'ORDER_TYPE']);
    const oIdxDivision = findColumnIndex_(oHeaders, ['DIVISION', 'IP']);
    const oIdxStage = findColumnIndex_(oHeaders, ['STAGE']);
    const oIdxPlanning = findColumnIndex_(oHeaders, ['PLANNING CODE', 'PLANNING_CODE', 'PLANNING']);
    const oIdxFixedETD = findColumnIndex_(oHeaders, ['FIXED ETD', 'ETD']);
    const oIdxPeriod = findColumnIndex_(oHeaders, ['PERIOD']);
    const oIdxOrderDate = findColumnIndex_(oHeaders, ['ORDER DATE', 'ORDER_DATE']);
    const oIdxDivide = findColumnIndex_(oHeaders, ['DIVIDE']);
    const oIdxRemark = findColumnIndex_(oHeaders, ['REMARK', 'NOTE']);
    const oIdxTotal = findColumnIndex_(oHeaders, ['TOTAL']);

    const oSizeCols = {};
    for (let c = 0; c < oHeaders.length; c++) {
      const sNorm = normalizeSizeHeader_(oHeaders[c]);
      if (sNorm) oSizeCols[sNorm] = c;
    }

    allItems = [];
    for (let r = 1; r < orderData.length; r++) {
      const row = orderData[r];
      const po = oIdxPO >= 0 ? String(row[oIdxPO] || '').trim() : '';
      const customer = oIdxCustomer >= 0 ? String(row[oIdxCustomer] || '').trim() : '';
      const model = oIdxModel >= 0 ? String(row[oIdxModel] || '').trim() : '';
      const pantone = oIdxPantone >= 0 ? String(row[oIdxPantone] || '').trim() : '';
      const separator = oIdxSeparator >= 0 ? String(row[oIdxSeparator] || '').trim() : '';
      const orderType = oIdxOrderType >= 0 ? String(row[oIdxOrderType] || '').trim() : '';
      const division = oIdxDivision >= 0 ? String(row[oIdxDivision] || '').trim() : '';
      const stage = oIdxStage >= 0 ? String(row[oIdxStage] || '').trim() : '';
      const planningCode = oIdxPlanning >= 0 ? String(row[oIdxPlanning] || '').trim() : '';
      const fixedETD = oIdxFixedETD >= 0 ? normalizeOrderReportDate_(row[oIdxFixedETD]) : '';
      const period = oIdxPeriod >= 0 ? String(row[oIdxPeriod] || '').trim() : '';
      const orderDate = oIdxOrderDate >= 0 ? normalizeOrderReportDate_(row[oIdxOrderDate]) : '';
      const divide = oIdxDivide >= 0 ? String(row[oIdxDivide] || '').trim() : '';
      const remark = oIdxRemark >= 0 ? String(row[oIdxRemark] || '').trim() : '';

      if (!po && !customer && !model) continue;

      const orderedBySize = {};
      let rowSizeSum = 0;
      for (const sNorm in oSizeCols) {
        const col = oSizeCols[sNorm];
        const val = parseQty_(row[col]);
        if (val > 0) {
          orderedBySize[sNorm] = val;
          rowSizeSum += val;
        }
      }

      const rowTotal = oIdxTotal >= 0 ? parseQty_(row[oIdxTotal]) : 0;
      const finalTotal = rowTotal > 0 ? rowTotal : rowSizeSum;

      allItems.push({
        rowIndex: r,
        poNumber: po,
        customerName: customer,
        modelCode: model,
        pantoneCode: pantone,
        separator: separator,
        orderType: orderType || 'Normal',
        division: division,
        stage: stage,
        planningCode: planningCode,
        fixedETD: fixedETD,
        period: period,
        orderDate: orderDate,
        divide: divide,
        remark: remark,
        orderTotal: finalTotal,
        orderedBySize: orderedBySize
      });
    }

    allItems.sort(sortCompareModelPantoneEtd_);
  }

  if (allItems.length === 0) {
    return {
      status: true,
      data: {
        standardSizes: STANDARD_SIZES,
        activeModel: activeModel,
        modelTabs: [{ modelCode: 'ALL', label: 'Tất Cả Model', count: 0 }],
        viewMode: viewMode,
        kpis: { totalOrders: 0, totalPOs: 0, totalPlanningCodes: 0, totalOrderedQty: 0, avgPerOrder: 0, activeCustomers: 0, topCustomer: '-', topCustomerPct: 0, modelCount: 0, colorwayCount: 0, etdRange: '-', periodCount: 0 },
        orderTypeCounts: {},
        rows: [],
        totalRows: 0,
        filteredItemCount: 0,
        page: 1,
        pageSize: pageSize,
        totalPages: 1,
        grandTotalQty: 0,
        sizeTotals: {},
        analytics: { topCustomers: [], topModels: [], byPeriod: [] },
        allItems: [],
        mapping: {
          customerNames: Array.from(filterMappings.customerNames).sort(),
          modelCodes: Array.from(filterMappings.modelCodes).sort(),
          pantoneCodes: Array.from(filterMappings.pantoneCodes).sort(),
          separators: Array.from(filterMappings.separators).sort(),
          planningCodes: [],
          orderTypes: Array.from(filterMappings.orderTypes).sort(),
          divisions: Array.from(filterMappings.divisions).sort(),
          stages: [],
          periods: []
        }
      }
    };
  }

  const sortNat = function(arr) {
    return Array.from(arr).filter(Boolean).sort(function(a, b) {
      return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
    });
  };

  // 1. Lọc theo bộ lọc & search trên server
  const matchBase = function(item, opts) {
    opts = opts || {};
    if (!opts.ignoreLossSample && !includeLossSample) {
      const otUp = String(item.orderType || '').trim().toUpperCase();
      const plUp = String(item.planningCode || '').trim().toUpperCase();
      const poUp = String(item.poNumber || '').trim().toUpperCase();
      if (otUp.indexOf('LOSS') !== -1 || plUp.indexOf('/LOSS') !== -1 || poUp.indexOf('LOSS') !== -1 ||
          otUp.indexOf('SAMPLE') !== -1 || otUp === 'SMP' || plUp.indexOf('/SAMPLE') !== -1) {
        return false;
      }
    }
    if (!opts.ignoreSearch && search) {
      const haystack = [
        item.poNumber, item.customerName, item.modelCode, item.pantoneCode,
        item.separator, item.planningCode, item.orderType, item.division, item.period, item.remark
      ].join(' ').toLowerCase();
      if (haystack.indexOf(search) === -1) return false;
    }
    if (!opts.ignoreOrderTypePill && filters.orderTypePill && filters.orderTypePill !== 'ALL') {
      if (String(item.orderType || '').trim().toUpperCase() !== String(filters.orderTypePill).toUpperCase()) return false;
    }
    if (filters.orderType && String(item.orderType || '').trim().toUpperCase() !== String(filters.orderType).trim().toUpperCase()) return false;
    if (filters.customerName && String(item.customerName || '').trim().toUpperCase() !== String(filters.customerName).trim().toUpperCase()) return false;
    if (!opts.ignoreModel && activeModel && activeModel.toUpperCase() !== 'ALL' && String(item.modelCode || '').trim().toUpperCase() !== activeModel.toUpperCase()) return false;
    if (filters.pantoneCode && String(item.pantoneCode || '').trim().toUpperCase() !== String(filters.pantoneCode).trim().toUpperCase()) return false;
    if (filters.separator && String(item.separator || '').trim().toUpperCase() !== String(filters.separator).trim().toUpperCase()) return false;
    if (filters.planningCode && String(item.planningCode || '').toUpperCase().indexOf(String(filters.planningCode).trim().toUpperCase()) === -1) return false;
    if (filters.customerPO && String(item.poNumber || '').toUpperCase().indexOf(String(filters.customerPO).trim().toUpperCase()) === -1) return false;
    if (filters.division && String(item.division || '').trim().toUpperCase() !== String(filters.division).trim().toUpperCase()) return false;
    if (filters.period && String(item.period || '').toUpperCase().indexOf(String(filters.period).trim().toUpperCase()) === -1) return false;
    if (filters.periodFrom || filters.periodTo) {
      const parsePeriodNum = function(val) {
        const s = String(val || '').trim();
        if (!s) return null;
        let m = s.match(/^(\d{4})[\/\-\.](\d{1,2})/);
        if (m) return Number(m[1]) * 100 + Number(m[2]);
        m = s.match(/^(\d{1,2})[\/\-\.](\d{4})/);
        if (m) return Number(m[2]) * 100 + Number(m[1]);
        return null;
      };
      const pNum = parsePeriodNum(item.period);
      const fromP = parsePeriodNum(filters.periodFrom);
      const toP = parsePeriodNum(filters.periodTo);
      if (fromP && (!pNum || pNum < fromP)) return false;
      if (toP && (!pNum || pNum > toP)) return false;
    }

    if (filters.fixedETDFrom || filters.fixedETDTo) {
      const etdNum = toOrderDateNumber_(item.fixedETD);
      const fromNum = toOrderDateNumber_(filters.fixedETDFrom);
      const toNum = toOrderDateNumber_(filters.fixedETDTo);
      if (fromNum && (!etdNum || etdNum < fromNum)) return false;
      if (toNum && (!etdNum || etdNum > toNum)) return false;
    }
    if (filters.orderDateFrom || filters.orderDateTo) {
      const odNum = toOrderDateNumber_(item.orderDate);
      const fromNum2 = toOrderDateNumber_(filters.orderDateFrom);
      const toNum2 = toOrderDateNumber_(filters.orderDateTo);
      if (fromNum2 && (!odNum || odNum < fromNum2)) return false;
      if (toNum2 && (!odNum || odNum > toNum2)) return false;
    }
    return true;
  };

  const itemsForModelTabs = allItems.filter(function(it) { return matchBase(it, { ignoreModel: true }); });
  const orModelCountMap = new Map();
  itemsForModelTabs.forEach(function(it) {
    const m = String(it.modelCode || '').trim();
    if (m) orModelCountMap.set(m, (orModelCountMap.get(m) || 0) + 1);
  });
  const modelTabs = [{ modelCode: 'ALL', label: 'Tất Cả Model', count: itemsForModelTabs.length }];
  sortNat(Array.from(orModelCountMap.keys())).forEach(function(m) {
    modelTabs.push({ modelCode: m, label: m, count: orModelCountMap.get(m) || 0 });
  });

  const itemsForTypePills = allItems.filter(function(it) { return matchBase(it, { ignoreOrderTypePill: true }); });
  const orderTypeCounts = {};
  itemsForTypePills.forEach(function(it) {
    const ot = String(it.orderType || 'Normal').trim();
    orderTypeCounts[ot] = (orderTypeCounts[ot] || 0) + 1;
  });

  const filteredItems = allItems.filter(function(it) { return matchBase(it, {}); });

  // 2. Tính KPI trên tập filteredItems của Model đang chọn
  let kpiGrandQty = 0;
  const kpiPoSet = new Set();
  const kpiPlanSet = new Set();
  const kpiCustTotals = {};
  const kpiModelTotals = {};
  const kpiPeriodTotals = {};
  const kpiModelSet = new Set();
  const kpiColorwaySet = new Set();
  const kpiPeriodSet = new Set();
  const kpiEtdList = [];

  filteredItems.forEach(function(it) {
    const qty = Number(it.orderTotal) || 0;
    kpiGrandQty += qty;
    if (it.poNumber) kpiPoSet.add(it.poNumber);
    if (it.planningCode) kpiPlanSet.add(it.planningCode);
    const cKey = it.customerName || '(No Customer)';
    if (it.customerName) kpiCustTotals[it.customerName] = (kpiCustTotals[it.customerName] || 0) + qty;
    else kpiCustTotals[cKey] = (kpiCustTotals[cKey] || 0) + qty;
    const mKey = it.modelCode || '(No Model)';
    kpiModelTotals[mKey] = (kpiModelTotals[mKey] || 0) + qty;
    const pKey = it.period || (it.fixedETD ? String(it.fixedETD).slice(0, 7) : 'N/A');
    kpiPeriodTotals[pKey] = (kpiPeriodTotals[pKey] || 0) + qty;
    if (it.modelCode) kpiModelSet.add(it.modelCode);
    kpiColorwaySet.add((it.modelCode || '') + '|' + (it.pantoneCode || '') + '|' + (it.separator || ''));
    if (it.period) kpiPeriodSet.add(it.period);
    const etdN = toOrderDateNumber_(it.fixedETD);
    if (etdN > 0) kpiEtdList.push({ num: etdN, str: it.fixedETD });
  });
  const toAnalyticsList = function(obj) {
    return Object.keys(obj).map(function(k) { return { label: k, qty: obj[k] }; }).sort(function(a, b) { return b.qty - a.qty; });
  };
  const analyticsData = {
    topCustomers: toAnalyticsList(kpiCustTotals),
    topModels: toAnalyticsList(kpiModelTotals),
    byPeriod: toAnalyticsList(kpiPeriodTotals)
  };
  kpiEtdList.sort(function(a, b) { return a.num - b.num; });
  const custKeys = Object.keys(kpiCustTotals).sort(function(a, b) { return kpiCustTotals[b] - kpiCustTotals[a]; });
  const topCustomer = custKeys.length > 0 ? custKeys[0] : '-';
  const topCustomerPct = (custKeys.length > 0 && kpiGrandQty > 0) ? Math.round((kpiCustTotals[topCustomer] / kpiGrandQty) * 1000) / 10 : 0;
  let etdRange = '-';
  if (kpiEtdList.length === 1) etdRange = kpiEtdList[0].str;
  else if (kpiEtdList.length > 1) {
    etdRange = (kpiEtdList[0].str === kpiEtdList[kpiEtdList.length - 1].str)
      ? kpiEtdList[0].str
      : (kpiEtdList[0].str + ' → ' + kpiEtdList[kpiEtdList.length - 1].str);
  }

  const kpis = {
    totalOrders: filteredItems.length,
    totalPOs: kpiPoSet.size,
    totalPlanningCodes: kpiPlanSet.size,
    totalOrderedQty: kpiGrandQty,
    avgPerOrder: filteredItems.length > 0 ? Math.round(kpiGrandQty / filteredItems.length) : 0,
    activeCustomers: custKeys.length,
    topCustomer: topCustomer,
    topCustomerPct: topCustomerPct,
    modelCount: kpiModelSet.size,
    colorwayCount: kpiColorwaySet.size,
    etdRange: etdRange,
    periodCount: kpiPeriodSet.size
  };

  // 3. Gom nhóm & phân trang trên server
  const sizeTotals = {};
  STANDARD_SIZES.forEach(function(sz) { sizeTotals[sz] = 0; });
  let grandTotalQty = 0;
  let groupedRows = [];

  if (viewMode !== 'period') {
    const groupMap = new Map();
    filteredItems.forEach(function(it) {
      let key = '';
      if (viewMode === 'planning') {
        key = (String(it.planningCode || '').trim() || '(NO PLANNING CODE)').toUpperCase();
      } else if (viewMode === 'customer') {
        key = (String(it.customerName || '').trim() || '(NO CUSTOMER)').toUpperCase();
      } else if (viewMode === 'model') {
        key = (String(it.modelCode || '').trim() || '(NO MODEL)').toUpperCase();
      } else {
        const m = String(it.modelCode || '').trim().toUpperCase() || 'NO_MODEL';
        const p = String(it.pantoneCode || '').trim().toUpperCase() || 'NO_PANTONE';
        const sep = String(it.separator || '').trim().toUpperCase() || 'NO_SEP';
        key = m + '___' + p + '___' + sep;
      }
      if (!groupMap.has(key)) {
        const szObj = {};
        STANDARD_SIZES.forEach(function(sz) { szObj[sz] = 0; });
        groupMap.set(key, {
          groupId: viewMode + '_' + encodeURIComponent(key),
          modelCode: (viewMode === 'items' || viewMode === 'model') ? (it.modelCode || (viewMode === 'model' ? '(No Model)' : '-')) : '',
          pantoneCode: viewMode === 'items' ? (it.pantoneCode || '-') : '',
          separator: viewMode === 'items' ? (it.separator || '-') : '',
          planningCode: viewMode === 'planning' ? (it.planningCode || '(No Planning Code)') : '',
          customerName: viewMode === 'customer' ? (it.customerName || '(No Customer)') : '',
          customerSet: new Set(),
          modelSet: new Set(),
          pantoneSet: new Set(),
          separatorSet: new Set(),
          planningSet: new Set(),
          poSet: new Set(),
          etdSet: new Set(),
          orderTypeSet: new Set(),
          itemCount: 0,
          orderTotal: 0,
          orderedBySize: szObj,
          items: []
        });
      }
      const rec = groupMap.get(key);
      rec.itemCount++;
      if (it.customerName) rec.customerSet.add(it.customerName);
      if (it.modelCode) rec.modelSet.add(it.modelCode);
      if (it.pantoneCode) rec.pantoneSet.add(it.pantoneCode);
      if (it.separator) rec.separatorSet.add(it.separator);
      if (it.planningCode) rec.planningSet.add(it.planningCode);
      if (it.poNumber) rec.poSet.add(it.poNumber);
      if (it.fixedETD) rec.etdSet.add(it.fixedETD);
      if (it.orderType) rec.orderTypeSet.add(it.orderType);
      rec.orderTotal += (Number(it.orderTotal) || 0);
      const szMap = it.orderedBySize || {};
      for (const sz in szMap) {
        if (szMap[sz] > 0) rec.orderedBySize[sz] = (rec.orderedBySize[sz] || 0) + Number(szMap[sz]);
      }
      rec.items.push(it);
    });

    groupMap.forEach(function(g) {
      const custArr = sortNat(g.customerSet);
      const modArr = sortNat(g.modelSet);
      const panArr = sortNat(g.pantoneSet);
      const sepArr = sortNat(g.separatorSet);
      const etdArr = Array.from(g.etdSet).filter(Boolean).sort(function(a, b) { return toOrderDateNumber_(a) - toOrderDateNumber_(b); });
      const typeArr = sortNat(g.orderTypeSet);

      if (viewMode !== 'customer') g.customerName = custArr.join(', ') || '-';
      if (viewMode !== 'items' && viewMode !== 'model') {
        g.modelCode = modArr.join(', ') || '-';
      }
      if (viewMode !== 'items') {
        g.pantoneCode = panArr.join(', ') || '-';
        g.separator = sepArr.join(', ') || '-';
      }
      if (viewMode !== 'planning') g.planningCode = sortNat(g.planningSet).join(', ') || '-';
      g.poCount = g.poSet.size;
      g.modelCount = modArr.length;
      g.pantoneCount = panArr.length;
      g.planningCount = g.planningSet.size;
      g.orderType = typeArr.join(', ') || '-';
      g.fixedETD = etdArr.length > 2 ? (etdArr[0] + ' → ' + etdArr[etdArr.length - 1]) : (etdArr.join(', ') || '-');
      g.earliestEtdNum = etdArr.length > 0 ? toOrderDateNumber_(etdArr[0]) : 99999999;
      g.sharePct = kpiGrandQty > 0 ? Math.round((g.orderTotal / kpiGrandQty) * 1000) / 10 : 0;

      delete g.customerSet; delete g.modelSet; delete g.pantoneSet; delete g.separatorSet;
      delete g.planningSet; delete g.poSet; delete g.etdSet; delete g.orderTypeSet;

      grandTotalQty += g.orderTotal;
      STANDARD_SIZES.forEach(function(sz) {
        sizeTotals[sz] += (g.orderedBySize[sz] || 0);
      });
      groupedRows.push(g);
    });

    groupedRows.sort(function(a, b) {
      if (sortBy === 'model_pantone') {
        const ma = String(a.modelCode || '').trim().toUpperCase();
        const mb = String(b.modelCode || '').trim().toUpperCase();
        if (ma !== mb) return ma < mb ? -1 : 1;
        const pa = String(a.pantoneCode || '').trim().toUpperCase();
        const pb = String(b.pantoneCode || '').trim().toUpperCase();
        if (pa !== pb) return pa < pb ? -1 : 1;
        if (a.earliestEtdNum !== b.earliestEtdNum) return a.earliestEtdNum - b.earliestEtdNum;
        return String(a.planningCode || '').localeCompare(String(b.planningCode || ''), undefined, { sensitivity: 'base' });
      }
      if (sortBy === 'qty_desc') return (b.orderTotal - a.orderTotal) || String(a.modelCode || '').localeCompare(String(b.modelCode || ''));
      if (sortBy === 'qty_asc') return (a.orderTotal - b.orderTotal) || String(a.modelCode || '').localeCompare(String(b.modelCode || ''));
      if (sortBy === 'etd_asc') return (a.earliestEtdNum - b.earliestEtdNum) || (b.orderTotal - a.orderTotal);
      if (sortBy === 'customer_asc') {
        const cc = String(a.customerName || '').localeCompare(String(b.customerName || ''), undefined, { numeric: true, sensitivity: 'base' });
        return cc !== 0 ? cc : (b.orderTotal - a.orderTotal);
      }
      if (viewMode === 'customer') return (b.orderTotal - a.orderTotal) || String(a.customerName || '').localeCompare(String(b.customerName || ''));
      const mc = String(a.modelCode || '').localeCompare(String(b.modelCode || ''), undefined, { numeric: true, sensitivity: 'base' });
      if (mc !== 0) return mc;
      const pc = String(a.pantoneCode || '').localeCompare(String(b.pantoneCode || ''), undefined, { numeric: true, sensitivity: 'base' });
      if (pc !== 0) return pc;
      if (a.earliestEtdNum !== b.earliestEtdNum) return a.earliestEtdNum - b.earliestEtdNum;
      return String(a.planningCode || '').localeCompare(String(b.planningCode || ''), undefined, { numeric: true, sensitivity: 'base' });
    });
  } else {
    grandTotalQty = kpiGrandQty;
    filteredItems.forEach(function(it) {
      const sm = it.orderedBySize || {};
      for (const sz in sm) {
        if (sm[sz] > 0) sizeTotals[sz] = (sizeTotals[sz] || 0) + Number(sm[sz]);
      }
    });
  }

  const totalRows = groupedRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize));
  if (page > totalPages) page = totalPages;
  const startIdx = (page - 1) * pageSize;
  const pageRows = exportAll ? groupedRows : groupedRows.slice(startIdx, startIdx + pageSize);

  let clientAllItems = [];
  let clientAllItemsIncluded = false;
  if (viewMode === 'period' || exportAll) {
    clientAllItems = filteredItems;
    clientAllItemsIncluded = true;
  } else if (includeAllItems) {
    const clientBase = allItems.filter(function(it) {
      return matchBase(it, { ignoreLossSample: true, ignoreOrderTypePill: true, ignoreSearch: true });
    });
    if (clientBase.length <= 10000) {
      clientAllItems = clientBase;
      clientAllItemsIncluded = true;
    }
  }

  return {
    status: true,
    data: {
      standardSizes: STANDARD_SIZES,
      activeModel: activeModel,
      modelTabs: modelTabs,
      viewMode: viewMode,
      kpis: kpis,
      orderTypeCounts: orderTypeCounts,
      rows: pageRows,
      totalRows: totalRows,
      filteredItemCount: filteredItems.length,
      page: page,
      pageSize: pageSize,
      totalPages: totalPages,
      grandTotalQty: grandTotalQty,
      sizeTotals: sizeTotals,
      analytics: analyticsData,
      allItems: clientAllItems,
      allItemsIncluded: clientAllItemsIncluded,
      mapping: {
        customerNames: sortNat(filterMappings.customerNames),
        modelCodes: sortNat(filterMappings.modelCodes),
        pantoneCodes: sortNat(filterMappings.pantoneCodes),
        separators: sortNat(filterMappings.separators),
        planningCodes: sortNat(filterMappings.planningCodes),
        orderTypes: sortNat(filterMappings.orderTypes),
        divisions: sortNat(filterMappings.divisions),
        stages: sortNat(filterMappings.stages),
        periods: sortNat(filterMappings.periods)
      }
    }
  };
}
