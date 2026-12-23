/**
 * ============================================================
 * PACKING & FINISHED GOODS WAREHOUSE SERVICE
 * - Packing Production (mirrors IP Sole Molding Production Progress)
 * - Auto-sync Packing -> transactions (tx_type = 'IN')
 * - Finished Goods Outbound -> transactions (tx_type = 'OUT')
 * - Finished Goods Inventory Report (IN - OUT = Stock Balance)
 * ============================================================
 */

function pkSizeColName_(sz) {
  return 'size_' + String(sz).replace('.', '_');
}

function pkExtractSizesFromDbRow_(r) {
  const sizes = {};
  let total = 0;
  IP_STANDARD_SIZES.forEach(function(sz) {
    const val = Number(r[pkSizeColName_(sz)] || 0);
    sizes[sz] = val;
    total += val;
  });
  return { sizes: sizes, total: Number(r.total !== undefined && r.total !== null ? r.total : total) || total };
}

function pkBuildSizeDbFields_(sizesObj) {
  const fields = {};
  let total = 0;
  IP_STANDARD_SIZES.forEach(function(sz) {
    const num = Math.max(0, Number((sizesObj && sizesObj[sz]) || 0) || 0);
    fields[pkSizeColName_(sz)] = num;
    total += num;
  });
  return { fields: fields, total: total };
}

function pkGetMappingStageMap_(categoryName) {
  const map = {};
  try {
    const res = supabaseFetch_('/rest/v1/master_mapping?category=eq.' + encodeURIComponent(categoryName) + '&select=code,name,description&limit=2000');
    if (res && Array.isArray(res.json)) {
      res.json.forEach(function(r) {
        if (r.code) map[String(r.code).trim()] = String(r.name || '').trim();
      });
    }
  } catch (e) {
    Logger.log('pkGetMappingStageMap_ error (' + categoryName + '): ' + e.message);
  }
  return map;
}

function pkUpsertMasterMapping_(categoryName, code, name, description) {
  const encCat = encodeURIComponent(categoryName);
  const encCode = encodeURIComponent(code);
  const existing = supabaseFetch_('/rest/v1/master_mapping?category=eq.' + encCat + '&code=eq.' + encCode + '&select=id');
  if (existing && Array.isArray(existing.json) && existing.json.length > 0) {
    supabaseFetch_('/rest/v1/master_mapping?id=eq.' + existing.json[0].id, {
      method: 'patch',
      payload: { name: String(name || ''), description: String(description || '') }
    });
  } else {
    supabaseFetch_('/rest/v1/master_mapping', {
      method: 'post',
      payload: [{
        category: categoryName,
        code: String(code),
        name: String(name || ''),
        description: String(description || '')
      }]
    });
  }
}

function pkFetchOrderListSupabase_() {
  const res = supabaseFetch_('/rest/v1/order_list?select=*&order=id.asc&limit=10000');
  if (!res || !Array.isArray(res.json)) return [];
  return res.json;
}

function pkFetchPackingRowsSupabase_(modelFilter) {
  let q = '/rest/v1/pk_production?select=*&order=product_date.asc,id.asc&limit=10000';
  if (modelFilter && modelFilter !== 'ALL') {
    q = '/rest/v1/pk_production?model_code=eq.' + encodeURIComponent(modelFilter) + '&select=*&order=product_date.asc,id.asc&limit=10000';
  }
  const res = supabaseFetch_(q);
  return (res && Array.isArray(res.json)) ? res.json : [];
}

function pkSyncTransactionInbound_(pkRow, userName) {
  const sizeData = pkBuildSizeDbFields_(pkRow.sizes);
  const txPayload = Object.assign({
    tx_type: 'IN',
    source_ref: pkRow.record_id,
    planning_code: pkRow.planning_code || '',
    order_type: pkRow.order_type || 'Normal',
    customer_name: pkRow.customer_name || '',
    model_code: pkRow.model_code || '',
    pantone_code: pkRow.pantone_code || '',
    separator: pkRow.separator || '',
    fixed_etd: pkRow.fixed_etd || '',
    tx_date: pkRow.product_date || '',
    shift: pkRow.shift || '',
    warehouse: 'FG-WH',
    destination: 'Packing Inbound',
    total: sizeData.total,
    note: pkRow.note || '',
    updated_at: new Date().toISOString()
  }, sizeData.fields);

  const existing = supabaseFetch_('/rest/v1/fg_transactions?source_ref=eq.' + encodeURIComponent(pkRow.record_id) + '&tx_type=eq.IN&select=id');
  if (existing && Array.isArray(existing.json) && existing.json.length > 0) {
    supabaseFetch_('/rest/v1/fg_transactions?id=eq.' + existing.json[0].id, {
      method: 'patch',
      payload: txPayload
    });
  } else {
    txPayload.tx_id = 'IN-' + String(pkRow.record_id || Date.now());
    txPayload.created_by = userName || pkRow.created_by || '';
    supabaseFetch_('/rest/v1/fg_transactions', {
      method: 'post',
      payload: [txPayload]
    });
  }
}

/**
 * ============================================================
 * 1. PACKING PRODUCTION DATA & CRUD
 * ============================================================
 */
