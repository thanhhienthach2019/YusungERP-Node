/**
 * ============================================================
 * COMPOUND SERVICE - CHUYÊN BIỆT SỬ DỤNG 100% SUPABASE CLOUD
 * ============================================================
 * Các bảng cơ sở dữ liệu trên Supabase:
 *   1. raw_material (Nguyên vật liệu đầu vào)
 *   2. raw_price (Bảng giá nguyên liệu theo tháng - Active tháng cao nhất)
 *   3. bom_s (Định lượng mẻ trộn size S - cối nhỏ)
 *   4. bom_l (Định lượng mẻ trộn size L - cối lớn)
 *   5. bom_m (Định lượng BOM theo size M: Model, Separator, Product/Overflow/Runner, AVG, 29 Cỡ size)
 *   6. cpd_order_request (Đăng ký số lượng yêu cầu liệu)
 *   7. cpd_stock (Tồn kho nguyên liệu)
 *   8. cpd_requirement (Tính toán nhu cầu nguyên liệu)
 * ============================================================
 */

const COMPOUND_DATABASE_ID = "1s6yIys6hNXeie4WfMsUUtQCT_zQOrs1XGG_7DdnkeBs";

const COMPOUND_SHEET_GIDS = {
  "RAW_MATERIAL": 0,
  "RAW_PRICE": 381993394,
  "BOM_S": 246690799,
  "BOM_L": 662407548,
  "BOM_M": 884512318
};

// Danh mục 29 cỡ size chuẩn hóa
const COMPOUND_SIZES = [
  '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5', '5.5',
  '6', '6.5', '7', '7.5', '8', '8.5', '9', '9.5', '10', '10.5',
  '11', '11.5', '12', '12.5', '13', '13.5', '14', '14.5', '15'
];

const COMPOUND_SIZE_MM = {
  '1': '160', '1.5': '165', '2': '170', '2.5': '175', '3': '180',
  '3.5': '185', '4': '190', '4.5': '195', '5': '200', '5.5': '205',
  '6': '210', '6.5': '215', '7': '220', '7.5': '225', '8': '230',
  '8.5': '235', '9': '240', '9.5': '245', '10': '250', '10.5': '255',
  '11': '260', '11.5': '265', '12': '270', '12.5': '275', '13': '280',
  '13.5': '285', '14': '290', '14.5': '295', '15': '300'
};

const CPD_ODR_BATCH_LIST = ["LAN 1", "LAN 2", "LAN 3", "LAN 4", "LAN 5", "LAN 6", "LAN 7"];

/**
 * Làm tròn lên 1 chữ số thập phân (ví dụ: 147.52 -> 147.6, 147.23 -> 147.3)
 */
function roundUp1Decimal_(val) {
  if (val === undefined || val === null || val === "" || isNaN(val)) return 0;
  const num = Number(val);
  if (num <= 0) return 0;
  const rounded = Math.ceil(Math.round(num * 10000) / 1000) / 10;
  return Math.round(rounded * 10) / 10;
}

/**
 * Xử lý giá trị trọng lượng trong BOM_M an toàn
 */
function parseWeightValue_(rawVal) {
  if (rawVal === undefined || rawVal === null || rawVal === "") return 0;

  if (rawVal instanceof Date) {
    const d = rawVal.getDate();
    const m = rawVal.getMonth() + 1;
    return roundUp1Decimal_(d + (m / 10));
  }

  if (typeof rawVal === "number") {
    if (rawVal > 1000000000000) {
      const dObj = new Date(rawVal);
      const d = dObj.getDate();
      const m = dObj.getMonth() + 1;
      return roundUp1Decimal_(d + (m / 10));
    }
    return roundUp1Decimal_(rawVal);
  }

  if (typeof rawVal === "string") {
    let str = rawVal.trim().replace(/,/g, ".");
    if (str === "" || str === "-") return 0;
    if (/^\d{1,2}\/\d{1,2}/.test(str)) {
      const parts = str.split(/[\/\-]/);
      const d = Number(parts[0]) || 0;
      const m = Number(parts[1]) || 0;
      if (d > 0 && m > 0 && m <= 12) {
        return roundUp1Decimal_(d + (m / 10));
      }
    }
    const parsed = parseFloat(str);
    return !isNaN(parsed) ? roundUp1Decimal_(parsed) : 0;
  }

  const num = Number(rawVal);
  return !isNaN(num) ? roundUp1Decimal_(num) : 0;
}

function formatCompoundDate_(val) {
  if (!val) return "";
  if (val instanceof Date) {
    return Utilities.formatDate(val, "GMT+7", "dd/MM/yyyy");
  }
  const str = String(val).trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const parts = str.slice(0, 10).split("-");
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, "GMT+7", "dd/MM/yyyy");
    }
  } catch(e) {}
  return str;
}

function parseCompoundDateToTimestamp_(val) {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  const str = String(val).trim();
  const dm = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dm) {
    return new Date(parseInt(dm[3], 10), parseInt(dm[2], 10) - 1, parseInt(dm[1], 10)).getTime();
  }
  const ym = str.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ym) {
    return new Date(parseInt(ym[1], 10), parseInt(ym[2], 10) - 1, parseInt(ym[3], 10)).getTime();
  }
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) return d.getTime();
  } catch(e) {}
  return 0;
}

function buildCompoundOrderReqKey_(model, pantone, sep, fixedEtd, orderType) {
  const m = String(model || "").trim().toUpperCase();
  const p = String(pantone || "").trim().toUpperCase();
  let s = String(sep || "").trim().toUpperCase();
  if (s === "-") s = "";
  const e = formatCompoundDate_(fixedEtd).trim().toUpperCase();
  let t = String(orderType || "NORMAL").trim().toUpperCase();
  if (!t) t = "NORMAL";
  return m + "|" + p + "|" + s + "|" + e + "|" + t;
}

function formatCompoundDateTime_(val) {
  if (!val) return "";
  if (val instanceof Date) {
    return Utilities.formatDate(val, "GMT+7", "dd/MM/yyyy HH:mm:ss");
  }
  const str = String(val).trim();
  if (/^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}(:\d{2})?$/.test(str)) return str;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2})?/.test(str)) {
    const parts = str.slice(0, 10).split("-");
    const time = str.slice(11, 19);
    return parts[2] + "/" + parts[1] + "/" + parts[0] + " " + time;
  }
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, "GMT+7", "dd/MM/yyyy HH:mm:ss");
    }
  } catch(e) {}
  return str;
}

function formatYearMonth_(val) {
  if (!val) return "";
  if (val instanceof Date) {
    return Utilities.formatDate(val, "GMT+7", "yyyy-MM");
  }
  const str = String(val).trim();
  if (/^\d{4}-\d{2}$/.test(str)) return str;
  try {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      return Utilities.formatDate(d, "GMT+7", "yyyy-MM");
    }
  } catch(e) {}
  return str.length >= 7 ? str.slice(0, 7) : str;
}

function formatOrdinal_(n) {
  if (!n || n <= 0) return "1st";
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

function parseSupabaseCount_(res) {
  if (!res) return 0;
  if (res.headers) {
    const cr = res.headers["content-range"] || res.headers["Content-Range"];
    if (cr) {
      const match = String(cr).match(/\/(\d+)/);
      if (match) return parseInt(match[1], 10);
    }
  }
  if (Array.isArray(res.json)) return res.json.length;
  return 0;
}

// Stubs for legacy callers - no Google Sheet writes or reads
function getCompoundSpreadsheet_() { return null; }
function getCompoundSheet_(ss, sheetName) { return null; }
function ensureCompoundSheets_() { return true; }

/**
 * ============================================================
 * LẤY GIÁ NGUYÊN LIỆU ĐANG ÁP DỤNG TỪ SUPABASE (THÁNG CAO NHẤT)
 * ============================================================
 */
function getActiveMaterialPrices_() {
  try {
    const res = supabaseFetch_("/rest/v1/raw_price?select=material_code,effective_month,price,is_active&order=effective_month.desc&limit=10000");
    if (res && Array.isArray(res.json) && res.json.length > 0) {
      let highestMonth = "";
      const priceMap = {};
      res.json.forEach(function(row) {
        const code = String(row.material_code || "").trim().toUpperCase();
        const m = formatYearMonth_(row.effective_month);
        const p = Number(row.price) || 0;
        const isAct = Boolean(row.is_active);

        if (m && m > highestMonth) highestMonth = m;
        if (code && isAct && priceMap[code] === undefined) {
          priceMap[code] = p;
        }
      });
      res.json.forEach(function(row) {
        const code = String(row.material_code || "").trim().toUpperCase();
        const p = Number(row.price) || 0;
        if (code && priceMap[code] === undefined) {
          priceMap[code] = p;
        }
      });
      return { activeMonth: highestMonth, priceMap: priceMap, source: "SUPABASE" };
    }
  } catch (err) {
    Logger.log("getActiveMaterialPrices_ Supabase error: " + err.message);
  }
  return { activeMonth: "", priceMap: {}, source: "SUPABASE" };
}

/**
 * ============================================================
 * API: LẤY TỔNG QUAN COMPOUND (DASHBOARD STATS) TỪ SUPABASE
 * ============================================================
 */
function getCompoundDashboardData(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const resMat = supabaseFetch_("/rest/v1/raw_material?select=count", { prefer: "count=exact" });
    const totalMaterials = parseSupabaseCount_(resMat);

    const resPrc = supabaseFetch_("/rest/v1/raw_price?select=count", { prefer: "count=exact" });
    const totalPriceEntries = parseSupabaseCount_(resPrc);

    const activePrices = getActiveMaterialPrices_();

    const resBomS = supabaseFetch_("/rest/v1/bom_s?select=bom_code&limit=10000");
    const bomCodesS = {};
    (resBomS.json || []).forEach(function(r) { if (r.bom_code) bomCodesS[r.bom_code] = true; });

    const resBomL = supabaseFetch_("/rest/v1/bom_l?select=bom_code&limit=10000");
    const bomCodesL = {};
    (resBomL.json || []).forEach(function(r) { if (r.bom_code) bomCodesL[r.bom_code] = true; });

    const resBomM = supabaseFetch_("/rest/v1/bom_size?select=bom_m_code&limit=10000");
    const bomCodesM = {};
    (resBomM.json || []).forEach(function(r) { if (r.bom_m_code) bomCodesM[r.bom_m_code] = true; });

    const resBomBatchM = supabaseFetch_("/rest/v1/bom_m?select=bom_code&limit=10000");
    const bomCodesBatchM = {};
    (resBomBatchM.json || []).forEach(function(r) { if (r.bom_code) bomCodesBatchM[r.bom_code] = true; });

    const mappingOpts = getCompoundMappingOptions_(sessionToken);

    return {
      status: true,
      source: "SUPABASE",
      data: {
        totalMaterials: totalMaterials,
        totalPriceEntries: totalPriceEntries,
        activePriceMonth: activePrices.activeMonth,
        totalBomS: Object.keys(bomCodesS).length,
        totalBomL: Object.keys(bomCodesL).length,
        totalBomM: Object.keys(bomCodesM).length,
        standardSizes: COMPOUND_SIZES,
        standardSizeMm: COMPOUND_SIZE_MM,
        mapping: mappingOpts,
        systemOptions: mappingOpts,
        logoBase64: getCompoundLogoBase64_(),
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getCompoundDashboardData Supabase error: " + err.message);
    return {
      status: false,
      message: "Lỗi tải thống kê Compound từ Supabase: " + err.message
    };
  }
}

/**
 * ============================================================
 * API: QUẢN LÝ RAW_MATERIAL (NGUYÊN VẬT LIỆU) - 100% SUPABASE
 * ============================================================
 */
function getRawMaterials(sessionToken, search, category) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  search = String(search || "").trim().toLowerCase();
  category = String(category || "").trim().toUpperCase();
  const activePrices = getActiveMaterialPrices_();
  const priceMap = activePrices.priceMap || {};

  try {
    const res = supabaseFetch_("/rest/v1/raw_material?select=*&order=id.asc&limit=10000");
    const items = [];
    const catSet = {};

    (res.json || []).forEach(function(r) {
      const code = String(r.material_code || "").trim();
      if (!code) return;
      const name = String(r.material_name || "").trim();
      const cat = String(r.category || "").trim();
      const unit = String(r.unit || "KG").trim();
      const sup = String(r.supplier || "").trim();
      const spec = String(r.specification || "").trim();
      const minStock = Number(r.min_stock) || 0;
      const status = String(r.status || "ACTIVE").trim().toUpperCase();
      const note = String(r.note || "").trim();

      if (cat) catSet[cat] = true;

      if (category && category !== "ALL" && cat.toUpperCase() !== category) return;
      if (search) {
        const match = code.toLowerCase().indexOf(search) !== -1 ||
                      name.toLowerCase().indexOf(search) !== -1 ||
                      cat.toLowerCase().indexOf(search) !== -1 ||
                      sup.toLowerCase().indexOf(search) !== -1;
        if (!match) return;
      }

      items.push({
        materialCode: code,
        materialName: name,
        category: cat,
        unit: unit,
        supplier: sup,
        specification: spec,
        minStock: minStock,
        status: status,
        currentPrice: priceMap[code.toUpperCase()] || 0,
        activeMonth: activePrices.activeMonth,
        note: note
      });
    });

    return {
      status: true,
      source: "SUPABASE",
      data: {
        items: items,
        categories: Object.keys(catSet).sort(),
        activeMonth: activePrices.activeMonth,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getRawMaterials Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải nguyên vật liệu từ Supabase: " + err.message };
  }
}

function saveRawMaterial(sessionToken, material) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!material || !material.materialCode || !material.materialName) {
    return { status: false, message: "Mã và Tên nguyên liệu không được để trống." };
  }

  const targetCode = String(material.materialCode).trim().toUpperCase();
  const sbRecord = {
    material_code: targetCode,
    material_name: String(material.materialName || "").trim(),
    category: String(material.category || "").trim(),
    unit: String(material.unit || "KG").trim().toUpperCase(),
    supplier: String(material.supplier || "").trim(),
    specification: String(material.specification || "").trim(),
    min_stock: Number(material.minStock) || 0,
    status: String(material.status || "ACTIVE").trim().toUpperCase(),
    note: String(material.note || "")
  };

  try {
    const checkRes = supabaseFetch_("/rest/v1/raw_material?material_code=eq." + encodeURIComponent(targetCode));
    const exists = checkRes && Array.isArray(checkRes.json) && checkRes.json.length > 0;
    if (exists) {
      sbRecord.updated_at = new Date().toISOString();
      supabaseFetch_("/rest/v1/raw_material?material_code=eq." + encodeURIComponent(targetCode), {
        method: "patch",
        payload: sbRecord
      });
      return { status: true, message: "Đã cập nhật nguyên liệu " + targetCode + " trên Supabase Cloud." };
    } else {
      supabaseFetch_("/rest/v1/raw_material", {
        method: "post",
        payload: [sbRecord],
        prefer: "return=representation"
      });
      return { status: true, message: "Đã thêm mới nguyên liệu " + targetCode + " vào Supabase Cloud." };
    }
  } catch (e) {
    Logger.log("saveRawMaterial Supabase error: " + e.message);
    return { status: false, message: "Lỗi lưu nguyên liệu vào Supabase: " + e.message };
  }
}

function deleteRawMaterial(sessionToken, materialCode) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const target = String(materialCode || "").trim().toUpperCase();
  if (!target) return { status: false, message: "Thiếu mã nguyên liệu cần xóa." };

  try {
    supabaseFetch_("/rest/v1/raw_material?material_code=eq." + encodeURIComponent(target), {
      method: "delete"
    });
    return { status: true, message: "Đã xóa nguyên liệu " + target + " khỏi Supabase Cloud thành công." };
  } catch (e) {
    Logger.log("deleteRawMaterial Supabase error: " + e.message);
    return { status: false, message: "Lỗi xóa nguyên liệu trên Supabase: " + e.message };
  }
}

