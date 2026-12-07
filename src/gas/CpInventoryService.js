/**
 * ============================================================
 * CP INVENTORY & OUTBOUND SERVICE (RAW MATERIAL INVENTORY)
 * 
 * Module: Quản Lý Xuất Kho & Tồn Kho Nguyên Liệu (Xưởng CP & IP)
 * Database: Supabase PostgreSQL (whodhhsaojzfftzwdyrt)
 * Tables:
 *   - raw_material_positions: Danh mục vị trí kho / xưởng
 *   - raw_material_transactions: Nhật ký giao dịch nhập / xuất / tồn kho
 * ============================================================
 */

const DEFAULT_CP_POSITIONS = [
  { position_code: "CP_WH", position_name: "Kho Thành Phẩm CP (D-WH)", position_type: "WAREHOUSE", is_default_in: true, is_default_out: false, sort_order: 1, note: "Kho lưu trữ thành phẩm Compound (Mặc định nhập kho sản xuất)" },
  { position_code: "CP_D", position_name: "Xưởng CP (D)", position_type: "WORKSHOP", is_default_in: false, is_default_out: false, sort_order: 2, note: "Xưởng sản xuất Compound" },
  { position_code: "IP_C", position_name: "Xưởng IP (C)", position_type: "WORKSHOP", is_default_in: false, is_default_out: true, sort_order: 3, note: "Xưởng ép đế Phylon / IP (Mặc định xuất kho cấp liệu)" },
  { position_code: "RAW_A", position_name: "Kho Nguyên Liệu (A)", position_type: "WAREHOUSE", is_default_in: false, is_default_out: false, sort_order: 4, note: "Kho chứa nguyên vật liệu thô" },
  { position_code: "BUFFER", position_name: "Khu Vực Chờ / Đệm (Buffer)", position_type: "BUFFER", is_default_in: false, is_default_out: false, sort_order: 5, note: "Khu vực chuyển tiếp đệm giữa xưởng CP và IP" }
];

/**
 * 1. LẤY DANH MỤC VỊ TRÍ KHO (POSITIONS)
 */
function getCpPositions(sessionToken) {
  try {
    if (typeof fetchAllSupabaseRows_ === "function") {
      const rows = fetchAllSupabaseRows_("raw_material_positions", "*", "sort_order.asc");
      if (rows && rows.length > 0) {
        return { status: true, data: rows };
      }
    }
  } catch (err) {
    Logger.log("getCpPositions error: " + err.message);
  }
  return { status: true, data: DEFAULT_CP_POSITIONS };
}

/**
 * 2. LƯU GIAO DỊCH XUẤT KHO NGUYÊN LIỆU (OUTBOUND TRANSACTION)
 */
function saveCpOutboundTransaction(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!payload) {
    return { status: false, message: "Dữ liệu xuất kho không hợp lệ." };
  }

  const modelCode = String(payload.modelCode || "").trim().toUpperCase();
  const pantoneCode = String(payload.pantoneCode || "").trim();
  const separator = String(payload.separator || "").trim();
  const fromPosition = String(payload.fromPosition || "Kho Thành Phẩm CP (D-WH)").trim();
  const toPosition = String(payload.toPosition || "Xưởng IP (C)").trim();
  const transDate = formatCpdIsoDate_(payload.transDate || new Date());
  let shift = String(payload.shift || "Ca A").trim();
  if (shift === "Shift A") shift = "Ca A";
  if (shift === "Shift B") shift = "Ca B";
  if (shift !== "Ca A" && shift !== "Ca B") shift = "Ca A";

  const weightL = Number(payload.weightL) || 0;
  const weightS = Number(payload.weightS) || 0;
  let totalWeight = Number(payload.totalWeightKg || payload.totalWeight || 0);

  if (totalWeight <= 0 && (weightL > 0 || weightS > 0)) {
    totalWeight = Math.round((weightL + weightS) * 10) / 10;
  }

  if (!modelCode) {
    return { status: false, message: "Vui lòng chọn Model Code để xuất kho." };
  }
  if (!pantoneCode) {
    return { status: false, message: "Vui lòng chọn hoặc nhập Pantone Code." };
  }
  if (totalWeight <= 0) {
    return { status: false, message: "Vui lòng nhập khối lượng xuất kho > 0 kg." };
  }

  // VALIDATION: Pantone Code & Separator phải nằm trong Master Mapping
  try {
    if (typeof fetchAllSupabaseRows_ === "function") {
      const pRows = fetchAllSupabaseRows_("master_mapping", "code", "category.eq.pantone");
      if (pRows && pRows.length > 0) {
        const validPantoneSet = new Set(pRows.map(function(r) { return String(r.code || "").trim().toUpperCase(); }));
        if (!validPantoneSet.has(pantoneCode.toUpperCase())) {
          return { status: false, message: "Mã màu Pantone [" + pantoneCode + "] không tồn tại trong danh mục Mapping! Vui lòng chọn đúng mã màu từ danh mục." };
        }
      }
      if (separator) {
        const sRows = fetchAllSupabaseRows_("master_mapping", "code", "category.eq.separator");
        if (sRows && sRows.length > 0) {
          const validSepSet = new Set(sRows.map(function(r) { return String(r.code || "").trim().toUpperCase(); }));
          if (!validSepSet.has(separator.toUpperCase())) {
            return { status: false, message: "Màu ngăn Separator [" + separator + "] không tồn tại trong danh mục Mapping! Vui lòng chọn từ danh sách hoặc để trống." };
          }
        }
      }
    }
  } catch(vErr) {
    Logger.log("Mapping validation check note: " + vErr.message);
  }

  const batchL = weightL >= 70 ? Math.round(weightL / 70) : (weightL > 0 ? 1 : 0);
  const batchS = weightS >= 35 ? Math.round(weightS / 35) : (weightS > 0 ? 1 : 0);
  const totalBatch = batchL + batchS;

  const creator = (session.user && session.user.fullName) || (session.user && session.user.username) || "User";
  const nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss");
  const randSuffix = Math.floor(100 + Math.random() * 900);
  const transCode = "TX-OUT-" + nowStr + "-" + randSuffix;

  const record = {
    trans_code: transCode,
    trans_type: "OUTBOUND",
    trans_date: transDate,
    shift: shift,
    from_position: fromPosition,
    to_position: toPosition,
    model_code: modelCode,
    pantone_code: pantoneCode,
    separator: separator,
    batch_l_qty: batchL,
    batch_s_qty: batchS,
    total_batch_qty: totalBatch,
    weight_l_kg: weightL,
    weight_s_kg: weightS,
    total_weight_kg: totalWeight,
    ref_type: "OUTBOUND_DISPATCH",
    ref_id: transCode,
    slip_no: String(payload.slipNo || "-").trim(),
    plan_id: String(payload.planId || "").trim(),
    deliverer_name: String(payload.delivererName || creator).trim(),
    receiver_name: String(payload.receiverName || "-").trim(),
    status: "COMPLETED",
    note: String(payload.note || "").trim(),
    created_by: creator
  };

  try {
    const res = supabaseFetch_("/rest/v1/raw_material_transactions", {
      method: "post",
      payload: JSON.stringify([record]),
      headers: { "Prefer": "return=representation" }
    });

    return {
      status: true,
      message: "Tạo phiếu xuất kho thành công: " + transCode + " (" + totalWeight + " kg) từ " + fromPosition + " → " + toPosition,
      transCode: transCode,
      data: record
    };
  } catch (err) {
    Logger.log("saveCpOutboundTransaction Supabase error: " + err.message);
    return {
      status: false,
      message: "Lỗi lưu phiếu xuất kho vào Supabase: " + err.message + ". (Vui lòng đảm bảo đã chạy file supabase_raw_material_inventory_schema.sql trong Supabase SQL Editor)."
    };
  }
}