function getPackingProductionData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    options = options || {};
    const requestedModel = String(options.model || '').trim();
    const stageFilter = String(options.stage || 'ALL').trim().toUpperCase();
    const search = String(options.search || '').trim().toLowerCase();
    const periodFrom = normalizePeriod_(options.periodFrom || '');
    const periodTo = normalizePeriod_(options.periodTo || '');
    const prodDateFrom = String(options.prodDateFrom || '').trim();
    const prodDateTo = String(options.prodDateTo || '').trim();
    const hasProdDateFilter = Boolean(prodDateFrom || prodDateTo);
    const hasPeriodFilter = Boolean(periodFrom || periodTo);

    const standardSizes = IP_STANDARD_SIZES.map(function(sz) {
      return { size: sz, mm: getIpSizeMm(sz) };
    });

    const rawOrders = pkFetchOrderListSupabase_();
    const stageMap = pkGetMappingStageMap_('pk_planning_stage');
    const lossMap = pkGetMappingStageMap_('pk_planning_loss');

    const groupMap = {};
    const modelOrderCounts = {};
    const modelSet = new Set();

    rawOrders.forEach(function(o) {
      const oType = String(o.order_type || '').trim().toUpperCase();
      if (oType === 'LOSS') return;
      const pCode = String(o.planning_code || '').trim();
      if (!pCode) return;

      const mCode = String(o.model_code || '').trim() || 'OTHER';
      modelSet.add(mCode);
      if (!groupMap[pCode]) {
        modelOrderCounts[mCode] = (modelOrderCounts[mCode] || 0) + 1;
        const sizes = {};
        IP_STANDARD_SIZES.forEach(function(sz) { sizes[sz] = 0; });
        groupMap[pCode] = {
          planningCode: pCode,
          customerName: String(o.customer_name || '').trim(),
          modelCode: mCode,
          pantoneCode: String(o.pantone_code || '').trim(),
          separator: String(o.separator || '').trim(),
          orderType: String(o.order_type || 'Normal').trim(),
          fixedETD: String(o.fixed_etd || '').trim(),
          periodKey: normalizePeriod_(o.period || o.fixed_etd || ''),
          stage: stageMap[pCode] || 'PRD',
          lossRate: 0,
          orderSizes: sizes,
          orderTotal: 0,
          lossSizes: {},
          lossTotal: 0,
          prodTotal: 0,
          remainSizes: {},
          remainTotal: 0,
          entries: []
        };
      }
      const g = groupMap[pCode];
      const extracted = pkExtractSizesFromDbRow_(o);
      IP_STANDARD_SIZES.forEach(function(sz) {
        g.orderSizes[sz] += Number(extracted.sizes[sz] || 0);
      });
      g.orderTotal += Number(extracted.total || 0);
    });

    const sortedModels = Array.from(modelSet).sort();
    let resolvedModel = requestedModel;
    if (!resolvedModel) {
      resolvedModel = sortedModels.length > 0 ? sortedModels[0] : 'ALL';
    }

    const modelTabs = sortedModels.map(function(m) {
      return { modelCode: m, count: modelOrderCounts[m] || 0 };
    });

    // Fetch packing_production rows (handle table not yet created cleanly)
    let pkRows = [];
    let tableWarning = '';
    try {
      pkRows = pkFetchPackingRowsSupabase_(resolvedModel === 'ALL' ? '' : resolvedModel);
    } catch (eTbl) {
      const msg = String((eTbl && eTbl.message) || '');
      if (msg.indexOf('42P01') !== -1 || msg.indexOf('(404)') !== -1 || msg.indexOf('does not exist') !== -1) {
        tableWarning = 'TABLE_NOT_FOUND';
      } else {
        throw eTbl;
      }
    }

    const entriesByPlan = {};
    pkRows.forEach(function(r) {
      const pCode = String(r.planning_code || '').trim();
      if (!pCode) return;
      const pDate = String(r.product_date || '').trim();
      if (hasProdDateFilter) {
        if (prodDateFrom && pDate < prodDateFrom) return;
        if (prodDateTo && pDate > prodDateTo) return;
      }
      const extracted = pkExtractSizesFromDbRow_(r);
      if (!entriesByPlan[pCode]) entriesByPlan[pCode] = [];
      entriesByPlan[pCode].push({
        recordId: r.record_id,
        planningCode: pCode,
        productDate: pDate,
        shift: r.shift || 'Ca A',
        note: r.note || '',
        total: extracted.total,
        sizes: extracted.sizes,
        createdBy: r.created_by || ''
      });
    });

    const allGroups = [];
    Object.keys(groupMap).forEach(function(pCode) {
      const g = groupMap[pCode];
      if (resolvedModel && resolvedModel !== 'ALL' && g.modelCode !== resolvedModel) return;

      IP_STANDARD_SIZES.forEach(function(sz) {
        g.lossSizes[sz] = 0;
      });
      g.lossTotal = 0;

      const entries = entriesByPlan[pCode] || [];
      g.entries = entries;

      const prodSums = {};
      IP_STANDARD_SIZES.forEach(function(sz) { prodSums[sz] = 0; });
      let prodTot = 0;
      entries.forEach(function(ent) {
        IP_STANDARD_SIZES.forEach(function(sz) {
          prodSums[sz] += Number((ent.sizes && ent.sizes[sz]) || 0);
        });
        prodTot += Number(ent.total || 0);
      });
      g.prodTotal = prodTot;

      let remTot = 0;
      IP_STANDARD_SIZES.forEach(function(sz) {
        const target = g.orderSizes[sz] || 0;
        const rem = target - (prodSums[sz] || 0);
        g.remainSizes[sz] = rem;
        remTot += rem;
      });
      g.remainTotal = remTot;
      const targetTot = g.orderTotal;
      g.completionRate = targetTot > 0 ? Math.min(100, Math.round((prodTot / targetTot) * 100)) : 0;

      if (!stageMap[pCode] && targetTot > 0 && prodTot >= targetTot) {
        g.stage = 'COMP';
      }
      allGroups.push(g);
    });

    const filteredGroups = allGroups.filter(function(g) {
      if (hasPeriodFilter) {
        const pk = normalizePeriod_(g.periodKey || g.fixedETD);
        if (periodFrom && (!pk || pk < periodFrom)) return false;
        if (periodTo && (!pk || pk > periodTo)) return false;
      }
      if (stageFilter !== 'ALL' && String(g.stage || 'PRD').toUpperCase() !== stageFilter) return false;
      if (search) {
        const hay = [g.planningCode, g.customerName, g.modelCode, g.pantoneCode, g.separator, g.fixedETD].join(' ').toLowerCase();
        if (!hay.includes(search)) return false;
      }
      return true;
    });

    const cmp = function(a, b) {
      const m = String(a.modelCode || '').localeCompare(String(b.modelCode || ''));
      if (m !== 0) return m;
      const p = String(a.pantoneCode || '').localeCompare(String(b.pantoneCode || ''));
      if (p !== 0) return p;
      const e = String(a.fixedETD || '').localeCompare(String(b.fixedETD || ''));
      if (e !== 0) return e;
      return String(a.planningCode || '').localeCompare(String(b.planningCode || ''));
    };
    allGroups.sort(cmp);
    filteredGroups.sort(cmp);

    return {
      status: true,
      warning: tableWarning,
      data: {
        activeModel: resolvedModel,
        modelTabs: modelTabs,
        currentModelFilter: resolvedModel,
        currentStageFilter: stageFilter,
        standardSizes: standardSizes,
        groups: filteredGroups,
        allGroups: allGroups,
        totalGroups: filteredGroups.length
      }
    };
  } catch (err) {
    Logger.log('getPackingProductionData error: ' + err.message);
    return { status: false, message: 'Lỗi nạp dữ liệu đóng gói: ' + err.message };
  }
}

