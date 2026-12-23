/**
 * ============================================================
 * QUALITY CONTROL (QC) SERVICE
 * - Defect Codes Master (qc_defect_codes)
 * - Scrap / Reject Quantity Grid Entry (qc_scrap_records)
 * ============================================================
 */

function qcIsTableNotFoundError_(err) {
  const msg = String((err && err.message) || err || '');
  return msg.indexOf('42P01') !== -1 || msg.indexOf('(404)') !== -1 || msg.indexOf('does not exist') !== -1 || msg.indexOf('PGRST205') !== -1;
}

function qcFetchMappingOptions_() {
  const models = [];
  const pantones = [];
  const separators = [];
  const seenM = {}, seenP = {}, seenS = {};
  try {
    const res = supabaseFetch_('/rest/v1/master_mapping?select=category,code,name&order=code.asc&limit=5000');
    if (res && Array.isArray(res.json)) {
      res.json.forEach(function(r) {
        const cat = String(r.category || '').trim().toUpperCase();
        const code = String(r.code || '').trim();
        const name = String(r.name || '').trim();
        if (!code) return;
        if (cat === 'MODEL' && !seenM[code.toUpperCase()]) {
          seenM[code.toUpperCase()] = true;
          models.push({ code: code, name: name });
        } else if (cat === 'PANTONE' && !seenP[code.toUpperCase()]) {
          seenP[code.toUpperCase()] = true;
          pantones.push({ code: code, name: name });
        } else if (cat === 'SEPARATOR' && !seenS[code.toUpperCase()]) {
          seenS[code.toUpperCase()] = true;
          separators.push({ code: code, name: name });
        }
      });
    }
  } catch (e) {
    Logger.log('qcFetchMappingOptions_ error: ' + e.message);
  }
  return { models: models, pantones: pantones, separators: separators };
}

function qcFetchAllDefectCodes_(activeOnly) {
  let q = '/rest/v1/qc_defect_codes?select=*&order=sort_order.asc,id.asc&limit=1000';
  if (activeOnly) {
    q = '/rest/v1/qc_defect_codes?is_active=eq.true&select=*&order=sort_order.asc,id.asc&limit=1000';
  }
  const res = supabaseFetch_(q);
  return (res && Array.isArray(res.json)) ? res.json : [];
}

/**
 * 1. Get all Defect Codes
 */
function getQcDefectCodes(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    options = options || {};
    let rows = [];
    let tableWarning = '';
    try {
      rows = qcFetchAllDefectCodes_(options.activeOnly === true);
    } catch (eTbl) {
      if (qcIsTableNotFoundError_(eTbl)) {
        tableWarning = 'TABLE_NOT_FOUND';
      } else {
        throw eTbl;
      }
    }
    return {
      status: true,
      warning: tableWarning,
      data: {
        rows: rows.map(function(r) {
          return {
            id: r.id,
            defectCode: String(r.defect_code || ''),
            defectName: String(r.defect_name || ''),
            defectNameEn: String(r.defect_name_en || ''),
            category: String(r.category || 'General'),
            sortOrder: Number(r.sort_order || 0),
            isActive: r.is_active !== false,
            note: String(r.note || ''),
            createdBy: String(r.created_by || ''),
            updatedAt: r.updated_at || r.created_at || ''
          };
        })
      }
    };
  } catch (e) {
    return { status: false, message: e.message };
  }
}

/**
 * 2. Create or Update a Defect Code
 */
