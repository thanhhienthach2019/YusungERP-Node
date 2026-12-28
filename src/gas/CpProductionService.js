/**
 * ============================================================
 * CP PRODUCTION SERVICE - CHUYÊN BIỆT SỬ DỤNG 100% SUPABASE CLOUD
 * ============================================================
 * Các bảng cơ sở dữ liệu trên Supabase:
 *   1. cp_machine (Danh mục máy Kneader lớn / nhỏ)
 *   2. cp_production (Nhật ký ca sản xuất compound)
 *   3. cp_planning_stage (Trạng thái đơn: PRD, CLS,...)
 *   4. cp_production_plan (Kế hoạch sản xuất tờ gạch)
 *   5. cp_barcode_log (Nhật ký in và quét mã vạch / QR tem mẻ liệu)
 *   6. cpd_requirement (Đơn hàng nhu cầu liệu)
 *   7. cpd_order_request (Yêu cầu liệu bổ trợ)
 * ============================================================
 */

const CP_PROD_DATABASE_ID = "1s6yIys6hNXeie4WfMsUUtQCT_zQOrs1XGG_7DdnkeBs";

function formatCpDate_(val) {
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

function formatCpDateTime_(val) {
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

function findCpColIndex_(headers, candidates) {
  if (!headers || !candidates) return -1;
  const cleanHeaders = headers.map(h => String(h || "").trim().toUpperCase().replace(/[^A-Z0-9]/g, ""));
  for (let c of candidates) {
    const cleanCand = c.toUpperCase().replace(/[^A-Z0-9]/g, "");
    const idx = cleanHeaders.indexOf(cleanCand);
    if (idx !== -1) return idx;
  }
  return -1;
}

function normCpStr_(val) {
  if (!val) return "";
  return String(val).trim().toUpperCase().replace(/[#\s\-_]/g, "");
}

function makeCpOrderMatchKey_(slipNo, modelCode, pantoneCode, separator) {
  return normCpStr_(slipNo) + "__" + normCpStr_(modelCode) + "__" + normCpStr_(pantoneCode) + "__" + normCpStr_(separator);
}

function parseCpEtdTimestamp_(str) {
  if (!str) return Number.MAX_SAFE_INTEGER;
  if (str instanceof Date) return str.getTime();
  const s = String(str).trim();
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmy) {
    return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1])).getTime();
  }
  const ymd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
  if (ymd) {
    return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3])).getTime();
  }
  try {
    const t = new Date(s).getTime();
    return isNaN(t) ? Number.MAX_SAFE_INTEGER : t;
  } catch (e) {
    return Number.MAX_SAFE_INTEGER;
  }
}

function createEmptyCpSummary_() {
  return {
    totalModels: 0,
    totalOrders: 0,
    totalSlips: 0,
    prdCount: 0,
    clsCount: 0,
    prdSlips: 0,
    clsSlips: 0,
    orderLKg: 0,
    orderSKg: 0,
    orderTotalKg: 0,
    totalOrderedKg: 0,
    orderedL: 0,
    orderedS: 0,
    prodBatchesL: 0,
    prodBatchesS: 0,
    prodTotalBatches: 0,
    prodLKg: 0,
    prodSKg: 0,
    prodTotalKg: 0,
    producedL: 0,
    producedS: 0,
    totalProducedKg: 0,
    remainLKg: 0,
    remainSKg: 0,
    remainTotalKg: 0,
    remainL: 0,
    remainS: 0,
    totalRemainKg: 0,
    completionRate: 0,
    rate: 0
  };
}

// Legacy sheet accessor stubs - no Google Sheet operations
function getCpSpreadsheet_() { return null; }
function getCpMachinesSheet_() { return null; }
function getCpProductionSheet_() { return null; }
function getCpPlanningStageSheet_() { return null; }
function getCpProductionPlanSheet_() { return null; }
function getCpBarcodeLogSheet_() { return null; }
function ensureCpProductionSheets_() { return true; }

/**
 * ============================================================
 * 1. QUẢN LÝ CP_MACHINE (DANH MỤC MÁY) - 100% SUPABASE
 * ============================================================
 */
function getCpMachines(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const sbRes = callSupabase_("/rest/v1/cp_machine?select=*&order=id.asc&limit=10000", "GET");
    const machines = (sbRes || []).map(function(row) {
      return {
        machineId: String(row.machine_id || "").trim(),
        machineName: String(row.machine_name || "").trim(),
        machineType: String(row.machine_type || "LARGE").trim().toUpperCase(),
        capacityL: Number(row.capacity_l) || 75,
        runningSize: String(row.running_size || "L").trim().toUpperCase(),
        status: String(row.status || "ACTIVE").trim().toUpperCase(),
        note: String(row.note || "").trim()
      };
    });
    return { status: true, data: machines, source: "supabase" };
  } catch (e) {
    Logger.log("getCpMachines Supabase error: " + e.message);
    return { status: false, message: "Lỗi tải danh mục máy từ Supabase: " + e.message };
  }
}

function addOrUpdateCpMachine(sessionToken, machineData) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!machineData || !machineData.machineId) {
    return { status: false, message: "Mã máy không được để trống." };
  }

  const mId = String(machineData.machineId).trim();
  const mName = String(machineData.machineName || mId).trim();
  const mType = String(machineData.machineType || "LARGE").trim().toUpperCase();
  const cap = Number(machineData.capacityL) || (mType === "SMALL" ? 35 : 75);
  const rSize = String(machineData.runningSize || (mType === "SMALL" ? "S" : "L")).trim().toUpperCase();
  const stat = String(machineData.status || "ACTIVE").trim().toUpperCase();
  const note = String(machineData.note || "").trim();

  const record = {
    machine_id: mId,
    machine_name: mName,
    machine_type: mType,
    capacity_l: cap,
    running_size: rSize,
    status: stat,
    note: note,
    updated_at: new Date().toISOString()
  };

  try {
    const checkRes = supabaseFetch_("/rest/v1/cp_machine?machine_id=eq." + encodeURIComponent(mId));
    const exists = checkRes && Array.isArray(checkRes.json) && checkRes.json.length > 0;
    if (exists) {
      supabaseFetch_("/rest/v1/cp_machine?machine_id=eq." + encodeURIComponent(mId), {
        method: "patch",
        payload: record
      });
      return { status: true, message: "Đã cập nhật máy [" + mId + "] trên Supabase Cloud." };
    } else {
      supabaseFetch_("/rest/v1/cp_machine", {
        method: "post",
        payload: [record],
        prefer: "return=representation"
      });
      return { status: true, message: "Đã thêm mới máy [" + mId + "] vào Supabase Cloud." };
    }
  } catch (e) {
    Logger.log("addOrUpdateCpMachine Supabase error: " + e.message);
    return { status: false, message: "Lỗi lưu thông tin máy vào Supabase: " + e.message };
  }
}

/**
 * ============================================================
 * 2. QUẢN LÝ CP_PLANNING_STAGE (TRẠNG THÁI ĐƠN) - 100% SUPABASE
 * ============================================================
 */
function getCpPlanningStageMap_() {
  const map = new Map();
  try {
    const sbRes = callSupabase_("/rest/v1/cp_planning_stage?select=*&order=id.asc&limit=10000", "GET");
    if (sbRes && Array.isArray(sbRes)) {
      sbRes.forEach(function(row) {
        const s = String(row.slip_no || "").trim().toUpperCase();
        const stage = String(row.stage || "PRD").trim().toUpperCase();
        if (s) map.set(s, stage);
      });
    }
  } catch (e) {
    Logger.log("getCpPlanningStageMap_ Supabase error: " + e.message);
  }
  return map;
}

function setCpPlanningStage(sessionToken, slipNo, stage, note) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  slipNo = String(slipNo || "").trim();
  if (!slipNo) return { status: false, message: "Thiếu mã đơn hàng (Slip No)." };

  stage = String(stage || "PRD").trim().toUpperCase();
  if (["PRD", "CLS"].indexOf(stage) === -1) {
    stage = "PRD";
  }

  const user = (session.user && session.user.fullName) || (session.user && session.user.username) || "User";

  try {
    const checkRes = supabaseFetch_("/rest/v1/cp_planning_stage?slip_no=eq." + encodeURIComponent(slipNo));
    const exists = checkRes && Array.isArray(checkRes.json) && checkRes.json.length > 0;
    if (exists) {
      supabaseFetch_("/rest/v1/cp_planning_stage?slip_no=eq." + encodeURIComponent(slipNo), {
        method: "patch",
        payload: {
          stage: stage,
          note: note ? String(note).trim() : "",
          updated_by: user,
          updated_at: new Date().toISOString()
        }
      });
    } else {
      supabaseFetch_("/rest/v1/cp_planning_stage", {
        method: "post",
        payload: [{
          slip_no: slipNo,
          stage: stage,
          note: note ? String(note).trim() : "",
          updated_by: user
        }],
        prefer: "return=representation"
      });
    }
    return {
      status: true,
      message: "Đã cập nhật trạng thái đơn [" + slipNo + "] -> " + (stage === "PRD" ? "ĐANG SẢN XUẤT (PRD)" : "ĐÃ ĐÓNG (CLS)") + " trên Supabase Cloud."
    };
  } catch (err) {
    Logger.log("setCpPlanningStage Supabase error: " + err.message);
    return { status: false, message: "Lỗi cập nhật trạng thái trên Supabase: " + err.message };
  }
}

/**
 * ============================================================
 * 3. TIẾN ĐỘ SẢN XUẤT RAW MATERIAL PRODUCTION - 100% SUPABASE
 * ============================================================
 */