function savePackingDailyProduction(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    payload = payload || {};
    const userName = (session.user && (session.user.fullName || session.user.username)) || 'System';
    const planningCode = String(payload.planningCode || '').trim();
    const productDate = String(payload.productDate || '').trim();
    const shift = String(payload.shift || 'Ca A').trim();
    if (!planningCode || !productDate) {
      return { status: false, message: 'Thiếu Planning Code hoặc Ngày đóng gói.' };
    }

    const sizeData = pkBuildSizeDbFields_(payload.sizes || {});
    if (sizeData.total <= 0) {
      return { status: false, message: 'Tổng số lượng đóng gói phải lớn hơn 0.' };
    }

    const isUpdate = Boolean(payload.recordId);
    const recordId = isUpdate
      ? String(payload.recordId).trim()
      : ('PK-' + productDate.replace(/-/g, '') + '-' + Date.now().toString().slice(-6) + '-' + Math.floor(100 + Math.random() * 900));

    const dbPayload = Object.assign({
      record_id: recordId,
      planning_code: planningCode,
      order_type: String(payload.orderType || 'Normal').trim(),
      division: 'PK',
      stage: 'PRD',
      customer_name: String(payload.customerName || '').trim(),
      model_code: String(payload.modelCode || '').trim(),
      pantone_code: String(payload.pantoneCode || '').trim(),
      separator: String(payload.separator || '').trim(),
      fixed_etd: String(payload.fixedETD || '').trim(),
      product_date: productDate,
      shift: shift,
      total: sizeData.total,
      note: String(payload.note || shift).trim(),
      updated_at: new Date().toISOString()
    }, sizeData.fields);

    if (isUpdate) {
      supabaseFetch_('/rest/v1/pk_production?record_id=eq.' + encodeURIComponent(recordId), {
        method: 'patch',
        payload: dbPayload
      });
    } else {
      dbPayload.created_by = userName;
      supabaseFetch_('/rest/v1/pk_production', {
        method: 'post',
        payload: [dbPayload]
      });
    }

    // Automatically record Inbound (IN) in transactions table
    pkSyncTransactionInbound_(Object.assign({}, dbPayload, { sizes: payload.sizes || {} }), userName);

    return {
      status: true,
      message: 'Đã lưu sản lượng đóng gói & đồng bộ nhập kho (IN) thành công!',
      recordId: recordId
    };
  } catch (err) {
    Logger.log('savePackingDailyProduction error: ' + err.message);
    return { status: false, message: 'Lỗi lưu dữ liệu đóng gói: ' + err.message };
  }
}

function deletePackingProductionEntry(sessionToken, recordId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    const rid = String(recordId || '').trim();
    if (!rid) return { status: false, message: 'Thiếu Record ID.' };
    supabaseFetch_('/rest/v1/pk_production?record_id=eq.' + encodeURIComponent(rid), { method: 'delete' });
    supabaseFetch_('/rest/v1/fg_transactions?source_ref=eq.' + encodeURIComponent(rid) + '&tx_type=eq.IN', { method: 'delete' });
    return { status: true, message: 'Đã xóa dòng đóng gói và giao dịch nhập kho tương ứng.' };
  } catch (err) {
    Logger.log('deletePackingProductionEntry error: ' + err.message);
    return { status: false, message: 'Lỗi xóa dữ liệu đóng gói: ' + err.message };
  }
}