function saveQcDefectCode(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    payload = payload || {};
    const id = payload.id ? Number(payload.id) : null;
    const defectCode = String(payload.defectCode || '').trim().toUpperCase();
    const defectName = String(payload.defectName || '').trim();
    const defectNameEn = String(payload.defectNameEn || '').trim();
    const category = String(payload.category || 'General').trim() || 'General';
    const sortOrder = Math.max(0, parseInt(payload.sortOrder, 10) || 0);
    const isActive = payload.isActive !== false;
    const note = String(payload.note || '').trim();
    const userName = (session.user && (session.user.fullName || session.user.username)) || '';

    if (!defectCode || !defectName) {
      return { status: false, message: 'Defect Code and Defect Name are required.' };
    }

    const dupCheck = supabaseFetch_('/rest/v1/qc_defect_codes?defect_code=eq.' + encodeURIComponent(defectCode) + '&select=id');
    if (dupCheck && Array.isArray(dupCheck.json) && dupCheck.json.length > 0) {
      const existingId = Number(dupCheck.json[0].id);
      if (!id || existingId !== id) {
        return { status: false, message: 'Defect Code "' + defectCode + '" already exists.' };
      }
    }

    const nowIso = new Date().toISOString();
    if (id) {
      supabaseFetch_('/rest/v1/qc_defect_codes?id=eq.' + id, {
        method: 'patch',
        payload: {
          defect_code: defectCode,
          defect_name: defectName,
          defect_name_en: defectNameEn,
          category: category,
          sort_order: sortOrder,
          is_active: isActive,
          note: note,
          updated_at: nowIso
        }
      });
    } else {
      supabaseFetch_('/rest/v1/qc_defect_codes', {
        method: 'post',
        payload: [{
          defect_code: defectCode,
          defect_name: defectName,
          defect_name_en: defectNameEn,
          category: category,
          sort_order: sortOrder,
          is_active: isActive,
          note: note,
          created_by: userName,
          created_at: nowIso,
          updated_at: nowIso
        }]
      });
    }
    return { status: true, message: id ? 'Updated defect code.' : 'Saved new defect code.' };
  } catch (e) {
    if (qcIsTableNotFoundError_(e)) {
      return { status: false, message: 'Table qc_defect_codes not found. Please run database/quality_schema.sql in Supabase.' };
    }
    return { status: false, message: e.message };
  }
}

/**
 * 3. Delete a Defect Code
 */
function deleteQcDefectCode(sessionToken, id) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    const numId = Number(id);
    if (!numId) return { status: false, message: 'Invalid ID.' };
    supabaseFetch_('/rest/v1/qc_defect_codes?id=eq.' + numId, { method: 'delete' });
    return { status: true, message: 'Deleted defect code.' };
  } catch (e) {
    return { status: false, message: e.message };
  }
}

/**
 * 4. Get Scrap / Reject Quantity Data (with dynamic defect columns, model tabs, filters & pagination)
 */