/**
 * 3. XÓA BẢN GHI GIAO DỊCH (TRANSACTION)
 */
function deleteCpTransaction(sessionToken, transCode) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  if (!transCode) {
    return { status: false, message: "Thiếu mã giao dịch cần xóa." };
  }

  try {
    supabaseFetch_("/rest/v1/raw_material_transactions?trans_code=eq." + encodeURIComponent(transCode), {
      method: "delete"
    });
    return { status: true, message: "Đã xóa giao dịch " + transCode + " thành công." };
  } catch (err) {
    Logger.log("deleteCpTransaction Supabase error: " + err.message);
    return { status: false, message: "Lỗi xóa giao dịch trên Supabase: " + err.message };
  }
}

/**
 * 4. LẤY DỮ LIỆU XUẤT KHO (OUTBOUND DATA & KPIS)
 */
function getCpOutboundData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  options = options || {};

  try {
    let transList = [];
    if (typeof fetchAllSupabaseRows_ === "function") {
      try {
        transList = fetchAllSupabaseRows_("raw_material_transactions", "*", "trans_date.desc,id.desc");
      } catch (e) {
        Logger.log("fetchAllSupabaseRows_ raw_material_transactions: " + e.message);
      }
    }

    const outboundRows = transList.filter(function(r) {
      return String(r.trans_type || "").toUpperCase() === "OUTBOUND" && String(r.status || "").toUpperCase() !== "CANCELLED";
    });

    const positionsRes = getCpPositions(sessionToken);
    const positions = positionsRes.status ? positionsRes.data : DEFAULT_CP_POSITIONS;

    // Master options: lấy danh sách Model & Pantone từ Orders / Production
    const modelSet = new Set();
    const pantoneMap = {};
    const todayStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd");

    let totalWeightKg = 0;
    let totalBatches = 0;
    let todayWeightKg = 0;
    const modelQtyMap = {};
    const pantoneQtyMap = {};

    outboundRows.forEach(function(r) {
      const w = Number(r.total_weight_kg) || 0;
      const b = Number(r.total_batch_qty) || 0;
      const m = String(r.model_code || "").trim().toUpperCase();
      const p = String(r.pantone_code || "").trim();

      totalWeightKg += w;
      totalBatches += b;

      if (r.trans_date === todayStr) {
        todayWeightKg += w;
      }

      if (m) {
        modelSet.add(m);
        modelQtyMap[m] = (modelQtyMap[m] || 0) + w;
      }
      if (p) {
        const pKey = m ? (m + " | " + p) : p;
        pantoneQtyMap[pKey] = (pantoneQtyMap[pKey] || 0) + w;
      }
    });

    // Top models
    const topModels = Object.keys(modelQtyMap)
      .map(function(k) { return { modelCode: k, weightKg: Math.round(modelQtyMap[k] * 10) / 10 }; })
      .sort(function(a, b) { return b.weightKg - a.weightKg; })
      .slice(0, 5);

    // Bổ sung options từ cpd_requirement để người dùng chọn khi tạo phiếu mới
    try {
      if (typeof fetchAllSupabaseRows_ === "function") {
        const reqRows = fetchAllSupabaseRows_("cpd_requirement", "model_code,pantone_code,separator", "id.asc");
        reqRows.forEach(function(row) {
          const m = String(row.model_code || "").trim().toUpperCase();
          const p = String(row.pantone_code || "").trim();
          const s = String(row.separator || "").trim();
          if (m) {
            modelSet.add(m);
            if (!pantoneMap[m]) pantoneMap[m] = new Set();
            if (p) pantoneMap[m].add(p + (s ? (" | " + s) : ""));
          }
        });
      }
    } catch(e) {}

    const pantoneObj = {};
    Object.keys(pantoneMap).forEach(function(m) {
      pantoneObj[m] = Array.from(pantoneMap[m]);
    });

    // Bổ sung danh mục Master Mapping chuẩn (Pantone Code, Separator, Model Code)
    let mappingPantone = [];
    let mappingSeparator = [];
    let mappingModel = [];
    try {
      if (typeof fetchAllSupabaseRows_ === "function") {
        const mapRows = fetchAllSupabaseRows_("master_mapping", "category,code,description", "code.asc");
        mapRows.forEach(function(mr) {
          const cat = String(mr.category || "").toLowerCase();
          const code = String(mr.code || "").trim();
          const desc = String(mr.description || "").trim();
          if (cat === "pantone" && code) {
            mappingPantone.push({ code: code, description: desc });
          } else if (cat === "separator" && code) {
            mappingSeparator.push({ code: code, description: desc });
          } else if (cat === "model" && code) {
            mappingModel.push({ code: code, description: desc });
          }
        });
      }
    } catch(mErr) {
      Logger.log("Load mapping for outbound error: " + mErr.message);
    }

    if (mappingPantone.length === 0 && typeof getMappingAllData === "function") {
      try {
        const fullMap = getMappingAllData(sessionToken);
        if (fullMap && fullMap.status && fullMap.data) {
          mappingPantone = (fullMap.data.pantone || []).map(function(p) { return { code: p.code, description: "" }; });
          mappingSeparator = (fullMap.data.separator || []).map(function(s) { return { code: s.code, description: s.description || "" }; });
          mappingModel = (fullMap.data.model || []).map(function(m) { return { code: m.code, description: "" }; });
        }
      } catch (fErr) {
        Logger.log("Fallback getMappingAllData error: " + fErr.message);
      }
    }

    mappingModel.forEach(function(m) { if (m.code) modelSet.add(m.code.toUpperCase()); });

    return {
      status: true,
      data: {
        records: outboundRows,
        positions: positions,
        kpis: {
          totalWeightKg: Math.round(totalWeightKg * 10) / 10,
          totalBatches: totalBatches,
          totalDispatches: outboundRows.length,
          todayWeightKg: Math.round(todayWeightKg * 10) / 10,
          topModels: topModels
        },
        modelOptions: Array.from(modelSet).sort(),
        pantoneOptions: pantoneObj,
        mapping: {
          pantone: mappingPantone,
          separator: mappingSeparator,
          model: mappingModel
        }
      }
    };
  } catch (err) {
    Logger.log("getCpOutboundData error: " + err.message);
    return { status: false, message: "Lỗi đọc dữ liệu xuất kho: " + err.message };
  }
}

