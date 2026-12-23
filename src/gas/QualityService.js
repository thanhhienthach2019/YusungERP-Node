/**
 * ============================================================
 * QUALITY CONTROL (QC) SERVICE
 * - Defect Codes Master (qc_defect_codes)
 * - Scrap / Reject Quantity Grid Entry (qc_scrap_records)
 * ============================================================
 */

function qcNormalizeWorkshop_(val) {
  const s = String(val || '').trim();
  const up = s.toUpperCase();
  if (up === 'FACTORY C' || up === 'CHUYỀN NÓNG' || up === 'CHUYEN NONG') return 'CHUYỀN NÓNG';
  if (up === 'FACTORY D' || up === 'CHUYỀN LẠNH' || up === 'CHUYEN LANH') return 'CHUYỀN LẠNH';
  return s;
}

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
    let maxSort = 0;
    let maxCodeNum = 0;
    rows.forEach(function(r) {
      const s = Number(r.sort_order || 0);
      if (s > maxSort) maxSort = s;
      const m = /^DF-(\d+)$/i.exec(String(r.defect_code || '').trim());
      if (m) {
        const n = parseInt(m[1], 10);
        if (n > maxCodeNum) maxCodeNum = n;
      }
    });
    const nextNum = Math.max(maxCodeNum + 1, rows.length + 1);
    const nextDefectCode = 'DF-' + String(nextNum).padStart(3, '0');
    const nextSortOrder = maxSort + 1;

    return {
      status: true,
      warning: tableWarning,
      data: {
        nextDefectCode: nextDefectCode,
        nextSortOrder: nextSortOrder,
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
    let defectCode = String(payload.defectCode || '').trim().toUpperCase();
    const defectName = String(payload.defectName || '').trim();
    const defectNameEn = String(payload.defectNameEn || '').trim();
    const category = String(payload.category || 'General').trim() || 'General';
    let sortOrder = parseInt(payload.sortOrder, 10);
    const isActive = payload.isActive !== false;
    const note = String(payload.note || '').trim();
    const userName = (session.user && (session.user.fullName || session.user.username)) || '';

    if (!defectName) {
      return { status: false, message: 'Defect Name is required.' };
    }

    if (!defectCode || isNaN(sortOrder) || sortOrder <= 0) {
      const existingAll = qcFetchAllDefectCodes_(false);
      let maxSort = 0;
      let maxCodeNum = 0;
      existingAll.forEach(function(r) {
        const s = Number(r.sort_order || 0);
        if (s > maxSort) maxSort = s;
        const m = /^DF-(\d+)$/i.exec(String(r.defect_code || '').trim());
        if (m) {
          const n = parseInt(m[1], 10);
          if (n > maxCodeNum) maxCodeNum = n;
        }
      });
      if (!defectCode) {
        defectCode = 'DF-' + String(Math.max(maxCodeNum + 1, existingAll.length + 1)).padStart(3, '0');
      }
      if (isNaN(sortOrder) || sortOrder <= 0) {
        sortOrder = maxSort + 1;
      }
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
 * 3b. Seed 18 Standard Defect Codes (idempotent)
 */
function seedDefaultQcDefectCodes(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    const defaults = [
      { defect_code: 'DF-001', defect_name: 'Tạp chất', defect_name_en: 'Impurity', category: 'General', sort_order: 1, note: '오염' },
      { defect_code: 'DF-002', defect_name: 'Lỗ hơi, bong bóng', defect_name_en: 'Bubbles', category: 'General', sort_order: 2, note: '기포' },
      { defect_code: 'DF-003', defect_name: 'Liệu chết', defect_name_en: 'Death material', category: 'IP', sort_order: 3, note: '원료찌꺼기' },
      { defect_code: 'DF-004', defect_name: 'Thiếu liệu', defect_name_en: 'Lacking material', category: 'IP', sort_order: 4, note: '양부족' },
      { defect_code: 'DF-005', defect_name: 'Cấn khuôn, dính khuôn', defect_name_en: 'Mold stick', category: 'IP', sort_order: 5, note: '몰드 자국 및 몰드 달라붙음' },
      { defect_code: 'DF-006', defect_name: 'Múm biên, bể biên', defect_name_en: 'Border / Tank', category: 'TM', sort_order: 6, note: '터짐' },
      { defect_code: 'DF-007', defect_name: 'Lem màu, loan màu, khác màu', defect_name_en: 'Color issue', category: 'General', sort_order: 7, note: '칼라오염/칼라이색' },
      { defect_code: 'DF-008', defect_name: 'Cháy', defect_name_en: 'Burnt', category: 'IP', sort_order: 8, note: '에어' },
      { defect_code: 'DF-009', defect_name: 'Tét', defect_name_en: 'Tearing', category: 'General', sort_order: 9, note: '찢어짐' },
      { defect_code: 'DF-010', defect_name: 'Biến dạng, xước khuôn', defect_name_en: 'Deform', category: 'IP', sort_order: 10, note: '변형' },
      { defect_code: 'DF-011', defect_name: 'Cấn nước', defect_name_en: 'Dented', category: 'IP', sort_order: 11, note: '이형제' },
      { defect_code: 'DF-012', defect_name: 'Ngắn phế', defect_name_en: 'Too short', category: 'General', sort_order: 12, note: '사이즈' },
      { defect_code: 'DF-013', defect_name: 'Mài phạm - Phạm biên', defect_name_en: 'Grinding over', category: 'TM', sort_order: 13, note: '' },
      { defect_code: 'DF-014', defect_name: 'Ngắn - Dài', defect_name_en: 'Short / Long', category: 'General', sort_order: 14, note: '' },
      { defect_code: 'DF-015', defect_name: 'Phế test liệu', defect_name_en: 'Test scrap', category: 'CP', sort_order: 15, note: '' },
      { defect_code: 'DF-016', defect_name: 'Khuôn dơ - Lỗi khuôn', defect_name_en: 'Dirty mold', category: 'IP', sort_order: 16, note: '' },
      { defect_code: 'DF-017', defect_name: 'Thay khuôn - Đổi màu', defect_name_en: 'Mold change', category: 'IP', sort_order: 17, note: '' },
      { defect_code: 'DF-018', defect_name: 'Hẹp RB', defect_name_en: 'Narrow RB', category: 'General', sort_order: 18, note: '' }
    ];
    const existing = qcFetchAllDefectCodes_(false);
    const existingCodes = {};
    existing.forEach(function(r) {
      if (r.defect_code) existingCodes[String(r.defect_code).trim().toUpperCase()] = true;
    });
    const userName = (session.user && (session.user.fullName || session.user.username)) || '';
    const nowIso = new Date().toISOString();
    const toInsert = defaults.filter(function(d) { return !existingCodes[d.defect_code]; }).map(function(d) {
      return Object.assign({ is_active: true, created_by: userName, created_at: nowIso, updated_at: nowIso }, d);
    });
    if (toInsert.length > 0) {
      supabaseFetch_('/rest/v1/qc_defect_codes', { method: 'post', payload: toInsert });
    }
    return { status: true, inserted: toInsert.length, message: 'Seeded ' + toInsert.length + ' standard defect code(s).' };
  } catch (e) {
    if (qcIsTableNotFoundError_(e)) {
      return { status: false, message: 'Table qc_defect_codes not found. Please run database/quality_schema.sql in Supabase.' };
    }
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
    const locationFilter = String(filters.location || '').trim().toUpperCase();
    const shiftFilter = String(filters.shift || '').trim().toUpperCase();
    const workshopFilter = String(filters.workshop || '').trim();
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
        const filterParts = [];
        if (dateFrom) filterParts.push('scrap_date=gte.' + encodeURIComponent(dateFrom));
        if (dateTo) filterParts.push('scrap_date=lte.' + encodeURIComponent(dateTo));
        if (locationFilter) filterParts.push('location=eq.' + encodeURIComponent(locationFilter));
        if (shiftFilter) filterParts.push('shift=eq.' + encodeURIComponent(shiftFilter));
        if (workshopFilter) {
          const nw = qcNormalizeWorkshop_(workshopFilter);
          if (nw === 'CHUYỀN NÓNG') filterParts.push('or=(workshop.eq.' + encodeURIComponent('CHUYỀN NÓNG') + ',workshop.eq.' + encodeURIComponent('Factory C') + ')');
          else if (nw === 'CHUYỀN LẠNH') filterParts.push('or=(workshop.eq.' + encodeURIComponent('CHUYỀN LẠNH') + ',workshop.eq.' + encodeURIComponent('Factory D') + ')');
          else filterParts.push('workshop=eq.' + encodeURIComponent(workshopFilter));
        }
        if (modelFilter) filterParts.push('model_code=eq.' + encodeURIComponent(modelFilter));
        if (pantoneFilter) filterParts.push('pantone_code=eq.' + encodeURIComponent(pantoneFilter));
        if (sepFilter) filterParts.push('separator=eq.' + encodeURIComponent(sepFilter));
        if (search) {
          const encS = encodeURIComponent('*' + search + '*');
          filterParts.push('or=(record_id.ilike.' + encS + ',model_code.ilike.' + encS + ',pantone_code.ilike.' + encS + ',note.ilike.' + encS + ')');
        }
        const baseFilterStr = filterParts.length ? (filterParts.join('&') + '&') : '';

        // 1. Lightweight query: only model_code to build Model Tabs without loading all rows
        const tabRes = supabaseFetch_('/rest/v1/qc_scrap_records?' + baseFilterStr + 'select=model_code&limit=10000');
        const tabRows = (tabRes && Array.isArray(tabRes.json)) ? tabRes.json : [];
        const modelCounts = {};
        tabRows.forEach(function(r) {
          const mc = String(r.model_code || '').trim().toUpperCase();
          if (mc) modelCounts[mc] = (modelCounts[mc] || 0) + 1;
        });
        const modelTabNames = Object.keys(modelCounts).sort();
        const modelTabs = modelTabNames.map(function(mc) {
          return { modelCode: mc, count: modelCounts[mc] };
        });

        let resolvedTab = activeTab;
        if (!resolvedTab) {
          resolvedTab = modelTabs.length > 0 ? modelTabs[0].modelCode : 'ALL';
        } else if (resolvedTab !== 'ALL' && !modelCounts[resolvedTab] && modelTabs.length > 0) {
          resolvedTab = modelTabs[0].modelCode;
        }

        const tabFilterParts = filterParts.slice();
        if (resolvedTab && resolvedTab !== 'ALL') {
          tabFilterParts.push('model_code=eq.' + encodeURIComponent(resolvedTab));
        }
        const tabFilterStr = tabFilterParts.length ? (tabFilterParts.join('&') + '&') : '';

        // 2. Server-side paginated query: only load 1 page (or all when exporting)
        let pageQuery = '/rest/v1/qc_scrap_records?' + tabFilterStr + 'select=*&order=scrap_date.desc,id.desc';
        let fetchOpts = {};
        if (exportAll) {
          pageQuery += '&limit=10000';
        } else {
          const offset = (page - 1) * pageSize;
          pageQuery += '&limit=' + pageSize + '&offset=' + offset;
          fetchOpts.prefer = 'count=exact';
        }

        const pageRes = supabaseFetch_(pageQuery, fetchOpts);
        const pagedRows = (pageRes && Array.isArray(pageRes.json)) ? pageRes.json : [];

        let totalCount = pagedRows.length;
        if (!exportAll && pageRes && pageRes.headers) {
          const cr = pageRes.headers['content-range'] || pageRes.headers['Content-Range'] || '';
          const mCr = /\/(\d+)$/.exec(String(cr));
          if (mCr) totalCount = parseInt(mCr[1], 10);
        }
        const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
        const safePage = Math.min(page, totalPages);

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
            location: String(r.location || ''),
            modelCode: String(r.model_code || ''),
            pantoneCode: String(r.pantone_code || ''),
            separator: String(r.separator || ''),
            shift: String(r.shift || ''),
            workshop: qcNormalizeWorkshop_(r.workshop),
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
            allCount: tabRows.length,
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
      } catch (eScr) {
        if (qcIsTableNotFoundError_(eScr)) {
          tableWarning = 'TABLE_NOT_FOUND';
        } else {
          throw eScr;
        }
      }
    }

    return {
      status: true,
      warning: tableWarning,
      data: {
        defectCodes: defectCodes,
        mappings: mappings,
        modelTabs: [],
        allCount: 0,
        activeTab: 'ALL',
        rows: [],
        pagination: { page: 1, pageSize: pageSize, totalCount: 0, totalPages: 1 }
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
      const locRaw = String(r.location || '').trim().toUpperCase();
      const shiftRaw = String(r.shift || '').trim().toUpperCase();
      const wsRaw = String(r.workshop || '').trim();
      const mRaw = String(r.modelCode || '').trim();
      const pRaw = String(r.pantoneCode || '').trim();
      const sRaw = String(r.separator || '').trim();

      if (!scrapDate || !mRaw || !pRaw || !shiftRaw || !wsRaw) {
        return { status: false, message: 'Row ' + (i + 1) + ': Date, Model Code, Pantone Code, Shift, and Workshop are required.' };
      }
      if (locRaw !== 'YS1' && locRaw !== 'YS2') {
        return { status: false, message: 'Row ' + (i + 1) + ': Location must be YS1 or YS2.' };
      }
      if (shiftRaw !== 'A' && shiftRaw !== 'B') {
        return { status: false, message: 'Row ' + (i + 1) + ': Shift must be A or B.' };
      }
      const nw = qcNormalizeWorkshop_(wsRaw);
      if (nw !== 'CHUYỀN NÓNG' && nw !== 'CHUYỀN LẠNH') {
        return { status: false, message: 'Row ' + (i + 1) + ': Workshop must be CHUYỀN NÓNG or CHUYỀN LẠNH.' };
      }
      const canonicalWorkshop = nw;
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
            location: locRaw,
            model_code: canonicalModel,
            pantone_code: canonicalPantone,
            separator: canonicalSep,
            shift: shiftRaw,
            workshop: canonicalWorkshop,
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
          location: locRaw,
          model_code: canonicalModel,
          pantone_code: canonicalPantone,
          separator: canonicalSep,
          shift: shiftRaw,
          workshop: canonicalWorkshop,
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
    const msg = String((e && e.message) || e || '');
    if (qcIsTableNotFoundError_(e)) {
      return { status: false, message: 'Table qc_scrap_records not found. Please run database/quality_schema.sql in Supabase.' };
    }
    if (msg.indexOf('PGRST204') !== -1 && msg.indexOf('location') !== -1) {
      return { status: false, message: 'Column "location" missing in qc_scrap_records. Please run database/quality_schema.sql (ALTER TABLE) in Supabase SQL Editor.' };
    }
    return { status: false, message: msg };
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

/**
 * 7. Quality Scrap Report & Analytics (Aggregated KPIs, Pareto, Trend, Model, Location/Workshop)
 */
function getQcScrapReportData(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }
  try {
    filters = filters || {};
    const dateFrom = String(filters.dateFrom || '').trim();
    const dateTo = String(filters.dateTo || '').trim();
    const locationFilter = String(filters.location || '').trim().toUpperCase();
    const shiftFilter = String(filters.shift || '').trim().toUpperCase();
    const workshopFilter = String(filters.workshop || '').trim();
    const modelFilter = String(filters.model || '').trim().toUpperCase();
    const pantoneFilter = String(filters.pantone || '').trim().toUpperCase();
    const sepFilter = String(filters.separator || '').trim().toUpperCase();

    const mappings = qcFetchMappingOptions_();
    let defectCodes = [];
    let rows = [];
    let tableWarning = '';

    try {
      defectCodes = qcFetchAllDefectCodes_(true).map(function(d) {
        return {
          defectCode: String(d.defect_code || ''),
          defectName: String(d.defect_name || ''),
          defectNameEn: String(d.defect_name_en || ''),
          note: String(d.note || '')
        };
      });
    } catch (eDef) {
      if (qcIsTableNotFoundError_(eDef)) tableWarning = 'TABLE_NOT_FOUND';
      else throw eDef;
    }

    if (!tableWarning) {
      try {
        const filterParts = [];
        if (dateFrom) filterParts.push('scrap_date=gte.' + encodeURIComponent(dateFrom));
        if (dateTo) filterParts.push('scrap_date=lte.' + encodeURIComponent(dateTo));
        if (locationFilter) filterParts.push('location=eq.' + encodeURIComponent(locationFilter));
        if (shiftFilter) filterParts.push('shift=eq.' + encodeURIComponent(shiftFilter));
        if (workshopFilter) {
          const nw = qcNormalizeWorkshop_(workshopFilter);
          if (nw === 'CHUYỀN NÓNG') filterParts.push('or=(workshop.eq.' + encodeURIComponent('CHUYỀN NÓNG') + ',workshop.eq.' + encodeURIComponent('Factory C') + ')');
          else if (nw === 'CHUYỀN LẠNH') filterParts.push('or=(workshop.eq.' + encodeURIComponent('CHUYỀN LẠNH') + ',workshop.eq.' + encodeURIComponent('Factory D') + ')');
          else filterParts.push('workshop=eq.' + encodeURIComponent(workshopFilter));
        }
        if (modelFilter) filterParts.push('model_code=eq.' + encodeURIComponent(modelFilter));
        if (pantoneFilter) filterParts.push('pantone_code=eq.' + encodeURIComponent(pantoneFilter));
        if (sepFilter) filterParts.push('separator=eq.' + encodeURIComponent(sepFilter));
        const filterStr = filterParts.length ? (filterParts.join('&') + '&') : '';
        const res = supabaseFetch_('/rest/v1/qc_scrap_records?' + filterStr + 'select=*&order=scrap_date.asc,id.asc&limit=10000');
        rows = (res && Array.isArray(res.json)) ? res.json : [];
      } catch (eScr) {
        if (qcIsTableNotFoundError_(eScr)) tableWarning = 'TABLE_NOT_FOUND';
        else throw eScr;
      }
    }

    const defectMap = {};
    defectCodes.forEach(function(d) { defectMap[d.defectCode] = d; });

    let totalScrapQty = 0;
    const byDefectMap = {};
    const byDateMap = {};
    const byModelMap = {};
    const byLocationMap = {};
    const byWorkshopMap = {};

    const cleanRows = rows.map(function(r) {
      const details = (r.defect_details && typeof r.defect_details === 'object') ? r.defect_details : {};
      let rowSum = 0;
      const cleanDetails = {};
      Object.keys(details).forEach(function(code) {
        const v = Math.max(0, parseInt(details[code], 10) || 0);
        if (v > 0) {
          cleanDetails[code] = v;
          rowSum += v;
          byDefectMap[code] = (byDefectMap[code] || 0) + v;
        }
      });
      const qty = Number(r.total_qty || rowSum) || rowSum;
      totalScrapQty += qty;

      const dt = String(r.scrap_date || '').trim() || 'Unknown';
      byDateMap[dt] = (byDateMap[dt] || 0) + qty;

      const mc = String(r.model_code || '').trim() || 'Unknown';
      byModelMap[mc] = (byModelMap[mc] || 0) + qty;

      const loc = String(r.location || '').trim() || 'Unassigned';
      byLocationMap[loc] = (byLocationMap[loc] || 0) + qty;

      const ws = String(r.workshop || '').trim() || 'Unassigned';
      byWorkshopMap[ws] = (byWorkshopMap[ws] || 0) + qty;

      return {
        id: r.id,
        recordId: String(r.record_id || ''),
        scrapDate: String(r.scrap_date || ''),
        location: String(r.location || ''),
        shift: String(r.shift || '').trim().toUpperCase(),
        workshop: qcNormalizeWorkshop_(r.workshop),
        modelCode: String(r.model_code || ''),
        pantoneCode: String(r.pantone_code || ''),
        separator: String(r.separator || ''),
        totalQty: qty,
        defectDetails: cleanDetails
      };
    });

    const byDefect = Object.keys(byDefectMap).map(function(code) {
      const meta = defectMap[code] || { defectCode: code, defectName: code, defectNameEn: code, note: '' };
      const qty = byDefectMap[code];
      return {
        defectCode: code,
        defectName: meta.defectName,
        defectNameEn: meta.defectNameEn,
        note: meta.note,
        qty: qty,
        pct: totalScrapQty > 0 ? Math.round((qty / totalScrapQty) * 1000) / 10 : 0
      };
    }).sort(function(a, b) { return b.qty - a.qty; });

    let cum = 0;
    byDefect.forEach(function(item) {
      cum += item.qty;
      item.cumPct = totalScrapQty > 0 ? Math.round((cum / totalScrapQty) * 1000) / 10 : 0;
    });

    const byDate = Object.keys(byDateMap).sort().map(function(d) {
      return { date: d, qty: byDateMap[d] };
    });

    const byModel = Object.keys(byModelMap).map(function(m) {
      return { modelCode: m, qty: byModelMap[m] };
    }).sort(function(a, b) { return b.qty - a.qty; });

    const byLocation = Object.keys(byLocationMap).map(function(k) {
      return { label: k, qty: byLocationMap[k] };
    }).sort(function(a, b) { return b.qty - a.qty; });

    const byWorkshop = Object.keys(byWorkshopMap).map(function(k) {
      return { label: k, qty: byWorkshopMap[k] };
    }).sort(function(a, b) { return b.qty - a.qty; });

    // Model Summary (grouped by modelCode -> CHUYỀN NÓNG [A, B] + CHUYỀN LẠNH [A, B])
    const modelGroupMap = {};
    cleanRows.forEach(function(r) {
      const mc = String(r.modelCode || '').trim() || 'Unknown';
      if (!modelGroupMap[mc]) {
        modelGroupMap[mc] = {
          modelCode: mc,
          totalQty: 0,
          buckets: {
            'CHUYỀN NÓNG|||A': { factory: 'CHUYỀN NÓNG', shift: 'A', totalQty: 0, defectDetails: {} },
            'CHUYỀN NÓNG|||B': { factory: 'CHUYỀN NÓNG', shift: 'B', totalQty: 0, defectDetails: {} },
            'CHUYỀN LẠNH|||A': { factory: 'CHUYỀN LẠNH', shift: 'A', totalQty: 0, defectDetails: {} },
            'CHUYỀN LẠNH|||B': { factory: 'CHUYỀN LẠNH', shift: 'B', totalQty: 0, defectDetails: {} }
          }
        };
      }
      const grp = modelGroupMap[mc];
      grp.totalQty += Number(r.totalQty || 0);
      const ws = qcNormalizeWorkshop_(r.workshop);
      const sh = String(r.shift || '').trim().toUpperCase();
      const bKey = ws + '|||' + sh;
      if (grp.buckets[bKey]) {
        grp.buckets[bKey].totalQty += Number(r.totalQty || 0);
        Object.keys(r.defectDetails || {}).forEach(function(dc) {
          grp.buckets[bKey].defectDetails[dc] = (grp.buckets[bKey].defectDetails[dc] || 0) + Number(r.defectDetails[dc] || 0);
        });
      }
    });
    const modelSummary = Object.keys(modelGroupMap).sort().map(function(mc) {
      const g = modelGroupMap[mc];
      return {
        modelCode: g.modelCode,
        totalQty: g.totalQty,
        rows: [
          g.buckets['CHUYỀN NÓNG|||A'],
          g.buckets['CHUYỀN NÓNG|||B'],
          g.buckets['CHUYỀN LẠNH|||A'],
          g.buckets['CHUYỀN LẠNH|||B']
        ]
      };
    });

    // Daily Summary: always load full month of dateFrom (01 -> last day of month)
    let dailyRowsSource = rows;
    if (!tableWarning && dateFrom && /^\d{4}-\d{2}-\d{2}$/.test(dateFrom)) {
      try {
        const parts = dateFrom.split('-');
        const yr = parseInt(parts[0], 10);
        const mo = parseInt(parts[1], 10);
        const lastDay = new Date(yr, mo, 0).getDate();
        const monthStart = parts[0] + '-' + parts[1] + '-01';
        const monthEnd = parts[0] + '-' + parts[1] + '-' + String(lastDay).padStart(2, '0');

        const dFilterParts = [
          'scrap_date=gte.' + encodeURIComponent(monthStart),
          'scrap_date=lte.' + encodeURIComponent(monthEnd)
        ];
        if (locationFilter) dFilterParts.push('location=eq.' + encodeURIComponent(locationFilter));
        if (shiftFilter) dFilterParts.push('shift=eq.' + encodeURIComponent(shiftFilter));
        if (workshopFilter) {
          const nw = qcNormalizeWorkshop_(workshopFilter);
          if (nw === 'CHUYỀN NÓNG') dFilterParts.push('or=(workshop.eq.' + encodeURIComponent('CHUYỀN NÓNG') + ',workshop.eq.' + encodeURIComponent('Factory C') + ')');
          else if (nw === 'CHUYỀN LẠNH') dFilterParts.push('or=(workshop.eq.' + encodeURIComponent('CHUYỀN LẠNH') + ',workshop.eq.' + encodeURIComponent('Factory D') + ')');
          else dFilterParts.push('workshop=eq.' + encodeURIComponent(workshopFilter));
        }
        if (modelFilter) dFilterParts.push('model_code=eq.' + encodeURIComponent(modelFilter));
        if (pantoneFilter) dFilterParts.push('pantone_code=eq.' + encodeURIComponent(pantoneFilter));
        if (sepFilter) dFilterParts.push('separator=eq.' + encodeURIComponent(sepFilter));

        const dRes = supabaseFetch_('/rest/v1/qc_scrap_records?' + dFilterParts.join('&') + '&select=scrap_date,total_qty,defect_details&order=scrap_date.asc&limit=10000');
        dailyRowsSource = (dRes && Array.isArray(dRes.json)) ? dRes.json : [];
      } catch (eD) {
        Logger.log('getQcScrapReportData daily month fetch error: ' + eD.message);
      }
    }

    const dailyMap = {};
    dailyRowsSource.forEach(function(r) {
      const dt = String(r.scrap_date || '').trim() || 'Unknown';
      if (!dailyMap[dt]) {
        dailyMap[dt] = { scrapDate: dt, totalQty: 0, defectDetails: {} };
      }
      const details = (r.defect_details && typeof r.defect_details === 'object') ? r.defect_details : {};
      let rowSum = 0;
      Object.keys(details).forEach(function(dc) {
        const v = Math.max(0, parseInt(details[dc], 10) || 0);
        if (v > 0) {
          rowSum += v;
          dailyMap[dt].defectDetails[dc] = (dailyMap[dt].defectDetails[dc] || 0) + v;
        }
      });
      dailyMap[dt].totalQty += (Number(r.total_qty || rowSum) || rowSum);
    });
    const dailySummary = Object.keys(dailyMap).sort().reverse().map(function(dt) {
      return dailyMap[dt];
    });

    return {
      status: true,
      warning: tableWarning,
      data: {
        defectCodes: defectCodes,
        mappings: mappings,
        summary: {
          totalScrapQty: totalScrapQty,
          totalRecords: cleanRows.length,
          topDefect: byDefect[0] || null,
          topModel: byModel[0] || null
        },
        charts: {
          byDefect: byDefect,
          byDate: byDate,
          byModel: byModel,
          byLocation: byLocation,
          byWorkshop: byWorkshop
        },
        modelSummary: modelSummary,
        dailySummary: dailySummary,
        rows: cleanRows
      }
    };
  } catch (e) {
    return { status: false, message: e.message };
  }
}