function getQcScrapData(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    filters = filters || {};
    const dateFrom = String(filters.dateFrom || '').trim();
    const dateTo = String(filters.dateTo || '').trim();
    const modelFilter = String(filters.model || '').trim().toUpperCase();
    const pantoneFilter = String(filters.pantone || '').trim().toUpperCase();
    const sepFilter = String(filters.separator || '').trim().toUpperCase();
    const search = String(filters.search || '').trim().toLowerCase();
    const activeTab = String(filters.activeTab || '').trim().toUpperCase(); // '' means auto-select first model tab on initial load
    const page = Math.max(1, Number(filters.page) || 1);
    const pageSize = Math.min(200, Math.max(1, Number(filters.pageSize) || 15));
    const exportAll = filters.exportAll === true;

    const mappings = qcFetchMappingOptions_();

    let defectCodes = [];
    let allScrap = [];
    let tableWarning = '';

    try {
      defectCodes = qcFetchAllDefectCodes_(true).map(function(d) {
        return {
          id: d.id,
          defectCode: String(d.defect_code || ''),
          defectName: String(d.defect_name || ''),
          defectNameEn: String(d.defect_name_en || ''),
          category: String(d.category || 'General')
        };
      });
    } catch (eDef) {
      if (qcIsTableNotFoundError_(eDef)) {
        tableWarning = 'TABLE_NOT_FOUND';
      } else {
        throw eDef;
      }
    }

    if (!tableWarning) {
      try {
        const res = supabaseFetch_('/rest/v1/qc_scrap_records?select=*&order=scrap_date.desc,id.desc&limit=10000');
        allScrap = (res && Array.isArray(res.json)) ? res.json : [];
      } catch (eScr) {
        if (qcIsTableNotFoundError_(eScr)) {
          tableWarning = 'TABLE_NOT_FOUND';
        } else {
          throw eScr;
        }
      }
    }

    // Apply top filter bar first (except model tab) to compute Model Tabs counts accurately
    const preTabRows = allScrap.filter(function(r) {
      const sDate = String(r.scrap_date || '').trim();
      const mCode = String(r.model_code || '').trim().toUpperCase();
      const pCode = String(r.pantone_code || '').trim().toUpperCase();
      const sep = String(r.separator || '').trim().toUpperCase();
      if (dateFrom && sDate < dateFrom) return false;
      if (dateTo && sDate > dateTo) return false;
      if (modelFilter && mCode !== modelFilter) return false;
      if (pantoneFilter && pCode !== pantoneFilter) return false;
      if (sepFilter && sep !== sepFilter) return false;
      if (search) {
        const hay = [r.record_id, r.model_code, r.pantone_code, r.separator, r.note].join(' ').toLowerCase();
        if (hay.indexOf(search) === -1) return false;
      }
      return true;
    });

    // Build Model Code tabs (All Models + each model in filtered data, or from mapping if empty)
    const modelCounts = {};
    preTabRows.forEach(function(r) {
      const mc = String(r.model_code || '').trim().toUpperCase();
      if (mc) modelCounts[mc] = (modelCounts[mc] || 0) + 1;
    });
    const modelTabNames = Object.keys(modelCounts).sort();
    const modelTabs = modelTabNames.map(function(mc) {
      return { modelCode: mc, count: modelCounts[mc] };
    });

    // Resolve active tab: if not specified (''), default to first model code tab (or 'ALL' if none)
    let resolvedTab = activeTab;
    if (!resolvedTab) {
      resolvedTab = modelTabs.length > 0 ? modelTabs[0].modelCode : 'ALL';
    } else if (resolvedTab !== 'ALL' && !modelCounts[resolvedTab] && modelTabs.length > 0) {
      resolvedTab = modelTabs[0].modelCode;
    }

    const filteredRows = (resolvedTab && resolvedTab !== 'ALL')
      ? preTabRows.filter(function(r) { return String(r.model_code || '').trim().toUpperCase() === resolvedTab; })
      : preTabRows;

    const totalCount = filteredRows.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    const safePage = Math.min(page, totalPages);
    const pagedRows = exportAll
      ? filteredRows
      : filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize);

    const mappedRows = pagedRows.map(function(r) {
      const details = (r.defect_details && typeof r.defect_details === 'object') ? r.defect_details : {};
      let calcTotal = 0;
      const cleanDetails = {};
      Object.keys(details).forEach(function(k) {
        const val = Math.max(0, parseInt(details[k], 10) || 0);
        if (val > 0) {
          cleanDetails[k] = val;
          calcTotal += val;
        }
      });
      return {
        id: r.id,
        recordId: String(r.record_id || ''),
        scrapDate: String(r.scrap_date || ''),
        modelCode: String(r.model_code || ''),
        pantoneCode: String(r.pantone_code || ''),
        separator: String(r.separator || ''),
        totalQty: Number(r.total_qty || calcTotal) || calcTotal,
        defectDetails: cleanDetails,
        note: String(r.note || '')
      };
    });

    return {
      status: true,
      warning: tableWarning,
      data: {
        defectCodes: defectCodes,
        mappings: mappings,
        modelTabs: modelTabs,
        allCount: preTabRows.length,
        activeTab: resolvedTab,
        rows: mappedRows,
        pagination: {
          page: safePage,
          pageSize: pageSize,
          totalCount: totalCount,
          totalPages: totalPages
        }
      }
    };
  } catch (e) {
    return { status: false, message: e.message };
  }
}

/**
 * 5. Save Scrap / Reject Rows (Insert new or update existing)
 */