function getCpProductionData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  options = options || {};
  const search = String(options.search || "").trim().toLowerCase();
  const modelFilter = String(options.modelFilter || "").trim();
  const stageFilter = String(options.stageFilter || "ALL").trim().toUpperCase();
  const dateFrom = String(options.dateFrom || "").trim();
  const dateTo = String(options.dateTo || "").trim();
  const loadAllModels = Boolean(options.loadAllModels);

  try {
    // 0. Lấy danh sách toàn bộ Model Code nhanh và nhẹ (chỉ lấy cột model_code)
    const allModelsRaw = fetchAllSupabaseRows_("cpd_requirement", "model_code", "model_code.asc");
    const allModelCodes = new Set();
    allModelsRaw.forEach(function(r) {
      const m = String(r.model_code || "").trim().toUpperCase();
      if (m) allModelCodes.add(m);
    });
    const sortedModelList = Array.from(allModelCodes).sort();

    // Xác định Model Code mục tiêu cần nạp dữ liệu chi tiết
    let targetModel = "";
    if (modelFilter && modelFilter !== "ALL") {
      targetModel = modelFilter.toUpperCase();
    } else if (!loadAllModels && sortedModelList.length > 0) {
      targetModel = sortedModelList[0];
    }

    // 1. Đọc CPD_REQUIREMENT từ Supabase Cloud (phân trang đầy đủ; nếu không loadAllModels thì lọc theo targetModel)
    const reqFilter = (!loadAllModels && targetModel) ? ("model_code=eq." + encodeURIComponent(targetModel)) : "";
    const reqList = fetchAllSupabaseRows_("cpd_requirement", "*", "id.asc", reqFilter);

    // 2. Lookup Map từ CPD_ORDER_REQUEST để fallback SEPARATOR và FIXED_ETD nếu cần
    const orderReqMap = new Map();
    try {
      const oReqFilter = (!loadAllModels && targetModel) ? ("model_code=eq." + encodeURIComponent(targetModel)) : "";
      const oReqList = fetchAllSupabaseRows_("cpd_order_request", "order_req_id,model_code,pantone_code,separator,fixed_etd", "id.asc", oReqFilter);
      oReqList.forEach(function(oRow) {
        const oId = String(oRow.order_req_id || "").trim();
        const oM = String(oRow.model_code || "").trim();
        const oP = String(oRow.pantone_code || "").trim();
        const oS = String(oRow.separator || "").trim();
        const oE = formatCpDate_(oRow.fixed_etd);
        const info = { separator: oS, fixedEtd: oE };
        if (oId) orderReqMap.set(oId.toUpperCase(), info);
        if (oM && oP) {
          const mpK = (oM + "__" + oP).toUpperCase();
          if (!orderReqMap.has(mpK) || (oS && !orderReqMap.get(mpK).separator)) {
            orderReqMap.set(mpK, info);
          }
        }
      });
    } catch(eOReq) {
      Logger.log("getCpProductionData oReq lookup error: " + eOReq.message);
    }

    // 3. Đọc Stage
    const stageMap = getCpPlanningStageMap_();

    // 4. Đọc Nhật ký sản xuất CP_PRODUCTION từ Supabase Cloud (lọc theo targetModel nếu có)
    const prodFilter = (!loadAllModels && targetModel) ? ("model_code=eq." + encodeURIComponent(targetModel)) : "";
    const prodList = fetchAllSupabaseRows_("cp_production", "*", "id.asc", prodFilter);

    // Map nhật ký sản xuất theo tổ hợp (SlipNo + ModelCode + PantoneCode + Separator)
    const prodMap = new Map();
    const prodByModelPantoneMap = new Map();

    prodList.forEach(function(row, idx) {
      const slipVal = String(row.slip_no || "").trim();
      const mVal = String(row.model_code || "").trim();
      const pVal = String(row.pantone_code || "").trim();
      const sepVal = String(row.separator || "").trim();

      if (!slipVal && !mVal) return;

      const bM = Number(row.batch_m_qty) || 0;
      const bL = Number(row.batch_l_qty) || 0;
      const bS = Number(row.batch_s_qty) || 0;
      const wM = Number(row.weight_m_kg) || 0;
      const wL = Number(row.weight_l_kg) || 0;
      const wS = Number(row.weight_s_kg) || 0;
      const totB = Number(row.total_batch_qty) || (bM + bL + bS);
      const totW = Number(row.total_weight_kg) || (wM + wL + wS);

      const item = {
        recordId: String(row.record_id || ("CP-" + (row.id || idx))).trim(),
        slipNo: slipVal,
        modelCode: mVal,
        pantoneCode: pVal,
        separator: sepVal,
        planId: String(row.plan_id || "").trim(),
        prodDate: formatCpDate_(row.prod_date),
        shift: String(row.shift || "Ca A").trim(),
        machineId: String(row.machine_id || "").trim(),
        machineName: String(row.machine_name || "-").trim(),
        batchM: bM,
        batchL: bL,
        batchS: bS,
        weightM: Math.round(wM * 10) / 10,
        weightL: Math.round(wL * 10) / 10,
        weightS: Math.round(wS * 10) / 10,
        totalBatches: totB,
        totalWeight: Math.round(totW * 10) / 10,
        totalKg: Math.round(totW * 10) / 10,
        note: String(row.note || "").trim(),
        createdBy: String(row.created_by || "").trim()
      };

      if (slipVal) {
        const fullKey = makeCpOrderMatchKey_(slipVal, mVal, pVal, sepVal);
        const simpleKey = (slipVal + "__" + mVal + "__" + pVal).toUpperCase();
        const slipKey = slipVal.toUpperCase();

        if (!prodMap.has(fullKey)) prodMap.set(fullKey, []);
        prodMap.get(fullKey).push(item);

        if (simpleKey !== fullKey) {
          if (!prodMap.has(simpleKey)) prodMap.set(simpleKey, []);
          prodMap.get(simpleKey).push(item);
        }

        if (!mVal) {
          if (!prodMap.has(slipKey)) prodMap.set(slipKey, []);
          prodMap.get(slipKey).push(item);
        }
      }

      if (mVal && pVal) {
        const mpKey = (mVal + "__" + pVal).toUpperCase();
        if (!prodByModelPantoneMap.has(mpKey)) prodByModelPantoneMap.set(mpKey, []);
        prodByModelPantoneMap.get(mpKey).push(item);
      }
    });

    // 5. Gom nhóm đơn hàng từ CPD_REQUIREMENT
    const modelGroupsMap = new Map();

    let kpiTotalOrders = 0;
    let kpiPrdCount = 0;
    let kpiClsCount = 0;
    let kpiOrderMKg = 0;
    let kpiOrderLKg = 0;
    let kpiOrderSKg = 0;
    let kpiOrderTotalKg = 0;
    let kpiProdBatchesM = 0;
    let kpiProdBatchesL = 0;
    let kpiProdBatchesS = 0;
    let kpiProdTotalBatches = 0;
    let kpiProdMKg = 0;
    let kpiProdLKg = 0;
    let kpiProdSKg = 0;
    let kpiProdTotalKg = 0;
    let kpiRemainMKg = 0;
    let kpiRemainLKg = 0;
    let kpiRemainSKg = 0;
    let kpiRemainTotalKg = 0;

    reqList.forEach(function(r) {
      const calcId = String(r.req_calc_id || "").trim();
      const slipNo = String(r.slip_no || calcId || "").trim();
      const modelCode = String(r.model_code || "").trim().toUpperCase();
      if (!modelCode && !slipNo) return;

      allModelCodes.add(modelCode);

      const pantoneCode = String(r.pantone_code || "").trim();
      let separator = String(r.separator || "").trim();
      const regDate = formatCpDate_(r.reg_date);
      let fixedEtd = formatCpDate_(r.fixed_etd);
      const cpEtd = formatCpDate_(r.cp_etd);
      const orderType = String(r.order_type || "Normal").trim();
      const odrBatch = String(r.odr_batch || "LAN 1").trim();
      const totalPrs = Number(r.total_prs) || 0;
      const reqMaterialKg = Number(r.req_material_kg) || 0;

      // Fallback separator & fixedEtd nếu trống
      if (!separator && slipNo && orderReqMap.has(slipNo.toUpperCase())) {
        separator = orderReqMap.get(slipNo.toUpperCase()).separator || "";
      }
      if (!separator && modelCode && pantoneCode) {
        const mpK = (modelCode + "__" + pantoneCode).toUpperCase();
        if (orderReqMap.has(mpK)) {
          separator = orderReqMap.get(mpK).separator || "";
        }
      }

      if (!fixedEtd && slipNo && orderReqMap.has(slipNo.toUpperCase())) {
        fixedEtd = orderReqMap.get(slipNo.toUpperCase()).fixedEtd || "";
      }
      if (!fixedEtd && modelCode && pantoneCode) {
        const mpK = (modelCode + "__" + pantoneCode).toUpperCase();
        if (orderReqMap.has(mpK)) {
          fixedEtd = orderReqMap.get(mpK).fixedEtd || "";
        }
      }
      if (!fixedEtd && cpEtd) {
        fixedEtd = cpEtd;
      }

      // Khối lượng net M / net L / net S
      let netMKg = Number(r.net_m_kg) || 0;
      let netLKg = Number(r.net_l_kg) || 0;
      let netSKg = Number(r.net_s_kg) || 0;
      let netTotalKg = Number(r.net_total_kg) || 0;

      if (netTotalKg <= 0 && (netMKg > 0 || netLKg > 0 || netSKg > 0)) {
        netTotalKg = netMKg + netLKg + netSKg;
      } else if (netTotalKg <= 0 && reqMaterialKg > 0) {
        netTotalKg = reqMaterialKg;
      }

      if (netMKg <= 0 && netLKg <= 0 && netSKg <= 0 && netTotalKg > 0) {
        if (String(r.order_type || "").toUpperCase() === "M") {
          netMKg = Math.round(netTotalKg * 10) / 10;
        } else {
          const bL = Number(r.blend_l) || 0;
          const bS = Number(r.blend_s) || 0;
          if (bL > 0 || bS > 0) {
            const sumB = (bL + bS) || 1;
            netLKg = Math.round((netTotalKg * (bL / sumB)) * 10) / 10;
            netSKg = Math.round((netTotalKg - netLKg) * 10) / 10;
          } else {
            netLKg = Math.round((netTotalKg / 2) * 10) / 10;
            netSKg = Math.round((netTotalKg - netLKg) * 10) / 10;
          }
        }
      }

      const cpdStatus = String(r.status || "").trim().toUpperCase();
      const isCompleted = (cpdStatus === "COMPLETED");

      const stageInfo = stageMap.get(slipNo.toUpperCase()) || { stage: "PRD" };
      let currentStage = (typeof stageInfo === "string" ? stageInfo : stageInfo.stage) || "PRD";
      if (isCompleted) {
        currentStage = "CLS";
      }

      // Lọc theo Model
      if (targetModel && modelCode !== targetModel) {
        return;
      }

      // Lọc theo Stage
      if (stageFilter !== "ALL" && currentStage !== stageFilter) {
        return;
      }

      // Lọc theo Text Search
      if (search) {
        const matchText = (slipNo + " " + modelCode + " " + pantoneCode + " " + separator + " " + odrBatch).toLowerCase();
        if (matchText.indexOf(search) === -1) return;
      }

      // Tìm bản ghi sản xuất
      const fullOrdKey = makeCpOrderMatchKey_(slipNo, modelCode, pantoneCode, separator);
      const simpleOrdKey = (slipNo + "__" + modelCode + "__" + pantoneCode).toUpperCase();
      const slipKey = slipNo.toUpperCase();
      const prodEntries = prodMap.get(fullOrdKey) || prodMap.get(simpleOrdKey) || (slipKey ? prodMap.get(slipKey) : []) || [];

      let sumProdM = 0;
      let sumProdL = 0;
      let sumProdS = 0;
      let sumWeightM = 0;
      let sumWeightL = 0;
      let sumWeightS = 0;

      if (isCompleted) {
        // Đơn đã COMPLETED: PRODUCED (KG) bằng đúng số lượng ORDERED (KG)
        sumWeightM = netMKg;
        sumWeightL = netLKg;
        sumWeightS = netSKg;
        sumProdM = netMKg > 0 ? (netMKg >= 50 ? Math.round(netMKg / 50) : 1) : 0;
        sumProdL = netLKg > 0 ? (netLKg >= 70 ? Math.round(netLKg / 70) : 1) : 0;
        sumProdS = netSKg > 0 ? (netSKg >= 35 ? Math.round(netSKg / 35) : 1) : 0;
      } else {
        // Đơn <> 'COMPLETED': tính tổng thực tế từ nhật ký CP_PRODUCTION y như cũ
        prodEntries.forEach(function(p) {
          sumProdM += (Number(p.batchM) || 0);
          sumProdL += (Number(p.batchL) || 0);
          sumProdS += (Number(p.batchS) || 0);
          sumWeightM += (Number(p.weightM) || 0);
          sumWeightL += (Number(p.weightL) || 0);
          sumWeightS += (Number(p.weightS) || 0);
        });
      }

      const sumProdTotalBatches = sumProdM + sumProdL + sumProdS;
      const sumProdTotalKg = isCompleted ? netTotalKg : Math.round((sumWeightM + sumWeightL + sumWeightS) * 10) / 10;

      const remainWeightM = isCompleted ? 0 : Math.max(0, Math.round((netMKg - sumWeightM) * 10) / 10);
      const remainWeightL = isCompleted ? 0 : Math.max(0, Math.round((netLKg - sumWeightL) * 10) / 10);
      const remainWeightS = isCompleted ? 0 : Math.max(0, Math.round((netSKg - sumWeightS) * 10) / 10);
      const remainTotalKg = isCompleted ? 0 : Math.max(0, Math.round((netTotalKg - sumProdTotalKg) * 10) / 10);

      kpiTotalOrders++;
      if (currentStage === "PRD") kpiPrdCount++; else kpiClsCount++;

      kpiOrderMKg += netMKg;
      kpiOrderLKg += netLKg;
      kpiOrderSKg += netSKg;
      kpiOrderTotalKg += netTotalKg;

      kpiProdBatchesM += sumProdM;
      kpiProdBatchesL += sumProdL;
      kpiProdBatchesS += sumProdS;
      kpiProdTotalBatches += sumProdTotalBatches;
      kpiProdMKg += sumWeightM;
      kpiProdLKg += sumWeightL;
      kpiProdSKg += sumWeightS;
      kpiProdTotalKg += sumProdTotalKg;

      kpiRemainMKg += remainWeightM;
      kpiRemainLKg += remainWeightL;
      kpiRemainSKg += remainWeightS;
      kpiRemainTotalKg += remainTotalKg;

      const orderItem = {
        slipNo: slipNo,
        calcId: calcId,
        regDate: regDate,
        modelCode: modelCode,
        pantoneCode: pantoneCode,
        separator: separator,
        fixedEtd: fixedEtd,
        cpEtd: cpEtd,
        orderType: orderType,
        odrBatch: odrBatch,
        totalPrs: totalPrs,
        stage: currentStage,
        status: cpdStatus,
        isCompleted: isCompleted,
        order: {
          weightM: Math.round(netMKg * 10) / 10,
          weightL: Math.round(netLKg * 10) / 10,
          weightS: Math.round(netSKg * 10) / 10,
          totalKg: Math.round(netTotalKg * 10) / 10
        },
        prods: prodEntries,
        prodTotal: {
          batchM: sumProdM,
          batchL: sumProdL,
          batchS: sumProdS,
          totalBatches: sumProdTotalBatches,
          weightM: Math.round(sumWeightM * 10) / 10,
          weightL: Math.round(sumWeightL * 10) / 10,
          weightS: Math.round(sumWeightS * 10) / 10,
          totalKg: sumProdTotalKg
        },
        remain: {
          weightM: remainWeightM,
          weightL: remainWeightL,
          weightS: remainWeightS,
          totalKg: remainTotalKg
        }
      };

      if (!modelGroupsMap.has(modelCode)) {
        modelGroupsMap.set(modelCode, []);
      }
      modelGroupsMap.get(modelCode).push(orderItem);
    });

    // Gom nhóm theo Model -> Pantone Code
    const groups = [];
    modelGroupsMap.forEach(function(items, mCode) {
      const pantoneMap = new Map();

      items.forEach(function(orderItem) {
        const pKey = (orderItem.pantoneCode || 'N/A').toUpperCase() + '__' + (orderItem.separator || '').toUpperCase();
        if (!pantoneMap.has(pKey)) {
          pantoneMap.set(pKey, {
            pantoneKey: pKey,
            modelCode: mCode,
            pantoneCode: orderItem.pantoneCode || '-',
            separator: orderItem.separator || '',
            orders: [],
            items: [],
            orderTotal: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
            prodTotal: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0, batchM: 0, batchL: 0, batchS: 0, totalBatches: 0 },
            remainTotal: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
            stage: 'CLS',
            prods: []
          });
        }
        const pg = pantoneMap.get(pKey);
        pg.orders.push(orderItem);
        pg.items.push(orderItem);

        pg.orderTotal.weightM += orderItem.order.weightM;
        pg.orderTotal.weightL += orderItem.order.weightL;
        pg.orderTotal.weightS += orderItem.order.weightS;
        pg.orderTotal.totalKg += orderItem.order.totalKg;

        pg.prodTotal.weightM += orderItem.prodTotal.weightM;
        pg.prodTotal.weightL += orderItem.prodTotal.weightL;
        pg.prodTotal.weightS += orderItem.prodTotal.weightS;
        pg.prodTotal.totalKg += orderItem.prodTotal.totalKg;
        pg.prodTotal.batchM += orderItem.prodTotal.batchM;
        pg.prodTotal.batchL += orderItem.prodTotal.batchL;
        pg.prodTotal.batchS += orderItem.prodTotal.batchS;
        pg.prodTotal.totalBatches += orderItem.prodTotal.totalBatches;

        pg.remainTotal.weightM += orderItem.remain.weightM;
        pg.remainTotal.weightL += orderItem.remain.weightL;
        pg.remainTotal.weightS += orderItem.remain.weightS;
        pg.remainTotal.totalKg += orderItem.remain.totalKg;

        if (orderItem.stage === 'PRD') {
          pg.stage = 'PRD';
        }

        if (orderItem.prods && orderItem.prods.length > 0) {
          orderItem.prods.forEach(function(p) {
            pg.prods.push(p);
          });
        }
      });

      const pantoneGroups = Array.from(pantoneMap.values());
      pantoneGroups.forEach(function(pg) {
        // Bổ sung các bản ghi sản xuất theo Model & Pantone nếu chưa có
        const mpKey = (mCode + "__" + (pg.pantoneCode || "")).toUpperCase();
        const extraProds = prodByModelPantoneMap.get(mpKey) || [];
        extraProds.forEach(function(xp) {
          if (!pg.prods.some(function(p) { return p.recordId === xp.recordId; })) {
            pg.prods.push(xp);
            pg.prodTotal.weightM += (xp.weightM || 0);
            pg.prodTotal.weightL += xp.weightL;
            pg.prodTotal.weightS += xp.weightS;
            pg.prodTotal.totalKg += xp.totalWeight;
            pg.prodTotal.batchM += (xp.batchM || 0);
            pg.prodTotal.batchL += xp.batchL;
            pg.prodTotal.batchS += xp.batchS;
            pg.prodTotal.totalBatches += xp.totalBatches;
          }
        });

        pg.orderTotal.weightM = Math.round(pg.orderTotal.weightM * 10) / 10;
        pg.orderTotal.weightL = Math.round(pg.orderTotal.weightL * 10) / 10;
        pg.orderTotal.weightS = Math.round(pg.orderTotal.weightS * 10) / 10;
        pg.orderTotal.totalKg = Math.round(pg.orderTotal.totalKg * 10) / 10;
        pg.prodTotal.weightM = Math.round(pg.prodTotal.weightM * 10) / 10;
        pg.prodTotal.weightL = Math.round(pg.prodTotal.weightL * 10) / 10;
        pg.prodTotal.weightS = Math.round(pg.prodTotal.weightS * 10) / 10;
        pg.prodTotal.totalKg = Math.round(pg.prodTotal.totalKg * 10) / 10;
        pg.remainTotal.weightM = Math.max(0, Math.round((pg.orderTotal.weightM - pg.prodTotal.weightM) * 10) / 10);
        pg.remainTotal.weightL = Math.max(0, Math.round((pg.orderTotal.weightL - pg.prodTotal.weightL) * 10) / 10);
        pg.remainTotal.weightS = Math.max(0, Math.round((pg.orderTotal.weightS - pg.prodTotal.weightS) * 10) / 10);
        pg.remainTotal.totalKg = Math.max(0, Math.round((pg.orderTotal.totalKg - pg.prodTotal.totalKg) * 10) / 10);

        // Sắp xếp đơn con theo Fixed ETD
        pg.orders.sort(function(a, b) {
          return parseCpEtdTimestamp_(a.fixedEtd || a.cpEtd) - parseCpEtdTimestamp_(b.fixedEtd || b.cpEtd);
        });

        // Lọc trùng bản ghi sản xuất và sắp xếp mới nhất lên đầu
        const seenRec = new Set();
        const uniqueProds = [];
        pg.prods.forEach(function(p) {
          if (!seenRec.has(p.recordId)) {
            seenRec.add(p.recordId);
            uniqueProds.push(p);
          }
        });
        uniqueProds.sort(function(a, b) {
          return String(b.recordId || "").localeCompare(String(a.recordId || ""));
        });
        pg.prods = uniqueProds;

        // Tính sản lượng theo Ca A và Ca B
        let caAWeight = 0;
        let caBWeight = 0;
        pg.prods.forEach(function(p) {
          const w = (Number(p.totalWeight) || (Number(p.weightM || 0) + Number(p.weightL || 0) + Number(p.weightS || 0)) || 0);
          const s = String(p.shift || "").trim().toUpperCase();
          if (s === "CA B" || s.indexOf("B") !== -1) {
            caBWeight += w;
          } else {
            caAWeight += w;
          }
        });
        pg.prodCaA = Math.round(caAWeight * 10) / 10;
        pg.prodCaB = Math.round(caBWeight * 10) / 10;

        // Trường phẳng thuận tiện cho giao diện
        pg.orderTotalKg = pg.orderTotal.totalKg;
        pg.totalOrderedKg = pg.orderTotal.totalKg;
        pg.orderWeightM = pg.orderTotal.weightM;
        pg.orderWeightL = pg.orderTotal.weightL;
        pg.orderWeightS = pg.orderTotal.weightS;
        pg.prodTotalKg = pg.prodTotal.totalKg;
        pg.totalProducedKg = pg.prodTotal.totalKg;
        pg.prodTotalM = pg.prodTotal.weightM;
        pg.prodTotalL = pg.prodTotal.weightL;
        pg.prodTotalS = pg.prodTotal.weightS;
        pg.remainTotalKg = pg.remainTotal.totalKg;
        pg.totalRemainKg = pg.remainTotal.totalKg;
        pg.remainWeightM = pg.remainTotal.weightM;
        pg.remainWeightL = pg.remainTotal.weightL;
        pg.remainWeightS = pg.remainTotal.weightS;

        const ordKg = pg.orderTotal.totalKg || 0;
        const prdKg = pg.prodTotal.totalKg || 0;
        pg.completionRate = ordKg > 0 ? Math.min(100, Math.round((prdKg / ordKg) * 100)) : (prdKg > 0 ? 100 : 0);
      });

      pantoneGroups.sort(function(a, b) { return a.pantoneCode.localeCompare(b.pantoneCode); });

      let mOrderTotalKg = 0;
      let mProdTotalKg = 0;
      let mProdTotalM = 0;
      let mProdTotalL = 0;
      let mProdTotalS = 0;
      let mRemainTotalKg = 0;
      let mProdCaA = 0;
      let mProdCaB = 0;
      pantoneGroups.forEach(function(pg) {
        mOrderTotalKg += (pg.orderTotalKg || 0);
        mProdTotalKg += (pg.prodTotalKg || 0);
        mProdTotalM += (pg.prodTotalM || 0);
        mProdTotalL += (pg.prodTotalL || 0);
        mProdTotalS += (pg.prodTotalS || 0);
        mRemainTotalKg += (pg.remainTotalKg || 0);
        mProdCaA += (pg.prodCaA || 0);
        mProdCaB += (pg.prodCaB || 0);
      });

      groups.push({
        modelCode: mCode,
        pantoneGroups: pantoneGroups,
        items: items,
        orders: items,
        orderTotalKg: Math.round(mOrderTotalKg * 10) / 10,
        totalOrderedKg: Math.round(mOrderTotalKg * 10) / 10,
        prodTotalKg: Math.round(mProdTotalKg * 10) / 10,
        totalProducedKg: Math.round(mProdTotalKg * 10) / 10,
        prodTotalM: Math.round(mProdTotalM * 10) / 10,
        prodTotalL: Math.round(mProdTotalL * 10) / 10,
        prodTotalS: Math.round(mProdTotalS * 10) / 10,
        remainTotalKg: Math.round(mRemainTotalKg * 10) / 10,
        totalRemainKg: Math.round(mRemainTotalKg * 10) / 10,
        prodCaA: Math.round(mProdCaA * 10) / 10,
        prodCaB: Math.round(mProdCaB * 10) / 10,
        completionRate: mOrderTotalKg > 0 ? Math.min(100, Math.round((mProdTotalKg / mOrderTotalKg) * 100)) : 0
      });
    });

    groups.sort(function(a, b) { return a.modelCode.localeCompare(b.modelCode); });

    // Gom toàn bộ pantoneGroups phẳng
    const allPantoneGroups = [];
    groups.forEach(function(g) {
      if (g.pantoneGroups && g.pantoneGroups.length > 0) {
        g.pantoneGroups.forEach(function(pg) {
          allPantoneGroups.push(pg);
        });
      }
    });

    const completionRate = kpiOrderTotalKg > 0 ? Math.min(100, Math.round((kpiProdTotalKg / kpiOrderTotalKg) * 100)) : 0;

    const summary = {
      totalModels: allModelCodes.size,
      totalOrders: kpiTotalOrders,
      totalSlips: kpiTotalOrders,
      prdCount: kpiPrdCount,
      clsCount: kpiClsCount,
      prdSlips: kpiPrdCount,
      clsSlips: kpiClsCount,
      orderMKg: Math.round(kpiOrderMKg * 10) / 10,
      orderLKg: Math.round(kpiOrderLKg * 10) / 10,
      orderSKg: Math.round(kpiOrderSKg * 10) / 10,
      orderTotalKg: Math.round(kpiOrderTotalKg * 10) / 10,
      totalOrderedKg: Math.round(kpiOrderTotalKg * 10) / 10,
      orderedM: Math.round(kpiOrderMKg * 10) / 10,
      orderedL: Math.round(kpiOrderLKg * 10) / 10,
      orderedS: Math.round(kpiOrderSKg * 10) / 10,
      prodBatchesM: kpiProdBatchesM,
      prodBatchesL: kpiProdBatchesL,
      prodBatchesS: kpiProdBatchesS,
      prodTotalBatches: kpiProdTotalBatches,
      prodMKg: Math.round(kpiProdMKg * 10) / 10,
      prodLKg: Math.round(kpiProdLKg * 10) / 10,
      prodSKg: Math.round(kpiProdSKg * 10) / 10,
      prodTotalKg: Math.round(kpiProdTotalKg * 10) / 10,
      producedM: Math.round(kpiProdMKg * 10) / 10,
      producedL: Math.round(kpiProdLKg * 10) / 10,
      producedS: Math.round(kpiProdSKg * 10) / 10,
      totalProducedKg: Math.round(kpiProdTotalKg * 10) / 10,
      remainMKg: Math.round(kpiRemainMKg * 10) / 10,
      remainLKg: Math.round(kpiRemainLKg * 10) / 10,
      remainSKg: Math.round(kpiRemainSKg * 10) / 10,
      remainTotalKg: Math.round(kpiRemainTotalKg * 10) / 10,
      remainM: Math.round(kpiRemainMKg * 10) / 10,
      remainL: Math.round(kpiRemainLKg * 10) / 10,
      remainS: Math.round(kpiRemainSKg * 10) / 10,
      totalRemainKg: Math.round(kpiRemainTotalKg * 10) / 10,
      completionRate: completionRate,
      rate: completionRate
    };

    const modelTabs = Array.from(allModelCodes).sort().map(function(m) {
      const grp = groups.find(function(g) { return g.modelCode === m; });
      return {
        modelCode: m,
        count: grp ? grp.pantoneGroups.length : 0,
        isActive: (m === targetModel)
      };
    });

    return {
      status: true,
      source: "supabase",
      data: {
        activeModel: targetModel,
        summary: summary,
        modelTabs: modelTabs,
        groups: groups,
        allPantoneGroups: allPantoneGroups,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getCpProductionData Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải tiến độ sản xuất từ Supabase: " + err.message };
  }
}