function togglePackingStage(sessionToken, planningCode, newStage, note) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    pkUpsertMasterMapping_('pk_planning_stage', planningCode, newStage || 'PRD', note || '');
    return { status: true, message: 'Cập nhật trạng thái thành công.' };
  } catch (err) {
    return { status: false, message: 'Lỗi cập nhật trạng thái: ' + err.message };
  }
}

function savePackingLossRate(sessionToken, planningCode, lossRate) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    pkUpsertMasterMapping_('pk_planning_loss', planningCode, String(Number(lossRate) || 0), 'Packing Loss %');
    return { status: true, message: 'Đã lưu tỷ lệ Loss %.' };
  } catch (err) {
    return { status: false, message: 'Lỗi lưu tỷ lệ Loss %: ' + err.message };
  }
}

/**
 * ============================================================
 * 2. FINISHED GOODS OUTBOUND (transactions tx_type = 'OUT')
 * ============================================================
 */
function pkFetchTransactionsSupabase_(txType) {
  let q = '/rest/v1/fg_transactions?select=*&order=tx_date.desc,id.desc&limit=10000';
  if (txType && txType !== 'ALL') {
    q = '/rest/v1/fg_transactions?tx_type=eq.' + encodeURIComponent(txType) + '&select=*&order=tx_date.desc,id.desc&limit=10000';
  }
  const res = supabaseFetch_(q);
  return (res && Array.isArray(res.json)) ? res.json : [];
}

function pkLoadMappingDropdowns_(sessionToken) {
  let models = [];
  let pantones = [];
  let separators = [];
  let customers = [];

  if (typeof getTmMappings_ === 'function' && sessionToken) {
    try {
      const tm = getTmMappings_(sessionToken);
      if (tm) {
        models = Array.isArray(tm.models) ? tm.models : [];
        pantones = Array.isArray(tm.pantones) ? tm.pantones : [];
        separators = Array.isArray(tm.separators) ? tm.separators : [];
      }
    } catch (e) {
      Logger.log('pkLoadMappingDropdowns_ getTmMappings_ err: ' + e.message);
    }
  }

  if (typeof getSupabaseMappingAllData === 'function' && sessionToken) {
    try {
      const sbData = getSupabaseMappingAllData(sessionToken);
      if (sbData && sbData.status && sbData.data) {
        const d = sbData.data;
        if (!models.length) models = (d.model || []).map(function(it) { return String(it.code || '').trim(); }).filter(Boolean);
        if (!pantones.length) pantones = (d.pantone || []).map(function(it) { return String(it.code || '').trim(); }).filter(Boolean);
        if (!separators.length) separators = (d.separator || []).map(function(it) { return String(it.code || '').trim(); }).filter(Boolean);
        customers = (d.customer || []).map(function(it) { return String(it.name || it.code || '').trim(); }).filter(Boolean);
      }
    } catch (e) {
      Logger.log('pkLoadMappingDropdowns_ getSupabaseMappingAllData err: ' + e.message);
    }
  }

  return {
    models: Array.from(new Set(models)).sort(),
    pantones: Array.from(new Set(pantones)).sort(),
    separators: Array.from(new Set(separators)).sort(),
    customers: Array.from(new Set(customers)).sort()
  };
}