/**
 * ============================================================
 * API: QUẢN LÝ RAW_PRICE (BẢNG GIÁ THEO THÁNG) - 100% SUPABASE
 * ============================================================
 */
function getRawPrices(sessionToken, month) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const selectedMonth = (month && month !== "" && month !== "ALL") ? String(month).trim() : "ALL";

  try {
    const res = supabaseFetch_("/rest/v1/raw_price?select=*&order=effective_month.desc,id.asc&limit=10000");
    const monthSet = {};
    let highestMonth = "";
    (res.json || []).forEach(function(r) {
      const m = formatYearMonth_(r.effective_month);
      if (m) {
        monthSet[m] = true;
        if (m > highestMonth) highestMonth = m;
      }
    });

    const items = [];
    (res.json || []).forEach(function(r) {
      const m = formatYearMonth_(r.effective_month);
      if (selectedMonth !== "ALL" && m !== selectedMonth) return;

      items.push({
        priceId: String(r.price_id || "").trim(),
        materialCode: String(r.material_code || "").trim(),
        materialName: String(r.material_name || "").trim(),
        effectiveMonth: m,
        price: Number(r.price) || 0,
        currency: String(r.currency || "VND").trim(),
        supplier: String(r.supplier || "").trim(),
        isActive: Boolean(r.is_active),
        isHighestMonth: (m === highestMonth),
        note: String(r.note || "").trim(),
        updatedAt: formatCompoundDateTime_(r.updated_at)
      });
    });

    items.sort(function(a, b) {
      const cComp = a.materialCode.localeCompare(b.materialCode);
      if (cComp !== 0) return cComp;
      return b.effectiveMonth.localeCompare(a.effectiveMonth);
    });

    return {
      status: true,
      source: "SUPABASE",
      data: {
        items: items,
        months: Object.keys(monthSet).sort().reverse(),
        activeMonth: highestMonth,
        selectedMonth: selectedMonth,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getRawPrices Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải bảng giá từ Supabase: " + err.message };
  }
}

function saveRawPrice(sessionToken, priceData) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!priceData || !priceData.materialCode || !priceData.effectiveMonth) {
    return { status: false, message: "Mã nguyên liệu và Tháng áp dụng là bắt buộc." };
  }

  const targetCode = String(priceData.materialCode).trim().toUpperCase();
  const targetMonth = formatYearMonth_(priceData.effectiveMonth);
  const priceId = priceData.priceId ? String(priceData.priceId).trim() : "";
  const finalPriceId = priceId || ("PRC-" + targetMonth + "-" + targetCode);

  const sbRecord = {
    price_id: finalPriceId,
    material_code: targetCode,
    material_name: String(priceData.materialName || "").trim(),
    effective_month: targetMonth,
    price: Number(priceData.price) || 0,
    currency: String(priceData.currency || "VND").trim().toUpperCase(),
    supplier: String(priceData.supplier || "").trim(),
    is_active: priceData.isActive !== false,
    note: String(priceData.note || "").trim(),
    updated_by: session.user ? (session.user.fullName || session.user.username) : "User"
  };

  try {
    const checkRes = supabaseFetch_("/rest/v1/raw_price?price_id=eq." + encodeURIComponent(finalPriceId));
    const exists = checkRes && Array.isArray(checkRes.json) && checkRes.json.length > 0;
    if (exists) {
      sbRecord.updated_at = new Date().toISOString();
      supabaseFetch_("/rest/v1/raw_price?price_id=eq." + encodeURIComponent(finalPriceId), {
        method: "patch",
        payload: sbRecord
      });
      return { status: true, message: "Đã cập nhật đơn giá trên Supabase Cloud.", priceId: finalPriceId };
    } else {
      supabaseFetch_("/rest/v1/raw_price", {
        method: "post",
        payload: [sbRecord],
        prefer: "return=representation"
      });
      return { status: true, message: "Đã thêm mới đơn giá vào Supabase Cloud.", priceId: finalPriceId };
    }
  } catch (e) {
    Logger.log("saveRawPrice Supabase error: " + e.message);
    return { status: false, message: "Lỗi lưu đơn giá vào Supabase: " + e.message };
  }
}

function deleteRawPrice(sessionToken, priceId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const target = String(priceId || "").trim();
  if (!target) return { status: false, message: "Thiếu mã đơn giá cần xóa." };

  try {
    supabaseFetch_("/rest/v1/raw_price?price_id=eq." + encodeURIComponent(target), {
      method: "delete"
    });
    return { status: true, message: "Đã xóa đơn giá khỏi Supabase Cloud thành công." };
  } catch (e) {
    Logger.log("deleteRawPrice Supabase error: " + e.message);
    return { status: false, message: "Lỗi xóa đơn giá trên Supabase: " + e.message };
  }
}

/**
 * ============================================================
 * API: QUẢN LÝ BOM_S & BOM_L (CÔNG THỨC MẺ TRỘN) - 100% SUPABASE
 * ============================================================
 */
function getBomBatchData_(sheetName, sessionToken, filterOptions) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  let filterBomCode = "";
  let filterModel = "ALL";
  let filterSep = "ALL";
  let filterPantone = "ALL";

  if (typeof filterOptions === "string") {
    filterBomCode = filterOptions.trim();
  } else if (filterOptions && typeof filterOptions === "object") {
    filterBomCode = String(filterOptions.bomCode || "").trim();
    filterModel = String(filterOptions.modelCode || "ALL").trim();
    filterSep = String(filterOptions.separator || "ALL").trim();
    filterPantone = String(filterOptions.pantoneCode || "ALL").trim();
  }

  const activePrices = getActiveMaterialPrices_();
  const livePriceMap = activePrices.priceMap || {};
  const targetTable = (sheetName === "BOM_BATCH_M") ? "bom_m" : ((sheetName === "BOM_S") ? "bom_s" : "bom_l");

  try {
    const rows = (typeof fetchAllSupabaseRows_ === 'function')
      ? fetchAllSupabaseRows_(targetTable, "*", "id.asc")
      : ((supabaseFetch_("/rest/v1/" + targetTable + "?select=*&order=id.asc&limit=1000").json) || []);
    const sbBomsMap = {};
    const sbModelSet = {};
    const sbSepSet = {};
    const sbPantoneSet = {};

    rows.forEach(function(r) {
      const bCode = String(r.bom_code || "").trim();
      if (!bCode) return;
      const mCode = String(r.model_code || "").trim().toUpperCase();
      const sCode = String(r.separator || "").trim();
      const pCode = String(r.pantone_code || "").trim();

      if (mCode) sbModelSet[mCode] = true;
      if (sCode) sbSepSet[sCode] = true;
      if (pCode) sbPantoneSet[pCode] = true;

      if (filterBomCode && bCode !== filterBomCode) return;
      if (filterModel && filterModel !== "ALL" && mCode !== filterModel.toUpperCase()) return;
      if (filterSep && filterSep !== "ALL" && sCode !== filterSep) return;
      if (filterPantone && filterPantone !== "ALL" && pCode.toUpperCase() !== filterPantone.toUpperCase()) return;

      if (!sbBomsMap[bCode]) {
        sbBomsMap[bCode] = {
          bomCode: bCode,
          modelCode: mCode,
          separator: sCode,
          pantoneCode: pCode,
          compoundCode: String(r.compound_code || "").trim(),
          bomName: String(r.bom_name || "").trim(),
          version: String(r.version || "V1.0").trim(),
          isActive: Boolean(r.is_active),
          effectiveDate: formatCompoundDate_(r.effective_date),
          note: String(r.note || "").trim(),
          items: [],
          totalWeight: 0,
          totalCost: 0,
          unitCostKg: 0
        };
      }

      const matCode = String(r.material_code || "").trim();
      const matName = String(r.material_name || "").trim();
      const weight = Number(r.weight) || 0;
      const currentPrice = livePriceMap[matCode.toUpperCase()] !== undefined ? livePriceMap[matCode.toUpperCase()] : (Number(r.raw_price) || 0);
      const amount = Math.round(weight * currentPrice);

      sbBomsMap[bCode].items.push({
        materialCode: matCode,
        materialName: matName,
        weight: weight,
        percentage: Number(r.percentage) || 0,
        price: currentPrice,
        amount: amount,
        note: ""
      });

      sbBomsMap[bCode].totalWeight += weight;
      sbBomsMap[bCode].totalCost += amount;
    });

    const sbList = [];
    Object.keys(sbBomsMap).forEach(function(code) {
      const b = sbBomsMap[code];
      b.totalWeight = roundUp1Decimal_(b.totalWeight);
      b.batchTotalWeight = b.totalWeight;
      b.totalCost = Math.round(b.totalCost);
      b.unitCostKg = b.totalWeight > 0 ? Math.round(b.totalCost / b.totalWeight) : 0;
      b.items.forEach(function(it) {
        it.percentage = b.totalWeight > 0 ? Math.round((it.weight / b.totalWeight) * 10000) / 100 : 0;
      });
      sbList.push(b);
    });

    return {
      status: true,
      source: "SUPABASE",
      data: {
        boms: sbList,
        models: Object.keys(sbModelSet).sort(),
        separators: Object.keys(sbSepSet).sort(),
        pantones: Object.keys(sbPantoneSet).sort(),
        activePriceMonth: activePrices.activeMonth,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getBomBatchData_ Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải công thức BOM từ Supabase: " + err.message };
  }
}

function getBomBatchMData(sessionToken, filterOptions) {
  return getBomBatchData_("BOM_BATCH_M", sessionToken, filterOptions);
}

function getBomSData(sessionToken, filterOptions) {
  return getBomBatchData_("BOM_S", sessionToken, filterOptions);
}

function getBomLData(sessionToken, filterOptions) {
  return getBomBatchData_("BOM_L", sessionToken, filterOptions);
}

function saveBomBatch_(sheetName, sessionToken, bomHeader, bomItems) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!bomHeader || !bomHeader.bomCode || !bomItems || bomItems.length === 0) {
    return { status: false, message: "Mã BOM và danh sách nguyên vật liệu không được để trống." };
  }

  const targetTable = (sheetName === "BOM_BATCH_M") ? "bom_m" : ((sheetName === "BOM_S") ? "bom_s" : "bom_l");
  const targetCode = String(bomHeader.bomCode).trim().toUpperCase();
  const targetModel = String(bomHeader.modelCode || "").trim().toUpperCase();
  const targetSep = String(bomHeader.separator || "").trim();
  const targetPantone = String(bomHeader.pantoneCode || "").trim();
  const isActiveBool = bomHeader.isActive === true || bomHeader.isActive === "TRUE" || bomHeader.isActive === "true";
  const today = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd");

  let totalWeight = 0;
  let totalCost = 0;
  bomItems.forEach(function(it) {
    const w = Number(it.weight) || 0;
    const p = Number(it.price) || 0;
    totalWeight += w;
    totalCost += Math.round(w * p);
  });
  totalWeight = roundUp1Decimal_(totalWeight);
  totalCost = Math.round(totalCost);
  const unitCostKg = totalWeight > 0 ? Math.round(totalCost / totalWeight) : 0;

  try {
    // 1. Tự động Unactive các phiên bản cũ của cùng Model Code và Pantone Code
    if (isActiveBool && targetModel && targetPantone) {
      try {
        let unactPath = "/rest/v1/" + targetTable + "?model_code=ilike." + encodeURIComponent(targetModel) + "&pantone_code=ilike." + encodeURIComponent(targetPantone);
        if (targetSep && targetSep !== "-") {
          unactPath += "&separator=eq." + encodeURIComponent(targetSep);
        }
        supabaseFetch_(unactPath, {
          method: "patch",
          payload: { is_active: false }
        });
      } catch (eUnact) {
        Logger.log("saveBomBatch_ unactive error: " + eUnact.message);
      }
    }

    // 2. Xóa các dòng cũ của bomCode này trong Supabase
    supabaseFetch_("/rest/v1/" + targetTable + "?bom_code=eq." + encodeURIComponent(targetCode), {
      method: "delete"
    });

    // 3. Chuẩn bị các dòng mới cho Supabase
    const effDate = formatCpdIsoDate_(bomHeader.effectiveDate || today);
    const sbRecords = bomItems.map(function(it) {
      const w = Number(it.weight) || 0;
      const p = Number(it.price) || 0;
      const pct = totalWeight > 0 ? Math.round((w / totalWeight) * 10000) / 100 : 0;
      const amt = Math.round(w * p);
      return {
        bom_code: targetCode,
        model_code: targetModel,
        separator: targetSep,
        pantone_code: targetPantone,
        compound_code: String(bomHeader.compoundCode || "").trim(),
        bom_name: String(bomHeader.bomName || "").trim(),
        version: String(bomHeader.version || "V1.0").trim(),
        is_active: isActiveBool,
        material_code: String(it.materialCode || "").trim(),
        material_name: String(it.materialName || "").trim(),
        weight: w,
        percentage: pct,
        raw_price: p,
        amount: amt,
        batch_total_weight: totalWeight,
        batch_total_cost: totalCost,
        unit_cost_kg: unitCostKg,
        effective_date: effDate,
        note: String(bomHeader.note || "").trim()
      };
    });

    sendSupabaseBatchPost_(targetTable, sbRecords, 50);

    return {
      status: true,
      message: "Đã lưu công thức mẻ " + targetCode + " (" + (sheetName === "BOM_BATCH_M" ? "Mẻ M" : (sheetName === "BOM_S" ? "Mẻ S" : "Mẻ L")) + ") vào Supabase Cloud thành công.",
      bomCode: targetCode,
      totalWeight: totalWeight,
      totalCost: totalCost,
      unitCostKg: unitCostKg
    };
  } catch (e) {
    Logger.log("saveBomBatch_ Supabase error: " + e.message);
    return { status: false, message: "Lỗi lưu công thức BOM vào Supabase: " + e.message };
  }
}

function saveBomBatchM(sessionToken, bomHeader, bomItems) {
  return saveBomBatch_("BOM_BATCH_M", sessionToken, bomHeader, bomItems);
}

function saveBomS(sessionToken, bomHeader, bomItems) {
  return saveBomBatch_("BOM_S", sessionToken, bomHeader, bomItems);
}

function saveBomL(sessionToken, bomHeader, bomItems) {
  return saveBomBatch_("BOM_L", sessionToken, bomHeader, bomItems);
}

function deleteBomBatch_(sheetName, sessionToken, bomCode) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const target = String(bomCode || "").trim().toUpperCase();
  if (!target) return { status: false, message: "Thiếu mã BOM cần xóa." };
  const targetTable = (sheetName === "BOM_BATCH_M") ? "bom_m" : ((sheetName === "BOM_S") ? "bom_s" : "bom_l");

  try {
    supabaseFetch_("/rest/v1/" + targetTable + "?bom_code=eq." + encodeURIComponent(target), {
      method: "delete"
    });
    return { status: true, message: "Đã xóa công thức " + target + " khỏi Supabase Cloud thành công." };
  } catch (e) {
    Logger.log("deleteBomBatch_ Supabase error: " + e.message);
    return { status: false, message: "Lỗi xóa công thức BOM trên Supabase: " + e.message };
  }
}

function deleteBomBatchM(sessionToken, bomCode) {
  return deleteBomBatch_("BOM_BATCH_M", sessionToken, bomCode);
}