/**
 * ============================================================
 * 4. GHI NHẬN CA SẢN XUẤT (LƯU SẢN XUẤT HÀNG NGÀY) - 100% SUPABASE
 * ============================================================
 */
function saveCpDailyProduction(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payload) {
    return { status: false, message: "Dữ liệu sản xuất không hợp lệ." };
  }

  const modelCode = String(payload.modelCode || "").trim().toUpperCase();
  const pantoneCode = String(payload.pantoneCode || "").trim();
  const separator = String(payload.separator || "").trim();
  if (!modelCode && !payload.slipNo) {
    return { status: false, message: "Vui lòng chọn Model Code và Pantone Code." };
  }

  const weightM = Number(payload.weightM) || 0;
  const weightL = Number(payload.weightL) || 0;
  const weightS = Number(payload.weightS) || 0;
  if (weightM <= 0 && weightL <= 0 && weightS <= 0) {
    return { status: false, message: "Vui lòng nhập khối lượng sản xuất (Size M, Size L hoặc Size S > 0 kg)." };
  }

  const prodDate = formatCpdIsoDate_(payload.prodDate || new Date());
  const shift = String(payload.shift || "Ca A").trim();
  const machineId = String(payload.machineId || "").trim();
  const machineName = String(payload.machineName || "-").trim();
  const note = String(payload.note || "").trim();
  const creator = (session.user && session.user.fullName) || (session.user && session.user.username) || "User";

  try {
    // 1. Đọc dữ liệu từ Supabase Cloud với phân trang đầy đủ (tránh giới hạn 1000 dòng của PostgREST)
    const reqList = fetchAllSupabaseRows_("cpd_requirement", "*", "id.asc");
    const prodList = fetchAllSupabaseRows_("cp_production", "*", "id.asc");
    const planList = fetchAllSupabaseRows_("cp_production_plan", "*", "id.asc");

    // 2. Map nhật ký sản xuất đã ghi nhận
    const slipProdMMap = new Map();
    const slipProdLMap = new Map();
    const slipProdSMap = new Map();
    prodList.forEach(function(row) {
      const sVal = String(row.slip_no || "").trim();
      if (!sVal || sVal === "-") return;
      const mVal = String(row.model_code || "").trim();
      const pVal = String(row.pantone_code || "").trim();
      const sepVal = String(row.separator || "").trim();
      const key = makeCpOrderMatchKey_(sVal, mVal, pVal, sepVal);
      const wM = Number(row.weight_m_kg) || 0;
      const wL = Number(row.weight_l_kg) || 0;
      const wS = Number(row.weight_s_kg) || 0;
      slipProdMMap.set(key, (slipProdMMap.get(key) || 0) + wM);
      slipProdLMap.set(key, (slipProdLMap.get(key) || 0) + wL);
      slipProdSMap.set(key, (slipProdSMap.get(key) || 0) + wS);
    });

    const stageMap = getCpPlanningStageMap_();

    // 3. Chuẩn bị Map ưu tiên theo Kế hoạch sản xuất Planning (cp_production_plan)
    const normTargetM = normCpStr_(modelCode);
    const normTargetP = normCpStr_(pantoneCode);
    const normTargetS = normCpStr_(separator);

    const planOrderMap = new Map();
    planList.forEach(function(p) {
      const pModel = normCpStr_(p.model_code);
      const pPantone = normCpStr_(p.pantone_code);
      if (pModel !== normTargetM) return;
      if (normTargetP && pPantone && pPantone !== normTargetP) return;

      const pStatus = String(p.status || "PLAN").trim().toUpperCase();
      if (pStatus === "DONE" || pStatus === "CANCEL") return;

      const slips = String(p.slip_nos || "").split(",");
      slips.forEach(function(s) {
        const sTrim = s.trim().toUpperCase();
        if (!sTrim || sTrim === "-") return;

        let score = 10;
        if (payload.planId && String(p.plan_id || "").trim() === String(payload.planId).trim()) {
          score = 1;
        } else if (p.plan_date === prodDate && p.shift === shift) {
          score = 2;
        } else {
          score = 5;
        }

        if (!planOrderMap.has(sTrim) || score < planOrderMap.get(sTrim).score) {
          planOrderMap.set(sTrim, {
            planId: String(p.plan_id || "").trim(),
            priority: Number(p.priority) || 1,
            score: score
          });
        }
      });
    });

    // 4. Thu thập các đơn hàng ứng cử viên còn tồn (remain > 0)
    const candidateOrders = [];

    reqList.forEach(function(row) {
      const sVal = String(row.slip_no || row.req_calc_id || "").trim();
      if (!sVal) return;
      const mVal = String(row.model_code || "").trim();
      const pVal = String(row.pantone_code || "").trim();
      const sepVal = String(row.separator || "").trim();

      if (normCpStr_(mVal) !== normTargetM) return;
      if (normTargetP && normCpStr_(pVal) !== normTargetP) return;
      if (normTargetS && normCpStr_(sepVal) !== normTargetS) return;

      const rStatus = String(row.status || "").trim().toUpperCase();
      if (rStatus === "COMPLETED") return;

      const stage = stageMap.get(sVal.toUpperCase()) || "PRD";
      if (stage === "CLS") return;

      // Tính net M, net L, net S chuẩn
      let netMKg = Number(row.net_m_kg) || 0;
      let netLKg = Number(row.net_l_kg) || 0;
      let netSKg = Number(row.net_s_kg) || 0;
      let netTotalKg = Number(row.net_total_kg) || 0;

      if (netTotalKg <= 0 && (netMKg > 0 || netLKg > 0 || netSKg > 0)) {
        netTotalKg = netMKg + netLKg + netSKg;
      } else if (netTotalKg <= 0 && Number(row.req_material_kg) > 0) {
        netTotalKg = Number(row.req_material_kg);
      }

      if (netMKg <= 0 && netLKg <= 0 && netSKg <= 0 && netTotalKg > 0) {
        if (String(row.order_type || "").toUpperCase() === "M") {
          netMKg = Math.round(netTotalKg * 10) / 10;
        } else {
          const bL = Number(row.blend_l) || 0;
          const bS = Number(row.blend_s) || 0;
          if (bL > 0 || bS > 0) {
            const sumB = (bL + bS) || 1;
            netLKg = Math.round((netTotalKg * (bL / sumB)) * 10) / 10;
            netSKg = Math.round((netTotalKg - netLKg) * 10) / 10;
          } else {
            netLKg = Math.round((netTotalKg / 2) * 10) / 10;
            netSKg = Math.round((netTotalKg - netLKg) * 10) / 10;
          }
        }
      }

      const orderKey = makeCpOrderMatchKey_(sVal, mVal, pVal, sepVal);
      const producedM = slipProdMMap.get(orderKey) || 0;
      const producedL = slipProdLMap.get(orderKey) || 0;
      const producedS = slipProdSMap.get(orderKey) || 0;

      const remainM = Math.max(0, Math.round((netMKg - producedM) * 10) / 10);
      const remainL = Math.max(0, Math.round((netLKg - producedL) * 10) / 10);
      const remainS = Math.max(0, Math.round((netSKg - producedS) * 10) / 10);

      if (remainM > 0 || remainL > 0 || remainS > 0) {
        const pInfo = planOrderMap.get(sVal.toUpperCase()) || null;
        candidateOrders.push({
          slipNo: sVal,
          calcId: String(row.req_calc_id || "").trim(),
          modelCode: mVal,
          pantoneCode: pVal,
          separator: sepVal,
          fixedEtd: formatCpDate_(row.fixed_etd),
          etdTs: parseCpEtdTimestamp_(row.fixed_etd),
          remainM: remainM,
          remainL: remainL,
          remainS: remainS,
          hasPlan: !!pInfo,
          planId: pInfo ? pInfo.planId : "",
          planScore: pInfo ? pInfo.score : 999,
          planPriority: pInfo ? pInfo.priority : 999
        });
      }
    });

    // 5. Sắp xếp thứ tự ưu tiên phân bổ:
    //    - Ưu tiên 1: Đơn nằm trong Kế hoạch sản xuất (planning)
    //    - Ưu tiên 2: Phân bổ theo số lượng remain còn lại của đơn với Fixed ETD tăng dần (ngày sớm nhất lên trước)
    candidateOrders.sort(function(a, b) {
      if (a.hasPlan !== b.hasPlan) {
        return a.hasPlan ? -1 : 1;
      }
      if (a.hasPlan && b.hasPlan) {
        if (a.planScore !== b.planScore) return a.planScore - b.planScore;
        if (a.planPriority !== b.planPriority) return a.planPriority - b.planPriority;
      }
      if (a.etdTs !== b.etdTs) {
        return a.etdTs - b.etdTs;
      }
      return a.slipNo.localeCompare(b.slipNo);
    });

    // 6. Phân bổ khối lượng sản xuất cho các đơn
    let remToAllocM = weightM;
    let remToAllocL = weightL;
    let remToAllocS = weightS;
    const allocatedSlips = [];
    const rowsToPost = [];

    const dateCompact = Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss");
    let recSeq = 1;

    for (let c of candidateOrders) {
      if (remToAllocM <= 0 && remToAllocL <= 0 && remToAllocS <= 0) break;

      let allocM = 0;
      let allocL = 0;
      let allocS = 0;

      if (remToAllocM > 0 && c.remainM > 0) {
        allocM = Math.min(remToAllocM, c.remainM);
        remToAllocM = roundUp1Decimal_(remToAllocM - allocM);
      }
      if (remToAllocL > 0 && c.remainL > 0) {
        allocL = Math.min(remToAllocL, c.remainL);
        remToAllocL = roundUp1Decimal_(remToAllocL - allocL);
      }
      if (remToAllocS > 0 && c.remainS > 0) {
        allocS = Math.min(remToAllocS, c.remainS);
        remToAllocS = roundUp1Decimal_(remToAllocS - allocS);
      }

      if (allocM > 0 || allocL > 0 || allocS > 0) {
        const bM = allocM > 0 ? (allocM >= 50 ? Math.round(allocM / 50) : 1) : 0;
        const bL = allocL > 0 ? (allocL >= 70 ? Math.round(allocL / 70) : 1) : 0;
        const bS = allocS > 0 ? (allocS >= 35 ? Math.round(allocS / 35) : 1) : 0;
        const totW = roundUp1Decimal_(allocM + allocL + allocS);
        const recId = "CP-REC-" + dateCompact + "-" + (recSeq++);

        rowsToPost.push({
          record_id: recId,
          slip_no: c.slipNo,
          plan_id: String(c.planId || payload.planId || "").trim(),
          prod_date: prodDate,
          shift: shift,
          machine_id: machineId,
          machine_name: machineName,
          model_code: c.modelCode,
          pantone_code: c.pantoneCode,
          separator: c.separator,
          batch_m_qty: bM,
          batch_l_qty: bL,
          batch_s_qty: bS,
          weight_m_kg: allocM,
          weight_l_kg: allocL,
          weight_s_kg: allocS,
          total_batch_qty: bM + bL + bS,
          total_weight_kg: totW,
          note: note,
          created_by: creator
        });

        allocatedSlips.push(c.slipNo);
      }
    }

    // Nếu vẫn còn dư khối lượng chưa phân bổ hết, lưu vào dòng unallocated
    if (remToAllocM > 0 || remToAllocL > 0 || remToAllocS > 0) {
      const bM = remToAllocM > 0 ? (remToAllocM >= 50 ? Math.round(remToAllocM / 50) : 1) : 0;
      const bL = remToAllocL > 0 ? (remToAllocL >= 70 ? Math.round(remToAllocL / 70) : 1) : 0;
      const bS = remToAllocS > 0 ? (remToAllocS >= 35 ? Math.round(remToAllocS / 35) : 1) : 0;
      const totW = roundUp1Decimal_(remToAllocM + remToAllocL + remToAllocS);
      const recId = "CP-REC-" + dateCompact + "-" + (recSeq++);

      rowsToPost.push({
        record_id: recId,
        slip_no: payload.slipNo || "-",
        plan_id: String(payload.planId || "").trim(),
        prod_date: prodDate,
        shift: shift,
        machine_id: machineId,
        machine_name: machineName,
        model_code: modelCode,
        pantone_code: pantoneCode,
        separator: separator,
        batch_m_qty: bM,
        batch_l_qty: bL,
        batch_s_qty: bS,
        weight_m_kg: remToAllocM,
        weight_l_kg: remToAllocL,
        weight_s_kg: remToAllocS,
        total_batch_qty: bM + bL + bS,
        total_weight_kg: totW,
        note: note + " (Dư ngoài kế hoạch)",
        created_by: creator
      });
    }

    if (rowsToPost.length > 0) {
      sendSupabaseBatchPost_("cp_production", rowsToPost, 100);

      // Đồng thời ghi nhận vào sổ giao dịch kho nguyên liệu (raw_material_transactions) kiểu INBOUND
      const targetPosition = String(payload.position || "Kho Thành Phẩm CP (D-WH)").trim() || "Kho Thành Phẩm CP (D-WH)";
      const fromPosition = "Xưởng CP (D)";
      const transRows = rowsToPost.map(function(r) {
        return {
          trans_code: "TX-IN-" + r.record_id.replace(/^CP-REC-/, ""),
          trans_type: "INBOUND",
          trans_date: r.prod_date,
          shift: r.shift,
          from_position: fromPosition,
          to_position: targetPosition,
          model_code: r.model_code,
          pantone_code: r.pantone_code,
          separator: r.separator || "",
          batch_m_qty: r.batch_m_qty || 0,
          batch_l_qty: r.batch_l_qty || 0,
          batch_s_qty: r.batch_s_qty || 0,
          total_batch_qty: r.total_batch_qty || 0,
          weight_m_kg: r.weight_m_kg || 0,
          weight_l_kg: r.weight_l_kg || 0,
          weight_s_kg: r.weight_s_kg || 0,
          total_weight_kg: r.total_weight_kg || 0,
          ref_type: "PRODUCTION",
          ref_id: r.record_id,
          slip_no: r.slip_no || "-",
          plan_id: r.plan_id || "",
          deliverer_name: r.created_by,
          receiver_name: targetPosition,
          status: "COMPLETED",
          note: r.note || "",
          created_by: creator
        };
      });
      try {
        sendSupabaseBatchPost_("raw_material_transactions", transRows, 100);
      } catch (txErr) {
        Logger.log("send raw_material_transactions error: " + txErr.message);
      }
    }

    return {
      status: true,
      message: "Ghi nhận sản xuất vào Supabase Cloud thành công: Size L: " + weightL + " kg, Size S: " + weightS + " kg! Đã tự động phân bổ cho " + allocatedSlips.length + " đơn hàng theo ETD (" + (allocatedSlips.join(", ") || "Không có đơn") + ").",
      allocatedOrdersCount: allocatedSlips.length
    };
  } catch (err) {
    Logger.log("saveCpDailyProduction Supabase error: " + err.message);
    return { status: false, message: "Lỗi lưu ca sản xuất vào Supabase: " + err.message };
  }
}