function getFgOutboundData(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    filters = filters || {};
    const dateFrom = String(filters.dateFrom || '').trim();
    const dateTo = String(filters.dateTo || '').trim();
    const model = String(filters.model || '').trim().toUpperCase();
    const pantone = String(filters.pantone || '').trim().toUpperCase();
    const separator = String(filters.separator || '').trim().toUpperCase();
    const customer = String(filters.customer || '').trim().toUpperCase();
    const search = String(filters.search || '').trim().toLowerCase();
    const page = Math.max(1, Number(filters.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize) || 15));

    const standardSizes = IP_STANDARD_SIZES.map(function(sz) {
      return { size: sz, mm: getIpSizeMm(sz) };
    });

    let allTx = [];
    let tableWarning = '';
    try {
      allTx = pkFetchTransactionsSupabase_('ALL');
    } catch (eTbl) {
      const msg = String((eTbl && eTbl.message) || '');
      if (msg.indexOf('42P01') !== -1 || msg.indexOf('(404)') !== -1 || msg.indexOf('does not exist') !== -1) {
        tableWarning = 'TABLE_NOT_FOUND';
      } else {
        throw eTbl;
      }
    }

    let totalIn = 0;
    let totalOutAll = 0;
    let todayOut = 0;
    const todayIso = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd');
    const stockByKey = {};
    const outRows = [];

    allTx.forEach(function(r) {
      const extracted = pkExtractSizesFromDbRow_(r);
      const tType = String(r.tx_type || '').toUpperCase();
      const k = [
        String(r.customer_name || '').trim(),
        String(r.model_code || '').trim(),
        String(r.pantone_code || '').trim(),
        String(r.separator || '').trim()
      ].join('|||');

      if (!stockByKey[k]) {
        stockByKey[k] = {
          customerName: String(r.customer_name || '').trim(),
          modelCode: String(r.model_code || '').trim(),
          pantoneCode: String(r.pantone_code || '').trim(),
          separator: String(r.separator || '').trim(),
          inTotal: 0,
          outTotal: 0,
          balance: 0
        };
      }
      if (tType === 'IN') {
        totalIn += extracted.total;
        stockByKey[k].inTotal += extracted.total;
      } else if (tType === 'OUT') {
        totalOutAll += extracted.total;
        stockByKey[k].outTotal += extracted.total;
        if (String(r.tx_date || '') === todayIso) todayOut += extracted.total;

        // Apply filters to OUT rows
        const d = String(r.tx_date || '');
        if (dateFrom && d < dateFrom) return;
        if (dateTo && d > dateTo) return;
        if (model && String(r.model_code || '').toUpperCase().indexOf(model) === -1) return;
        if (pantone && String(r.pantone_code || '').toUpperCase().indexOf(pantone) === -1) return;
        if (separator && String(r.separator || '').toUpperCase() !== separator) return;
        if (customer && String(r.customer_name || '').toUpperCase().indexOf(customer) === -1) return;
        if (search) {
          const hay = [r.tx_id, r.planning_code, r.customer_name, r.model_code, r.pantone_code, r.destination, r.note].join(' ').toLowerCase();
          if (!hay.includes(search)) return;
        }
        outRows.push({
          txId: r.tx_id,
          txDate: r.tx_date || '',
          planningCode: r.planning_code || '',
          customerName: r.customer_name || '',
          modelCode: r.model_code || '',
          pantoneCode: r.pantone_code || '',
          separator: r.separator || '',
          destination: r.destination || '',
          note: r.note || '',
          total: extracted.total,
          sizes: extracted.sizes,
          createdBy: r.created_by || '',
          updatedAt: r.updated_at || r.created_at || ''
        });
      }
    });

    const stockOptions = Object.keys(stockByKey).map(function(k) {
      const s = stockByKey[k];
      s.balance = s.inTotal - s.outTotal;
      return s;
    }).sort(function(a, b) {
      return (a.modelCode || '').localeCompare(b.modelCode || '') || (a.pantoneCode || '').localeCompare(b.pantoneCode || '');
    });

    const totalCount = outRows.length;
    const exportAll = Boolean(filters.exportAll);
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const offset = (safePage - 1) * pageSize;
    const pagedRows = exportAll ? outRows : outRows.slice(offset, offset + pageSize);

    return {
      status: true,
      warning: tableWarning,
      data: {
        standardSizes: standardSizes,
        rows: pagedRows,
        pagination: {
          page: safePage,
          pageSize: pageSize,
          totalCount: totalCount,
          totalPages: totalPages
        },
        stockOptions: stockOptions,
        mappings: pkLoadMappingDropdowns_(sessionToken),
        kpis: {
          todayOut: todayOut,
          totalOut: totalOutAll,
          totalIn: totalIn,
          availableStock: totalIn - totalOutAll
        }
      }
    };
  } catch (err) {
    Logger.log('getFgOutboundData error: ' + err.message);
    return { status: false, message: 'Lỗi tải dữ liệu xuất kho: ' + err.message };
  }
}

function saveFgOutboundTransaction(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    payload = payload || {};
    const userName = (session.user && (session.user.fullName || session.user.username)) || 'System';
    const txDate = String(payload.txDate || '').trim();
    const modelCode = String(payload.modelCode || '').trim();
    const pantoneCode = String(payload.pantoneCode || '').trim();
    if (!txDate || !modelCode) {
      return { status: false, message: 'Thiếu Ngày xuất kho hoặc Model Code.' };
    }
    const sizeData = pkBuildSizeDbFields_(payload.sizes || {});
    if (sizeData.total <= 0) {
      return { status: false, message: 'Tổng số lượng xuất kho phải lớn hơn 0.' };
    }

    const isUpdate = Boolean(payload.txId);
    const txId = isUpdate
      ? String(payload.txId).trim()
      : ('OUT-' + txDate.replace(/-/g, '') + '-' + Date.now().toString().slice(-6) + '-' + Math.floor(100 + Math.random() * 900));

    const dbPayload = Object.assign({
      tx_id: txId,
      tx_type: 'OUT',
      source_ref: String(payload.sourceRef || txId).trim(),
      planning_code: String(payload.planningCode || '').trim(),
      order_type: String(payload.orderType || 'Normal').trim(),
      customer_name: String(payload.customerName || '').trim(),
      model_code: modelCode,
      pantone_code: pantoneCode,
      separator: String(payload.separator || '').trim(),
      fixed_etd: String(payload.fixedETD || '').trim(),
      tx_date: txDate,
      shift: '',
      warehouse: 'FG-WH',
      destination: String(payload.destination || '').trim(),
      total: sizeData.total,
      note: String(payload.note || '').trim(),
      updated_at: new Date().toISOString()
    }, sizeData.fields);

    if (isUpdate) {
      supabaseFetch_('/rest/v1/fg_transactions?tx_id=eq.' + encodeURIComponent(txId) + '&tx_type=eq.OUT', {
        method: 'patch',
        payload: dbPayload
      });
    } else {
      dbPayload.created_by = userName;
      supabaseFetch_('/rest/v1/fg_transactions', {
        method: 'post',
        payload: [dbPayload]
      });
    }

    return { status: true, message: 'Đã lưu phiếu xuất kho (OUT) thành công!', txId: txId };
  } catch (err) {
    Logger.log('saveFgOutboundTransaction error: ' + err.message);
    return { status: false, message: 'Lỗi lưu phiếu xuất kho: ' + err.message };
  }
}