function deleteBomS(sessionToken, bomCode) {
  return deleteBomBatch_("BOM_S", sessionToken, bomCode);
}

function deleteBomL(sessionToken, bomCode) {
  return deleteBomBatch_("BOM_L", sessionToken, bomCode);
}

/**
 * ============================================================
 * API: QUẢN LÝ BOM_M (ĐỊNH LƯỢNG BOM SIZE M) - 100% SUPABASE
 * ============================================================
 */
function getBomMData(sessionToken, filterModel, optSs) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const rowsM = (typeof fetchAllSupabaseRows_ === 'function')
      ? fetchAllSupabaseRows_("bom_size", "*", "id.asc")
      : ((supabaseFetch_("/rest/v1/bom_size?select=*&order=id.asc&limit=1000").json) || []);
    const sbModelSet = {};
    const sbGroupMap = {};

    rowsM.forEach(function(r) {
      const code = String(r.bom_m_code || "").trim();
      if (!code) return;
      const model = String(r.model_code || "").trim().toUpperCase();
      if (model) sbModelSet[model] = true;

      if (filterModel && filterModel !== "ALL" && model !== String(filterModel).trim().toUpperCase()) return;

      if (!sbGroupMap[code]) {
        sbGroupMap[code] = {
          bomMCode: code,
          modelCode: model,
          separator: String(r.separator || "").trim(),
          bomDate: formatCompoundDate_(r.bom_date),
          unit: String(r.unit || "g/pair").trim(),
          version: String(r.version || "V1.0").trim(),
          isActive: Boolean(r.is_active),
          note: String(r.note || "").trim(),
          divides: {},
          totalDivide: { avg: 0, sizes: {} }
        };
      }

      const divideType = String(r.divide || "").trim();
      const sizesObj = {};
      let sumWeight = 0;
      let count = 0;

      COMPOUND_SIZES.forEach(function(s) {
        const mm = COMPOUND_SIZE_MM[s];
        const colKey = "size_" + s.replace('.', '_') + "_" + mm;
        const val = parseWeightValue_(r[colKey]);
        sizesObj[s] = val;
        if (val > 0) {
          sumWeight += val;
          count++;
        }
      });

      const calculatedAvg = count > 0 ? roundUp1Decimal_(sumWeight / count) : 0;
      const sheetAvg = parseWeightValue_(r.avg);
      const finalAvg = (sheetAvg > 0 && sheetAvg < 10000) ? sheetAvg : calculatedAvg;

      sbGroupMap[code].divides[divideType] = {
        divide: divideType,
        avg: finalAvg,
        sizes: sizesObj
      };
    });

    const sbList = [];
    Object.keys(sbGroupMap).forEach(function(code) {
      const b = sbGroupMap[code];
      let totAvg = 0;
      const totSizes = {};

      COMPOUND_SIZES.forEach(function(s) {
        let sumSize = 0;
        ["Product", "Overflow", "Runner"].forEach(function(div) {
          if (b.divides[div] && b.divides[div].sizes) {
            sumSize += (b.divides[div].sizes[s] || 0);
          }
        });
        totSizes[s] = roundUp1Decimal_(sumSize);
      });

      ["Product", "Overflow", "Runner"].forEach(function(div) {
        if (b.divides[div]) {
          totAvg += (b.divides[div].avg || 0);
        }
      });

      b.totalDivide = {
        divide: "Total (Product+Overflow+Runner)",
        avg: roundUp1Decimal_(totAvg),
        sizes: totSizes
      };

      sbList.push(b);
    });

    return {
      status: true,
      source: "SUPABASE",
      data: {
        boms: sbList,
        models: Object.keys(sbModelSet).sort(),
        standardSizes: COMPOUND_SIZES,
        standardSizeMm: COMPOUND_SIZE_MM,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getBomMData Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải BOM M từ Supabase: " + err.message };
  }
}

function saveBomM(sessionToken, bomMData) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!bomMData || !bomMData.bomMCode || !bomMData.modelCode) {
    return { status: false, message: "Mã BOM M và Model Code không được để trống." };
  }

  const targetCode = String(bomMData.bomMCode).trim().toUpperCase();
  const targetModel = String(bomMData.modelCode || "").trim().toUpperCase();
  const targetSep = String(bomMData.separator || "").trim();
  const targetUnit = String(bomMData.unit || "g/pair").trim();
  const targetVer = String(bomMData.version || "V1.0").trim();
  const isActiveBool = bomMData.isActive !== false && String(bomMData.isActive).toUpperCase() !== "FALSE";
  const targetNote = String(bomMData.note || "").trim();
  const bomDate = formatCpdIsoDate_(bomMData.bomDate || new Date());

  try {
    // 1. Unactive các phiên bản cũ của cùng Model
    if (isActiveBool && targetModel) {
      try {
        let unactPath = "/rest/v1/bom_size?model_code=ilike." + encodeURIComponent(targetModel);
        if (targetSep && targetSep !== "-") {
          unactPath += "&separator=eq." + encodeURIComponent(targetSep);
        }
        supabaseFetch_(unactPath, {
          method: "patch",
          payload: { is_active: false }
        });
      } catch (eUnact) {
        Logger.log("saveBomM unactive error: " + eUnact.message);
      }
    }

    // 2. Xóa các dòng cũ theo bom_m_code
    supabaseFetch_("/rest/v1/bom_size?bom_m_code=eq." + encodeURIComponent(targetCode), {
      method: "delete"
    });

    // 3. Chuẩn bị các dòng divide ("Product", "Overflow", "Runner")
    const divides = ["Product", "Overflow", "Runner"];
    const rowsToPost = [];

    divides.forEach(function(div) {
      const divInfo = bomMData.divides ? bomMData.divides[div] : null;
      const sizes = (divInfo && divInfo.sizes) || {};
      const avg = Number(divInfo && divInfo.avg) || 0;

      const row = {
        bom_m_code: targetCode,
        model_code: targetModel,
        separator: targetSep,
        bom_date: bomDate,
        unit: targetUnit,
        divide: div,
        avg: avg,
        version: targetVer,
        is_active: isActiveBool,
        note: targetNote
      };

      COMPOUND_SIZES.forEach(function(s) {
        const mm = COMPOUND_SIZE_MM[s];
        const colKey = "size_" + s.replace('.', '_') + "_" + mm;
        row[colKey] = Number(sizes[s]) || 0;
      });

      rowsToPost.push(row);
    });

    sendSupabaseBatchPost_("bom_size", rowsToPost, 50);

    return {
      status: true,
      message: "Đã lưu BOM M (" + targetCode + ") vào Supabase Cloud thành công.",
      bomMCode: targetCode
    };
  } catch (err) {
    Logger.log("saveBomM Supabase error: " + err.message);
    return { status: false, message: "Lỗi lưu BOM M vào Supabase: " + err.message };
  }
}

function deleteBomM(sessionToken, bomMCode) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  const target = String(bomMCode || "").trim().toUpperCase();
  if (!target) return { status: false, message: "Thiếu mã BOM M cần xóa." };

  try {
    supabaseFetch_("/rest/v1/bom_size?bom_m_code=eq." + encodeURIComponent(target), {
      method: "delete"
    });
    return { status: true, message: "Đã xóa BOM M (" + target + ") khỏi Supabase Cloud thành công." };
  } catch (e) {
    Logger.log("deleteBomM Supabase error: " + e.message);
    return { status: false, message: "Lỗi xóa BOM M trên Supabase: " + e.message };
  }
}

/**
 * Lấy danh mục Model, Pantone, Separator từ ORDER_LIST của Supabase
 */
function getSystemModelPantoneSeparators_() {
  try {
    const res = supabaseFetch_("/rest/v1/order_list?select=model_code,separator,pantone_code&limit=10000");
    const models = new Set();
    const separators = new Set();
    const pantones = new Set();

    (res.json || []).forEach(function(r) {
      if (r.model_code) models.add(String(r.model_code).trim());
      if (r.separator) separators.add(String(r.separator).trim());
      if (r.pantone_code) pantones.add(String(r.pantone_code).trim());
    });

    return {
      models: Array.from(models).sort(),
      separators: Array.from(separators).sort(),
      pantones: Array.from(pantones).sort()
    };
  } catch(e) {
    Logger.log("getSystemModelPantoneSeparators_ error: " + e.message);
    return { models: [], separators: [], pantones: [] };
  }
}

function getCompoundMappingData(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  return {
    status: true,
    source: "SUPABASE",
    data: getCompoundMappingOptions_(sessionToken)
  };
}

function getCompoundMappingOptions_(sessionToken) {
  try {
    let d = null;
    const sbMap = getSupabaseMappingAllData(sessionToken);
    if (sbMap && sbMap.status && sbMap.data) {
      d = sbMap.data;
    } else {
      const rows = (typeof fetchAllSupabaseRows_ === 'function')
        ? fetchAllSupabaseRows_("master_mapping", "*", "sort_order.asc,id.asc")
        : [];
      if (rows && rows.length > 0) {
        d = { pantone: [], model: [], customer: [], separator: [], orderType: [], divide: [] };
        rows.forEach(function(rec) {
          let cat = String(rec.category || "").trim();
          if (cat === "order_type") cat = "orderType";
          if (!d[cat]) d[cat] = [];
          d[cat].push({ code: rec.code || "", name: rec.name || "" });
        });
      }
    }

    if (d) {
      const models = (d.model || []).map(function(item) { return String(item.code || item.name || '').trim(); }).filter(Boolean);
      const pantones = (d.pantone || []).map(function(item) { return String(item.code || item.name || '').trim(); }).filter(Boolean);
      const separators = (d.separator || []).map(function(item) { return String(item.code || item.name || '').trim(); }).filter(Boolean);
      const orderTypes = (d.orderType || []).map(function(item) { return String(item.code || item.name || '').trim(); }).filter(Boolean);
      const orderRounds = (d.orderRound || []).map(function(item) { return String(item.code || item.name || '').trim(); }).filter(Boolean);
      const customers = (d.customer || []).map(function(item) { return String(item.name || item.code || '').trim(); }).filter(Boolean);

      // Divide load từ category orderType trong master_mapping
      const divideOptions = orderTypes.length > 0 ? orderTypes : ['Normal', 'Shortage', 'Replacement', 'Loss', 'Sample'];
      const roundOptions = orderRounds.length > 0 ? orderRounds : ['LAN 1', 'LAN 2', 'LAN 3', 'LAN 4', 'LAN 5', 'LAN 6', 'LAN 7'];

      return {
        modelCode: models,
        pantoneCode: pantones,
        separator: separators.length ? separators : ['-'],
        orderType: divideOptions,
        orderTypes: divideOptions,
        orderRound: roundOptions,
        orderRounds: roundOptions,
        divide: divideOptions,
        divides: divideOptions,
        models: models,
        pantones: pantones,
        separators: separators.length ? separators : ['-'],
        customer: customers,
        customers: customers
      };
    }
  } catch (e) {
    Logger.log("getCompoundMappingOptions_ Supabase error: " + e.message);
  }

  return {
    modelCode: [],
    pantoneCode: [],
    separator: ['-'],
    orderType: ['Normal', 'Shortage', 'Replacement', 'Loss', 'Sample'],
    orderTypes: ['Normal', 'Shortage', 'Replacement', 'Loss', 'Sample'],
    orderRound: ['LAN 1', 'LAN 2', 'LAN 3', 'LAN 4', 'LAN 5', 'LAN 6', 'LAN 7'],
    orderRounds: ['LAN 1', 'LAN 2', 'LAN 3', 'LAN 4', 'LAN 5', 'LAN 6', 'LAN 7'],
    divide: ['Normal', 'Shortage', 'Replacement', 'Loss', 'Sample'],
    divides: ['Normal', 'Shortage', 'Replacement', 'Loss', 'Sample'],
    models: [],
    pantones: [],
    separators: ['-'],
    customer: [],
    customers: []
  };
}

function getCompoundOrderInitialData(sessionToken, filterDate, filterBatch, targetTab) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const tab = String(targetTab || "ALL").trim().toLowerCase();

    let ordersRes = null;
    let stockRes = null;
    let reqHistoryRes = null;
    let bomMRes = null;

    if (tab === "order") {
      ordersRes = getMaterialOrderData(sessionToken, filterDate, filterBatch);
      bomMRes = getBomMData(sessionToken, "ALL");
    } else if (tab === "stock") {
      stockRes = getMaterialStockData(sessionToken, filterDate, filterBatch);
    } else if (tab === "requirement") {
      reqHistoryRes = getMaterialRequirementHistory(sessionToken, filterDate, filterBatch);
      stockRes = getMaterialStockData(sessionToken, filterDate, filterBatch);
      bomMRes = getBomMData(sessionToken, "ALL");
    } else {
      ordersRes = getMaterialOrderData(sessionToken, filterDate, filterBatch);
      stockRes = getMaterialStockData(sessionToken, filterDate, filterBatch);
      reqHistoryRes = getMaterialRequirementHistory(sessionToken, filterDate, filterBatch);
      bomMRes = getBomMData(sessionToken, "ALL");
    }

    const mapping = getCompoundMappingOptions_(sessionToken);

    if (!mapping.divide || mapping.divide.length === 0) {
      if (mapping.orderType && mapping.orderType.length > 0) {
        mapping.divide = mapping.orderType;
        mapping.divides = mapping.orderType;
      }
    }

    const outData = {
      mapping: mapping,
      sizes: COMPOUND_SIZES,
      sizeMm: COMPOUND_SIZE_MM,
      odrBatches: CPD_ODR_BATCH_LIST,
      logoBase64: getCompoundLogoBase64_(),
      bomsS: [],
      bomsL: [],
      existingReqCounts: getMaterialRequirementHistoryMap_()
    };

    if (ordersRes && ordersRes.data && Array.isArray(ordersRes.data.items)) {
      outData.orders = ordersRes.data.items;
    }
    if (stockRes && stockRes.data && Array.isArray(stockRes.data.items)) {
      outData.stock = stockRes.data.items;
    }
    if (reqHistoryRes && reqHistoryRes.data && Array.isArray(reqHistoryRes.data.items)) {
      outData.requirements = reqHistoryRes.data.items;
    }
    if (bomMRes && bomMRes.data && Array.isArray(bomMRes.data.boms)) {
      outData.bomsM = bomMRes.data.boms;
    }

    outData.source = "supabase";

    return {
      status: true,
      targetTab: tab,
      data: outData
    };
  } catch (err) {
    Logger.log("getCompoundOrderInitialData error: " + err.message);
    return { status: false, message: "Lỗi tải dữ liệu Order nguyên liệu từ Supabase: " + err.message };
  }
}