/**
 * 5. LẤY DỮ LIỆU TỒN KHO THỜI GIAN THỰC (REAL-TIME RAW MATERIAL INVENTORY)
 * Tính toán trực tiếp từ sổ nhật ký giao dịch: Tồn = Tổng Nhập (INBOUND) - Tổng Xuất (OUTBOUND)
 */
function getCpInventoryData(sessionToken, options) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  options = options || {};

  try {
    let transList = [];
    if (typeof fetchAllSupabaseRows_ === "function") {
      try {
        transList = fetchAllSupabaseRows_("raw_material_transactions", "*", "trans_date.desc,id.desc");
      } catch (e) {
        Logger.log("fetchAllSupabaseRows_ raw_material_transactions error: " + e.message);
      }
    }

    const positionsRes = getCpPositions(sessionToken);
    const positions = positionsRes.status ? positionsRes.data : DEFAULT_CP_POSITIONS;

    // Map vị trí để tra cứu nhanh
    const posMap = {};
    positions.forEach(function(p) { posMap[p.position_name] = p; posMap[p.position_code] = p; });

    // Tính toán số dư tồn kho theo: Model + Pantone + Separator + Position
    const stockMap = {}; // key: model|pantone|separator|position
    const itemStockMap = {}; // key: model|pantone|separator (tổng hợp qua mọi vị trí)
    const posStockMap = {}; // key: position_name (tổng hợp toàn bộ trong vị trí)

    positions.forEach(function(p) {
      posStockMap[p.position_name] = {
        positionCode: p.position_code,
        positionName: p.position_name,
        positionType: p.position_type,
        inboundKg: 0,
        outboundKg: 0,
        balanceKg: 0,
        balanceBatches: 0,
        skuCount: 0
      };
    });

    let globalInboundKg = 0;
    let globalOutboundKg = 0;
    let globalInboundBatches = 0;
    let globalOutboundBatches = 0;

    transList.forEach(function(tx) {
      if (String(tx.status || "").toUpperCase() === "CANCELLED") return;

      const tType = String(tx.trans_type || "").toUpperCase();
      const m = String(tx.model_code || "").trim().toUpperCase();
      const p = String(tx.pantone_code || "").trim();
      const s = String(tx.separator || "").trim();
      const wL = Number(tx.weight_l_kg) || 0;
      const wS = Number(tx.weight_s_kg) || 0;
      const totW = Number(tx.total_weight_kg) || (wL + wS) || 0;
      const bL = Number(tx.batch_l_qty) || 0;
      const bS = Number(tx.batch_s_qty) || 0;
      const totB = Number(tx.total_batch_qty) || (bL + bS) || 0;

      const itemKey = m + "|" + p + "|" + s;

      if (!itemStockMap[itemKey]) {
        itemStockMap[itemKey] = {
          modelCode: m,
          pantoneCode: p,
          separator: s,
          inboundKg: 0,
          outboundKg: 0,
          balanceKg: 0,
          inboundBatches: 0,
          outboundBatches: 0,
          balanceBatches: 0,
          batchL: 0,
          batchS: 0,
          weightL: 0,
          weightS: 0,
          positionsMap: {}
        };
      }

      if (tType === "INBOUND") {
        // Nhập kho vào to_position
        const targetPos = String(tx.to_position || "Xưởng CP (D)").trim() || "Xưởng CP (D)";
        const key = itemKey + "|" + targetPos;

        if (!stockMap[key]) {
          stockMap[key] = {
            modelCode: m,
            pantoneCode: p,
            separator: s,
            position: targetPos,
            inboundKg: 0,
            outboundKg: 0,
            balanceKg: 0,
            weightL: 0,
            weightS: 0,
            batchL: 0,
            batchS: 0,
            balanceBatches: 0
          };
        }

        stockMap[key].inboundKg += totW;
        stockMap[key].balanceKg += totW;
        stockMap[key].weightL += wL;
        stockMap[key].weightS += wS;
        stockMap[key].batchL += bL;
        stockMap[key].batchS += bS;
        stockMap[key].balanceBatches += totB;

        itemStockMap[itemKey].inboundKg += totW;
        itemStockMap[itemKey].balanceKg += totW;
        itemStockMap[itemKey].inboundBatches += totB;
        itemStockMap[itemKey].balanceBatches += totB;
        itemStockMap[itemKey].weightL += wL;
        itemStockMap[itemKey].weightS += wS;
        itemStockMap[itemKey].batchL += bL;
        itemStockMap[itemKey].batchS += bS;

        if (!itemStockMap[itemKey].positionsMap[targetPos]) {
          itemStockMap[itemKey].positionsMap[targetPos] = 0;
        }
        itemStockMap[itemKey].positionsMap[targetPos] += totW;

        if (!posStockMap[targetPos]) {
          posStockMap[targetPos] = { positionCode: targetPos, positionName: targetPos, positionType: "WORKSHOP", inboundKg: 0, outboundKg: 0, balanceKg: 0, balanceBatches: 0, skuCount: 0 };
        }
        posStockMap[targetPos].inboundKg += totW;
        posStockMap[targetPos].balanceKg += totW;
        posStockMap[targetPos].balanceBatches += totB;

        globalInboundKg += totW;
        globalInboundBatches += totB;
      } else if (tType === "OUTBOUND") {
        // Xuất kho từ from_position
        const fromPos = String(tx.from_position || "Xưởng CP (D)").trim() || "Xưởng CP (D)";
        const toPos = String(tx.to_position || "Xưởng IP (C)").trim() || "Xưởng IP (C)";
        const key = itemKey + "|" + fromPos;

        if (!stockMap[key]) {
          stockMap[key] = {
            modelCode: m,
            pantoneCode: p,
            separator: s,
            position: fromPos,
            inboundKg: 0,
            outboundKg: 0,
            balanceKg: 0,
            weightL: 0,
            weightS: 0,
            batchL: 0,
            batchS: 0,
            balanceBatches: 0
          };
        }

        stockMap[key].outboundKg += totW;
        stockMap[key].balanceKg -= totW;
        stockMap[key].weightL -= wL;
        stockMap[key].weightS -= wS;
        stockMap[key].batchL -= bL;
        stockMap[key].batchS -= bS;
        stockMap[key].balanceBatches -= totB;

        itemStockMap[itemKey].outboundKg += totW;
        itemStockMap[itemKey].balanceKg -= totW;
        itemStockMap[itemKey].outboundBatches += totB;
        itemStockMap[itemKey].balanceBatches -= totB;
        itemStockMap[itemKey].weightL -= wL;
        itemStockMap[itemKey].weightS -= wS;
        itemStockMap[itemKey].batchL -= bL;
        itemStockMap[itemKey].batchS -= bS;

        if (!itemStockMap[itemKey].positionsMap[fromPos]) {
          itemStockMap[itemKey].positionsMap[fromPos] = 0;
        }
        itemStockMap[itemKey].positionsMap[fromPos] -= totW;

        if (!posStockMap[fromPos]) {
          posStockMap[fromPos] = { positionCode: fromPos, positionName: fromPos, positionType: "WORKSHOP", inboundKg: 0, outboundKg: 0, balanceKg: 0, balanceBatches: 0, skuCount: 0 };
        }
        posStockMap[fromPos].outboundKg += totW;
        posStockMap[fromPos].balanceKg -= totW;
        posStockMap[fromPos].balanceBatches -= totB;

        // Nếu nơi nhận là một vị trí quản lý (vd: Xưởng IP (C)), cũng cộng tồn kho nhận được
        if (toPos && toPos !== "-" && toPos !== fromPos) {
          const toKey = itemKey + "|" + toPos;
          if (!stockMap[toKey]) {
            stockMap[toKey] = {
              modelCode: m,
              pantoneCode: p,
              separator: s,
              position: toPos,
              inboundKg: 0,
              outboundKg: 0,
              balanceKg: 0,
              weightL: 0,
              weightS: 0,
              batchL: 0,
              batchS: 0,
              balanceBatches: 0
            };
          }
          stockMap[toKey].inboundKg += totW;
          stockMap[toKey].balanceKg += totW;
          stockMap[toKey].weightL += wL;
          stockMap[toKey].weightS += wS;
          stockMap[toKey].batchL += bL;
          stockMap[toKey].batchS += bS;
          stockMap[toKey].balanceBatches += totB;

          if (!posStockMap[toPos]) {
            posStockMap[toPos] = { positionCode: toPos, positionName: toPos, positionType: "WORKSHOP", inboundKg: 0, outboundKg: 0, balanceKg: 0, balanceBatches: 0, skuCount: 0 };
          }
          posStockMap[toPos].inboundKg += totW;
          posStockMap[toPos].balanceKg += totW;
          posStockMap[toPos].balanceBatches += totB;

          if (!itemStockMap[itemKey].positionsMap[toPos]) {
            itemStockMap[itemKey].positionsMap[toPos] = 0;
          }
          itemStockMap[itemKey].positionsMap[toPos] += totW;
        }

        globalOutboundKg += totW;
        globalOutboundBatches += totB;
      }
    });

    // Làm tròn số và tính số SKU
    const itemsList = Object.values(itemStockMap).map(function(item) {
      item.inboundKg = Math.round(item.inboundKg * 10) / 10;
      item.outboundKg = Math.round(item.outboundKg * 10) / 10;
      item.balanceKg = Math.round(item.balanceKg * 10) / 10;
      item.weightL = Math.round(item.weightL * 10) / 10;
      item.weightS = Math.round(item.weightS * 10) / 10;
      return item;
    }).sort(function(a, b) {
      if (a.modelCode !== b.modelCode) return a.modelCode.localeCompare(b.modelCode);
      return a.pantoneCode.localeCompare(b.pantoneCode);
    });

    const stockItemsDetailed = Object.values(stockMap).map(function(it) {
      it.inboundKg = Math.round(it.inboundKg * 10) / 10;
      it.outboundKg = Math.round(it.outboundKg * 10) / 10;
      it.balanceKg = Math.round(it.balanceKg * 10) / 10;
      it.weightL = Math.round(it.weightL * 10) / 10;
      it.weightS = Math.round(it.weightS * 10) / 10;
      return it;
    }).sort(function(a, b) {
      if (a.modelCode !== b.modelCode) return a.modelCode.localeCompare(b.modelCode);
      if (a.pantoneCode !== b.pantoneCode) return a.pantoneCode.localeCompare(b.pantoneCode);
      return a.position.localeCompare(b.position);
    });

    // Đếm SKU cho từng vị trí
    stockItemsDetailed.forEach(function(it) {
      if (it.balanceKg > 0 && posStockMap[it.position]) {
        posStockMap[it.position].skuCount++;
      }
    });

    const positionList = Object.values(posStockMap).map(function(pos) {
      pos.inboundKg = Math.round(pos.inboundKg * 10) / 10;
      pos.outboundKg = Math.round(pos.outboundKg * 10) / 10;
      pos.balanceKg = Math.round(pos.balanceKg * 10) / 10;
      pos.totalStockKg = pos.balanceKg;
      pos.totalBatches = pos.balanceBatches || 0;
      pos.skusCount = pos.skuCount || 0;
      return pos;
    });

    const globalBalanceKg = Math.max(0, Math.round((globalInboundKg - globalOutboundKg) * 10) / 10);
    const globalBalanceBatches = Math.max(0, globalInboundBatches - globalOutboundBatches);
    const activeSkus = itemsList.filter(function(it) { return it.balanceKg > 0; }).length;

    const cpDStock = posStockMap["Xưởng CP (D)"] ? posStockMap["Xưởng CP (D)"].balanceKg : 0;
    const cpWhStock = posStockMap["Kho Thành Phẩm CP (D-WH)"] ? posStockMap["Kho Thành Phẩm CP (D-WH)"].balanceKg : 0;
    const ipCStock = posStockMap["Xưởng IP (C)"] ? posStockMap["Xưởng IP (C)"].balanceKg : 0;

    // Master options: lấy danh sách Model & Pantone cho modal điều chỉnh tồn kho
    const modelSet = new Set();
    const pantoneMap = {};
    stockItemsDetailed.forEach(function(it) {
      if (it.modelCode) {
        modelSet.add(it.modelCode);
        if (!pantoneMap[it.modelCode]) pantoneMap[it.modelCode] = new Set();
        if (it.pantoneCode) {
          pantoneMap[it.modelCode].add(it.pantoneCode + (it.separator ? (" | " + it.separator) : ""));
        }
      }
    });

    let mappingPantone = [];
    let mappingSeparator = [];
    let mappingModel = [];
    try {
      if (typeof fetchAllSupabaseRows_ === "function") {
        const mapRows = fetchAllSupabaseRows_("master_mapping", "category,code,description", "code.asc");
        mapRows.forEach(function(mr) {
          const cat = String(mr.category || "").toLowerCase();
          const code = String(mr.code || "").trim();
          const desc = String(mr.description || "").trim();
          if (cat === "pantone" && code) {
            mappingPantone.push({ code: code, description: desc });
          } else if (cat === "separator" && code) {
            mappingSeparator.push({ code: code, description: desc });
          } else if (cat === "model" && code) {
            mappingModel.push({ code: code, description: desc });
            modelSet.add(code.toUpperCase());
          }
        });
      }
    } catch(mErr) {
      Logger.log("Load mapping for inventory error: " + mErr.message);
    }

    const pantoneObj = {};
    Object.keys(pantoneMap).forEach(function(m) {
      pantoneObj[m] = Array.from(pantoneMap[m]);
    });

    return {
      status: true,
      data: {
        items: itemsList,
        detailedStock: stockItemsDetailed,
        positions: positionList,
        positionSummary: positionList,
        transactions: transList,
        recentTransactions: transList,
        modelOptions: Array.from(modelSet).sort(),
        pantoneOptions: pantoneObj,
        mapping: {
          model: mappingModel,
          pantone: mappingPantone,
          separator: mappingSeparator
        },
        kpis: {
          totalStockKg: globalBalanceKg,
          totalStockBatches: globalBalanceBatches,
          cpDStockKg: cpDStock,
          cpWhStockKg: cpWhStock,
          ipCStockKg: ipCStock,
          totalInboundKg: Math.round(globalInboundKg * 10) / 10,
          totalOutboundKg: Math.round(globalOutboundKg * 10) / 10,
          totalTransactions: transList.length,
          activeSkusCount: activeSkus
        }
      }
    };
  } catch (err) {
    Logger.log("getCpInventoryData error: " + err.message);
    return { status: false, message: "Lỗi tải dữ liệu tồn kho: " + err.message };
  }
}