function saveQcScrapRows(sessionToken, rows) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    if (!Array.isArray(rows) || rows.length === 0) {
      return { status: false, message: 'No rows to save.' };
    }

    const mappings = qcFetchMappingOptions_();
    const validModels = {};
    mappings.models.forEach(function(m) { validModels[m.code.toUpperCase()] = m.code; });
    const validPantones = {};
    mappings.pantones.forEach(function(p) { validPantones[p.code.toUpperCase()] = p.code; });
    const validSeps = {};
    mappings.separators.forEach(function(s) { validSeps[s.code.toUpperCase()] = s.code; });

    const userName = (session.user && (session.user.fullName || session.user.username)) || '';
    const nowIso = new Date().toISOString();
    const dateTag = Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd');

    const toInsert = [];
    const toUpdate = [];

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i] || {};
      const scrapDate = String(r.scrapDate || '').trim();
      const mRaw = String(r.modelCode || '').trim();
      const pRaw = String(r.pantoneCode || '').trim();
      const sRaw = String(r.separator || '').trim();

      if (!scrapDate || !mRaw) {
        return { status: false, message: 'Row ' + (i + 1) + ': Date and Model Code are required.' };
      }
      if (!validModels[mRaw.toUpperCase()]) {
        return { status: false, message: 'Row ' + (i + 1) + ': Invalid Model Code "' + mRaw + '".' };
      }
      if (pRaw && !validPantones[pRaw.toUpperCase()]) {
        return { status: false, message: 'Row ' + (i + 1) + ': Invalid Pantone Code "' + pRaw + '".' };
      }
      if (sRaw && !validSeps[sRaw.toUpperCase()]) {
        return { status: false, message: 'Row ' + (i + 1) + ': Invalid Separator "' + sRaw + '".' };
      }

      const rawDetails = (r.defectDetails && typeof r.defectDetails === 'object') ? r.defectDetails : {};
      const cleanDetails = {};
      let totalQty = 0;
      Object.keys(rawDetails).forEach(function(k) {
        const val = parseInt(rawDetails[k], 10);
        if (!isNaN(val) && val > 0) {
          cleanDetails[k] = val;
          totalQty += val;
        }
      });

      if (totalQty <= 0) {
        return { status: false, message: 'Row ' + (i + 1) + ': Total scrap quantity must be greater than 0.' };
      }

      const canonicalModel = validModels[mRaw.toUpperCase()];
      const canonicalPantone = pRaw ? validPantones[pRaw.toUpperCase()] : '';
      const canonicalSep = sRaw ? validSeps[sRaw.toUpperCase()] : '';

      if (r.id) {
        toUpdate.push({
          id: Number(r.id),
          payload: {
            scrap_date: scrapDate,
            model_code: canonicalModel,
            pantone_code: canonicalPantone,
            separator: canonicalSep,
            total_qty: totalQty,
            defect_details: cleanDetails,
            note: String(r.note || '').trim(),
            updated_at: nowIso
          }
        });
      } else {
        const rand = Math.floor(1000 + Math.random() * 9000);
        toInsert.push({
          record_id: 'QC-' + dateTag + '-' + Date.now().toString().slice(-4) + '-' + rand + '-' + (i + 1),
          scrap_date: scrapDate,
          model_code: canonicalModel,
          pantone_code: canonicalPantone,
          separator: canonicalSep,
          total_qty: totalQty,
          defect_details: cleanDetails,
          note: String(r.note || '').trim(),
          created_by: userName,
          created_at: nowIso,
          updated_at: nowIso
        });
      }
    }

    if (toInsert.length > 0) {
      supabaseFetch_('/rest/v1/qc_scrap_records', { method: 'post', payload: toInsert });
    }
    toUpdate.forEach(function(u) {
      supabaseFetch_('/rest/v1/qc_scrap_records?id=eq.' + u.id, { method: 'patch', payload: u.payload });
    });

    return {
      status: true,
      message: 'Saved ' + (toInsert.length + toUpdate.length) + ' scrap record(s).'
    };
  } catch (e) {
    if (qcIsTableNotFoundError_(e)) {
      return { status: false, message: 'Table qc_scrap_records not found. Please run database/quality_schema.sql in Supabase.' };
    }
    return { status: false, message: e.message };
  }
}

/**
 * 6. Delete Scrap / Reject Rows
 */
function deleteQcScrapRows(sessionToken, ids) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    if (!Array.isArray(ids) || ids.length === 0) {
      return { status: false, message: 'No rows selected.' };
    }
    const cleanIds = ids.map(function(x) { return Number(x); }).filter(function(x) { return x > 0; });
    if (cleanIds.length === 0) {
      return { status: false, message: 'No saved rows selected.' };
    }
    supabaseFetch_('/rest/v1/qc_scrap_records?id=in.(' + cleanIds.join(',') + ')', { method: 'delete' });
    return { status: true, message: 'Deleted ' + cleanIds.length + ' record(s).' };
  } catch (e) {
    return { status: false, message: e.message };
  }
}