function getCompoundLogoBase64_() {
  const fileId = "1d7IJwULlKEVvqJK93Po1WAWK6ynfXI8x";

  // 0. Ưu tiên đọc logo cục bộ từ src/image/logo.jpeg
  try {
    if (typeof getLocalImageBase64_ === "function") {
      const localB64 = getLocalImageBase64_("src/image/logo.jpeg");
      if (localB64 && localB64.length > 100) return localB64;
    }
  } catch (eLocal) {}

  // 1. Kiểm tra hằng số base64 logo cục bộ
  try {
    if (typeof CPD_COMPOUND_LOGO_BASE64 === "string" && CPD_COMPOUND_LOGO_BASE64.length > 100) {
      return CPD_COMPOUND_LOGO_BASE64.startsWith("data:") ? CPD_COMPOUND_LOGO_BASE64.split(",")[1] : CPD_COMPOUND_LOGO_BASE64;
    }
    if (typeof COMPOUND_SYSTEM_LOGO_BASE64 === "string" && COMPOUND_SYSTEM_LOGO_BASE64.length > 100) {
      return COMPOUND_SYSTEM_LOGO_BASE64.startsWith("data:") ? COMPOUND_SYSTEM_LOGO_BASE64.split(",")[1] : COMPOUND_SYSTEM_LOGO_BASE64;
    }
  } catch (errConst) {
    Logger.log("getCompoundLogoBase64_ const check: " + errConst);
  }

  // 2. Thử DriveApp theo fileId từ Google Drive
  try {
    const file = DriveApp.getFileById(fileId);
    if (file) {
      const blob = file.getBlob();
      const b64 = Utilities.base64Encode(blob.getBytes());
      if (b64 && b64.length > 100) return b64;
    }
  } catch (eDrive) {
    Logger.log("getCompoundLogoBase64_ DriveApp error: " + eDrive.message);
  }

  // 3. Thử tải qua UrlFetchApp từ link trực tiếp Google Drive
  try {
    const directUrl = "https://lh3.googleusercontent.com/d/" + fileId;
    const resp = UrlFetchApp.fetch(directUrl, { muteHttpExceptions: true });
    if (resp && resp.getResponseCode() === 200) {
      const b64 = Utilities.base64Encode(resp.getBlob().getBytes());
      if (b64 && b64.length > 100) return b64;
    }
  } catch (eFetch) {
    Logger.log("getCompoundLogoBase64_ UrlFetch error: " + eFetch.message);
  }

  // 4. Dự phòng
  try {
    if (typeof CPD_COMPOUND_LOGO_BASE64 === "string") return CPD_COMPOUND_LOGO_BASE64;
    if (typeof COMPOUND_SYSTEM_LOGO_BASE64 === "string") return COMPOUND_SYSTEM_LOGO_BASE64;
  } catch (eFinal) {}

  return "";
}

function getCompoundLogo() {
  return {
    status: true,
    logoBase64: getCompoundLogoBase64_()
  };
}

/**
 * ============================================================
 * API: QUẢN LÝ CPD_ORDER_REQUEST (YÊU CẦU LIỆU) - 100% SUPABASE
 * ============================================================
 */
function getMaterialOrderData(sessionToken, filterDate, filterBatch, optSs) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    let rawList = [];
    const dNorm = (filterDate && filterDate !== "ALL") ? formatCpdIsoDate_(filterDate) : "";
    const bNorm = (filterBatch && filterBatch !== "ALL") ? String(filterBatch).trim() : "";

    if (dNorm) {
      let path = "/rest/v1/cpd_order_request?select=*&reg_date=eq." + encodeURIComponent(dNorm);
      if (bNorm) {
        path += "&odr_batch=eq." + encodeURIComponent(bNorm);
      }
      path += "&order=id.asc&limit=1000";
      const res = supabaseFetch_(path);
      rawList = (res && Array.isArray(res.json)) ? res.json : [];
    } else {
      rawList = fetchAllSupabaseRows_("cpd_order_request", "*", "id.asc");
    }

    const items = [];
    const countTracker = {};

    (rawList || []).forEach(function(r) {
      const id = String(r.order_req_id || "").trim();
      const model = String(r.model_code || "").trim();
      if (!id && !model) return;

      const regDateStr = formatCompoundDate_(r.reg_date);
      const odrBatch = String(r.odr_batch || "LAN 1").trim();

      if (filterDate && filterDate !== "ALL" && regDateStr !== formatCompoundDate_(filterDate)) {
        return;
      }
      if (filterBatch && filterBatch !== "ALL" && odrBatch !== String(filterBatch).trim()) {
        return;
      }

      const pantone = String(r.pantone_code || "").trim();
      const sep = String(r.separator || "").trim();
      const etd = formatCompoundDate_(r.fixed_etd);
      const orderType = String(r.order_type || "Normal").trim();
      const reqOrderType = String(r.req_order_type || "L/S").trim().toUpperCase() === "M" ? "M" : "L/S";

      const key = (model + "|" + pantone + "|" + sep + "|" + orderType + "|" + etd).toUpperCase();
      countTracker[key] = (countTracker[key] || 0) + 1;
      const autoCount = formatOrdinal_(countTracker[key]);
      const sheetCount = String(r.req_count || "").trim();
      const finalCount = sheetCount || autoCount;

      const sizes = {};
      let calcTotal = 0;
      COMPOUND_SIZES.forEach(function(s) {
        const mm = COMPOUND_SIZE_MM[s];
        const colKey = "size_" + s.replace('.', '_') + "_" + mm;
        const num = Number(r[colKey]) || 0;
        sizes[s] = num > 0 ? num : 0;
        calcTotal += sizes[s];
      });

      const totalQty = Number(r.total_qty) > 0 ? Number(r.total_qty) : calcTotal;

      items.push({
        orderReqId: id,
        regDate: regDateStr,
        modelCode: model,
        pantoneCode: pantone,
        separator: sep,
        fixedEtd: etd,
        orderType: orderType,
        reqOrderType: reqOrderType,
        reqCount: finalCount,
        blendRatioL: reqOrderType === "M" ? "" : ((!isNaN(Number(r.blend_ratio_l)) && Number(r.blend_ratio_l) > 0 && Number(r.blend_ratio_l) <= 10) ? Number(r.blend_ratio_l) : 1.0),
        blendRatioS: reqOrderType === "M" ? "" : ((!isNaN(Number(r.blend_ratio_s)) && Number(r.blend_ratio_s) > 0 && Number(r.blend_ratio_s) <= 10) ? Number(r.blend_ratio_s) : 1.0),
        lossRate: r.loss_rate !== "" && !isNaN(r.loss_rate) ? Number(r.loss_rate) : 15,
        totalQty: totalQty,
        sizes: sizes,
        odrBatch: odrBatch,
        status: String(r.status || "OK").trim(),
        note: String(r.note || "").trim()
      });
    });

    return {
      status: true,
      source: "SUPABASE",
      data: {
        items: items,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getMaterialOrderData Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải yêu cầu liệu từ Supabase: " + err.message };
  }
}

function saveMaterialOrders(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payload || !Array.isArray(payload.rows) || payload.rows.length === 0) {
    return { status: false, message: "Không có dữ liệu dòng đơn nào để lưu." };
  }

  // Bắt buộc tất cả các dòng phải có Model Code và RE. COUNT
  for (let i = 0; i < payload.rows.length; i++) {
    const r = payload.rows[i];
    const mCode = String(r.modelCode || "").trim();
    if (!mCode) {
      return { status: false, message: "Dòng " + (i + 1) + " chưa có Model Code. Vui lòng kiểm tra lại." };
    }
    const rCount = String(r.reqCount || "").trim();
    if (!rCount) {
      return { status: false, message: "Dòng " + (i + 1) + " chưa có RE. COUNT. Vui lòng bấm [Calculate Re. Count] hoặc chọn RE. COUNT trước khi lưu." };
    }
  }

  const defaultBatch = (payload.batchInfo && payload.batchInfo.odrBatch) || "LAN 1";
  const defaultDate = (payload.batchInfo && payload.batchInfo.regDate) || Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");

  try {
    const rDateNorm = formatCpdIsoDate_(defaultDate);
    const targetBatchStr = String(defaultBatch).trim();

    if (rDateNorm && targetBatchStr) {
      try {
        supabaseFetch_("/rest/v1/cpd_order_request?reg_date=eq." + encodeURIComponent(rDateNorm) + "&odr_batch=eq." + encodeURIComponent(targetBatchStr), {
          method: "delete"
        });
      } catch (eDel) {
        Logger.log("saveMaterialOrders delete prior batch error: " + eDel.message);
      }
    }

    const sbOrderRows = payload.rows.map(function(item, idx) {
      let id = String(item.orderReqId || "").trim();
      if (!id) id = "REQ-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss") + "-" + (idx + 1);

      const rDate = formatCpdIsoDate_(item.regDate || defaultDate);
      const fEtd = formatCpdIsoDate_(item.fixedEtd || "");

      const reqOrderType = String(item.reqOrderType || "L/S").trim().toUpperCase() === "M" ? "M" : "L/S";
      const obj = {
        order_req_id: id,
        reg_date: rDate,
        model_code: String(item.modelCode || "").trim().toUpperCase(),
        pantone_code: String(item.pantoneCode || "").trim(),
        separator: String(item.separator || "").trim(),
        fixed_etd: fEtd,
        order_type: String(item.orderType || "NORMAL").trim(),
        req_order_type: reqOrderType,
        req_count: String(item.reqCount || "").trim(),
        blend_ratio_l: reqOrderType === "M" ? null : (Number(item.blendRatioL) || 1.0),
        blend_ratio_s: reqOrderType === "M" ? null : (Number(item.blendRatioS) || 1.0),
        loss_rate: Number(item.lossRate) || 15,
        total_qty: Number(item.totalQty) || 0
      };

      const itemSizes = item.sizes || {};
      COMPOUND_SIZES.forEach(function(s) {
        const mm = COMPOUND_SIZE_MM[s];
        const colKey = "size_" + s.replace('.', '_') + "_" + mm;
        obj[colKey] = Number(itemSizes[s]) || 0;
      });

      obj.odr_batch = targetBatchStr;
      obj.reg_date = rDateNorm;
      obj.status = String(item.status || "OK").trim();
      obj.note = String(item.note || "").trim();

      return obj;
    });

    sendSupabaseBatchPost_("cpd_order_request", sbOrderRows, 100);

    return {
      status: true,
      message: "Đã lưu " + payload.rows.length + " dòng đăng ký yêu cầu liệu cho " + targetBatchStr + " vào Supabase Cloud thành công.",
      count: payload.rows.length
    };
  } catch (e) {
    Logger.log("saveMaterialOrders Supabase error: " + e.message);
    return { status: false, message: "Lỗi lưu yêu cầu liệu vào Supabase: " + e.message };
  }
}

function deleteMaterialOrderRow(sessionToken, payloadOrReqId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payloadOrReqId) return { status: false, message: "Thiếu thông tin dòng yêu cầu cần xóa." };

  try {
    let orderReqId = "";
    let regDate = "";
    let odrBatch = "";
    let modelCode = "";
    let pantoneCode = "";
    let separator = "";
    let fixedEtd = "";

    if (typeof payloadOrReqId === "object" && payloadOrReqId !== null) {
      orderReqId = String(payloadOrReqId.orderReqId || "").trim();
      regDate = formatCpdIsoDate_(payloadOrReqId.regDate || "");
      odrBatch = String(payloadOrReqId.odrBatch || "").trim();
      modelCode = String(payloadOrReqId.modelCode || "").trim().toUpperCase();
      pantoneCode = String(payloadOrReqId.pantoneCode || "").trim();
      separator = String(payloadOrReqId.separator || "").trim();
      fixedEtd = formatCpdIsoDate_(payloadOrReqId.fixedEtd || "");
    } else {
      orderReqId = String(payloadOrReqId || "").trim();
    }

    // 1. Xóa theo order_req_id nếu có
    if (orderReqId) {
      supabaseFetch_("/rest/v1/cpd_order_request?order_req_id=eq." + encodeURIComponent(orderReqId), {
        method: "delete"
      });
    }

    // 2. Xóa chính xác theo tiêu chí cụ thể: Model Code, Pantone Code, Separator, Fixed ETD, Reg. Date và Order Round
    if (modelCode && regDate && odrBatch) {
      let query = "/rest/v1/cpd_order_request?reg_date=eq." + encodeURIComponent(regDate) +
                  "&odr_batch=eq." + encodeURIComponent(odrBatch) +
                  "&model_code=eq." + encodeURIComponent(modelCode);
      if (pantoneCode) {
        query += "&pantone_code=eq." + encodeURIComponent(pantoneCode);
      }
      if (separator !== undefined && separator !== "") {
        query += "&separator=eq." + encodeURIComponent(separator);
      }
      if (fixedEtd) {
        query += "&fixed_etd=eq." + encodeURIComponent(fixedEtd);
      }

      supabaseFetch_(query, { method: "delete" });
    }

    return { status: true, message: "Đã xóa dòng yêu cầu khỏi Supabase Cloud thành công." };
  } catch (e) {
    Logger.log("deleteMaterialOrderRow Supabase error: " + e.message);
    return { status: false, message: "Lỗi xóa yêu cầu liệu trên Supabase: " + e.message };
  }
}

/**
 * ============================================================
 * API: QUẢN LÝ CPD_STOCK (TỒN KHO NGUYÊN LIỆU) - 100% SUPABASE
 * ============================================================
 */
function getMaterialStockData(sessionToken, filterDate, filterBatch, optSs) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    let sbRes = [];
    const dNorm = (filterDate && filterDate !== "ALL") ? formatCpdIsoDate_(filterDate) : "";
    const bNorm = (filterBatch && filterBatch !== "ALL") ? String(filterBatch).trim() : "";

    if (dNorm) {
      let path = "/rest/v1/cpd_stock?select=*&reg_date=eq." + encodeURIComponent(dNorm);
      if (bNorm) {
        path += "&odr_batch=eq." + encodeURIComponent(bNorm);
      }
      path += "&order=id.asc&limit=1000";
      const res = supabaseFetch_(path);
      sbRes = (res && Array.isArray(res.json)) ? res.json : [];
    } else {
      sbRes = fetchAllSupabaseRows_("cpd_stock", "*", "id.asc");
    }

    const items = [];
    (sbRes || []).forEach(function(row) {
      const regDateStr = formatCompoundDate_(row.reg_date);
      const odrBatch = String(row.odr_batch || "LAN 1").trim();

      if (filterDate && filterDate !== "ALL" && regDateStr !== formatCompoundDate_(filterDate)) {
        return;
      }
      if (filterBatch && filterBatch !== "ALL" && odrBatch !== String(filterBatch).trim()) {
        return;
      }

      items.push({
        stockId: String(row.stock_id || "").trim(),
        regDate: regDateStr,
        modelCode: String(row.model_code || "").trim(),
        pantoneCode: String(row.pantone_code || "").trim(),
        separator: String(row.separator || "").trim(),
        odrBatch: odrBatch,
        totalStockM: Number(row.total_stock_m) || 0,
        totalStockL: Number(row.total_stock_l) || 0,
        totalStockS: Number(row.total_stock_s) || 0,
        ipStockM: Number(row.ip_stock_m) || 0,
        ipStockL: Number(row.ip_stock_l) || 0,
        ipStockS: Number(row.ip_stock_s) || 0,
        cmpStockM: Number(row.cmp_stock_m) || 0,
        cmpStockL: Number(row.cmp_stock_l) || 0,
        cmpStockS: Number(row.cmp_stock_s) || 0,
        backlogStockM: Number(row.backlog_stock_m) || 0,
        backlogStockL: Number(row.backlog_stock_l) || 0,
        backlogStockS: Number(row.backlog_stock_s) || 0,
        status: String(row.status || "OK").trim(),
        note: String(row.note || "").trim()
      });
    });

    return { status: true, source: "SUPABASE", data: { items: items, databaseSource: "SUPABASE" } };
  } catch (e) {
    Logger.log("getMaterialStockData Supabase error: " + e.message);
    return { status: false, message: "Lỗi tải tồn kho từ Supabase: " + e.message };
  }
}