function deleteCpDailyProduction(sessionToken, recordId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!recordId) return { status: false, message: "Thiếu mã bản ghi." };

  try {
    supabaseFetch_("/rest/v1/cp_production?record_id=eq." + encodeURIComponent(recordId), {
      method: "delete"
    });
    try {
      supabaseFetch_("/rest/v1/raw_material_transactions?ref_id=eq." + encodeURIComponent(recordId), {
        method: "delete"
      });
    } catch (eTx) {
      Logger.log("delete raw_material_transactions error: " + eTx.message);
    }
    return { status: true, message: "Đã xóa bản ghi sản xuất trên Supabase Cloud thành công." };
  } catch (err) {
    Logger.log("deleteCpDailyProduction Supabase error: " + err.message);
    return { status: false, message: "Lỗi xóa bản ghi trên Supabase: " + err.message };
  }
}

function deleteCpProductionRecord(sessionToken, recordId) {
  return deleteCpDailyProduction(sessionToken, recordId);
}

/**
 * ============================================================
 * 5. KẾ HOẠCH SẢN XUẤT TỜ GẠCH (CP_PRODUCTION_PLAN) - 100% SUPABASE
 * ============================================================
 */
function getCpProductionPlanData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  options = options || {};
  const filterDate = options.filterDate ? formatCpDate_(options.filterDate) : "";
  const filterShift = options.filterShift || "ALL";

  try {
    const machineRes = getCpMachines(sessionToken);
    const machines = machineRes.status ? machineRes.data : [];

    const prodDataRes = getCpProductionData(sessionToken, { stageFilter: "PRD", modelFilter: "ALL", loadAllModels: true });
    const availableOrders = [];

    if (prodDataRes.status && prodDataRes.data && prodDataRes.data.groups) {
      prodDataRes.data.groups.forEach(function(g) {
        g.items.forEach(function(item) {
          if (item.isCompleted || item.status === "COMPLETED") return;
          if (item.remain.weightM > 0 || item.remain.weightL > 0 || item.remain.weightS > 0 || item.remain.totalKg > 0) {
            const etdDisplay = item.fixedEtd || item.cpEtd || "";
            availableOrders.push({
              slipNo: item.slipNo,
              calcId: item.calcId || "",
              modelCode: item.modelCode,
              pantoneCode: item.pantoneCode,
              separator: item.separator || "",
              status: item.status || "",
              isCompleted: item.isCompleted || false,
              regDate: item.regDate || "",
              fixedEtd: item.fixedEtd || "",
              cpEtd: item.cpEtd || "",
              etdStr: etdDisplay,
              orderWeightM: item.order.weightM,
              orderWeightL: item.order.weightL,
              orderWeightS: item.order.weightS,
              orderTotalKg: item.order.totalKg,
              totalNetKg: item.order.totalKg,
              netWeightM: item.order.weightM,
              netWeightL: item.order.weightL,
              netWeightS: item.order.weightS,
              prodBatchM: item.prodTotal.batchM,
              prodBatchL: item.prodTotal.batchL,
              prodBatchS: item.prodTotal.batchS,
              prodTotalBatches: item.prodTotal.totalBatches,
              prodWeightM: item.prodTotal.weightM,
              prodWeightL: item.prodTotal.weightL,
              prodWeightS: item.prodTotal.weightS,
              prodTotalKg: item.prodTotal.totalKg,
              totalProdKg: item.prodTotal.totalKg,
              remainWeightM: item.remain.weightM,
              remainWeightL: item.remain.weightL,
              remainWeightS: item.remain.weightS,
              remainTotalKg: item.remain.totalKg,
              totalRemainKg: item.remain.totalKg
            });
          }
        });
      });
    }

    availableOrders.sort(function(a, b) {
      const mA = String(a.modelCode || "").trim().toUpperCase();
      const mB = String(b.modelCode || "").trim().toUpperCase();
      if (mA !== mB) return mA.localeCompare(mB);

      const pA = String(a.pantoneCode || "").trim().toUpperCase();
      const pB = String(b.pantoneCode || "").trim().toUpperCase();
      if (pA !== pB) return pA.localeCompare(pB);

      return parseCpEtdTimestamp_(a.fixedEtd) - parseCpEtdTimestamp_(b.fixedEtd);
    });

    const planRows = (typeof fetchAllSupabaseRows_ === "function")
      ? fetchAllSupabaseRows_("cp_production_plan", "*", "id.asc")
      : (supabaseFetch_("/rest/v1/cp_production_plan?select=*&order=id.asc&limit=10000").json || []);
    const plans = [];

    if (planRows && Array.isArray(planRows)) {
      planRows.forEach(function(row) {
        const pId = String(row.plan_id || "").trim();
        if (!pId) return;

        const pDate = formatCpDate_(row.plan_date);
        const pShift = String(row.shift || "Ca A").trim();

        if (filterDate && pDate !== filterDate) return;
        if (filterShift !== "ALL" && pShift !== filterShift) return;

        const bM = Number(row.plan_batch_m) || 0;
        const bL = Number(row.plan_batch_l) || 0;
        const bS = Number(row.plan_batch_s) || 0;
        const bType = row.batch_type ? String(row.batch_type).trim().toUpperCase() : (bM > 0 ? "M" : (bL > 0 ? "L" : (bS > 0 ? "S" : "L")));
        const roundNo = Number(row.round_no) || 1;

        plans.push({
          planId: pId,
          planDate: pDate,
          shift: pShift,
          roundNo: roundNo,
          machineId: String(row.machine_id || "").trim(),
          machineName: String(row.machine_name || "").trim(),
          modelCode: String(row.model_code || "").trim(),
          pantoneCode: String(row.pantone_code || "").trim(),
          separator: String(row.separator || "").trim(),
          slipNos: String(row.slip_nos || "").trim(),
          fixedEtd: formatCpDate_(row.fixed_etd),
          batchType: bType,
          batchTypeName: bType === "M" ? "Size M" : (bType === "L" ? "Size L" : "Size S"),
          planBatchM: bM,
          planBatchL: bL,
          planBatchS: bS,
          planBatches: bType === "M" ? bM : (bType === "L" ? bL : bS),
          planWeightKg: Number(row.plan_weight_kg) || 0,
          priority: Number(row.priority) || 1,
          status: String(row.status || "PLAN").trim().toUpperCase(),
          note: String(row.note || "").trim(),
          createdAt: String(row.created_at || "").trim(),
          createdBy: String(row.created_by || "").trim()
        });
      });
    }

    // 4. Tạo modelTabs cho Planning view (Mỗi Model Code là 1 tab menu)
    const planModelMap = new Map();
    availableOrders.forEach(function(o) {
      if (o.modelCode) {
        if (!planModelMap.has(o.modelCode)) {
          planModelMap.set(o.modelCode, { modelCode: o.modelCode, count: 0, planCount: 0 });
        }
        planModelMap.get(o.modelCode).count++;
      }
    });
    plans.forEach(function(p) {
      if (p.modelCode) {
        if (!planModelMap.has(p.modelCode)) {
          planModelMap.set(p.modelCode, { modelCode: p.modelCode, count: 0, planCount: 0 });
        }
        planModelMap.get(p.modelCode).planCount++;
      }
    });
    const modelTabs = Array.from(planModelMap.values()).sort(function(a, b) {
      return a.modelCode.localeCompare(b.modelCode);
    });

    return {
      status: true,
      source: "supabase",
      data: {
        machines: machines,
        availableOrders: availableOrders,
        plans: plans,
        modelTabs: modelTabs,
        totalPlans: plans.length,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getCpProductionPlanData Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải kế hoạch tờ gạch từ Supabase: " + err.message };
  }
}

function saveCpProductionPlan(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payload || !payload.modelCode) {
    return { status: false, message: "Dữ liệu kế hoạch không hợp lệ. Vui lòng chọn Model." };
  }

  const planDate = formatCpdIsoDate_(payload.planDate || new Date());
  const shift = String(payload.shift || "Ca A").trim();
  const machineId = String(payload.machineId || "").trim();
  const machineName = String(payload.machineName || "-").trim();
  const modelCode = String(payload.modelCode).trim().toUpperCase();
  const pantoneCode = String(payload.pantoneCode || "").trim();
  const separator = String(payload.separator || "").trim();
  const batchType = String(payload.batchType || "L").toUpperCase();
  const note = String(payload.note || "").trim();
  const priority = Number(payload.priority) || 1;
  const user = (session.user && session.user.fullName) || (session.user && session.user.username) || "User";

  let orders = Array.isArray(payload.orders) ? payload.orders.slice() : (Array.isArray(payload.items) ? payload.items.slice() : []);
  if (orders.length === 0 && (payload.slips || payload.slipNos)) {
    const rawSlips = String(payload.slips || payload.slipNos || "").split(",").map(function(s) { return s.trim(); }).filter(Boolean);
    const divisor = (batchType === "M") ? 50 : ((batchType === "S") ? 35 : 70);
    const totKg = Number(payload.planWeightKg) || 0;
    const eachKg = rawSlips.length > 0 ? (totKg / rawSlips.length) : totKg;
    rawSlips.forEach(function(sl) {
      orders.push({
        slipNo: sl,
        fixedEtd: payload.fixedEtd || "",
        planBatches: Math.ceil(eachKg / divisor) || 1,
        planWeightKg: eachKg
      });
    });
  }

  if (orders.length === 0) {
    return { status: false, message: "Vui lòng chọn ít nhất 1 đơn hàng để lên kế hoạch." };
  }

  try {
    // 1. Tính toán Round No tiếp theo cho ca và ngày này
    const checkRes = supabaseFetch_("/rest/v1/cp_production_plan?select=round_no&plan_date=eq." + encodeURIComponent(planDate) + "&shift=eq." + encodeURIComponent(shift) + "&limit=1000");
    let maxRound = 0;
    if (checkRes && Array.isArray(checkRes.json)) {
      checkRes.json.forEach(function(r) {
        const rnd = Number(r.round_no) || 0;
        if (rnd > maxRound) maxRound = rnd;
      });
    }
    const nextRound = maxRound + 1;

    // 2. Chuẩn bị danh sách bản ghi lưu Supabase
    const dateCompact = Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss");
    const sbPlanRows = [];
    const savedPlanIds = [];

    orders.forEach(function(odr, idx) {
      const divisor = (batchType === "M") ? 50 : ((batchType === "S") ? 35 : 70);
      const weightKg = Number(odr.planWeightKg != null ? odr.planWeightKg : odr.weightKg) || 0;
      let planBatches = Number(odr.planBatches != null ? odr.planBatches : odr.batches) || 0;
      if (planBatches <= 0 && weightKg > 0) {
        planBatches = Math.ceil(weightKg / divisor);
      }
      if (planBatches <= 0) return;

      const pId = "CP-PLAN-" + dateCompact + "-" + ("0" + (idx + 1)).slice(-2);
      savedPlanIds.push(pId);

      const batchM = (batchType === "M") ? planBatches : 0;
      const batchL = (batchType === "L") ? planBatches : 0;
      const batchS = (batchType === "S") ? planBatches : 0;
      const finalWeightKg = weightKg > 0 ? weightKg : (planBatches * divisor);
      const fixedEtd = formatCpdIsoDate_(odr.fixedEtd || payload.fixedEtd || "");

      sbPlanRows.push({
        plan_id: pId,
        plan_date: planDate,
        shift: shift,
        round_no: nextRound,
        machine_id: machineId,
        machine_name: machineName,
        model_code: modelCode,
        pantone_code: pantoneCode,
        separator: separator,
        slip_nos: String(odr.slipNo || "-").trim(),
        fixed_etd: fixedEtd,
        batch_type: batchType,
        plan_batch_m: batchM,
        plan_batch_l: batchL,
        plan_batch_s: batchS,
        plan_weight_kg: finalWeightKg,
        priority: priority,
        status: "PLAN",
        note: note,
        created_by: user
      });
    });

    if (sbPlanRows.length === 0) {
      return { status: false, message: "Số mẻ lập kế hoạch phải lớn hơn 0." };
    }

    sendSupabaseBatchPost_("cp_production_plan", sbPlanRows, 100);

    return {
      status: true,
      message: "Lập kế hoạch thành công! Đã lưu chi tiết " + sbPlanRows.length + " dòng vào Supabase Cloud (" + (batchType === "M" ? "SIZE M" : (batchType === "L" ? "SIZE L" : "SIZE S")) + ").",
      planId: savedPlanIds[0],
      planIds: savedPlanIds
    };
  } catch (err) {
    Logger.log("saveCpProductionPlan Supabase error: " + err.message);
    return { status: false, message: "Lỗi lưu tờ gạch vào Supabase: " + err.message };
  }
}