function saveFgOutboundBatch(sessionToken, rows) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    rows = Array.isArray(rows) ? rows : [];
    if (!rows.length) {
      return { status: false, message: 'Không có dòng dữ liệu hợp lệ để lưu.' };
    }
    const userName = (session.user && (session.user.fullName || session.user.username)) || 'System';
    const payloads = [];
    const nowIso = new Date().toISOString();

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const txDate = String(r.txDate || '').trim();
      const modelCode = String(r.modelCode || '').trim();
      const pantoneCode = String(r.pantoneCode || '').trim();
      if (!txDate || !modelCode) {
        return { status: false, message: 'Dòng ' + (i + 1) + ': Thiếu Ngày hoặc Model Code.' };
      }
      const sizeData = pkBuildSizeDbFields_(r.sizes || {});
      if (sizeData.total <= 0) {
        return { status: false, message: 'Dòng ' + (i + 1) + ': Tổng số lượng xuất kho phải > 0.' };
      }
      const txId = 'OUT-' + txDate.replace(/-/g, '') + '-' + Date.now().toString().slice(-6) + '-' + String(i + 1).padStart(2, '0') + '-' + Math.floor(10 + Math.random() * 89);
      payloads.push(Object.assign({
        tx_id: txId,
        tx_type: 'OUT',
        source_ref: txId,
        planning_code: String(r.planningCode || '').trim(),
        order_type: 'Normal',
        customer_name: String(r.customerName || '').trim(),
        model_code: modelCode,
        pantone_code: pantoneCode,
        separator: String(r.separator || '').trim(),
        fixed_etd: '',
        tx_date: txDate,
        shift: '',
        warehouse: 'FG-WH',
        destination: String(r.destination || '').trim(),
        total: sizeData.total,
        note: String(r.note || '').trim(),
        created_by: userName,
        updated_at: nowIso
      }, sizeData.fields));
    }

    supabaseFetch_('/rest/v1/fg_transactions', {
      method: 'post',
      payload: payloads
    });
    return { status: true, message: 'Đã lưu ' + payloads.length + ' dòng xuất kho (OUT) thành công!', count: payloads.length };
  } catch (err) {
    Logger.log('saveFgOutboundBatch error: ' + err.message);
    return { status: false, message: 'Lỗi lưu danh sách xuất kho: ' + err.message };
  }
}

function deleteFgOutboundTransaction(sessionToken, txId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    const id = String(txId || '').trim();
    if (!id) return { status: false, message: 'Thiếu Mã giao dịch (TX ID).' };
    supabaseFetch_('/rest/v1/fg_transactions?tx_id=eq.' + encodeURIComponent(id) + '&tx_type=eq.OUT', { method: 'delete' });
    return { status: true, message: 'Đã xóa giao dịch xuất kho.' };
  } catch (err) {
    return { status: false, message: 'Lỗi xóa xuất kho: ' + err.message };
  }
}

/**
 * ============================================================
 * 3. FINISHED GOODS INVENTORY REPORT (IN - OUT = BALANCE)
 * ============================================================
 */