function saveMaterialStock(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payload || !Array.isArray(payload.rows) || payload.rows.length === 0) {
    return { status: false, message: "Không có dữ liệu tồn kho nào để lưu." };
  }

  const defaultBatch = (payload.batchInfo && payload.batchInfo.odrBatch) || "LAN 1";
  const defaultDate = (payload.batchInfo && payload.batchInfo.regDate) || Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");

  try {
    const rDateNorm = formatCpdIsoDate_(defaultDate);
    const targetBatchStr = String(defaultBatch).trim();

    if (rDateNorm && targetBatchStr) {
      try {
        supabaseFetch_("/rest/v1/cpd_stock?reg_date=eq." + encodeURIComponent(rDateNorm) + "&odr_batch=eq." + encodeURIComponent(targetBatchStr), {
          method: "delete"
        });
      } catch (eDel) {
        Logger.log("saveMaterialStock delete prior batch error: " + eDel.message);
      }
    }

    const sbStockRows = payload.rows.map(function(item, idx) {
      let id = String(item.stockId || "").trim();
      if (!id) id = "STK-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss") + "-" + (idx + 1);

      return {
        stock_id: id,
        reg_date: formatCpdIsoDate_(item.regDate || defaultDate),
        model_code: String(item.modelCode || "").trim().toUpperCase(),
        pantone_code: String(item.pantoneCode || "").trim(),
        separator: String(item.separator || "").trim(),
        odr_batch: targetBatchStr,
        reg_date: rDateNorm,
        total_stock_m: Number(item.totalStockM) || 0,
        total_stock_l: Number(item.totalStockL) || 0,
        total_stock_s: Number(item.totalStockS) || 0,
        ip_stock_m: Number(item.ipStockM) || 0,
        ip_stock_l: Number(item.ipStockL) || 0,
        ip_stock_s: Number(item.ipStockS) || 0,
        cmp_stock_m: Number(item.cmpStockM) || 0,
        cmp_stock_l: Number(item.cmpStockL) || 0,
        cmp_stock_s: Number(item.cmpStockS) || 0,
        backlog_stock_m: Number(item.backlogStockM) || 0,
        backlog_stock_l: Number(item.backlogStockL) || 0,
        backlog_stock_s: Number(item.backlogStockS) || 0,
        status: String(item.status || "OK").trim(),
        note: String(item.note || "").trim()
      };
    });

    sendSupabaseBatchPost_("cpd_stock", sbStockRows, 100);

    return {
      status: true,
      message: "Đã lưu " + payload.rows.length + " dòng tồn kho cho " + targetBatchStr + " vào Supabase Cloud thành công.",
      count: payload.rows.length
    };
  } catch (e) {
    Logger.log("saveMaterialStock Supabase error: " + e.message);
    return { status: false, message: "Lỗi lưu tồn kho vào Supabase: " + e.message };
  }
}

function deleteMaterialStockRow(sessionToken, payloadOrStockId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payloadOrStockId) return { status: false, message: "Thiếu thông tin dòng tồn kho cần xóa." };

  try {
    let stockId = "";
    let regDate = "";
    let odrBatch = "";
    let modelCode = "";
    let pantoneCode = "";
    let separator = "";

    if (typeof payloadOrStockId === "object" && payloadOrStockId !== null) {
      stockId = String(payloadOrStockId.stockId || "").trim();
      regDate = formatCpdIsoDate_(payloadOrStockId.regDate || "");
      odrBatch = String(payloadOrStockId.odrBatch || "").trim();
      modelCode = String(payloadOrStockId.modelCode || "").trim().toUpperCase();
      pantoneCode = String(payloadOrStockId.pantoneCode || "").trim();
      separator = String(payloadOrStockId.separator || "").trim();
    } else {
      stockId = String(payloadOrStockId || "").trim();
    }

    if (stockId) {
      supabaseFetch_("/rest/v1/cpd_stock?stock_id=eq." + encodeURIComponent(stockId), {
        method: "delete"
      });
    }

    if (modelCode && regDate && odrBatch) {
      let query = "/rest/v1/cpd_stock?reg_date=eq." + encodeURIComponent(regDate) +
                  "&odr_batch=eq." + encodeURIComponent(odrBatch) +
                  "&model_code=eq." + encodeURIComponent(modelCode);
      if (pantoneCode) {
        query += "&pantone_code=eq." + encodeURIComponent(pantoneCode);
      }
      if (separator !== undefined && separator !== "") {
        query += "&separator=eq." + encodeURIComponent(separator);
      }

      supabaseFetch_(query, { method: "delete" });
    }

    return { status: true, message: "Đã xóa dòng tồn kho khỏi Supabase Cloud thành công." };
  } catch (e) {
    Logger.log("deleteMaterialStockRow Supabase error: " + e.message);
    return { status: false, message: "Lỗi xóa tồn kho trên Supabase: " + e.message };
  }
}

/**
 * ============================================================
 * API: QUẢN LÝ CPD_REQUIREMENT (NHU CẦU LIỆU) - 100% SUPABASE
 * ============================================================
 */
function getMaterialRequirementHistory(sessionToken, filterDate, filterBatch, optSs) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    let sbRes = [];
    const dNorm = (filterDate && filterDate !== "ALL") ? formatCpdIsoDate_(filterDate) : "";
    const bNorm = (filterBatch && filterBatch !== "ALL") ? String(filterBatch).trim() : "";

    if (dNorm) {
      let path = "/rest/v1/cpd_requirement?select=*&reg_date=eq." + encodeURIComponent(dNorm);
      if (bNorm) {
        path += "&odr_batch=eq." + encodeURIComponent(bNorm);
      }
      path += "&order=id.asc&limit=1000";
      const res = supabaseFetch_(path);
      sbRes = (res && Array.isArray(res.json)) ? res.json : [];
    } else {
      sbRes = fetchAllSupabaseRows_("cpd_requirement", "*", "id.asc");
    }

    const items = [];
    (sbRes || []).forEach(function(row) {
      const regDateStr = formatCompoundDate_(row.reg_date);
      const odrBatch = String(row.odr_batch || "LAN 1").trim();

      if (filterDate && filterDate !== "ALL" && regDateStr !== formatCompoundDate_(filterDate)) {
        return;
      }
      if (filterBatch && filterBatch !== "ALL" && odrBatch !== String(filterBatch).trim()) {
        return;
      }

      items.push({
        reqCalcId: String(row.req_calc_id || "").trim(),
        slipNo: String(row.slip_no || "").trim(),
        regDate: regDateStr,
        modelCode: String(row.model_code || "").trim(),
        pantoneCode: String(row.pantone_code || "").trim(),
        separator: String(row.separator || "").trim(),
        fixedEtd: formatCompoundDate_(row.fixed_etd),
        cpEtd: formatCompoundDate_(row.cp_etd),
        orderType: String(row.order_type || "Normal").trim(),
        reqOrderType: String(row.req_order_type || "L/S").trim().toUpperCase() === "M" ? "M" : "L/S",
        reqCount: String(row.req_count || "1st").trim(),
        totalPrs: Number(row.total_prs) || 0,
        reqMaterialKg: Number(row.req_material_kg) || 0,
        usageGPair: Number(row.usage_g_pair) || 0,
        blendL: (String(row.req_order_type || "L/S").trim().toUpperCase() === "M") ? "" : ((!isNaN(Number(row.blend_l)) && Number(row.blend_l) > 0 && Number(row.blend_l) <= 10) ? Number(row.blend_l) : 1.0),
        blendS: (String(row.req_order_type || "L/S").trim().toUpperCase() === "M") ? "" : ((!isNaN(Number(row.blend_s)) && Number(row.blend_s) > 0 && Number(row.blend_s) <= 10) ? Number(row.blend_s) : 1.0),
        invM: Number(row.inv_m) || 0,
        invL: Number(row.inv_l) || 0,
        invS: Number(row.inv_s) || 0,
        shortageM: Number(row.shortage_m) || 0,
        shortageL: Number(row.shortage_l) || 0,
        shortageS: Number(row.shortage_s) || 0,
        lossRate: row.loss_rate !== null && row.loss_rate !== undefined && !isNaN(row.loss_rate) ? Number(row.loss_rate) : 15,
        netTotalKg: Number(row.net_total_kg) || 0,
        netMKg: Number(row.net_m_kg) || 0,
        netLKg: Number(row.net_l_kg) || 0,
        netSKg: Number(row.net_s_kg) || 0,
        description: String(row.description || "").trim(),
        odrBatch: odrBatch,
        status: String(row.status || "OK").trim()
      });
    });

    return { status: true, source: "SUPABASE", data: { items: items, databaseSource: "SUPABASE" } };
  } catch (e) {
    Logger.log("getMaterialRequirementHistory Supabase error: " + e.message);
    return { status: false, message: "Lỗi tải lịch sử nhu cầu liệu từ Supabase: " + e.message };
  }
}

function saveMaterialRequirements(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payload || !Array.isArray(payload.rows) || payload.rows.length === 0) {
    return { status: false, message: "Không có dữ liệu nhu cầu liệu để lưu." };
  }

  const defaultBatch = (payload.batchInfo && payload.batchInfo.odrBatch) || "LAN 1";
  const defaultDate = (payload.batchInfo && payload.batchInfo.regDate) || Utilities.formatDate(new Date(), "GMT+7", "dd/MM/yyyy");

  try {
    const rDateNorm = formatCpdIsoDate_(defaultDate);
    const targetBatchStr = String(defaultBatch).trim();

    if (rDateNorm && targetBatchStr) {
      try {
        supabaseFetch_("/rest/v1/cpd_requirement?reg_date=eq." + encodeURIComponent(rDateNorm) + "&odr_batch=eq." + encodeURIComponent(targetBatchStr), {
          method: "delete"
        });
      } catch (eDel) {
        Logger.log("saveMaterialRequirements delete prior batch error: " + eDel.message);
      }
    }

    const sbReqRows = payload.rows.map(function(item, idx) {
      let id = String(item.reqCalcId || "").trim();
      if (!id) id = "CALC-" + Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss") + "-" + (idx + 1);

      const reqOrderType = String(item.reqOrderType || "L/S").trim().toUpperCase() === "M" ? "M" : "L/S";
      return {
        req_calc_id: id,
        slip_no: String(item.slipNo || "").trim(),
        reg_date: formatCpdIsoDate_(item.regDate || defaultDate),
        model_code: String(item.modelCode || "").trim().toUpperCase(),
        pantone_code: String(item.pantoneCode || "").trim(),
        separator: String(item.separator || "").trim(),
        fixed_etd: formatCpdIsoDate_(item.fixedEtd || ""),
        cp_etd: formatCpdIsoDate_(item.cpEtd || ""),
        order_type: String(item.orderType || "NORMAL").trim(),
        req_order_type: reqOrderType,
        req_count: String(item.reqCount || "1st").trim(),
        total_prs: Number(item.totalPrs) || 0,
        req_material_kg: Number(item.reqMaterialKg) || 0,
        usage_g_pair: Number(item.usageGPair) || 0,
        blend_l: reqOrderType === "M" ? null : (Number(item.blendL) || 1.0),
        blend_s: reqOrderType === "M" ? null : (Number(item.blendS) || 1.0),
        inv_m: Number(item.invM) || 0,
        inv_l: Number(item.invL) || 0,
        inv_s: Number(item.invS) || 0,
        shortage_m: Number(item.shortageM) || 0,
        shortage_l: Number(item.shortageL) || 0,
        shortage_s: Number(item.shortageS) || 0,
        loss_rate: Number(item.lossRate) || 15,
        net_total_kg: Number(item.netTotalKg) || 0,
        net_m_kg: Number(item.netMKg) || 0,
        net_l_kg: Number(item.netLKg) || 0,
        net_s_kg: Number(item.netSKg) || 0,
        description: String(item.description || "").trim(),
        odr_batch: String(item.odrBatch || defaultBatch).trim(),
        status: String(item.status || "OK").trim()
      };
    });

    sendSupabaseBatchPost_("cpd_requirement", sbReqRows, 200);

    return {
      status: true,
      message: "Đã lưu " + payload.rows.length + " dòng nhu cầu liệu vào Supabase Cloud thành công.",
      count: payload.rows.length
    };
  } catch (e) {
    Logger.log("saveMaterialRequirements Supabase error: " + e.message);
    return { status: false, message: "Lỗi lưu nhu cầu liệu vào Supabase: " + e.message };
  }
}

function deleteMaterialRequirements(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const regDateNorm = formatCpdIsoDate_(payload && payload.regDate);
    const odrBatchStr = String((payload && payload.odrBatch) || "").trim();
    let query = "/rest/v1/cpd_requirement?";
    if (regDateNorm && regDateNorm !== "ALL") query += "reg_date=eq." + encodeURIComponent(regDateNorm);
    if (odrBatchStr && odrBatchStr !== "ALL") {
      if (query.indexOf("=") !== -1) query += "&";
      query += "odr_batch=eq." + encodeURIComponent(odrBatchStr);
    }
    if (query !== "/rest/v1/cpd_requirement?") {
      supabaseFetch_(query, { method: "delete" });
    }

    return {
      status: true,
      message: "Đã xóa nhu cầu liệu trên Supabase Cloud thành công."
    };
  } catch (e) {
    Logger.log("deleteMaterialRequirements Supabase error: " + e.message);
    return { status: false, message: "Lỗi xóa nhu cầu liệu trên Supabase: " + e.message };
  }
}

/**
 * ============================================================
 * API: BÁO CÁO NHU CẦU LIỆU (COMPOUND ORDER REPORT) - 100% SUPABASE
 * ============================================================
 */