function deleteCpProductionPlan(sessionToken, planId) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!planId) return { status: false, message: "Thiếu mã tờ gạch." };

  try {
    supabaseFetch_("/rest/v1/cp_production_plan?plan_id=eq." + encodeURIComponent(planId), {
      method: "delete"
    });
    return { status: true, message: "Đã xóa kế hoạch tờ gạch trên Supabase Cloud thành công." };
  } catch (err) {
    Logger.log("deleteCpProductionPlan Supabase error: " + err.message);
    return { status: false, message: "Lỗi xóa tờ gạch trên Supabase: " + err.message };
  }
}

/**
 * ============================================================
 * 6. THEO DÕI THỰC HIỆN KẾ HOẠCH (CP PRODUCTION INFO) - 100% SUPABASE
 * ============================================================
 */
function getCpProductionInfoData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  options = options || {};
  const filterDate = options.filterDate ? formatCpDate_(options.filterDate) : "";
  const filterModel = options.filterModel ? String(options.filterModel).trim().toUpperCase() : "ALL";
  const filterPantone = options.filterPantone ? String(options.filterPantone).trim().toUpperCase() : "ALL";
  const filterShift = options.filterShift ? String(options.filterShift).trim() : "ALL";
  const search = options.search ? String(options.search).trim().toLowerCase() : "";

  try {
    const summaryMap = new Map();
    const records = [];

    const grandTotal = {
      shiftA: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
      shiftB: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
      totalDay: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 }
    };

    // 1. Đọc dữ liệu từ Supabase Cloud dùng fetchAllSupabaseRows_ để không bị giới hạn 1000 dòng
    const planList = (typeof fetchAllSupabaseRows_ === "function")
      ? fetchAllSupabaseRows_("cp_production_plan", "*", "id.asc")
      : (supabaseFetch_("/rest/v1/cp_production_plan?select=*&order=id.asc&limit=10000").json || []);
    const prodList = (typeof fetchAllSupabaseRows_ === "function")
      ? fetchAllSupabaseRows_("cp_production", "*", "id.asc")
      : (supabaseFetch_("/rest/v1/cp_production?select=*&order=id.asc&limit=10000").json || []);

    // Helper kiểm tra filter chung
    function passFilters(dateStr, shiftStr, mCode, pCode, sep, extraText) {
      if (filterDate && dateStr !== filterDate) return false;
      if (filterShift !== "ALL" && shiftStr !== filterShift) return false;
      if (filterModel !== "ALL" && mCode !== filterModel) return false;
      if (filterPantone !== "ALL" && normCpStr_(pCode) !== normCpStr_(filterPantone)) return false;
      if (search) {
        const fullText = (dateStr + " " + shiftStr + " " + mCode + " " + pCode + " " + sep + " " + (extraText || "")).toLowerCase();
        if (fullText.indexOf(search) === -1) return false;
      }
      return true;
    }

    // 2. Xử lý sản lượng thực tế từ CP_PRODUCTION
    (prodList || []).forEach(function(pRow) {
      const pDate = formatCpDate_(pRow.prod_date);
      const pShift = String(pRow.shift || "Ca A").trim();
      const mCode = String(pRow.model_code || "").trim().toUpperCase();
      const pCode = String(pRow.pantone_code || "").trim();
      const sep = String(pRow.separator || "").trim();
      const wM = Number(pRow.weight_m_kg) || 0;
      const wL = Number(pRow.weight_l_kg) || 0;
      const wS = Number(pRow.weight_s_kg) || 0;
      const totWeight = Number(pRow.total_weight_kg) || (wM + wL + wS);
      const slipNo = String(pRow.slip_no || "-").trim();
      const note = String(pRow.note || "").trim();
      const user = String(pRow.created_by || "-").trim();

      if (!passFilters(pDate, pShift, mCode, pCode, sep, slipNo + " " + note + " " + user)) return;

      const isShiftB = (pShift.toUpperCase().indexOf("B") !== -1);

      // Gom vào Summary Map theo Ngày + Model + Pantone + Separator
      const sumKey = pDate + "__" + mCode + "__" + normCpStr_(pCode) + "__" + normCpStr_(sep);
      if (!summaryMap.has(sumKey)) {
        summaryMap.set(sumKey, {
          prodDate: pDate,
          modelCode: mCode,
          pantoneCode: pCode,
          separator: sep || "-",
          shiftA: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
          shiftB: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
          totalDay: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 }
        });
      }
      const sumItem = summaryMap.get(sumKey);
      if (isShiftB) {
        sumItem.shiftB.weightM = roundUp1Decimal_(sumItem.shiftB.weightM + wM);
        sumItem.shiftB.weightL = roundUp1Decimal_(sumItem.shiftB.weightL + wL);
        sumItem.shiftB.weightS = roundUp1Decimal_(sumItem.shiftB.weightS + wS);
        sumItem.shiftB.totalKg = roundUp1Decimal_(sumItem.shiftB.totalKg + totWeight);

        grandTotal.shiftB.weightM = roundUp1Decimal_(grandTotal.shiftB.weightM + wM);
        grandTotal.shiftB.weightL = roundUp1Decimal_(grandTotal.shiftB.weightL + wL);
        grandTotal.shiftB.weightS = roundUp1Decimal_(grandTotal.shiftB.weightS + wS);
        grandTotal.shiftB.totalKg = roundUp1Decimal_(grandTotal.shiftB.totalKg + totWeight);
      } else {
        sumItem.shiftA.weightM = roundUp1Decimal_(sumItem.shiftA.weightM + wM);
        sumItem.shiftA.weightL = roundUp1Decimal_(sumItem.shiftA.weightL + wL);
        sumItem.shiftA.weightS = roundUp1Decimal_(sumItem.shiftA.weightS + wS);
        sumItem.shiftA.totalKg = roundUp1Decimal_(sumItem.shiftA.totalKg + totWeight);

        grandTotal.shiftA.weightM = roundUp1Decimal_(grandTotal.shiftA.weightM + wM);
        grandTotal.shiftA.weightL = roundUp1Decimal_(grandTotal.shiftA.weightL + wL);
        grandTotal.shiftA.weightS = roundUp1Decimal_(grandTotal.shiftA.weightS + wS);
        grandTotal.shiftA.totalKg = roundUp1Decimal_(grandTotal.shiftA.totalKg + totWeight);
      }
      sumItem.totalDay.weightM = roundUp1Decimal_(sumItem.shiftA.weightM + sumItem.shiftB.weightM);
      sumItem.totalDay.weightL = roundUp1Decimal_(sumItem.shiftA.weightL + sumItem.shiftB.weightL);
      sumItem.totalDay.weightS = roundUp1Decimal_(sumItem.shiftA.weightS + sumItem.shiftB.weightS);
      sumItem.totalDay.totalKg = roundUp1Decimal_(sumItem.shiftA.totalKg + sumItem.shiftB.totalKg);

      grandTotal.totalDay.weightM = roundUp1Decimal_(grandTotal.shiftA.weightM + grandTotal.shiftB.weightM);
      grandTotal.totalDay.weightL = roundUp1Decimal_(grandTotal.shiftA.weightL + grandTotal.shiftB.weightL);
      grandTotal.totalDay.weightS = roundUp1Decimal_(grandTotal.shiftA.weightS + grandTotal.shiftB.weightS);
      grandTotal.totalDay.totalKg = roundUp1Decimal_(grandTotal.shiftA.totalKg + grandTotal.shiftB.totalKg);

      // Thêm vào Bảng 2: Chi tiết
      records.push({
        type: "LOG",
        prodDate: pDate,
        shift: pShift,
        slipNo: slipNo,
        modelCode: mCode,
        pantoneCode: pCode,
        separator: sep || "-",
        weightM: wM,
        weightL: wL,
        weightS: wS,
        totalWeight: totWeight,
        totalKg: totWeight,
        note: note || "-",
        createdBy: user,
        rawDate: String(pRow.prod_date || "")
      });
    });

    // 3. Xử lý kế hoạch tờ gạch từ CP_PRODUCTION_PLAN
    (planList || []).forEach(function(row) {
      const pId = String(row.plan_id || "").trim();
      const pDate = formatCpDate_(row.plan_date);
      const pShift = String(row.shift || "Ca A").trim();
      const mCode = String(row.model_code || "").trim().toUpperCase();
      const pCode = String(row.pantone_code || "").trim();
      const sep = String(row.separator || "").trim();
      const bType = String(row.batch_type || "L").toUpperCase();
      const planWeight = Number(row.plan_weight_kg) || 0;
      const slipNos = String(row.slip_nos || pId || "-").trim();
      const note = String(row.note || "").trim();
      const user = String(row.created_by || "-").trim();

      if (!passFilters(pDate, pShift, mCode, pCode, sep, pId + " " + slipNos + " " + note + " " + user)) return;

      // Đảm bảo xuất hiện trong Summary Bảng 1 ngay cả khi chưa có sản lượng
      const sumKey = pDate + "__" + mCode + "__" + normCpStr_(pCode) + "__" + normCpStr_(sep);
      if (!summaryMap.has(sumKey)) {
        summaryMap.set(sumKey, {
          prodDate: pDate,
          modelCode: mCode,
          pantoneCode: pCode,
          separator: sep || "-",
          shiftA: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
          shiftB: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 },
          totalDay: { weightM: 0, weightL: 0, weightS: 0, totalKg: 0 }
        });
      }

      // Thêm vào Bảng 2: Chi tiết với type PLAN
      records.push({
        type: "PLAN",
        prodDate: pDate,
        shift: pShift,
        slipNo: slipNos,
        modelCode: mCode,
        pantoneCode: pCode,
        separator: sep || "-",
        weightM: (bType === "M") ? planWeight : 0,
        weightL: (bType === "L") ? planWeight : 0,
        weightS: (bType === "S") ? planWeight : 0,
        totalWeight: planWeight,
        totalKg: planWeight,
        note: note ? (note + " [Kế hoạch]") : "[Kế hoạch]",
        createdBy: user,
        rawDate: String(row.plan_date || "")
      });
    });

    const summaryRows = Array.from(summaryMap.values());

    return {
      status: true,
      source: "supabase",
      data: {
        grandTotal: grandTotal,
        summaryRows: summaryRows,
        records: records,
        groups: summaryRows,
        detailRows: records,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getCpProductionInfoData Supabase error: " + err.message);
    return { status: false, message: "Lỗi tải thông tin kế hoạch từ Supabase: " + err.message };
  }
}