/**
 * 6. ĐIỀU CHỈNH TỒN KHO THỰC TẾ (STOCK ADJUSTMENT / INVENTORY AUDIT)
 * Cân bằng số lượng Size L & S thực tế vào sổ raw_material_transactions:
 * - Thực tế < Hệ thống -> Tự động tạo phiếu OUTBOUND để trừ kho
 * - Thực tế > Hệ thống -> Tự động tạo phiếu INBOUND để cộng kho
 * - Khác nhau từng size -> Tự động tạo phiếu cân bằng tương ứng cho từng size
 */
function saveCpStockAdjustment(sessionToken, payload) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  payload = payload || {};
  const modelCode = String(payload.modelCode || "").trim().toUpperCase();
  const pantoneCode = String(payload.pantoneCode || "").trim();
  const separator = String(payload.separator || "").trim();
  const position = String(payload.position || "Kho Thành Phẩm CP (D-WH)").trim() || "Kho Thành Phẩm CP (D-WH)";
  const actualWeightL = Math.max(0, Number(payload.actualWeightL) || 0);
  const actualWeightS = Math.max(0, Number(payload.actualWeightS) || 0);
  const actualTotalWeight = Math.round((actualWeightL + actualWeightS) * 10) / 10;
  const adjustDate = payload.adjustDate || Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd");
  const shift = String(payload.shift || "Ca A").trim();
  const reason = String(payload.reason || "Kiểm kê định kỳ").trim();
  const note = String(payload.note || "").trim();
  const operator = String(payload.operator || (session.user && (session.user.name || session.user.username)) || "Thủ kho CP").trim();

  if (!modelCode) {
    return { status: false, message: "Vui lòng chọn hoặc nhập Model Code." };
  }
  if (!pantoneCode) {
    return { status: false, message: "Vui lòng chọn hoặc nhập Pantone Code." };
  }

  try {
    // 1. Tính toán số dư tồn kho hiện tại trên hệ thống của SKU này tại vị trí chỉ định
    let transList = [];
    if (typeof fetchAllSupabaseRows_ === "function") {
      transList = fetchAllSupabaseRows_("raw_material_transactions", "*", "id.asc");
    }

    let curWeightL = 0;
    let curWeightS = 0;
    let curTotalWeight = 0;

    transList.forEach(function(tx) {
      if (String(tx.status || "").toUpperCase() === "CANCELLED") return;
      const tType = String(tx.trans_type || "").toUpperCase();
      const m = String(tx.model_code || "").trim().toUpperCase();
      const p = String(tx.pantone_code || "").trim();
      const s = String(tx.separator || "").trim();
      if (m !== modelCode || p !== pantoneCode || s !== separator) return;

      const wL = Number(tx.weight_l_kg) || 0;
      const wS = Number(tx.weight_s_kg) || 0;
      const totW = Number(tx.total_weight_kg) || (wL + wS) || 0;
      const fromPos = String(tx.from_position || "").trim();
      const toPos = String(tx.to_position || "").trim();

      if (tType === "INBOUND") {
        if (toPos === position) {
          curWeightL += wL;
          curWeightS += wS;
          curTotalWeight += totW;
        }
      } else if (tType === "OUTBOUND") {
        if (fromPos === position) {
          curWeightL -= wL;
          curWeightS -= wS;
          curTotalWeight -= totW;
        }
        if (toPos === position && toPos !== fromPos) {
          curWeightL += wL;
          curWeightS += wS;
          curTotalWeight += totW;
        }
      }
    });

    curWeightL = Math.max(0, Math.round(curWeightL * 10) / 10);
    curWeightS = Math.max(0, Math.round(curWeightS * 10) / 10);
    curTotalWeight = Math.max(0, Math.round(curTotalWeight * 10) / 10);

    const diffL = Math.round((actualWeightL - curWeightL) * 10) / 10;
    const diffS = Math.round((actualWeightS - curWeightS) * 10) / 10;
    const diffTotal = Math.round((actualTotalWeight - curTotalWeight) * 10) / 10;

    if (diffL === 0 && diffS === 0) {
      return { status: false, message: "Số lượng kiểm kê thực tế (L: " + actualWeightL + " kg, S: " + actualWeightS + " kg) hoàn toàn trùng khớp với tồn kho hiện tại trên hệ thống. Không cần điều chỉnh." };
    }

    const createdTransactions = [];
    const nowIso = new Date().toISOString();
    const timeCode = Utilities.formatDate(new Date(), "GMT+7", "yyyyMMdd-HHmmss");
    const randSuffix = Math.floor(Math.random() * 900 + 100);

    // Trường hợp 1: Cả 2 size đều giảm (hoặc 1 giảm, 1 không đổi) -> Tạo 1 phiếu OUTBOUND cân bằng
    if (diffL <= 0 && diffS <= 0) {
      const outL = Math.abs(diffL);
      const outS = Math.abs(diffS);
      const outTot = Math.round((outL + outS) * 10) / 10;
      const bL = Math.ceil(outL / 70);
      const bS = Math.ceil(outS / 35);

      const adjNote = (note ? (note + " | ") : "") + "Điều chỉnh giảm sau kiểm kê (" + reason + ": Hệ thống L=" + curWeightL + ", S=" + curWeightS + " kg -> Thực tế L=" + actualWeightL + ", S=" + actualWeightS + " kg)";
      const txCode = "TX-ADJ-OUT-" + timeCode + "-" + randSuffix;

      const record = {
        trans_code: txCode,
        trans_type: "OUTBOUND",
        trans_date: adjustDate,
        shift: shift,
        from_position: position,
        to_position: "-",
        model_code: modelCode,
        pantone_code: pantoneCode,
        separator: separator,
        weight_l_kg: outL,
        weight_s_kg: outS,
        total_weight_kg: outTot,
        batch_l_qty: bL,
        batch_s_qty: bS,
        total_batch_qty: bL + bS,
        ref_type: "STOCK_ADJUSTMENT",
        ref_id: "ADJ-" + timeCode,
        deliverer_name: operator,
        receiver_name: "Kiểm Kê Kho",
        status: "COMPLETED",
        note: adjNote,
        created_by: operator,
        created_at: nowIso,
        updated_at: nowIso
      };

      supabaseFetch_("/rest/v1/raw_material_transactions", {
        method: "post",
        payload: [record],
        prefer: "return=representation"
      });
      createdTransactions.push(record);
    }
    // Trường hợp 2: Cả 2 size đều tăng (hoặc 1 tăng, 1 không đổi) -> Tạo 1 phiếu INBOUND cân bằng
    else if (diffL >= 0 && diffS >= 0) {
      const inL = diffL;
      const inS = diffS;
      const inTot = Math.round((inL + inS) * 10) / 10;
      const bL = Math.ceil(inL / 70);
      const bS = Math.ceil(inS / 35);

      const adjNote = (note ? (note + " | ") : "") + "Điều chỉnh tăng sau kiểm kê (" + reason + ": Hệ thống L=" + curWeightL + ", S=" + curWeightS + " kg -> Thực tế L=" + actualWeightL + ", S=" + actualWeightS + " kg)";
      const txCode = "TX-ADJ-IN-" + timeCode + "-" + randSuffix;

      const record = {
        trans_code: txCode,
        trans_type: "INBOUND",
        trans_date: adjustDate,
        shift: shift,
        from_position: "-",
        to_position: position,
        model_code: modelCode,
        pantone_code: pantoneCode,
        separator: separator,
        weight_l_kg: inL,
        weight_s_kg: inS,
        total_weight_kg: inTot,
        batch_l_qty: bL,
        batch_s_qty: bS,
        total_batch_qty: bL + bS,
        ref_type: "STOCK_ADJUSTMENT",
        ref_id: "ADJ-" + timeCode,
        deliverer_name: "Kiểm Kê Kho",
        receiver_name: operator,
        status: "COMPLETED",
        note: adjNote,
        created_by: operator,
        created_at: nowIso,
        updated_at: nowIso
      };

      supabaseFetch_("/rest/v1/raw_material_transactions", {
        method: "post",
        payload: [record],
        prefer: "return=representation"
      });
      createdTransactions.push(record);
    }
    // Trường hợp 3: 1 size tăng, 1 size giảm -> Tạo 1 INBOUND cho size tăng và 1 OUTBOUND cho size giảm
    else {
      // 1. Size tăng (INBOUND)
      if (diffL > 0 || diffS > 0) {
        const inL = Math.max(0, diffL);
        const inS = Math.max(0, diffS);
        const inTot = Math.round((inL + inS) * 10) / 10;
        const bL = Math.ceil(inL / 70);
        const bS = Math.ceil(inS / 35);
        const txInCode = "TX-ADJ-IN-" + timeCode + "-1";
        const inRecord = {
          trans_code: txInCode,
          trans_type: "INBOUND",
          trans_date: adjustDate,
          shift: shift,
          from_position: "-",
          to_position: position,
          model_code: modelCode,
          pantone_code: pantoneCode,
          separator: separator,
          weight_l_kg: inL,
          weight_s_kg: inS,
          total_weight_kg: inTot,
          batch_l_qty: bL,
          batch_s_qty: bS,
          total_batch_qty: bL + bS,
          ref_type: "STOCK_ADJUSTMENT",
          ref_id: "ADJ-" + timeCode,
          deliverer_name: "Kiểm Kê Kho",
          receiver_name: operator,
          status: "COMPLETED",
          note: (note ? (note + " | ") : "") + "Điều chỉnh tăng size kiểm kê (" + reason + ": Thực tế L=" + actualWeightL + ", S=" + actualWeightS + " kg)",
          created_by: operator,
          created_at: nowIso,
          updated_at: nowIso
        };
        supabaseFetch_("/rest/v1/raw_material_transactions", { method: "post", payload: [inRecord] });
        createdTransactions.push(inRecord);
      }
      // 2. Size giảm (OUTBOUND)
      if (diffL < 0 || diffS < 0) {
        const outL = Math.abs(Math.min(0, diffL));
        const outS = Math.abs(Math.min(0, diffS));
        const outTot = Math.round((outL + outS) * 10) / 10;
        const bL = Math.ceil(outL / 70);
        const bS = Math.ceil(outS / 35);
        const txOutCode = "TX-ADJ-OUT-" + timeCode + "-2";
        const outRecord = {
          trans_code: txOutCode,
          trans_type: "OUTBOUND",
          trans_date: adjustDate,
          shift: shift,
          from_position: position,
          to_position: "-",
          model_code: modelCode,
          pantone_code: pantoneCode,
          separator: separator,
          weight_l_kg: outL,
          weight_s_kg: outS,
          total_weight_kg: outTot,
          batch_l_qty: bL,
          batch_s_qty: bS,
          total_batch_qty: bL + bS,
          ref_type: "STOCK_ADJUSTMENT",
          ref_id: "ADJ-" + timeCode,
          deliverer_name: operator,
          receiver_name: "Kiểm Kê Kho",
          status: "COMPLETED",
          note: (note ? (note + " | ") : "") + "Điều chỉnh giảm size kiểm kê (" + reason + ": Thực tế L=" + actualWeightL + ", S=" + actualWeightS + " kg)",
          created_by: operator,
          created_at: nowIso,
          updated_at: nowIso
        };
        supabaseFetch_("/rest/v1/raw_material_transactions", { method: "post", payload: [outRecord] });
        createdTransactions.push(outRecord);
      }
    }

    return {
      status: true,
      message: "Điều chỉnh tồn kho thành công! Đã tự động tạo " + createdTransactions.length + " giao dịch cân bằng (" + (diffTotal >= 0 ? "+" : "") + diffTotal + " kg).",
      modelCode: modelCode,
      data: createdTransactions
    };
  } catch(err) {
    Logger.log("saveCpStockAdjustment error: " + err.message);
    return { status: false, message: "Lỗi điều chỉnh tồn kho: " + err.message };
  }
}