function getCompoundOrderReportData(sessionToken, fromDate, toDate, batch) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const sbRes = fetchAllSupabaseRows_("cpd_requirement", "*", "id.asc");
    const items = [];
    const batchSet = {};
    const modelSet = {};
    const pantoneSet = {};
    const separatorSet = {};
    const orderTypeSet = {};

    // Load Model, Pantone, Separator, Order Type & Order Round from master_mapping
    try {
      const mapRows = fetchAllSupabaseRows_("master_mapping", "category,code,name,sort_order", "sort_order.asc,id.asc");
      (mapRows || []).forEach(function(m) {
        const cat = String(m.category || "").trim().toLowerCase();
        const val = String(m.code || m.name || "").trim();
        if (!val) return;
        if (cat === "model") {
          modelSet[val] = true;
        } else if (cat === "pantone") {
          pantoneSet[val] = true;
        } else if (cat === "separator") {
          separatorSet[val] = true;
        } else if (cat === "ordertype" || cat === "order_type" || cat === "divide") {
          orderTypeSet[val] = true;
        } else if (cat === "orderround" || cat === "order_round") {
          batchSet[val] = true;
        }
      });
    } catch (eMap) {
      Logger.log("getCompoundOrderReportData master_mapping load warning: " + eMap.message);
    }

    if (Object.keys(batchSet).length === 0) {
      ["LAN 1", "LAN 2", "LAN 3", "LAN 4", "LAN 5", "LAN 6", "LAN 7"].forEach(function(b) {
        batchSet[b] = true;
      });
    }

    (sbRes || []).forEach(function(row) {
      const id = String(row.req_calc_id || "").trim();
      const model = String(row.model_code || "").trim();
      if (!id && !model) return;

      const regDateStr = formatCompoundDate_(row.reg_date);
      const odrBatch = String(row.odr_batch || "LAN 1").trim();
      const pantone = String(row.pantone_code || "").trim();
      const sepVal = String(row.separator || "").trim();
      const orderTypeVal = String(row.order_type || "").trim();
      const reqOrderTypeVal = String(row.req_order_type || "L/S").trim().toUpperCase() === "M" ? "M" : "L/S";

      if (odrBatch) batchSet[odrBatch] = true;
      if (model) modelSet[model] = true;
      if (pantone) pantoneSet[pantone] = true;
      if (sepVal) separatorSet[sepVal] = true;
      if (orderTypeVal) orderTypeSet[orderTypeVal] = true;

      items.push({
        reqCalcId: id,
        slipNo: String(row.slip_no || "").trim(),
        regDate: regDateStr,
        modelCode: model,
        pantoneCode: pantone,
        separator: sepVal,
        fixedEtd: formatCompoundDate_(row.fixed_etd),
        cpEtd: formatCompoundDate_(row.cp_etd),
        orderType: orderTypeVal || "Normal",
        reqOrderType: reqOrderTypeVal,
        reqCount: String(row.req_count || "1st").trim(),
        totalPrs: Number(row.total_prs) || 0,
        reqMaterialKg: Number(row.req_material_kg) || 0,
        usageGPair: Number(row.usage_g_pair) || 0,
        blendL: reqOrderTypeVal === "M" ? "" : ((!isNaN(Number(row.blend_l)) && Number(row.blend_l) > 0 && Number(row.blend_l) <= 10) ? Math.round(Number(row.blend_l) * 10) / 10 : 1.0),
        blendS: reqOrderTypeVal === "M" ? "" : ((!isNaN(Number(row.blend_s)) && Number(row.blend_s) > 0 && Number(row.blend_s) <= 10) ? Math.round(Number(row.blend_s) * 10) / 10 : 1.0),
        invM: Number(row.inv_m) || 0,
        invL: Number(row.inv_l) || 0,
        invS: Number(row.inv_s) || 0,
        shortageM: Number(row.shortage_m) || 0,
        shortageL: Number(row.shortage_l) || 0,
        shortageS: Number(row.shortage_s) || 0,
        lossRate: row.loss_rate !== null && row.loss_rate !== undefined && !isNaN(row.loss_rate) ? Number(row.loss_rate) : 15,
        netTotalKg: Number(row.net_total_kg) || 0,
        netMKg: Number(row.net_m_kg) || 0,
        netLKg: Number(row.net_l_kg) || 0,
        netSKg: Number(row.net_s_kg) || 0,
        description: String(row.description || "").trim(),
        odrBatch: odrBatch,
        status: String(row.status || "OK").trim()
      });
    });

    // Lọc theo fromDate, toDate, batch
    let filtered = items;
    if (fromDate && fromDate !== "ALL") {
      const fromTs = parseCompoundDateToTimestamp_(fromDate);
      if (fromTs) filtered = filtered.filter(it => parseCompoundDateToTimestamp_(it.regDate) >= fromTs);
    }
    if (toDate && toDate !== "ALL") {
      const toTs = parseCompoundDateToTimestamp_(toDate);
      if (toTs) filtered = filtered.filter(it => parseCompoundDateToTimestamp_(it.regDate) <= toTs);
    }
    if (batch && batch !== "ALL") {
      filtered = filtered.filter(it => it.odrBatch === batch);
    }

    return {
      status: true,
      source: "SUPABASE",
      data: {
        items: filtered,
        rawItems: items,
        batches: Object.keys(batchSet).sort(),
        models: Object.keys(modelSet).sort(),
        pantones: Object.keys(pantoneSet).sort(),
        separators: Object.keys(separatorSet).sort(),
        orderTypes: Object.keys(orderTypeSet).sort(),
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getCompoundOrderReportData Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải báo cáo yêu cầu liệu từ Supabase: " + err.message };
  }
}

function saveCompoundReportExcelToDrive(sessionToken, fileName, base64Data) {
  try {
    const session = validateSession(sessionToken);
    if (!session || session.status !== true) {
      return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
    }
    if (!fileName) fileName = "Bao_Cao_Order_Nguyen_Lieu.xlsx";
    if (!base64Data) return { status: false, message: "Thiếu dữ liệu tệp tin." };

    const bytes = Utilities.base64Decode(base64Data);
    const blob = Utilities.newBlob(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", fileName);
    const file = DriveApp.createFile(blob);
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch(shareErr) {
      Logger.log("Drive sharing warning: " + shareErr.message);
    }
    return {
      status: true,
      fileId: file.getId(),
      fileName: fileName,
      downloadUrl: file.getDownloadUrl(),
      viewUrl: file.getUrl()
    };
  } catch(err) {
    Logger.log("saveCompoundReportExcelToDrive error: " + err.message);
    return { status: false, message: err.message || String(err) };
  }
}

function getMaterialRequirementHistoryMap_(optSs) {
  try {
    const sbRes = fetchAllSupabaseRows_("cpd_requirement", "req_calc_id,slip_no,reg_date,model_code,pantone_code,separator,fixed_etd,order_type,req_count", "id.asc");
    const map = {};
    (sbRes || []).forEach(function(row, r) {
      const model = String(row.model_code || "").trim();
      if (!model) return;

      const key = buildCompoundOrderReqKey_(
        model,
        row.pantone_code,
        row.separator,
        row.fixed_etd,
        row.order_type
      );

      if (!map[key]) map[key] = [];
      map[key].push({
        reqCalcId: String(row.req_calc_id || "").trim(),
        slipNo: String(row.slip_no || "").trim(),
        regDate: formatCompoundDate_(row.reg_date),
        regDateTs: parseCompoundDateToTimestamp_(row.reg_date),
        reqCount: String(row.req_count || "1st").trim(),
        sheetRow: r + 1
      });
    });
    return map;
  } catch (e) {
    Logger.log("getMaterialRequirementHistoryMap_ Supabase error: " + e.message);
    return {};
  }
}

function recalculateAndFixMaterialRequirementReqCount(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const sbRes = fetchAllSupabaseRows_("cpd_requirement", "id,req_calc_id,slip_no,reg_date,model_code,pantone_code,separator,fixed_etd,order_type,req_count", "id.asc");
    if (!sbRes || !Array.isArray(sbRes) || sbRes.length === 0) {
      return { status: true, message: "Chưa có dữ liệu cpd_requirement trên Supabase.", updatedCount: 0 };
    }

    const groups = {};
    sbRes.forEach(function(row) {
      const model = String(row.model_code || "").trim();
      if (!model) return;
      const key = buildCompoundOrderReqKey_(
        model,
        row.pantone_code,
        row.separator,
        row.fixed_etd,
        row.order_type
      );
      if (!groups[key]) groups[key] = [];
      groups[key].push({
        id: row.id,
        reqCalcId: row.req_calc_id,
        regDateTs: parseCompoundDateToTimestamp_(row.reg_date),
        currentCount: String(row.req_count || "").trim()
      });
    });

    let updatedCount = 0;
    Object.keys(groups).forEach(function(key) {
      const list = groups[key];
      list.sort(function(a, b) { return a.regDateTs - b.regDateTs; });
      list.forEach(function(item, idx) {
        const expectedCount = formatOrdinal_(idx + 1);
        if (item.currentCount !== expectedCount) {
          try {
            supabaseFetch_("/rest/v1/cpd_requirement?id=eq." + item.id, {
              method: "patch",
              payload: { req_count: expectedCount }
            });
            updatedCount++;
          } catch(ePatch) {}
        }
      });
    });

    return {
      status: true,
      message: "Đã rà soát và chuẩn hóa " + updatedCount + " dòng REQ_COUNT trên Supabase Cloud.",
      updatedCount: updatedCount
    };
  } catch (err) {
    Logger.log("recalculateAndFixMaterialRequirementReqCount Supabase error: " + err.message);
    return { status: false, message: "Lỗi chuẩn hóa: " + err.message };
  }
}

/* ============================================================
   RAW MATERIAL ORDER & REQUIREMENT (FROM BOM_M + BOM_S/L + RAW_PRICE)
   - Lấy phiên bản mới nhất đang ACTIVE của Size BOM (BOM_M), Batch S, Batch L, Monthly Price
   - Cho phép lấy dữ liệu từ Order List gộp theo Model Code + Separator + Pantone Code
   ============================================================ */
function parseBomVersionNum_(verStr) {
  const m = String(verStr || '').match(/(\d+(?:\.\d+)?)/);
  return m ? parseFloat(m[1]) : 0;
}

function normRmoKey_(v) {
  return String(v === undefined || v === null ? '' : v).replace(/\s+/g, ' ').trim().toUpperCase();
}

function normRmoSep_(v) {
  const s = normRmoKey_(v);
  if (s === '-' || s === '--' || s === 'NONE' || s === 'N/A' || s === 'NA') return '';
  return s;
}

function getRawMaterialOrderBundle(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const mapping = getCompoundMappingOptions_(sessionToken);
    if (mapping && !mapping.customerName) {
      mapping.customerName = mapping.customers || mapping.customer || [];
    }
    const bomMRes = getBomMData(sessionToken, '');
    const bomBatchMRes = (typeof getBomBatchMData === 'function') ? getBomBatchMData(sessionToken, '') : null;
    const bomSRes = getBomSData(sessionToken, '');
    const bomLRes = getBomLData(sessionToken, '');
    const priceRes = getRawPrices(sessionToken, '', 'ALL', 'ALL');
    const matRes = getRawMaterials(sessionToken, '', 'ALL');

    let defaultBatchType = 'L/S';
    try {
      if (typeof getErpSettings === 'function') {
        const stgRes = getErpSettings(sessionToken);
        const bt = stgRes && stgRes.status && stgRes.data && stgRes.data.settings && stgRes.data.settings.production && stgRes.data.settings.production.defaultBatchType;
        if (bt === 'M' || bt === 'L/S') defaultBatchType = bt;
      }
    } catch (_) {}

    // 1. Latest ACTIVE Size BOM (BOM_M) per (modelCode, separator)
    const latestBomMMap = {};
    const allBomM = (bomMRes && bomMRes.status && bomMRes.data && bomMRes.data.boms) ? bomMRes.data.boms : [];
    allBomM.forEach(function(b) {
      if (!b || !b.isActive) return;
      const key = normRmoKey_(b.modelCode) + '__||__' + normRmoSep_(b.separator);
      const cur = latestBomMMap[key];
      if (!cur || parseBomVersionNum_(b.version) > parseBomVersionNum_(cur.version)) {
        latestBomMMap[key] = b;
      }
    });

    // 2. Latest ACTIVE Batch S & Batch L per (modelCode, pantoneCode, separator)
    const buildBatchMap = function(list) {
      const map = {};
      (list || []).forEach(function(b) {
        if (!b || !b.isActive) return;
        const key = normRmoKey_(b.modelCode) + '__||__' + normRmoKey_(b.pantoneCode) + '__||__' + normRmoSep_(b.separator);
        const cur = map[key];
        if (!cur || parseBomVersionNum_(b.version) > parseBomVersionNum_(cur.version)) {
          map[key] = b;
        }
      });
      return map;
    };
    const latestBomBatchMMap = buildBatchMap((bomBatchMRes && bomBatchMRes.status && bomBatchMRes.data) ? bomBatchMRes.data.boms : []);
    const latestBomSMap = buildBatchMap((bomSRes && bomSRes.status && bomSRes.data) ? bomSRes.data.boms : []);
    const latestBomLMap = buildBatchMap((bomLRes && bomLRes.status && bomLRes.data) ? bomLRes.data.boms : []);

    // 3. Latest ACTIVE Monthly Price per materialCode (highest effectiveMonth)
    const latestPriceMap = {};
    const allPrices = (priceRes && priceRes.status && priceRes.data && priceRes.data.items) ? priceRes.data.items : [];
    allPrices.forEach(function(p) {
      if (!p) return;
      const isAct = (p.isActive === true || String(p.status || '').toUpperCase() === 'ACTIVE');
      if (!isAct) return;
      const code = normRmoKey_(p.materialCode);
      if (!code) return;
      const cur = latestPriceMap[code];
      const pMonth = String(p.effectiveMonth || '');
      const cMonth = cur ? String(cur.effectiveMonth || '') : '';
      const pVal = Number(p.price !== undefined ? p.price : p.unitPrice) || 0;
      if (!cur || pMonth > cMonth) {
        latestPriceMap[code] = {
          materialCode: p.materialCode,
          materialName: p.materialName || '',
          unitPrice: pVal,
          currency: p.currency || 'VND',
          effectiveMonth: pMonth,
          supplier: p.supplier || ''
        };
      }
    });

    // 4. Raw Materials metadata map
    const materialMetaMap = {};
    const allMats = (matRes && matRes.status && matRes.data && matRes.data.items) ? matRes.data.items : [];
    allMats.forEach(function(m) {
      if (!m || !m.materialCode) return;
      materialMetaMap[normRmoKey_(m.materialCode)] = {
        materialCode: m.materialCode,
        materialName: m.materialName || '',
        category: m.category || '',
        unit: m.unit || 'KG',
        specification: m.specification || '',
        supplier: m.supplier || ''
      };
    });

    // 4b. Active Suppliers list from suppliers table (fallback gracefully if not initialized)
    let suppliersList = [];
    try {
      const supRes = getSuppliersDropdown(sessionToken);
      if (supRes && supRes.status && Array.isArray(supRes.data)) {
        suppliersList = supRes.data;
      }
    } catch (_) {}

    const today = new Date();
    const ymd = today.getFullYear() +
      String(today.getMonth() + 1).padStart(2, '0') +
      String(today.getDate()).padStart(2, '0');
    const slipSeq = String(today.getTime()).slice(-3);

    let logoBase64 = '';
    try {
      if (typeof getLocalImageBase64_ === 'function') {
        logoBase64 = getLocalImageBase64_('src/image/logo.jpeg') || '';
      }
      if (!logoBase64 && typeof getCompoundLogo === 'function') {
        const logoRes = getCompoundLogo();
        if (logoRes && logoRes.status && logoRes.data) logoBase64 = logoRes.data;
        else if (typeof logoRes === 'string') logoBase64 = logoRes;
      }
    } catch (_) {}

    return {
      status: true,
      data: {
        mapping: mapping,
        standardSizes: (bomMRes && bomMRes.data && bomMRes.data.standardSizes) || [],
        standardSizeMm: (bomMRes && bomMRes.data && bomMRes.data.standardSizeMm) || {},
        latestBomMMap: latestBomMMap,
        latestBomBatchMMap: latestBomBatchMMap,
        latestBomSMap: latestBomSMap,
        latestBomLMap: latestBomLMap,
        defaultBatchType: defaultBatchType,
        latestPriceMap: latestPriceMap,
        materialMetaMap: materialMetaMap,
        suppliers: suppliersList,
        suggestedSlipNo: 'PO-RM-' + ymd + '-' + slipSeq,
        logoBase64: logoBase64,
        currentUserName: (session.user && (session.user.fullName || session.user.username)) || ''
      }
    };
  } catch (err) {
    Logger.log("getRawMaterialOrderBundle error: " + err.message);
    return { status: false, message: "Lỗi nạp dữ liệu BOM & Giá: " + err.message };
  }
}