function getFgInventoryReport(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    filters = filters || {};
    const reportDate = String(filters.reportDate || '').trim();
    const model = String(filters.model || '').trim().toUpperCase();
    const pantone = String(filters.pantone || '').trim().toUpperCase();
    const separator = String(filters.separator || '').trim().toUpperCase();
    const customer = String(filters.customer || '').trim().toUpperCase();
    const txTypeFilter = String(filters.txType || 'ALL').trim().toUpperCase();
    const search = String(filters.search || '').trim().toLowerCase();
    const requestedActiveModel = filters.activeModel !== undefined ? String(filters.activeModel || '').trim() : '';
    const logPage = Math.max(1, Number(filters.logPage) || 1);
    const logPageSize = Math.min(100, Math.max(1, Number(filters.logPageSize) || 15));

    const standardSizes = IP_STANDARD_SIZES.map(function(sz) {
      return { size: sz, mm: getIpSizeMm(sz) };
    });

    let allTx = [];
    let tableWarning = '';
    try {
      allTx = pkFetchTransactionsSupabase_('ALL');
    } catch (eTbl) {
      const msg = String((eTbl && eTbl.message) || '');
      if (msg.indexOf('42P01') !== -1 || msg.indexOf('(404)') !== -1 || msg.indexOf('does not exist') !== -1) {
        tableWarning = 'TABLE_NOT_FOUND';
      } else {
        throw eTbl;
      }
    }

    const baseGroupMap = {};
    const baseLogs = [];
    const modelGroupCounts = {};

    allTx.forEach(function(r) {
      const d = String(r.tx_date || '');
      if (reportDate && d > reportDate) return;
      if (model && String(r.model_code || '').toUpperCase().indexOf(model) === -1) return;
      if (pantone && String(r.pantone_code || '').toUpperCase().indexOf(pantone) === -1) return;
      if (separator && String(r.separator || '').toUpperCase() !== separator) return;
      if (customer && String(r.customer_name || '').toUpperCase().indexOf(customer) === -1) return;
      if (search) {
        const hay = [r.tx_id, r.planning_code, r.customer_name, r.model_code, r.pantone_code, r.destination, r.note].join(' ').toLowerCase();
        if (!hay.includes(search)) return;
      }

      const extracted = pkExtractSizesFromDbRow_(r);
      const tType = String(r.tx_type || '').toUpperCase();
      const cName = String(r.customer_name || '').trim() || '-';
      const mCode = String(r.model_code || '').trim() || '-';
      const pCode = String(r.pantone_code || '').trim() || '-';
      const sep = String(r.separator || '').trim() || '-';

      const gKey = [mCode.toUpperCase(), pCode.toUpperCase(), sep.toUpperCase()].join('|||');
      if (!baseGroupMap[gKey]) {
        const sIn = {}; const sOut = {}; const sBal = {};
        IP_STANDARD_SIZES.forEach(function(sz) { sIn[sz] = 0; sOut[sz] = 0; sBal[sz] = 0; });
        baseGroupMap[gKey] = {
          modelCode: mCode,
          pantoneCode: pCode,
          separator: sep,
          totalIn: 0,
          totalOut: 0,
          balance: 0,
          sizeIn: sIn,
          sizeOut: sOut,
          sizeBalance: sBal
        };
        if (mCode !== '-') modelGroupCounts[mCode] = (modelGroupCounts[mCode] || 0) + 1;
      }
      const g = baseGroupMap[gKey];
      if (tType === 'IN') {
        g.totalIn += extracted.total;
        IP_STANDARD_SIZES.forEach(function(sz) {
          g.sizeIn[sz] += Number(extracted.sizes[sz] || 0);
        });
      } else if (tType === 'OUT') {
        g.totalOut += extracted.total;
        IP_STANDARD_SIZES.forEach(function(sz) {
          g.sizeOut[sz] += Number(extracted.sizes[sz] || 0);
        });
      }

      if (txTypeFilter === 'ALL' || txTypeFilter === tType) {
        baseLogs.push({
          txId: r.tx_id,
          txType: tType,
          sourceRef: r.source_ref || '',
          txDate: d,
          planningCode: r.planning_code || '',
          customerName: cName,
          modelCode: mCode,
          pantoneCode: pCode,
          separator: sep,
          shift: r.shift || '',
          destination: r.destination || '',
          note: r.note || '',
          total: extracted.total,
          sizes: extracted.sizes,
          createdBy: r.created_by || ''
        });
      }
    });

    const sortedModels = Object.keys(modelGroupCounts).sort();
    const modelTabs = sortedModels.map(function(m) {
      return { modelCode: m, count: modelGroupCounts[m] || 0 };
    });

    let activeModel = requestedActiveModel;
    if (!activeModel) {
      activeModel = sortedModels.length > 0 ? sortedModels[0] : 'ALL';
    } else if (activeModel !== 'ALL' && sortedModels.indexOf(activeModel) === -1) {
      activeModel = sortedModels.length > 0 ? sortedModels[0] : 'ALL';
    }

    let totalIn = 0;
    let totalOut = 0;
    const summaryRows = [];
    const allSummaryRows = [];
    const chartAllGroups = [];
    Object.keys(baseGroupMap).forEach(function(k) {
      const g = baseGroupMap[k];
      g.balance = g.totalIn - g.totalOut;
      IP_STANDARD_SIZES.forEach(function(sz) {
        g.sizeBalance[sz] = (g.sizeIn[sz] || 0) - (g.sizeOut[sz] || 0);
      });
      allSummaryRows.push(g);
      chartAllGroups.push({ modelCode: g.modelCode, balance: g.balance });
      if (activeModel === 'ALL' || g.modelCode === activeModel) {
        totalIn += g.totalIn;
        totalOut += g.totalOut;
        summaryRows.push(g);
      }
    });

    summaryRows.sort(function(a, b) {
      return (a.modelCode || '').localeCompare(b.modelCode || '') ||
             (a.pantoneCode || '').localeCompare(b.pantoneCode || '') ||
             (a.separator || '').localeCompare(b.separator || '');
    });

    const filteredLogs = (activeModel === 'ALL')
      ? baseLogs
      : baseLogs.filter(function(l) { return l.modelCode === activeModel; });

    const logTotalCount = filteredLogs.length;
    const logTotalPages = Math.max(1, Math.ceil(logTotalCount / logPageSize));
    const safeLogPage = Math.min(logPage, logTotalPages);
    const logOffset = (safeLogPage - 1) * logPageSize;
    const pagedLogs = filters.exportAll ? filteredLogs : filteredLogs.slice(logOffset, logOffset + logPageSize);

    // Daily flow summary for Chart 3
    const dailyMap = {};
    filteredLogs.forEach(function(l) {
      const d = l.txDate || 'Unknown';
      if (!dailyMap[d]) dailyMap[d] = { inQty: 0, outQty: 0 };
      if (l.txType === 'IN') dailyMap[d].inQty += Number(l.total || 0);
      else if (l.txType === 'OUT') dailyMap[d].outQty += Number(l.total || 0);
    });

    return {
      status: true,
      warning: tableWarning,
      data: {
        standardSizes: standardSizes,
        activeModel: activeModel,
        modelTabs: modelTabs,
        totalAllCount: Object.keys(baseGroupMap).length,
        summaryRows: summaryRows,
        allSummaryRows: allSummaryRows,
        logs: pagedLogs,
        logsPagination: {
          page: safeLogPage,
          pageSize: logPageSize,
          totalCount: logTotalCount,
          totalPages: logTotalPages
        },
        chartData: {
          modelBalances: chartAllGroups,
          dailyFlow: dailyMap
        },
        mappings: pkLoadMappingDropdowns_(sessionToken),
        kpis: {
          totalIn: totalIn,
          totalOut: totalOut,
          totalBalance: totalIn - totalOut,
          activeModels: sortedModels.length
        }
      }
    };
  } catch (err) {
    Logger.log('getFgInventoryReport error: ' + err.message);
    return { status: false, message: 'Lỗi tải báo cáo tồn kho: ' + err.message };
  }
}