function getCpMappingOptions(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }
  const opts = getCompoundMappingOptions_(sessionToken) || {};
  return {
    status: true,
    data: opts,
    models: opts.models || opts.modelCode || [],
    pantones: opts.pantones || opts.pantoneCode || [],
    separators: opts.separators || opts.separator || [],
    pairs: opts.pairs || []
  };
}

/**
 * ============================================================
 * 7. QUẢN LÝ MÃ VẠCH (BARCODE LABEL PRINTING) - 100% SUPABASE
 * ============================================================
 */
function generateCpBarcodes(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payload || !payload.modelCode) {
    return { status: false, message: "Vui lòng chọn thông tin đơn / model để tạo tem." };
  }

  const batchType = String(payload.batchType || "L").toUpperCase();
  const codeType = String(payload.codeType || "BARCODE").toUpperCase();
  const sourceMode = String(payload.sourceMode || "PLAN").toUpperCase();

  const totalKg = Number(payload.totalKg) || 0;
  const kgPerBag = Number(payload.kgPerBag) || (batchType === "M" ? 50 : (batchType === "L" ? 70 : 35));

  let fullBags = 0;
  let oddKg = 0;
  let totalBags = 0;

  if (totalKg > 0 && kgPerBag > 0) {
    fullBags = Math.floor(totalKg / kgPerBag);
    oddKg = Math.round((totalKg - fullBags * kgPerBag) * 10) / 10;
    totalBags = fullBags + (oddKg > 0 ? 1 : 0);
  } else {
    totalBags = Number(payload.labelQty) || 1;
    fullBags = totalBags;
    oddKg = 0;
  }

  if (totalBags <= 0) totalBags = 1;

  const prodDate = formatCpdIsoDate_(payload.prodDate || new Date());
  const shift = String(payload.shift || "Ca A").trim();
  const machineName = String(payload.machineName || "-").trim();
  const slipNo = String(payload.slipNo || "-").trim();
  const planId = String(payload.planId || "-").trim();
  const modelCode = String(payload.modelCode).trim().toUpperCase();
  const pantoneCode = String(payload.pantoneCode || "").trim();
  const separator = String(payload.separator || "").trim();
  const user = (session.user && session.user.fullName) || (session.user && session.user.username) || "User";

  const dateCompact = Utilities.formatDate(new Date(), "GMT+7", "yyMMdd");
  const randPrefix = Math.floor(1000 + Math.random() * 9000);

  const newBarcodes = [];
  const sbRows = [];

  for (let i = 1; i <= totalBags; i++) {
    const isOdd = (i === totalBags && oddKg > 0);
    const bagWeight = isOdd ? oddKg : kgPerBag;
    const barcodeId = "CP" + dateCompact + "-" + batchType + "-" + randPrefix + "-" + i;
    const batchNoStr = "Bao " + i + "/" + totalBags;

    const qrPayload = JSON.stringify({
      code: barcodeId,
      model: modelCode,
      pantone: pantoneCode,
      sep: separator,
      type: batchType,
      kg: bagWeight,
      bag: batchNoStr,
      date: prodDate,
      shift: shift,
      slip: slipNo,
      plan: planId
    });

    sbRows.push({
      barcode: barcodeId,
      plan_id: planId,
      slip_no: slipNo,
      model_code: modelCode,
      pantone_code: pantoneCode,
      separator: separator,
      batch_type: batchType,
      batch_no: batchNoStr,
      machine_name: machineName,
      shift: shift,
      weight_kg: bagWeight,
      prod_date: prodDate,
      code_type: codeType,
      scan_status: "PENDING",
      created_by: user
    });

    newBarcodes.push({
      barcode: barcodeId,
      barcodeId: barcodeId,
      codeType: codeType,
      codeFormat: codeType,
      qrData: qrPayload,
      slipNo: slipNo,
      planId: planId,
      sourceMode: sourceMode,
      modelCode: modelCode,
      pantoneCode: pantoneCode,
      separator: separator,
      batchType: batchType,
      batchTypeName: batchType === "M" ? "Size M" : (batchType === "L" ? "Size L" : "Size S"),
      bagNo: i,
      bagIndex: i,
      totalBags: totalBags,
      batchNo: batchNoStr,
      isOdd: isOdd,
      machineName: machineName,
      shift: shift,
      weightKg: bagWeight,
      bagWeightKg: bagWeight,
      prodDate: formatCpDate_(prodDate),
      scanStatus: "PENDING"
    });
  }

  try {
    sendSupabaseBatchPost_("cp_barcode_log", sbRows, 100);
    return {
      status: true,
      message: "Đã tạo " + totalBags + " tem " + (batchType === "M" ? "SIZE M" : (batchType === "L" ? "SIZE L" : "SIZE S")) + " trên Supabase Cloud thành công.",
      barcodes: newBarcodes,
      totalGenerated: totalBags
    };
  } catch (err) {
    Logger.log("generateCpBarcodes Supabase error: " + err.message);
    return { status: false, message: "Lỗi lưu tem vào Supabase: " + err.message };
  }
}

function generateCpFreeBarcodeBatches(sessionToken, payload) {
  return generateCpBarcodes(sessionToken, payload);
}