function pullOrderListGroupedForRawMaterialOrder(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    filters = filters || {};
    let orderRows = null;
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
      try {
        orderRows = getAllSupabaseOrderRows();
      } catch (e) {
        orderRows = null;
      }
    }
    if (!orderRows) {
      const sheet = getDataSheet("ERP_MASTER", "ORDER_LIST");
      orderRows = sheet ? sheet.getDataRange().getDisplayValues() : [];
    }

    if (!orderRows || orderRows.length < 2) {
      return { status: true, data: { items: [], matchedOrderRows: 0 } };
    }

    const headers = orderRows[0];
    const findIdx = function(name) {
      const target = name.toUpperCase();
      for (let i = 0; i < headers.length; i++) {
        if (String(headers[i] || '').trim().toUpperCase() === target) return i;
      }
      return -1;
    };

    const idxOrderType = findIdx('ORDER TYPE');
    const idxCustomer = findIdx('CUSTOMER NAME');
    const idxModel = findIdx('MODEL CODE');
    const idxPantone = findIdx('PANTONE CODE');
    const idxSep = findIdx('SEPARATOR');
    const idxPO = findIdx('CUSTOMER PO NUMBER');
    const idxFixedETD = findIdx('FIXED ETD');
    const idxPeriod = findIdx('PERIOD');
    const idxOrderDate = findIdx('ORDER DATE');

    const STANDARD_SIZES = [];
    for (let s = 1; s <= 15; s += 0.5) STANDARD_SIZES.push(String(s));
    const sizeColMap = {};
    for (let c = 0; c < headers.length; c++) {
      const h = String(headers[c] || '').trim();
      const num = parseFloat(h);
      if (!isNaN(num) && num >= 1 && num <= 15 && (num * 10) % 5 === 0 && String(num) === h) {
        sizeColMap[String(num)] = c;
      }
    }

    const fOrderType = String(filters.orderType || '').trim().toLowerCase();
    const fCustomer = String(filters.customerName || '').trim().toLowerCase();
    const fModel = String(filters.modelCode || '').trim().toLowerCase();
    const fPantone = String(filters.pantoneCode || '').trim().toLowerCase();
    const fSep = String(filters.separator || '').trim().toLowerCase();
    const fPO = String(filters.customerPO || '').trim().toLowerCase();
    const fPeriod = String(filters.period || '').trim().toLowerCase();
    const fPeriodNorm = fPeriod.replace(/-/g, '/');

    const dateNumFn = (typeof toOrderDateNumber_ === 'function') ? toOrderDateNumber_ : function() { return null; };
    const fEtdFrom = dateNumFn(filters.fixedETDFrom);
    const fEtdTo = dateNumFn(filters.fixedETDTo);
    const fOdFrom = dateNumFn(filters.orderDateFrom);
    const fOdTo = dateNumFn(filters.orderDateTo);

    let defaultBatchType = 'L/S';
    try {
      if (typeof getErpSettings === 'function') {
        const stgRes = getErpSettings(sessionToken);
        const bt = stgRes && stgRes.status && stgRes.data && stgRes.data.settings && stgRes.data.settings.production && stgRes.data.settings.production.defaultBatchType;
        if (bt === 'M' || bt === 'L/S') defaultBatchType = bt;
      }
    } catch (_) {}

    const groupedMap = {};
    let matchedOrderRows = 0;

    for (let r = 1; r < orderRows.length; r++) {
      const row = orderRows[r];
      const ot = idxOrderType >= 0 ? String(row[idxOrderType] || '').trim() : '';
      const cust = idxCustomer >= 0 ? String(row[idxCustomer] || '').trim() : '';
      const model = idxModel >= 0 ? String(row[idxModel] || '').trim() : '';
      const pantone = idxPantone >= 0 ? String(row[idxPantone] || '').trim() : '';
      const sep = idxSep >= 0 ? String(row[idxSep] || '').trim() : '';
      const po = idxPO >= 0 ? String(row[idxPO] || '').trim() : '';
      const period = idxPeriod >= 0 ? String(row[idxPeriod] || '').trim() : '';

      if (!model && !pantone) continue;

      if (fOrderType && ot.toLowerCase() !== fOrderType) continue;
      if (fCustomer && cust.toLowerCase() !== fCustomer) continue;
      if (fModel && model.toLowerCase() !== fModel) continue;
      if (fPantone && pantone.toLowerCase() !== fPantone) continue;
      if (fSep && sep.toLowerCase() !== fSep) continue;
      if (fPO && po.toLowerCase().indexOf(fPO) === -1) continue;
      if (fPeriod && period.toLowerCase().indexOf(fPeriod) === -1 && period.toLowerCase().indexOf(fPeriodNorm) === -1) continue;

      if (fEtdFrom || fEtdTo) {
        const etdNum = dateNumFn(idxFixedETD >= 0 ? row[idxFixedETD] : '');
        if (fEtdFrom && (!etdNum || etdNum < fEtdFrom)) continue;
        if (fEtdTo && (!etdNum || etdNum > fEtdTo)) continue;
      }
      if (fOdFrom || fOdTo) {
        const odNum = dateNumFn(idxOrderDate >= 0 ? row[idxOrderDate] : '');
        if (fOdFrom && (!odNum || odNum < fOdFrom)) continue;
        if (fOdTo && (!odNum || odNum > fOdTo)) continue;
      }

      matchedOrderRows++;
      const gKey = normRmoKey_(model) + '__||__' + normRmoSep_(sep) + '__||__' + normRmoKey_(pantone);
      if (!groupedMap[gKey]) {
        const szObj = {};
        STANDARD_SIZES.forEach(function(sz) { szObj[sz] = 0; });
        groupedMap[gKey] = {
          modelCode: model,
          separator: sep,
          pantoneCode: pantone,
          batchType: defaultBatchType,
          ratioL: defaultBatchType === 'M' ? '' : 1,
          ratioS: defaultBatchType === 'M' ? '' : 1,
          lossRate: 0,
          totalPairs: 0,
          orderCount: 0,
          sizes: szObj
        };
      }
      const grp = groupedMap[gKey];
      grp.orderCount++;
      STANDARD_SIZES.forEach(function(sz) {
        const cIdx = sizeColMap[sz];
        if (cIdx !== undefined) {
          const valStr = String(row[cIdx] ?? '').replace(/,/g, '').trim();
          const qty = (valStr === '-' || valStr === '') ? 0 : (Number(valStr) || 0);
          if (qty > 0) {
            grp.sizes[sz] = (grp.sizes[sz] || 0) + qty;
            grp.totalPairs += qty;
          }
        }
      });
    }

    const items = Object.keys(groupedMap).map(function(k) { return groupedMap[k]; }).sort(function(a, b) {
      return String(a.modelCode).localeCompare(String(b.modelCode)) ||
        String(a.separator).localeCompare(String(b.separator)) ||
        String(a.pantoneCode).localeCompare(String(b.pantoneCode));
    });

    return {
      status: true,
      data: {
        items: items,
        matchedOrderRows: matchedOrderRows
      }
    };
  } catch (err) {
    Logger.log("pullOrderListGroupedForRawMaterialOrder error: " + err.message);
    return { status: false, message: "Lỗi lấy dữ liệu Order List: " + err.message };
  }
}

function saveRawMaterialOrderSlip(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }
  try {
    payload = payload || {};
    const slipNo = String(payload.slipNo || '').trim();
    if (!slipNo) {
      return { status: false, message: "Vui lòng nhập Số Phiếu Order!" };
    }
    const slipDate = String(payload.slipDate || '').trim();
    const slipLossRate = Math.min(100, Math.max(0, Number(payload.slipLossRate) || 0));
    const slipNote = String(payload.slipNote || '').trim();
    const showPrice = payload.showPrice !== false;
    const rows = Array.isArray(payload.rows) ? payload.rows : [];
    const stockMap = (payload.stockMap && typeof payload.stockMap === 'object') ? payload.stockMap : {};
    const calcRows = Array.isArray(payload.calcRows) ? payload.calcRows : [];
    const orderItems = Array.isArray(payload.orderItems) ? payload.orderItems : [];
    const userName = (session.user && (session.user.fullName || session.user.username)) || '';

    let totalReqKg = 0; let totalStockKg = 0; let totalNetKg = 0; let totalEstAmt = 0;
    orderItems.forEach(function(it) {
      totalReqKg += Number(it.requiredKg) || 0;
      totalStockKg += Number(it.stockKg) || 0;
      totalNetKg += Number(it.netOrderKg !== undefined ? it.netOrderKg : it.requiredKg) || 0;
      totalEstAmt += Number(it.estimatedAmount) || 0;
    });

    const recordObj = {
      slipNo: slipNo,
      slipDate: slipDate,
      slipLossRate: slipLossRate,
      slipNote: slipNote,
      showPrice: showPrice,
      rows: rows,
      stockMap: stockMap,
      calcRows: calcRows,
      orderItems: orderItems,
      totalRequiredKg: Math.round(totalReqKg * 100) / 100,
      totalStockKg: Math.round(totalStockKg * 100) / 100,
      totalOrderKg: Math.round(totalNetKg * 100) / 100,
      totalEstimatedAmount: Math.round(totalEstAmt),
      updatedAt: new Date().toISOString(),
      createdBy: payload.createdBy || userName,
      updatedBy: userName
    };

    // Ưu tiên lưu vào bảng riêng raw_material_orders trên Supabase
    let savedToDedicatedTable = false;
    let tableMissing = false;
    let checkTbl = null;
    try {
      checkTbl = supabaseFetch_("/rest/v1/raw_material_orders?slip_no=eq." + encodeURIComponent(slipNo) + "&select=id,created_by");
    } catch (eCheck) {
      const msg = String(eCheck && eCheck.message || '');
      if (msg.indexOf('42P01') !== -1 || msg.indexOf('does not exist') !== -1 || msg.indexOf('(404)') !== -1) {
        tableMissing = true;
      } else {
        throw eCheck;
      }
    }

    if (!tableMissing && checkTbl && Array.isArray(checkTbl.json)) {
      const sbPayload = {
        slip_no: slipNo,
        slip_date: slipDate,
        slip_loss_rate: slipLossRate,
        slip_note: slipNote,
        show_price: showPrice,
        demand_rows: rows,
        stock_map: stockMap,
        calc_rows: calcRows,
        order_items: orderItems,
        total_required_kg: recordObj.totalRequiredKg,
        total_stock_kg: recordObj.totalStockKg,
        total_order_kg: recordObj.totalOrderKg,
        total_estimated_amount: recordObj.totalEstimatedAmount,
        updated_by: userName,
        updated_at: new Date().toISOString()
      };
      const writeSlipRow_ = function(pl) {
        if (checkTbl.json.length > 0) {
          return supabaseFetch_("/rest/v1/raw_material_orders?id=eq." + checkTbl.json[0].id, {
            method: "patch",
            payload: pl
          });
        } else {
          pl.created_by = userName;
          return supabaseFetch_("/rest/v1/raw_material_orders", {
            method: "post",
            payload: [pl]
          });
        }
      };
      try {
        writeSlipRow_(sbPayload);
      } catch (eWrite) {
        const wMsg = String(eWrite && eWrite.message || '');
        if (wMsg.indexOf('slip_loss_rate') !== -1) {
          delete sbPayload.slip_loss_rate;
          writeSlipRow_(sbPayload);
        } else {
          throw eWrite;
        }
      }
      savedToDedicatedTable = true;
    }

    if (!savedToDedicatedTable && tableMissing) {
      const jsonDesc = JSON.stringify(recordObj);
      const existing = supabaseFetch_("/rest/v1/master_mapping?category=eq.raw_material_order_slip&code=eq." + encodeURIComponent(slipNo));
      if (existing && existing.json && existing.json.length > 0) {
        supabaseFetch_("/rest/v1/master_mapping?id=eq." + existing.json[0].id, {
          method: "patch",
          payload: { name: slipDate, short_name: userName, description: jsonDesc }
        });
      } else {
        supabaseFetch_("/rest/v1/master_mapping", {
          method: "post",
          payload: [{ category: "raw_material_order_slip", code: slipNo, name: slipDate, short_name: userName, description: jsonDesc }]
        });
      }
    }
    return { status: true, message: "Đã lưu phiếu " + slipNo + " thành công!", data: recordObj, dedicatedTable: savedToDedicatedTable };
  } catch (err) {
    Logger.log("saveRawMaterialOrderSlip error: " + err.message);
    return { status: false, message: "Lỗi lưu phiếu: " + err.message };
  }
}

function getRawMaterialOrderSlips(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }
  try {
    filters = filters || {};
    const page = Math.max(1, Number(filters.page) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize) || 15));
    const offset = (page - 1) * pageSize;

    const slipNo = String(filters.slipNo || '').trim();
    const dateFrom = String(filters.dateFrom || '').trim();
    const dateTo = String(filters.dateTo || '').trim();
    const createdBy = String(filters.createdBy || '').trim();
    const search = String(filters.search || '').trim();

    let tableMissing = false;
    try {
      let queryParts = ["select=*", "order=id.desc", "limit=" + pageSize, "offset=" + offset];
      if (slipNo) queryParts.push("slip_no=ilike.*" + encodeURIComponent(slipNo) + "*");
      if (dateFrom) queryParts.push("slip_date=gte." + encodeURIComponent(dateFrom));
      if (dateTo) queryParts.push("slip_date=lte." + encodeURIComponent(dateTo));
      if (createdBy) queryParts.push("created_by=ilike.*" + encodeURIComponent(createdBy) + "*");
      if (search) {
        const q = encodeURIComponent(search);
        queryParts.push("or=(slip_no.ilike.*" + q + "*,slip_note.ilike.*" + q + "*,created_by.ilike.*" + q + "*)");
      }

      const resTbl = supabaseFetch_("/rest/v1/raw_material_orders?" + queryParts.join("&"), {
        prefer: "count=exact"
      });
      if (resTbl && Array.isArray(resTbl.json)) {
        const hdrs = resTbl.headers || {};
        const contentRange = String(hdrs['content-range'] || hdrs['Content-Range'] || '');
        let totalCount = resTbl.json.length;
        const mRange = contentRange.match(/\/(\d+)$/);
        if (mRange) totalCount = Number(mRange[1]) || 0;
        const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

        const slipsTbl = resTbl.json.map(function(r) {
          return {
            id: r.id,
            slipNo: r.slip_no,
            slipDate: r.slip_date || '',
            slipLossRate: Number(r.slip_loss_rate) || 0,
            slipNote: r.slip_note || '',
            showPrice: r.show_price !== false,
            rows: Array.isArray(r.demand_rows) ? r.demand_rows : [],
            stockMap: (r.stock_map && typeof r.stock_map === 'object') ? r.stock_map : {},
            calcRows: Array.isArray(r.calc_rows) ? r.calc_rows : [],
            orderItems: Array.isArray(r.order_items) ? r.order_items : [],
            totalRequiredKg: Number(r.total_required_kg) || 0,
            totalStockKg: Number(r.total_stock_kg) || 0,
            totalOrderKg: Number(r.total_order_kg) || 0,
            totalEstimatedAmount: Number(r.total_estimated_amount) || 0,
            createdBy: r.created_by || '',
            updatedBy: r.updated_by || '',
            updatedAt: r.updated_at || r.created_at || ''
          };
        });
        if (slipsTbl.length > 0 || totalCount > 0) {
          return {
            status: true,
            data: slipsTbl,
            pagination: {
              page: page,
              pageSize: pageSize,
              totalCount: totalCount,
              totalPages: totalPages
            }
          };
        }
      }
    } catch (eTbl) {
      const msg = String(eTbl && eTbl.message || '');
      if (msg.indexOf('42P01') !== -1 || msg.indexOf('does not exist') !== -1 || msg.indexOf('(404)') !== -1) {
        tableMissing = true;
      } else {
        throw eTbl;
      }
    }

    const res = supabaseFetch_("/rest/v1/master_mapping?category=eq.raw_material_order_slip&select=id,code,name,short_name,description&order=id.desc&limit=200");
    const rows = (res && res.json) ? res.json : [];
    const slips = [];
    rows.forEach(function(r) {
      try {
        const parsed = JSON.parse(r.description || '{}');
        parsed.id = r.id;
        if (slipNo && String(parsed.slipNo || '').toLowerCase().indexOf(slipNo.toLowerCase()) === -1) return;
        if (dateFrom && String(parsed.slipDate || '') < dateFrom) return;
        if (dateTo && String(parsed.slipDate || '') > dateTo) return;
        if (createdBy && String(parsed.createdBy || parsed.updatedBy || '').toLowerCase().indexOf(createdBy.toLowerCase()) === -1) return;
        if (search) {
          const sq = search.toLowerCase();
          const hay = (String(parsed.slipNo || '') + ' ' + String(parsed.slipNote || '') + ' ' + String(parsed.createdBy || '')).toLowerCase();
          if (hay.indexOf(sq) === -1) return;
        }
        slips.push(parsed);
      } catch (_) {}
    });
    const totalCount = slips.length;
    const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
    return {
      status: true,
      data: slips.slice(offset, offset + pageSize),
      pagination: { page: page, pageSize: pageSize, totalCount: totalCount, totalPages: totalPages }
    };
  } catch (err) {
    Logger.log("getRawMaterialOrderSlips error: " + err.message);
    return { status: false, message: "Lỗi tải danh sách phiếu: " + err.message };
  }
}