function adjustFgInventoryStock(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Phiên làm việc đã hết hạn.' };
  }
  try {
    payload = payload || {};
    const userName = (session.user && (session.user.fullName || session.user.username)) || 'System';
    const customerName = String(payload.customerName || '').trim();
    const modelCode = String(payload.modelCode || '').trim();
    const pantoneCode = String(payload.pantoneCode || '').trim();
    const separator = String(payload.separator || '').trim();
    const txDate = String(payload.txDate || new Date().toISOString().slice(0, 10)).trim();
    const note = String(payload.note || 'Inventory Stock Adjustment').trim();
    const currentSizes = payload.currentSizes || {};
    const targetSizes = payload.targetSizes || {};

    if (!modelCode) {
      return { status: false, message: 'Thiếu Model Code để điều chỉnh tồn kho.' };
    }

    // Always compute actual current stock onhand from fg_transactions for (modelCode, pantoneCode, separator)
    const normM = modelCode.toUpperCase();
    const normP = (pantoneCode === '-' ? '' : pantoneCode).toUpperCase();
    const normS = (separator === '-' ? '' : separator).toUpperCase();
    const actualCurrentSizes = {};
    IP_STANDARD_SIZES.forEach(function(sz) { actualCurrentSizes[sz] = 0; });

    const existingTx = supabaseFetch_('/rest/v1/fg_transactions?model_code=eq.' + encodeURIComponent(modelCode) + '&select=*&limit=10000');
    if (existingTx && Array.isArray(existingTx.json)) {
      existingTx.json.forEach(function(r) {
        const rm = String(r.model_code || '').trim().toUpperCase();
        const rp = String(r.pantone_code || '').trim().toUpperCase();
        const rs = String(r.separator || '').trim().toUpperCase();
        if (rm !== normM || rp !== normP || rs !== normS) return;
        const tType = String(r.tx_type || '').toUpperCase();
        const extracted = pkExtractSizesFromDbRow_(r);
        IP_STANDARD_SIZES.forEach(function(sz) {
          const q = Number(extracted.sizes[sz] || 0);
          if (tType === 'IN') actualCurrentSizes[sz] += q;
          else if (tType === 'OUT') actualCurrentSizes[sz] -= q;
        });
      });
    }

    const inSizes = {}; let inTotal = 0;
    const outSizes = {}; let outTotal = 0;

    IP_STANDARD_SIZES.forEach(function(sz) {
      const cur = Number(actualCurrentSizes[sz] || 0);
      const tgt = Math.max(0, Number(targetSizes[sz] !== undefined ? targetSizes[sz] : cur) || 0);
      const diff = tgt - cur;
      if (diff > 0) {
        inSizes[sz] = diff;
        inTotal += diff;
      } else if (diff < 0) {
        outSizes[sz] = Math.abs(diff);
        outTotal += Math.abs(diff);
      }
    });

    if (inTotal === 0 && outTotal === 0) {
      return { status: false, message: 'Không có thay đổi số lượng nào để điều chỉnh.' };
    }

    const toInsert = [];
    const nowIso = new Date().toISOString();
    const stamp = txDate.replace(/-/g, '') + '-' + Date.now().toString().slice(-6);

    if (inTotal > 0) {
      const inFields = pkBuildSizeDbFields_(inSizes);
      toInsert.push(Object.assign({
        tx_id: 'ADJ-IN-' + stamp,
        tx_type: 'IN',
        source_ref: 'ADJUST',
        planning_code: '',
        order_type: 'Adjust',
        customer_name: customerName === '-' ? '' : customerName,
        model_code: modelCode,
        pantone_code: pantoneCode === '-' ? '' : pantoneCode,
        separator: separator === '-' ? '' : separator,
        fixed_etd: '',
        tx_date: txDate,
        shift: 'Adjust (+)',
        warehouse: 'FG-WH',
        destination: 'Inventory Adjust (+)',
        total: inFields.total,
        note: note,
        created_by: userName,
        updated_at: nowIso
      }, inFields.fields));
    }

    if (outTotal > 0) {
      const outFields = pkBuildSizeDbFields_(outSizes);
      toInsert.push(Object.assign({
        tx_id: 'ADJ-OUT-' + stamp,
        tx_type: 'OUT',
        source_ref: 'ADJUST',
        planning_code: '',
        order_type: 'Adjust',
        customer_name: customerName === '-' ? '' : customerName,
        model_code: modelCode,
        pantone_code: pantoneCode === '-' ? '' : pantoneCode,
        separator: separator === '-' ? '' : separator,
        fixed_etd: '',
        tx_date: txDate,
        shift: 'Adjust (-)',
        warehouse: 'FG-WH',
        destination: 'Inventory Adjust (-)',
        total: outFields.total,
        note: note,
        created_by: userName,
        updated_at: nowIso
      }, outFields.fields));
    }

    supabaseFetch_('/rest/v1/fg_transactions', {
      method: 'post',
      payload: toInsert
    });

    return { status: true, message: 'Đã điều chỉnh tồn kho & ghi giao dịch thành công!' };
  } catch (err) {
    Logger.log('adjustFgInventoryStock error: ' + err.message);
    return { status: false, message: 'Lỗi điều chỉnh tồn kho: ' + err.message };
  }
}