/**
 * 6. ĐỒNG BỘ LỊCH SỬ SẢN XUẤT TỪ CP_PRODUCTION VÀO SỔ TRANSACTION
 * (Dành cho việc nạp dữ liệu cũ đã sản xuất trước đây vào bảng Transaction)
 */
function syncHistoricalCpProductionToTransactions(sessionToken) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: "UNAUTHORIZED", message: "Phiên làm việc hết hạn." };
  }

  try {
    const prodList = fetchAllSupabaseRows_("cp_production", "*", "id.asc");
    if (!prodList || prodList.length === 0) {
      return { status: true, message: "Không có dữ liệu sản xuất nào để đồng bộ." };
    }

    let existingTx = [];
    try {
      existingTx = fetchAllSupabaseRows_("raw_material_transactions", "ref_id", "id.asc");
    } catch(e) {}

    const existingRefIds = new Set();
    existingTx.forEach(function(tx) {
      if (tx.ref_id) existingRefIds.add(String(tx.ref_id).trim());
    });

    const rowsToPost = [];
    prodList.forEach(function(p) {
      const recId = String(p.record_id || "").trim();
      if (!recId || existingRefIds.has(recId)) return;

      const wL = Number(p.weight_l_kg) || 0;
      const wS = Number(p.weight_s_kg) || 0;
      const totW = Number(p.total_weight_kg) || (wL + wS) || 0;
      const bL = Number(p.batch_l_qty) || (wL >= 70 ? Math.round(wL / 70) : (wL > 0 ? 1 : 0));
      const bS = Number(p.batch_s_qty) || (wS >= 35 ? Math.round(wS / 35) : (wS > 0 ? 1 : 0));

      const transCode = "TX-IN-" + recId.replace(/^CP-REC-/, "");

      rowsToPost.push({
        trans_code: transCode,
        trans_type: "INBOUND",
        trans_date: formatCpdIsoDate_(p.prod_date || new Date()),
        shift: String(p.shift || "Ca A").trim(),
        from_position: "Xưởng CP (D)",
        to_position: "Kho Thành Phẩm CP (D-WH)",
        model_code: String(p.model_code || "").trim().toUpperCase(),
        pantone_code: String(p.pantone_code || "").trim(),
        separator: String(p.separator || "").trim(),
        batch_l_qty: bL,
        batch_s_qty: bS,
        total_batch_qty: bL + bS,
        weight_l_kg: wL,
        weight_s_kg: wS,
        total_weight_kg: totW,
        ref_type: "PRODUCTION",
        ref_id: recId,
        slip_no: String(p.slip_no || "-").trim(),
        plan_id: String(p.plan_id || "").trim(),
        deliverer_name: String(p.created_by || "User").trim(),
        receiver_name: "Kho Thành Phẩm CP (D-WH)",
        status: "COMPLETED",
        note: String(p.note || "Đồng bộ từ nhật ký sản xuất CP").trim(),
        created_by: String(p.created_by || "Thach Thanh Hien").trim()
      });
    });

    if (rowsToPost.length > 0) {
      sendSupabaseBatchPost_("raw_material_transactions", rowsToPost, 100);
      return {
        status: true,
        count: rowsToPost.length,
        message: "Đã đồng bộ thành công " + rowsToPost.length + " bản ghi sản xuất vào sổ giao dịch kho!"
      };
    } else {
      return { status: true, count: 0, message: "Tất cả bản ghi sản xuất đã được đồng bộ trong sổ giao dịch kho." };
    }
  } catch (err) {
    Logger.log("syncHistoricalCpProductionToTransactions error: " + err.message);
    return { status: false, message: "Lỗi đồng bộ: " + err.message };
  }
}