function getRawMaterialOrderSlipByNo(sessionToken, slipNo) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }
  try {
    const cleanNo = String(slipNo || '').trim();
    if (!cleanNo) {
      return { status: false, notFound: true, message: "Missing slipNo" };
    }
    let tableMissing = false;
    try {
      const resTbl = supabaseFetch_("/rest/v1/raw_material_orders?slip_no=eq." + encodeURIComponent(cleanNo) + "&select=*&limit=1");
      if (resTbl && Array.isArray(resTbl.json)) {
        if (!resTbl.json.length) {
          return { status: false, notFound: true, message: "Slip not saved in database." };
        }
        const r = resTbl.json[0];
        return {
          status: true,
          data: {
            id: r.id,
            slipNo: r.slip_no,
            slipDate: r.slip_date || '',
            slipLossRate: Number(r.slip_loss_rate) || 0,
            slipNote: r.slip_note || '',
            showPrice: r.show_price !== false,
            rows: Array.isArray(r.demand_rows) ? r.demand_rows : [],
            stockMap: (r.stock_map && typeof r.stock_map === 'object') ? r.stock_map : {},
            calcRows: Array.isArray(r.calc_rows) ? r.calc_rows : [],
            orderItems: Array.isArray(r.order_items) ? r.order_items : [],
            totalRequiredKg: Number(r.total_required_kg) || 0,
            totalStockKg: Number(r.total_stock_kg) || 0,
            totalOrderKg: Number(r.total_order_kg) || 0,
            totalEstimatedAmount: Number(r.total_estimated_amount) || 0,
            createdBy: r.created_by || '',
            updatedBy: r.updated_by || '',
            updatedAt: r.updated_at || r.created_at || ''
          }
        };
      }
    } catch (eTbl) {
      const msg = String(eTbl && eTbl.message || '');
      if (msg.indexOf('42P01') !== -1 || msg.indexOf('does not exist') !== -1 || msg.indexOf('(404)') !== -1) {
        tableMissing = true;
      } else {
        throw eTbl;
      }
    }

    if (tableMissing) {
      const res = supabaseFetch_("/rest/v1/master_mapping?category=eq.raw_material_order_slip&code=eq." + encodeURIComponent(cleanNo) + "&select=id,code,name,short_name,description&limit=1");
      const rows = (res && res.json) ? res.json : [];
      if (rows.length) {
        const parsed = JSON.parse(rows[0].description || '{}');
        parsed.id = rows[0].id;
        return { status: true, data: parsed };
      }
    }
    return { status: false, notFound: true, message: "Slip not saved in database." };
  } catch (err) {
    Logger.log("getRawMaterialOrderSlipByNo error: " + err.message);
    return { status: false, message: err.message };
  }
}

function deleteRawMaterialOrderSlip(sessionToken, slipNo) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }
  try {
    const cleanNo = String(slipNo || '').trim();
    try {
      supabaseFetch_("/rest/v1/raw_material_orders?slip_no=eq." + encodeURIComponent(cleanNo), { method: "delete" });
    } catch (_) {}
    try {
      supabaseFetch_("/rest/v1/master_mapping?category=eq.raw_material_order_slip&code=eq." + encodeURIComponent(cleanNo), { method: "delete" });
    } catch (_) {}
    return { status: true, message: "Đã xóa phiếu " + slipNo };
  } catch (err) {
    return { status: false, message: "Lỗi xóa phiếu: " + err.message };
  }
}

function getRawMaterialOrderReportData(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }
  try {
    filters = filters || {};
    let slips = [];
    let tableMissing = false;

    try {
      const rows = (typeof fetchAllSupabaseRows_ === 'function')
        ? fetchAllSupabaseRows_("raw_material_orders", "*", "slip_date.desc,id.desc")
        : (supabaseFetch_("/rest/v1/raw_material_orders?select=*&order=slip_date.desc,id.desc&limit=1000").json || []);
      if (Array.isArray(rows)) {
        slips = rows.map(function(r) {
          return {
            id: r.id,
            slipNo: r.slip_no || '',
            slipDate: r.slip_date || '',
            slipLossRate: Number(r.slip_loss_rate) || 0,
            slipNote: r.slip_note || '',
            showPrice: r.show_price !== false,
            rows: Array.isArray(r.demand_rows) ? r.demand_rows : [],
            stockMap: (r.stock_map && typeof r.stock_map === 'object') ? r.stock_map : {},
            calcRows: Array.isArray(r.calc_rows) ? r.calc_rows : [],
            orderItems: Array.isArray(r.order_items) ? r.order_items : [],
            totalRequiredKg: Number(r.total_required_kg) || 0,
            totalStockKg: Number(r.total_stock_kg) || 0,
            totalOrderKg: Number(r.total_order_kg) || 0,
            totalEstimatedAmount: Number(r.total_estimated_amount) || 0,
            createdBy: r.created_by || '',
            updatedBy: r.updated_by || '',
            updatedAt: r.updated_at || r.created_at || ''
          };
        });
      }
    } catch (eTbl) {
      const msg = String(eTbl && eTbl.message || '');
      if (msg.indexOf('42P01') !== -1 || msg.indexOf('does not exist') !== -1 || msg.indexOf('(404)') !== -1) {
        tableMissing = true;
      } else {
        throw eTbl;
      }
    }

    if (tableMissing) {
      const res = supabaseFetch_("/rest/v1/master_mapping?category=eq.raw_material_order_slip&select=id,code,name,short_name,description&order=id.desc&limit=500");
      const rows = (res && res.json) ? res.json : [];
      rows.forEach(function(r) {
        try {
          const parsed = JSON.parse(r.description || '{}');
          parsed.id = r.id;
          slips.push(parsed);
        } catch (_) {}
      });
    }

    let logoBase64 = '';
    try {
      if (typeof getLocalImageBase64_ === 'function') {
        logoBase64 = getLocalImageBase64_('src/image/logo.jpeg') || '';
      }
      if (!logoBase64 && typeof getCompoundLogoBase64_ === 'function') {
        logoBase64 = getCompoundLogoBase64_() || '';
      }
    } catch (_) {}

    return {
      status: true,
      data: {
        slips: slips,
        mapping: getCompoundMappingOptions_(sessionToken),
        logoBase64: logoBase64,
        currentUserName: (session.user && (session.user.fullName || session.user.username)) || ''
      }
    };
  } catch (err) {
    Logger.log("getRawMaterialOrderReportData error: " + err.message);
    return { status: false, message: "Lỗi tải báo cáo Raw Material Order: " + err.message };
  }
}

function getRawMaterialOrderReportMeta(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }
  try {
    const mapping = getCompoundMappingOptions_(sessionToken) || {};
    const supSet = {};
    const catSet = {};
    try {
      const matRes = getRawMaterials(sessionToken, '', 'ALL');
      const mats = (matRes && matRes.status && matRes.data && matRes.data.items) ? matRes.data.items : [];
      mats.forEach(function(m) {
        if (m && m.supplier) supSet[String(m.supplier).trim()] = true;
        if (m && m.category) catSet[String(m.category).trim()] = true;
      });
    } catch (_) {}

    let logoBase64 = '';
    try {
      if (typeof getLocalImageBase64_ === 'function') {
        logoBase64 = getLocalImageBase64_('src/image/logo.jpeg') || '';
      }
      if (!logoBase64 && typeof getCompoundLogoBase64_ === 'function') {
        logoBase64 = getCompoundLogoBase64_() || '';
      }
    } catch (_) {}

    return {
      status: true,
      data: {
        mapping: mapping,
        suppliers: Object.keys(supSet).filter(Boolean).sort(),
        categories: Object.keys(catSet).filter(Boolean).sort(),
        logoBase64: logoBase64,
        currentUserName: (session.user && (session.user.fullName || session.user.username)) || ''
      }
    };
  } catch (err) {
    return { status: false, message: err.message };
  }
}

/**
 * ============================================================
 * API: QUẢN LÝ SUPPLIERS (NHÀ CUNG CẤP - PURCHASING) - SUPABASE
 * ============================================================
 */
function isSuppliersTableMissingError_(errMsg) {
  const msg = String(errMsg || '');
  return msg.indexOf('PGRST205') !== -1 ||
         msg.indexOf('suppliers') !== -1 && (msg.indexOf('Could not find the table') !== -1 || msg.indexOf('does not exist') !== -1 || msg.indexOf('42P01') !== -1);
}

function getSuppliers(sessionToken, search, statusFilter, categoryFilter) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }

  const q = String(search || '').trim().toLowerCase();
  const st = String(statusFilter || 'ALL').trim().toUpperCase();
  const catFilter = String(categoryFilter || 'ALL').trim().toUpperCase();

  try {
    const res = supabaseFetch_("/rest/v1/suppliers?select=*&order=supplier_code.asc&limit=5000");
    const rows = (res && Array.isArray(res.json)) ? res.json : [];
    const catSet = {};
    let activeCount = 0;
    let inactiveCount = 0;
    const items = [];

    rows.forEach(function(r) {
      const code = String(r.supplier_code || '').trim();
      const name = String(r.supplier_name || '').trim();
      if (!code && !name) return;
      const cat = String(r.category || '').trim();
      const rowStatus = String(r.status || 'ACTIVE').trim().toUpperCase();
      if (cat) catSet[cat] = true;
      if (rowStatus === 'ACTIVE') activeCount++;
      else inactiveCount++;

      if (st && st !== 'ALL' && rowStatus !== st) return;
      if (catFilter && catFilter !== 'ALL' && cat.toUpperCase() !== catFilter) return;

      if (q) {
        const hay = [
          code, name, r.short_name, cat, r.contact_person, r.phone, r.email, r.tax_code, r.address, r.note
        ].map(function(v) { return String(v || '').toLowerCase(); }).join(' ');
        if (hay.indexOf(q) === -1) return;
      }

      items.push({
        id: r.id,
        supplierCode: code,
        supplierName: name,
        shortName: String(r.short_name || '').trim(),
        category: cat,
        contactPerson: String(r.contact_person || '').trim(),
        phone: String(r.phone || '').trim(),
        email: String(r.email || '').trim(),
        address: String(r.address || '').trim(),
        taxCode: String(r.tax_code || '').trim(),
        paymentTerms: String(r.payment_terms || '').trim(),
        currency: String(r.currency || 'VND').trim().toUpperCase(),
        status: rowStatus,
        note: String(r.note || '').trim(),
        updatedAt: formatCompoundDateTime_(r.updated_at || r.created_at)
      });
    });

    return {
      status: true,
      source: "SUPABASE",
      tableMissing: false,
      data: {
        items: items,
        total: rows.length,
        activeCount: activeCount,
        inactiveCount: inactiveCount,
        categories: Object.keys(catSet).sort()
      }
    };
  } catch (err) {
    if (isSuppliersTableMissingError_(err.message)) {
      return {
        status: true,
        source: "SUPABASE_MISSING_TABLE",
        tableMissing: true,
        message: "Table public.suppliers is not initialized yet. Run database/create_suppliers_table.sql in Supabase SQL Editor.",
        data: { items: [], total: 0, activeCount: 0, inactiveCount: 0, categories: [] }
      };
    }
    Logger.log("getSuppliers error: " + err.message);
    return { status: false, message: "Error loading suppliers: " + err.message };
  }
}

function getSuppliersDropdown(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  try {
    const res = supabaseFetch_("/rest/v1/suppliers?select=supplier_code,supplier_name,short_name,currency,status&status=eq.ACTIVE&order=supplier_name.asc&limit=5000");
    const rows = (res && Array.isArray(res.json)) ? res.json : [];
    const list = rows.map(function(r) {
      return {
        supplierCode: String(r.supplier_code || '').trim(),
        supplierName: String(r.supplier_name || '').trim(),
        shortName: String(r.short_name || '').trim(),
        currency: String(r.currency || 'VND').trim().toUpperCase()
      };
    }).filter(function(x) { return x.supplierName; });
    return { status: true, data: list };
  } catch (err) {
    if (isSuppliersTableMissingError_(err.message)) {
      return { status: true, tableMissing: true, data: [] };
    }
    return { status: false, message: err.message, data: [] };
  }
}

function saveSupplier(sessionToken, supplier) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  if (!supplier || !supplier.supplierCode || !supplier.supplierName) {
    return { status: false, message: "Supplier Code and Supplier Name are required." };
  }

  const targetCode = String(supplier.supplierCode).trim().toUpperCase();
  const userName = session.user ? (session.user.fullName || session.user.username || '') : '';
  const sbRecord = {
    supplier_code: targetCode,
    supplier_name: String(supplier.supplierName || '').trim(),
    short_name: String(supplier.shortName || '').trim(),
    category: String(supplier.category || '').trim(),
    contact_person: String(supplier.contactPerson || '').trim(),
    phone: String(supplier.phone || '').trim(),
    email: String(supplier.email || '').trim(),
    address: String(supplier.address || '').trim(),
    tax_code: String(supplier.taxCode || '').trim(),
    payment_terms: String(supplier.paymentTerms || 'Net 30').trim(),
    currency: String(supplier.currency || 'VND').trim().toUpperCase(),
    status: String(supplier.status || 'ACTIVE').trim().toUpperCase(),
    note: String(supplier.note || '').trim(),
    updated_by: userName,
    updated_at: new Date().toISOString()
  };

  try {
    const checkRes = supabaseFetch_("/rest/v1/suppliers?supplier_code=eq." + encodeURIComponent(targetCode) + "&select=id");
    const exists = checkRes && Array.isArray(checkRes.json) && checkRes.json.length > 0;
    if (exists) {
      supabaseFetch_("/rest/v1/suppliers?supplier_code=eq." + encodeURIComponent(targetCode), {
        method: "patch",
        payload: sbRecord
      });
      return { status: true, message: "Updated supplier " + targetCode + " successfully." };
    } else {
      sbRecord.created_by = userName;
      supabaseFetch_("/rest/v1/suppliers", {
        method: "post",
        payload: [sbRecord],
        prefer: "return=representation"
      });
      return { status: true, message: "Added supplier " + targetCode + " successfully." };
    }
  } catch (err) {
    if (isSuppliersTableMissingError_(err.message)) {
      return { status: false, tableMissing: true, message: "Table public.suppliers is not initialized yet. Run database/create_suppliers_table.sql in Supabase SQL Editor." };
    }
    return { status: false, message: "Error saving supplier: " + err.message };
  }
}

function deleteSupplier(sessionToken, supplierCode) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Session expired." };
  }
  const target = String(supplierCode || '').trim().toUpperCase();
  if (!target) return { status: false, message: "Missing supplier code." };
  try {
    supabaseFetch_("/rest/v1/suppliers?supplier_code=eq." + encodeURIComponent(target), {
      method: "delete"
    });
    return { status: true, message: "Deleted supplier " + target + " successfully." };
  } catch (err) {
    return { status: false, message: "Error deleting supplier: " + err.message };
  }
}