function searchCpBarcodeLogs(sessionToken, filterParams) {
  if (sessionToken && sessionToken !== "system_seed" && sessionToken !== "admin") {
    const session = validateSession(sessionToken);
    if (!session || session.status !== true) {
      return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
    }
  }

  filterParams = filterParams || {};
  const filterDate = filterParams.filterDate ? formatCpDate_(filterParams.filterDate) : "";
  const filterModel = String(filterParams.modelCode || filterParams.filterModel || "").trim().toUpperCase();
  const filterPantone = String(filterParams.pantoneCode || filterParams.filterPantone || "").trim().toUpperCase();
  const filterSep = String(filterParams.separator || filterParams.filterSeparator || "").trim().toUpperCase();
  const rawSize = String(filterParams.size || filterParams.batchType || "").trim().toUpperCase();
  const filterSize = rawSize.replace(/^SIZE\s*/i, "").trim();
  const filterBarcode = String(filterParams.barcodeId || filterParams.barcode || "").trim().toUpperCase();
  const filterStatus = String(filterParams.status || filterParams.scanStatus || "ALL").trim().toUpperCase();
  const filterShift = String(filterParams.shift || filterParams.filterShift || "ALL").trim().toUpperCase();

  try {
    let query = "/rest/v1/cp_barcode_log?select=*&order=id.desc&limit=2000";
    if (filterBarcode) query += "&barcode=ilike.*" + encodeURIComponent(filterBarcode) + "*";
    if (filterModel) query += "&model_code=ilike.*" + encodeURIComponent(filterModel) + "*";
    if (filterPantone) query += "&pantone_code=ilike.*" + encodeURIComponent(filterPantone) + "*";
    if (filterSep) query += "&separator=ilike.*" + encodeURIComponent(filterSep) + "*";
    if (filterSize && filterSize !== "ALL") query += "&batch_type=eq." + encodeURIComponent(filterSize);
    if (filterShift && filterShift !== "ALL") query += "&shift=ilike.*" + encodeURIComponent(filterShift) + "*";
    if (filterStatus && filterStatus !== "ALL") {
      if (filterStatus === "SCANNED") {
        query += "&scan_status=in.(SCANNED,COMPLETED)";
      } else {
        query += "&scan_status=eq.PENDING";
      }
    }
    if (filterParams.filterDate) {
      const isoDate = formatCpdIsoDate_(filterParams.filterDate);
      if (isoDate) query += "&prod_date=eq." + encodeURIComponent(isoDate);
    }

    const res = supabaseFetch_(query);
    const matchedList = [];

    (res.json || []).forEach(function(row) {
      const pDate = formatCpDate_(row.prod_date);
      if (filterDate && pDate !== filterDate) return;
      const rawStatus = String(row.scan_status || "PENDING").trim().toUpperCase();
      const isScanned = (rawStatus === "COMPLETED" || rawStatus === "SCANNED");
      const bType = String(row.batch_type || "L").trim().toUpperCase();
      const weightVal = Number(row.weight_kg) || (bType === "L" ? 70 : 35);
      const bCode = String(row.barcode || "").trim();

      matchedList.push({
        barcode: bCode,
        barcodeId: bCode,
        planId: String(row.plan_id || "").trim(),
        slipNo: String(row.slip_no || "").trim(),
        modelCode: String(row.model_code || "").trim(),
        pantoneCode: String(row.pantone_code || "").trim(),
        separator: String(row.separator || "").trim(),
        batchType: bType,
        batchTypeName: bType === "L" ? "SIZE L" : "SIZE S",
        batchNo: String(row.batch_no || "").trim(),
        machineName: String(row.machine_name || "").trim(),
        shift: String(row.shift || "").trim(),
        weightKg: weightVal,
        bagWeightKg: weightVal,
        prodDate: pDate,
        codeType: String(row.code_type || "BARCODE").trim(),
        codeFormat: String(row.code_type || "BARCODE").trim(),
        scanStatus: rawStatus,
        status: rawStatus,
        isScanned: isScanned,
        scannedAt: formatCpDateTime_(row.scanned_at),
        scannedBy: String(row.scanned_by || "").trim(),
        createdAt: formatCpDateTime_(row.created_at),
        createdBy: String(row.created_by || "").trim()
      });
    });

    return {
      status: true,
      source: "supabase",
      list: matchedList,
      barcodes: matchedList,
      data: {
        barcodes: matchedList,
        list: matchedList,
        total: matchedList.length,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("searchCpBarcodeLogs Supabase error: " + err.message);
    return { status: false, message: "Lỗi tìm kiếm tem trên Supabase: " + err.message };
  }
}

function scanCpBarcode(sessionToken, barcode, shift, machineName) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  barcode = String(barcode || "").trim();
  if (!barcode) return { status: false, message: "Mã vạch không được để trống." };

  try {
    const res = supabaseFetch_("/rest/v1/cp_barcode_log?barcode=eq." + encodeURIComponent(barcode));
    if (!res || !Array.isArray(res.json) || res.json.length === 0) {
      return { status: false, message: "Mã vạch '" + barcode + "' không tồn tại trong hệ thống Supabase." };
    }

    const row = res.json[0];
    const currentStatus = String(row.scan_status || "PENDING").trim().toUpperCase();
    if (currentStatus === "COMPLETED") {
      const scannedAt = formatCpDateTime_(row.scanned_at) || "";
      const scannedBy = row.scanned_by || "";
      return {
        status: false,
        code: "ALREADY_SCANNED",
        message: "Mã vạch '" + barcode + "' ĐÃ ĐƯỢC QUÉT trước đó vào " + scannedAt + " bởi " + scannedBy + "."
      };
    }

    const user = (session.user && session.user.fullName) || (session.user && session.user.username) || "User";
    const nowIso = new Date().toISOString();

    const patchPayload = {
      scan_status: "COMPLETED",
      scanned_at: nowIso,
      scanned_by: user
    };
    if (shift) patchPayload.shift = String(shift).trim();
    if (machineName) patchPayload.machine_name = String(machineName).trim();

    supabaseFetch_("/rest/v1/cp_barcode_log?barcode=eq." + encodeURIComponent(barcode), {
      method: "patch",
      payload: patchPayload
    });

    return {
      status: true,
      message: "Đã quét thành công mã vạch " + barcode,
      data: {
        barcode: barcode,
        modelCode: row.model_code,
        pantoneCode: row.pantone_code,
        separator: row.separator,
        batchType: row.batch_type,
        weightKg: Number(row.weight_kg) || 0,
        shift: shift || row.shift,
        prodDate: formatCpDate_(row.prod_date),
        scanStatus: "COMPLETED",
        scannedAt: formatCpDateTime_(nowIso),
        scannedBy: user
      }
    };
  } catch (err) {
    Logger.log("scanCpBarcode Supabase error: " + err.message);
    return { status: false, message: "Lỗi quét mã vạch trên Supabase: " + err.message };
  }
}

function saveCpBarcodeProductionScans(sessionToken, scanEntries, explicitUsername, transType) {
  let session = validateSession(sessionToken);
  if ((!session || session.status !== true) && explicitUsername) {
    session = { status: true, user: { username: explicitUsername, fullName: explicitUsername } };
  }
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc đã hết hạn. Vui lòng đăng nhập lại." };
  }

  if (!Array.isArray(scanEntries) || scanEntries.length === 0) {
    return { status: false, message: "Không có dữ liệu quét mã vạch Compound để lưu." };
  }

  const mode = String(transType || "INBOUND").trim().toUpperCase();
  const isOutbound = (mode === "OUTBOUND");
  const user = explicitUsername || (session.user && (session.user.fullName || session.user.username)) || "Scanner";
  const dateCompact = Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss");

  try {
    // Tra cứu thông tin chính xác từ bảng cp_barcode_log theo mã vạch để đảm bảo model_code, pantone_code, separator, slip_no, plan_id luôn chuẩn
    const barcodeMap = new Map();
    const uniqueBarcodes = Array.from(new Set(scanEntries.map(function(e) {
      return String(e.barcode || e.barcodeId || "").trim();
    }).filter(Boolean)));
    if (uniqueBarcodes.length > 0) {
      try {
        const inList = uniqueBarcodes.map(function(b) { return '"' + b.replace(/"/g, '') + '"'; }).join(",");
        const logRes = supabaseFetch_("/rest/v1/cp_barcode_log?select=*&barcode=in.(" + encodeURIComponent(inList) + ")");
        if (logRes && Array.isArray(logRes.json)) {
          logRes.json.forEach(function(row) {
            if (row && row.barcode) barcodeMap.set(String(row.barcode).trim(), row);
          });
        }
      } catch (eLog) {
        Logger.log("Fetch cp_barcode_log metadata error: " + eLog.message);
      }
    }

    const sbProdRows = [];
    const transRows = [];
    const barcodesToComplete = [];
    const outboundGroupWeights = new Map();

    for (let idx = 0; idx < scanEntries.length; idx++) {
      const entry = scanEntries[idx];
      const bc = String(entry.barcode || entry.barcodeId || "").trim();
      if (!bc) continue;

      const logRow = barcodeMap.get(bc) || null;
      if (isOutbound) {
        if (!logRow) {
          return { status: false, message: "Mã tem [" + bc + "] không tồn tại trên hệ thống hoặc chưa nhập kho! Không thể xuất kho." };
        }
        if (String(logRow.scan_status || "").toUpperCase() !== "COMPLETED") {
          return { status: false, message: "Mã tem [" + bc + "] chưa được nhập kho! Vui lòng quét nhập kho trước khi xuất kho." };
        }
      }

      const mCode = String((logRow && logRow.model_code) || entry.modelCode || "").trim().toUpperCase();
      const pCode = String((logRow && logRow.pantone_code) || entry.pantoneCode || "").trim();
      const sep = String((logRow && logRow.separator !== undefined && logRow.separator !== null) ? logRow.separator : (entry.separator || "")).trim();
      const slipNo = String((logRow && logRow.slip_no) || entry.slipNo || "-").trim() || "-";
      const planIdRaw = String((logRow && logRow.plan_id) || entry.planId || "").trim();
      const planId = (planIdRaw === "-") ? "" : planIdRaw;
      const machineName = String((logRow && logRow.machine_name) || entry.machineName || "-").trim() || "-";

      const sizeStr = String((logRow && logRow.batch_type) || entry.batchType || entry.size || "L").toUpperCase();
      const isSizeM = (sizeStr === "M" || sizeStr.indexOf("SIZE M") !== -1 || sizeStr.indexOf("-M") !== -1);
      const isSizeS = (!isSizeM && (sizeStr === "S" || sizeStr.indexOf("SIZE S") !== -1 || sizeStr.indexOf("-S") !== -1));
      const bType = isSizeM ? "M" : (isSizeS ? "S" : "L");
      const weight = Number((logRow && logRow.weight_kg) || entry.weightKg || entry.qty) || (bType === "M" ? 50 : (bType === "L" ? 70 : 35));
      const shift = String(entry.shift || (logRow && logRow.shift) || "Ca A").trim();
      const pDate = formatCpdIsoDate_(entry.prodDate || entry.productDate || new Date());
      const recId = "CP-REC-" + dateCompact + "-" + (idx + 1);
      const bM = bType === "M" ? 1 : 0;
      const bL = bType === "L" ? 1 : 0;
      const bS = bType === "S" ? 1 : 0;
      const wM = bType === "M" ? weight : 0;
      const wL = bType === "L" ? weight : 0;
      const wS = bType === "S" ? weight : 0;

      if (isOutbound) {
        const gKey = mCode + "|" + pCode + "|" + sep;
        outboundGroupWeights.set(gKey, (outboundGroupWeights.get(gKey) || 0) + weight);

        const outTransCode = "TX-OUT-" + dateCompact + "-" + (idx + 1);
        transRows.push({
          trans_code: outTransCode,
          trans_type: "OUTBOUND",
          trans_date: pDate,
          shift: shift,
          from_position: "Kho Thành Phẩm CP (D-WH)",
          to_position: "Xưởng IP (C)",
          model_code: mCode,
          pantone_code: pCode,
          separator: sep,
          batch_m_qty: bM,
          batch_l_qty: bL,
          batch_s_qty: bS,
          total_batch_qty: 1,
          weight_m_kg: wM,
          weight_l_kg: wL,
          weight_s_kg: wS,
          total_weight_kg: weight,
          ref_type: "OUTBOUND_DISPATCH",
          ref_id: outTransCode,
          slip_no: slipNo,
          plan_id: planId,
          deliverer_name: user,
          receiver_name: "Thủ kho Xưởng IP",
          status: "COMPLETED",
          note: "Quét mã vạch (Xuất kho): " + bc,
          created_by: user
        });
      } else {
        sbProdRows.push({
          record_id: recId,
          slip_no: slipNo,
          plan_id: planId,
          prod_date: pDate,
          shift: shift,
          machine_name: machineName,
          model_code: mCode,
          pantone_code: pCode,
          separator: sep,
          batch_m_qty: bM,
          batch_l_qty: bL,
          batch_s_qty: bS,
          weight_m_kg: wM,
          weight_l_kg: wL,
          weight_s_kg: wS,
          total_batch_qty: 1,
          total_weight_kg: weight,
          note: "Quét mã vạch: " + bc,
          created_by: user
        });

        transRows.push({
          trans_code: "TX-IN-" + recId.replace(/^CP-REC-/, ""),
          trans_type: "INBOUND",
          trans_date: pDate,
          shift: shift,
          from_position: "Xưởng CP (D)",
          to_position: "Kho Thành Phẩm CP (D-WH)",
          model_code: mCode,
          pantone_code: pCode,
          separator: sep,
          batch_m_qty: bM,
          batch_l_qty: bL,
          batch_s_qty: bS,
          total_batch_qty: 1,
          weight_m_kg: wM,
          weight_l_kg: wL,
          weight_s_kg: wS,
          total_weight_kg: weight,
          ref_type: "PRODUCTION",
          ref_id: recId,
          slip_no: slipNo,
          plan_id: planId,
          deliverer_name: user,
          receiver_name: "Kho Thành Phẩm CP (D-WH)",
          status: "COMPLETED",
          note: "Quét mã vạch (Nhập kho): " + bc,
          created_by: user
        });

        barcodesToComplete.push(bc);
      }
    }

    // Kiểm tra tồn kho thực tế tại Kho Thành Phẩm CP (D-WH) & chống xuất kho trùng mã tem
    if (isOutbound && outboundGroupWeights.size > 0) {
      const txHist = fetchAllSupabaseRows_("raw_material_transactions", "trans_type,from_position,to_position,model_code,pantone_code,separator,total_weight_kg,status,note", "id.asc");
      const balanceMap = new Map();
      const alreadyOutboundBarcodes = new Set();
      (txHist || []).forEach(function(r) {
        if (String(r.status || "").toUpperCase() === "CANCELLED") return;
        const k = String(r.model_code || "").trim().toUpperCase() + "|" + String(r.pantone_code || "").trim() + "|" + String(r.separator || "").trim();
        const w = Number(r.total_weight_kg) || 0;
        const tType = String(r.trans_type || "").toUpperCase();
        if (tType === "INBOUND" && String(r.to_position || "").trim() === "Kho Thành Phẩm CP (D-WH)") {
          balanceMap.set(k, (balanceMap.get(k) || 0) + w);
        } else if (tType === "OUTBOUND") {
          if (String(r.from_position || "").trim() === "Kho Thành Phẩm CP (D-WH)") {
            balanceMap.set(k, (balanceMap.get(k) || 0) - w);
          }
          const noteStr = String(r.note || "");
          const marker = "Quét mã vạch (Xuất kho): ";
          const idxM = noteStr.indexOf(marker);
          if (idxM !== -1) {
            const outBc = noteStr.substring(idxM + marker.length).trim();
            if (outBc) alreadyOutboundBarcodes.add(outBc);
          }
        }
      });

      for (let i = 0; i < scanEntries.length; i++) {
        const bcCheck = String(scanEntries[i].barcode || scanEntries[i].barcodeId || "").trim();
        if (bcCheck && alreadyOutboundBarcodes.has(bcCheck)) {
          return {
            status: false,
            message: "Mã tem [" + bcCheck + "] đã được quét XUẤT KHO trước đó! Không thể xuất kho lại."
          };
        }
      }

      for (const [gKey, reqWeight] of outboundGroupWeights.entries()) {
        const curBal = Math.round((balanceMap.get(gKey) || 0) * 10) / 10;
        if (curBal <= 0 || curBal + 0.01 < reqWeight) {
          const parts = gKey.split("|");
          return {
            status: false,
            message: "Chưa nhập kho hoặc không đủ tồn kho tại Kho Thành Phẩm CP (D-WH) cho [" + parts[0] + " | " + parts[1] + "] (Tồn: " + curBal + " kg, Xuất: " + reqWeight + " kg)!"
          };
        }
      }
    }

    if (!isOutbound && sbProdRows.length > 0) {
      sendSupabaseBatchPost_("cp_production", sbProdRows, 100);
    }

    if (transRows.length > 0) {
      sendSupabaseBatchPost_("raw_material_transactions", transRows, 100);
    }

    // Cập nhật trạng thái COMPLETED cho các tem đã quét (khi Nhập kho)
    if (!isOutbound) {
      barcodesToComplete.forEach(function(bc) {
        try {
          supabaseFetch_("/rest/v1/cp_barcode_log?barcode=eq." + encodeURIComponent(bc), {
            method: "patch",
            payload: {
              scan_status: "COMPLETED",
              scanned_at: new Date().toISOString(),
              scanned_by: user
            }
          });
        } catch(eBc) {}
      });
    }

    const savedCount = isOutbound ? transRows.length : sbProdRows.length;
    return {
      status: true,
      message: isOutbound
        ? ("Đã xuất kho (OUTBOUND) " + savedCount + " mã vạch vào raw_material_transactions thành công.")
        : ("Đã ghi nhận sản xuất & nhập kho (INBOUND) từ " + savedCount + " mã vạch vào Supabase Cloud thành công."),
      count: savedCount
    };
  } catch (err) {
    Logger.log("saveCpBarcodeProductionScans Supabase error: " + err.message);
    return { status: false, message: "Lỗi lưu dữ liệu quét mã vạch: " + err.message };
  }
}

function getCpScannedBarcodeListDirect_() {
  try {
    const res = supabaseFetch_("/rest/v1/cp_barcode_log?select=barcode&scan_status=eq.COMPLETED&limit=10000");
    const list = (res.json || []).map(r => String(r.barcode || "").trim()).filter(Boolean);

    const outboundList = [];
    try {
      const outRes = supabaseFetch_("/rest/v1/raw_material_transactions?select=note,status&trans_type=eq.OUTBOUND&limit=10000");
      const marker = "Quét mã vạch (Xuất kho): ";
      (outRes.json || []).forEach(function(r) {
        if (String(r.status || "").toUpperCase() === "CANCELLED") return;
        const n = String(r.note || "");
        const idxM = n.indexOf(marker);
        if (idxM !== -1) {
          const bc = n.substring(idxM + marker.length).trim();
          if (bc) outboundList.push(bc);
        }
      });
    } catch (eOut) {}

    return { status: true, list: list, outboundList: outboundList };
  } catch (err) {
    return { status: false, list: [], outboundList: [], error: err.message };
  }
}

function checkCpBarcodeDuplicateDirect_(barcodeId) {
  barcodeId = String(barcodeId || "").trim();
  if (!barcodeId) return { status: false, isDuplicate: false, message: "Barcode is empty" };
  try {
    const res = supabaseFetch_("/rest/v1/cp_barcode_log?select=barcode,scan_status&barcode=eq." + encodeURIComponent(barcodeId));
    if (!res || !Array.isArray(res.json) || res.json.length === 0) {
      return { status: true, isDuplicate: false };
    }
    const stat = String(res.json[0].scan_status || "").trim().toUpperCase();
    if (stat === "COMPLETED") {
      return { status: true, isDuplicate: true, message: "Mã mẻ [" + barcodeId + "] đã được quét hoàn tất trước đó!" };
    }
    return { status: true, isDuplicate: false, exists: true };
  } catch (err) {
    return { status: false, isDuplicate: false, error: err.message };
  }
}

function getUnscannedCpBarcodes(sessionToken, options) {
  options = options || {};
  options.status = "PENDING";
  return searchCpBarcodeLogs(sessionToken, options);
}

function getCpBarcodeLog(sessionToken, options) {
  return searchCpBarcodeLogs(sessionToken, options);
}

/**
 * ============================================================
 * 8. BÁO CÁO TỔNG HỢP TIẾN ĐỘ SẢN XUẤT (REPORTS) - 100% SUPABASE
 * ============================================================
 */
function getCpComprehensiveReportData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  options = options || {};
  const filterModel = options.filterModel ? String(options.filterModel).trim().toUpperCase() : "ALL";
  const filterPantone = options.filterPantone ? String(options.filterPantone).trim().toUpperCase() : "ALL";
  const filterShift = options.filterShift ? String(options.filterShift).trim().toUpperCase() : "ALL";
  const isShiftFilterActive = (filterShift && filterShift !== "ALL");
  const targetShiftIsB = isShiftFilterActive && (filterShift.indexOf("B") !== -1);
  const search = options.search ? String(options.search).trim().toLowerCase() : "";

  const startDateIso = options.startDate ? formatCpdIsoDate_(options.startDate) : "";
  const endDateIso = options.endDate ? formatCpdIsoDate_(options.endDate) : "";
  const fixedEtdFromIso = options.fixedEtdFrom ? formatCpdIsoDate_(options.fixedEtdFrom) : "";
  const fixedEtdToIso = options.fixedEtdTo ? formatCpdIsoDate_(options.fixedEtdTo) : "";

  try {
    // 1. Đọc dữ liệu tiến độ đầy đủ từ Supabase Cloud qua getCpProductionData
    const prodDataRes = getCpProductionData(sessionToken, { stageFilter: "ALL", modelFilter: "ALL", loadAllModels: true });
    if (!prodDataRes || !prodDataRes.status || !prodDataRes.data) {
      return { status: false, message: "Không thể lấy dữ liệu sản xuất từ Supabase: " + ((prodDataRes && prodDataRes.message) || "") };
    }

    // 2. Đọc CP_PRODUCTION_PLAN từ Supabase Cloud (phân trang đầy đủ)
    const plList = fetchAllSupabaseRows_("cp_production_plan", "*", "id.asc");
    const planLogs = [];
    const slipPlanMap = new Map();
    const groupPlanMap = new Map();
    const planDateMap = new Map();

    plList.forEach(function(row) {
      const pId = String(row.plan_id || "").trim();
      if (!pId) return;

      const pDate = formatCpDate_(row.plan_date);
      const pShift = String(row.shift || "Ca A").trim();
      const mCode = String(row.model_code || "").trim().toUpperCase();
      const pCode = String(row.pantone_code || "").trim();
      const sep = String(row.separator || "").trim();
      const slips = String(row.slip_nos || "").trim();
      const bType = String(row.batch_type || "L").toUpperCase();
      const bM = Number(row.plan_batch_m) || 0;
      const bL = Number(row.plan_batch_l) || 0;
      const bS = Number(row.plan_batch_s) || 0;
      const totW = Number(row.plan_weight_kg) || 0;

      planLogs.push({
        planId: pId,
        planDate: pDate,
        shift: pShift,
        roundNo: Number(row.round_no) || 1,
        machineName: String(row.machine_name || "-").trim(),
        modelCode: mCode,
        pantoneCode: pCode,
        separator: sep,
        batchType: bType,
        batchM: bM,
        batchL: bL,
        batchS: bS,
        totalBatches: bM + bL + bS,
        totalWeight: totW,
        slipNos: slips,
        note: String(row.note || "").trim(),
        createdBy: String(row.created_by || "").trim()
      });

      // Map kế hoạch theo Slip No
      if (slips) {
        slips.split(",").forEach(function(s) {
          const sk = s.trim().toUpperCase();
          if (sk) slipPlanMap.set(sk, roundUp1Decimal_((slipPlanMap.get(sk) || 0) + totW));
        });
      }

      // Map kế hoạch theo Group Model + Pantone + Separator
      const gKey = mCode + "__" + normCpStr_(pCode) + "__" + normCpStr_(sep);
      groupPlanMap.set(gKey, roundUp1Decimal_((groupPlanMap.get(gKey) || 0) + totW));

      // Map kế hoạch theo Ngày cho Timeline Chart
      if (pDate) {
        planDateMap.set(pDate, roundUp1Decimal_((planDateMap.get(pDate) || 0) + totW));
      }
    });

    // 3. Đọc CP_PRODUCTION từ Supabase Cloud (phân trang đầy đủ)
    const prodList = fetchAllSupabaseRows_("cp_production", "*", "id.asc");
    const detailLogs = [];
    const prodDateMap = new Map();

    prodList.forEach(function(row) {
      const recId = String(row.record_id || "").trim();
      if (!recId) return;

      const pDate = formatCpDate_(row.prod_date);
      const shift = String(row.shift || "Ca A").trim();
      const mCode = String(row.model_code || "").trim().toUpperCase();
      const pCode = String(row.pantone_code || "").trim();
      const sep = String(row.separator || "").trim();
      const wM = Number(row.weight_m_kg) || 0;
      const wL = Number(row.weight_l_kg) || 0;
      const wS = Number(row.weight_s_kg) || 0;
      const totW = Number(row.total_weight_kg) || roundUp1Decimal_(wM + wL + wS);

      detailLogs.push({
        recordId: recId,
        slipNo: String(row.slip_no || "-").trim(),
        prodDate: pDate,
        shift: shift,
        machineName: String(row.machine_name || "-").trim(),
        modelCode: mCode,
        pantoneCode: pCode,
        separator: sep,
        batchM: Number(row.batch_m_qty) || 0,
        batchL: Number(row.batch_l_qty) || 0,
        batchS: Number(row.batch_s_qty) || 0,
        weightM: wM,
        weightL: wL,
        weightS: wS,
        totalWeightKg: totW,
        note: String(row.note || "").trim(),
        createdBy: String(row.created_by || "").trim()
      });

      // Map sản xuất theo Ngày cho Timeline Chart
      if (pDate) {
        prodDateMap.set(pDate, roundUp1Decimal_((prodDateMap.get(pDate) || 0) + totW));
      }
    });

    // 4. Lọc và tổng hợp theo từng Đơn (Detail) và theo Nhóm Model + Pantone + Separator (Summary)
    const summaryGroupedMap = new Map();
    const detailSlipsList = [];

    let totalOrderedKg = 0;
    let totalPlannedKg = 0;
    let totalProducedKg = 0;
    let producedWeightM = 0;
    let producedWeightL = 0;
    let producedWeightS = 0;
    let totalRemainKg = 0;

    const groups = prodDataRes.data.groups || [];
    groups.forEach(function(g) {
      (g.items || []).forEach(function(item) {
        const m = String(item.modelCode || "").trim().toUpperCase();
        const p = String(item.pantoneCode || "").trim();
        const s = String(item.separator || "").trim();
        const slip = String(item.slipNo || item.calcId || "").trim();
        const fixedEtd = item.fixedEtd || "-";
        const regDate = item.regDate || "-";

        // A. Filter Model
        if (filterModel !== "ALL" && m !== filterModel) return;

        // B. Filter Pantone
        if (filterPantone !== "ALL" && normCpStr_(p) !== normCpStr_(filterPantone)) return;

        // C. Filter Date (Từ ngày - Đến ngày đối với ngày đặt hàng reg_date)
        const regIso = formatCpdIsoDate_(regDate);
        if (startDateIso && regIso && regIso < startDateIso) return;
        if (endDateIso && regIso && regIso > endDateIso) return;

        // D. Filter Fixed ETD
        const fixedIso = formatCpdIsoDate_(fixedEtd);
        if (fixedEtdFromIso && fixedIso && fixedIso < fixedEtdFromIso) return;
        if (fixedEtdToIso && fixedIso && fixedIso > fixedEtdToIso) return;

        // E. Quick Search
        if (search) {
          const searchHaystack = (slip + " " + m + " " + p + " " + s + " " + (item.odrBatch || "")).toLowerCase();
          if (searchHaystack.indexOf(search) === -1) return;
        }

        // F. Tính toán sản lượng theo Ca A / Ca B & Size M / L / S
        const isCompleted = item.isCompleted || (String(item.status || "").toUpperCase() === "COMPLETED");
        const ordTotal = Number(item.order.totalKg) || 0;
        const ordM = Number(item.order.weightM) || 0;
        const ordL = Number(item.order.weightL) || 0;
        const ordS = Number(item.order.weightS) || 0;

        let curProdM = 0;
        let curProdL = 0;
        let curProdS = 0;
        let curTotProd = 0;
        let shiftA_M = 0, shiftA_L = 0, shiftA_S = 0, shiftA_tot = 0;
        let shiftB_M = 0, shiftB_L = 0, shiftB_S = 0, shiftB_tot = 0;

        if (isCompleted) {
          curTotProd = ordTotal;
          curProdM = ordM;
          curProdL = ordL;
          curProdS = ordS;
          // Phân bổ ca
          if (item.prods && item.prods.length > 0) {
            item.prods.forEach(function(pr) {
              const isB = String(pr.shift || "").toUpperCase().indexOf("B") !== -1;
              const wM = Number(pr.weightM) || 0;
              const wL = Number(pr.weightL) || 0;
              const wS = Number(pr.weightS) || 0;
              const wT = Number(pr.totalWeight) || (wM + wL + wS);
              if (isB) {
                shiftB_M += wM; shiftB_L += wL; shiftB_S += wS; shiftB_tot += wT;
              } else {
                shiftA_M += wM; shiftA_L += wL; shiftA_S += wS; shiftA_tot += wT;
              }
            });
            if (shiftA_tot + shiftB_tot < ordTotal) {
              const diff = ordTotal - (shiftA_tot + shiftB_tot);
              shiftA_tot = roundUp1Decimal_(shiftA_tot + diff);
            }
          } else {
            shiftA_tot = Math.round((ordTotal / 2) * 10) / 10;
            shiftB_tot = roundUp1Decimal_(ordTotal - shiftA_tot);
            shiftA_M = ordM;
            shiftA_L = ordL;
            shiftB_S = ordS;
          }
        } else {
          (item.prods || []).forEach(function(pr) {
            const isB = String(pr.shift || "").toUpperCase().indexOf("B") !== -1;
            const wM = Number(pr.weightM) || 0;
            const wL = Number(pr.weightL) || 0;
            const wS = Number(pr.weightS) || 0;
            const wT = Number(pr.totalWeight) || (wM + wL + wS);
            curProdM += wM;
            curProdL += wL;
            curProdS += wS;
            curTotProd += wT;
            if (isB) {
              shiftB_M += wM; shiftB_L += wL; shiftB_S += wS; shiftB_tot += wT;
            } else {
              shiftA_M += wM; shiftA_L += wL; shiftA_S += wS; shiftA_tot += wT;
            }
          });
        }

        // Áp dụng bộ lọc ca (Work Shift Filter)
        let effectiveProdM = curProdM;
        let effectiveProdL = curProdL;
        let effectiveProdS = curProdS;
        let effectiveTotProd = curTotProd;

        if (isShiftFilterActive) {
          if (targetShiftIsB) {
            effectiveProdM = shiftB_M;
            effectiveProdL = shiftB_L;
            effectiveProdS = shiftB_S;
            effectiveTotProd = shiftB_tot;
          } else {
            effectiveProdM = shiftA_M;
            effectiveProdL = shiftA_L;
            effectiveProdS = shiftA_S;
            effectiveTotProd = shiftA_tot;
          }
        }

        const remainKg = isCompleted ? 0 : Math.max(0, roundUp1Decimal_(ordTotal - effectiveTotProd));
        const progressPercent = ordTotal > 0 ? Math.round((effectiveTotProd / ordTotal) * 1000) / 10 : 0;

        // Kế hoạch cho Slip
        const slipKey = slip.toUpperCase();
        let planKg = slipPlanMap.get(slipKey) || 0;
        if (ordTotal > 0 && planKg > ordTotal) {
          planKg = ordTotal;
        }

        // Thêm vào danh sách chi tiết (Detail Tab)
        detailSlipsList.push({
          slipNo: slip,
          calcId: item.calcId || "",
          regDate: regDate,
          fixedEtd: fixedEtd,
          modelCode: m,
          pantoneCode: p,
          separator: s,
          orderedKg: ordTotal,
          orderedM: ordM,
          orderedL: ordL,
          orderedS: ordS,
          plannedKg: planKg,
          shiftA_M: roundUp1Decimal_(shiftA_M),
          shiftA_L: roundUp1Decimal_(shiftA_L),
          shiftA_S: roundUp1Decimal_(shiftA_S),
          shiftA_tot: roundUp1Decimal_(shiftA_tot),
          shiftB_M: roundUp1Decimal_(shiftB_M),
          shiftB_L: roundUp1Decimal_(shiftB_L),
          shiftB_S: roundUp1Decimal_(shiftB_S),
          shiftB_tot: roundUp1Decimal_(shiftB_tot),
          produced_M: roundUp1Decimal_(effectiveProdM),
          produced_L: roundUp1Decimal_(effectiveProdL),
          produced_S: roundUp1Decimal_(effectiveProdS),
          totalProducedKg: roundUp1Decimal_(effectiveTotProd),
          remainKg: remainKg,
          progressPercent: progressPercent,
          status: isCompleted ? "COMPLETED" : (effectiveTotProd > 0 ? "IN_PROGRESS" : "PENDING")
        });

        // Gom vào bảng tổng hợp (Summary Tab)
        const gKey = m + "__" + normCpStr_(p) + "__" + normCpStr_(s);
        if (!summaryGroupedMap.has(gKey)) {
          summaryGroupedMap.set(gKey, {
            modelCode: m,
            pantoneCode: p,
            separator: s,
            orderedKg: 0,
            orderedM: 0,
            orderedL: 0,
            orderedS: 0,
            plannedKg: 0,
            shiftA_M: 0,
            shiftA_L: 0,
            shiftA_S: 0,
            shiftA_tot: 0,
            shiftB_M: 0,
            shiftB_L: 0,
            shiftB_S: 0,
            shiftB_tot: 0,
            produced_M: 0,
            produced_L: 0,
            produced_S: 0,
            totalProducedKg: 0,
            remainKg: 0,
            progressPercent: 0
          });
        }
        const sEntry = summaryGroupedMap.get(gKey);
        sEntry.orderedKg = roundUp1Decimal_(sEntry.orderedKg + ordTotal);
        sEntry.orderedM = roundUp1Decimal_(sEntry.orderedM + ordM);
        sEntry.orderedL = roundUp1Decimal_(sEntry.orderedL + ordL);
        sEntry.orderedS = roundUp1Decimal_(sEntry.orderedS + ordS);
        sEntry.plannedKg = roundUp1Decimal_(sEntry.plannedKg + planKg);
        sEntry.shiftA_M = roundUp1Decimal_(sEntry.shiftA_M + shiftA_M);
        sEntry.shiftA_L = roundUp1Decimal_(sEntry.shiftA_L + shiftA_L);
        sEntry.shiftA_S = roundUp1Decimal_(sEntry.shiftA_S + shiftA_S);
        sEntry.shiftA_tot = roundUp1Decimal_(sEntry.shiftA_tot + shiftA_tot);
        sEntry.shiftB_M = roundUp1Decimal_(sEntry.shiftB_M + shiftB_M);
        sEntry.shiftB_L = roundUp1Decimal_(sEntry.shiftB_L + shiftB_L);
        sEntry.shiftB_S = roundUp1Decimal_(sEntry.shiftB_S + shiftB_S);
        sEntry.shiftB_tot = roundUp1Decimal_(sEntry.shiftB_tot + shiftB_tot);
        sEntry.produced_M = roundUp1Decimal_(sEntry.produced_M + effectiveProdM);
        sEntry.produced_L = roundUp1Decimal_(sEntry.produced_L + effectiveProdL);
        sEntry.produced_S = roundUp1Decimal_(sEntry.produced_S + effectiveProdS);
        sEntry.totalProducedKg = roundUp1Decimal_(sEntry.totalProducedKg + effectiveTotProd);
      });
    });

    // 5. Chuẩn hóa Summary List và fallback kế hoạch cấp nhóm nếu cần
    const summaryGroupedList = [];
    summaryGroupedMap.forEach(function(sEntry, gKey) {
      if (sEntry.plannedKg <= 0 && groupPlanMap.has(gKey)) {
        sEntry.plannedKg = groupPlanMap.get(gKey);
      }
      if (sEntry.orderedKg > 0 && sEntry.plannedKg > sEntry.orderedKg) {
        sEntry.plannedKg = sEntry.orderedKg;
      }
      sEntry.remainKg = Math.max(0, roundUp1Decimal_(sEntry.orderedKg - sEntry.totalProducedKg));
      sEntry.progressPercent = sEntry.orderedKg > 0 ? Math.round((sEntry.totalProducedKg / sEntry.orderedKg) * 1000) / 10 : 0;

      totalOrderedKg = roundUp1Decimal_(totalOrderedKg + sEntry.orderedKg);
      totalPlannedKg = roundUp1Decimal_(totalPlannedKg + sEntry.plannedKg);
      totalProducedKg = roundUp1Decimal_(totalProducedKg + sEntry.totalProducedKg);
      producedWeightM = roundUp1Decimal_(producedWeightM + sEntry.produced_M);
      producedWeightL = roundUp1Decimal_(producedWeightL + sEntry.produced_L);
      producedWeightS = roundUp1Decimal_(producedWeightS + sEntry.produced_S);
      totalRemainKg = roundUp1Decimal_(totalRemainKg + sEntry.remainKg);

      summaryGroupedList.push(sEntry);
    });

    const completionRate = totalOrderedKg > 0 ? Math.round((totalProducedKg / totalOrderedKg) * 1000) / 10 : 0;

    // 6. Xây dựng Dữ liệu Biểu đồ (Charts)
    const allDates = new Set();
    prodDateMap.forEach(function(val, d) { if (d) allDates.add(d); });
    planDateMap.forEach(function(val, d) { if (d) allDates.add(d); });

    const timeline = Array.from(allDates).map(function(d) {
      return {
        date: d,
        producedKg: prodDateMap.get(d) || 0,
        plannedKg: planDateMap.get(d) || 0
      };
    }).sort(function(a, b) {
      const aIso = formatCpdIsoDate_(a.date);
      const bIso = formatCpdIsoDate_(b.date);
      return aIso.localeCompare(bIso);
    });

    const sizeDistribution = {
      weightM: producedWeightM,
      weightL: producedWeightL,
      weightS: producedWeightS
    };

    const comparison = {
      orderedKg: totalOrderedKg,
      plannedKg: totalPlannedKg,
      producedKg: totalProducedKg,
      remainKg: totalRemainKg
    };

    const charts = {
      timeline: timeline,
      sizeDistribution: sizeDistribution,
      comparison: comparison
    };

    const kpi = {
      totalOrderedKg: totalOrderedKg,
      totalPlannedKg: totalPlannedKg,
      totalProducedKg: totalProducedKg,
      producedWeightM: producedWeightM,
      producedWeightL: producedWeightL,
      producedWeightS: producedWeightS,
      totalRemainKg: totalRemainKg,
      completionRate: completionRate
    };

    return {
      status: true,
      source: "supabase",
      data: {
        kpi: kpi,
        summary: kpi,
        summaryGrouped: summaryGroupedList,
        summaryRows: summaryGroupedList,
        detailSlips: detailSlipsList,
        detailSlipRows: detailSlipsList,
        charts: charts,
        planLogs: planLogs,
        detailLogs: detailLogs,
        databaseSource: "SUPABASE"
      }
    };
  } catch (err) {
    Logger.log("getCpComprehensiveReportData Supabase error: " + err.message + "\n" + err.stack);
    return { status: false, message: "Lỗi tải báo cáo tổng hợp từ Supabase: " + err.message };
  }
}

function seedCpProducedData(sessionToken, prodDateInput) {
  return { status: true, message: "Hệ thống đã sử dụng 100% Supabase Cloud." };
}
