function doGet(e) {
  // 1. Phục vụ JSON API nếu có action parameter
  if (e && e.parameter && e.parameter.action) {
    return handleApiRequest(e.parameter.action, e.parameter);
  }

  // 2. Mặc định phục vụ Web App giao diện HTML (Dashboard tích hợp trọn vẹn màn hình đăng nhập & các phân hệ)
  var page = "dashboard";
  if (e && e.parameter && e.parameter.page) {
    var reqPage = e.parameter.page.trim().toLowerCase();
    if (reqPage === "dashboard" || reqPage === "index") {
      page = "dashboard";
    }
  }

  var template = HtmlService.createTemplateFromFile(page);
  return template.evaluate()
    .setTitle("YUSUNG ADVANCED TECH • ERP Production System")
    .addMetaTag("viewport", "width=device-width, initial-scale=1")
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

function doPost(e) {
  var postData = {};
  try {
    if (e && e.postData && e.postData.contents) {
      postData = JSON.parse(e.postData.contents);
    } else if (e && e.parameter) {
      postData = e.parameter;
    }
  } catch(err) {
    postData = (e && e.parameter) || {};
  }

  var action = postData.action || (e && e.parameter && e.parameter.action);
  return handleApiRequest(action, postData);
}

function handleApiRequest(action, data) {
  var result = { status: false, message: 'Invalid action: ' + action };
  action = String(action || '').trim().toLowerCase();

  try {
    if (action === 'login') {
      result = checkLogin(data.username, data.password, data.rememberMe === true || data.rememberMe === 'true', data.lang);
    } else if (action === 'register' || action === 'registeruser' || action === 'signup') {
      result = registerUser(data, data.lang);
    } else if (action === 'checksession' || action === 'validatesession') {
      result = validateSession(data.sessionToken);
    } else if (action === 'logout') {
      result = logout(data.sessionToken);
    } else if (action === 'commitscans' || action === 'savebarcodescans' || action === 'commitcpscans' || action === 'savecpbarcodescans') {
      var scans = data.scanEntries;
      if (typeof scans === 'string') {
        try { scans = JSON.parse(scans); } catch(e) {}
      }
      var division = String(data.division || (scans && scans[0] && scans[0].division) || '').trim().toUpperCase();
      if (action === 'commitcpscans' || action === 'savecpbarcodescans' || division === 'CP') {
        result = saveCpBarcodeProductionScans(data.sessionToken, scans, data.username, data.transType);
      } else {
        result = saveBarcodeProductionScans(data.sessionToken, scans, data.username);
      }
    } else if (action === 'checkbarcode') {
      var division = String(data.division || '').trim().toUpperCase();
      if (division === 'CP') {
        result = checkCpBarcodeDuplicateDirect_(data.barcodeId);
      } else {
        result = checkBarcodeDuplicateDirect_(data.barcodeId);
      }
    } else if (action === 'getbarcodelog' || action === 'getscannedhistory') {
      var division = String(data.division || '').trim().toUpperCase();
      if (division === 'CP') {
        result = getCpScannedBarcodeListDirect_();
      } else {
        result = getScannedBarcodeListDirect_();
      }
    } else if (action === 'repairmetadata' || action === 'backfillmetadata') {
      result = backfillMissingIpProductionMetadata_();
    } else if (action === 'debuglastproduction') {
      var sh = getIpProductionSheet_();
      var d = sh.getDataRange().getValues();
      result = { status: true, headers: d[0], lastRows: d.slice(Math.max(1, d.length - 10)) };
    } else if (action === 'debugbarcodelog') {
      var shLog = getIpBarcodeLogSheet_();
      var dLog = shLog.getDataRange().getValues();
      result = { status: true, headers: dLog[0], lastRows: dLog.slice(Math.max(1, dLog.length - 20)) };
    } else if (action === 'fixproduction') {
      result = fixIpProductionDataAndEtd_();
    } else if (action === 'initcompound' || action === 'setupcompound') {
      result = ensureCompoundSheets_();
    } else if (action === 'inittm' || action === 'setuptm' || action === 'ensuretmsheets') {
      ensureTmSheets_();
      result = { status: true, message: "TM Sheets initialized successfully." };
    } else if (action === 'synclanguage' || action === 'seedlanguage' || action === 'synclanguagesupabase' || action === 'synclanguagefromsheet') {
      result = syncLanguagesFromSheetToSupabase(data.sessionToken);
    } else if (action === 'compounddashboard') {
      result = getCompoundDashboardData(data.sessionToken);
    } else if (action === 'compoundorder' || action === 'initcompoundorder') {
      result = getCompoundOrderInitialData(data.sessionToken, data.filterDate, data.filterBatch, data.targetTab || data.tab);
    } else if (action === 'getcompoundmappingdata' || action === 'compoundmapping') {
      result = getCompoundMappingData(data.sessionToken);
    } else if (action === 'compoundreport' || action === 'getcompoundreport') {
      result = getCompoundOrderReportData(data.sessionToken, data.fromDate, data.toDate, data.batch);
    } else if (action === 'getcompoundlogo') {
      result = { status: true, logoBase64: getCompoundLogoBase64_() };
    } else if (action === 'savecompoundreportexcel' || action === 'savedrivename') {
      result = saveCompoundReportExcelToDrive(data.sessionToken, data.fileName, data.base64Data);
    } else if (action === 'getmappingdata' || action === 'mappingdata' || action === 'getmappingall') {
      result = getMappingAllData(data.sessionToken);
    } else if (action === 'syncmappingfromsheet' || action === 'syncmappingsupabase') {
      result = syncMappingFromSheetToSupabaseApi(data.sessionToken);
    } else if (action === 'addmappingitem') {
      result = addMappingItem(data.sessionToken, data.categoryKey, data.itemData);
    } else if (action === 'updatemappingitem') {
      result = updateMappingItem(data.sessionToken, data.categoryKey, data.rowNumber, data.itemData);
    } else if (action === 'deletemappingitem') {
      result = deleteMappingItem(data.sessionToken, data.categoryKey, data.rowNumber, data.targetValue || data.code || data.name);
    } else if (action === 'getcpmachines') {
      result = getCpMachines(data.sessionToken);
    } else if (action === 'addorupdatecpmachine') {
      result = addOrUpdateCpMachine(data.sessionToken, data.machineData || data);
    } else if (action === 'getcpproductiondata' || action === 'cpproduction') {
      result = getCpProductionData(data.sessionToken, data.options || data);
    } else if (action === 'savecpdailyproduction') {
      result = saveCpDailyProduction(data.sessionToken, data.payload || data);
    } else if (action === 'deletecpdailyproduction') {
      result = deleteCpDailyProduction(data.sessionToken, data.recordId);
    } else if (action === 'setcpplanningstage') {
      result = setCpPlanningStage(data.sessionToken, data.slipNo, data.stage, data.note);
    } else if (action === 'getcpproductionplandata' || action === 'cpplanning') {
      result = getCpProductionPlanData(data.sessionToken, data.options || data);
    } else if (action === 'savecpproductionplan') {
      result = saveCpProductionPlan(data.sessionToken, data.payload || data);
    } else if (action === 'deletecpproductionplan') {
      result = deleteCpProductionPlan(data.sessionToken, data.planId);
    } else if (action === 'getcpproductioninfodata' || action === 'cpinfo') {
      result = getCpProductionInfoData(data.sessionToken, data.options || data);
    } else if (action === 'generatecpbarcodes') {
      result = generateCpBarcodes(data.sessionToken, data.payload || data);
    } else if (action === 'scancpbarcode') {
      result = scanCpBarcode(data.sessionToken, data.barcode, data.shift, data.machineName);
    } else if (action === 'getcpbarcodelog') {
      result = getCpBarcodeLog(data.sessionToken, data.options || data);
    } else if (action === 'getcpmappingoptions' || action === 'cpmappingoptions') {
      result = getCpMappingOptions(data.sessionToken);
    } else if (action === 'getcpcomprehensivereportdata' || action === 'cpreport') {
      result = getCpComprehensiveReportData(data.sessionToken, data.options || data);
    } else if (action === 'getcppositions' || action === 'cppositions') {
      result = getCpPositions(data.sessionToken);
    } else if (action === 'savecpoutboundtransaction' || action === 'cpoutbound') {
      result = saveCpOutboundTransaction(data.sessionToken, data.payload || data);
    } else if (action === 'deletecptransaction') {
      result = deleteCpTransaction(data.sessionToken, data.transCode || data.recordId);
    } else if (action === 'getcpoutbounddata') {
      result = getCpOutboundData(data.sessionToken, data.options || data);
    } else if (action === 'getcpinventorydata' || action === 'cpinventory') {
      result = getCpInventoryData(data.sessionToken, data.options || data);
    } else if (action === 'synchistoricalcpproduction') {
      result = syncHistoricalCpProductionToTransactions(data.sessionToken);
    } else if (action === 'seedcpproduced' || action === 'fillcpproduced') {
      result = seedCpProducedData(data.sessionToken, data.prodDate || data.leaveDate || '08/10/2026');
    } else if (action === 'tmproductioninitial' || action === 'gettmproductioninitialdata') {
      result = getTmProductionInitialData(data.sessionToken);
    } else if (action === 'savetmtransactions') {
      result = saveTmTransactions(data.sessionToken, data.payload || data);
    } else if (action === 'gettmtransactionhistory') {
      result = getTmTransactionHistory(data.sessionToken, data.filters || data);
    } else if (action === 'gettmreportdata' || action === 'tmreportdata') {
      result = getTmReportData(data.sessionToken, data.filters || data);
    } else if (action === 'addtmpartner') {
      result = addTmPartner(data.sessionToken, data.partner || data);
    } else if (action === 'getuserpermissions' || action === 'userpermissions') {
      result = getUserPermissions(data.sessionToken);
    } else if (action === 'getusermanagementdata' || action === 'usermanagement') {
      result = getUserManagementData(data.sessionToken);
    } else if (action === 'saveuser') {
      result = saveUser(data.sessionToken, data.userData || data);
    } else if (action === 'deleteuser') {
      result = deleteUser(data.sessionToken, data.targetUsername || data.username);
    } else if (action === 'saveuserpermissions') {
      result = saveUserPermissions(data.sessionToken, data.targetUsername || data.username, data.permissionsList || data.permissions);
    } else if (action === 'resetuserpassword') {
      result = resetUserPasswordDirect(data.sessionToken, data.targetUsername || data.username, data.newPassword || data.password);
    } else if (action === 'toggleuserstatus') {
      result = toggleUserStatus(data.sessionToken, data.targetUsername || data.username, data.newStatus || data.status);
    } else if (action === 'syncuserpermissions' || action === 'syncpermissions') {
      result = syncUserPermissions(data.sessionToken);
    } else if (action === 'syncusersandpermissionstosupabase' || action === 'syncuserstosupabase' || action === 'syncuserssupabase') {
      result = syncUsersAndPermissionsFromSheetToSupabaseApi(data.sessionToken);
    } else if (action === 'fixmaterialreqcounts' || action === 'recalculatereqcounts') {
      result = recalculateAndFixMaterialRequirementReqCount(data.sessionToken);
    } else if (action === 'synccpdrequirement') {
      result = syncCpdRequirementToSupabase();
    } else if (action === 'synccpproduction') {
      result = syncCpProductionToSupabase();
    } else if (action === 'ping') {
      result = { status: true, message: 'Yusung ERP API is online', time: new Date().toISOString() };
    }
  } catch(err) {
    result = { status: false, message: 'Server error: ' + (err.message || err) };
  }

  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function handleApiRequestRaw(action, data) {
  var out = handleApiRequest(action, data);
  try {
    return JSON.parse(out.getContent());
  } catch (_e) {
    return { status: false, message: 'Invalid JSON response' };
  }
}

function checkBarcodeDuplicateDirect_(barcodeId) {
  barcodeId = String(barcodeId || '').trim();
  if (!barcodeId) return { status: false, isDuplicate: false, message: 'Barcode is empty' };

  try {
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
      var res = supabaseFetch_('/rest/v1/ip_barcode_log?select=barcode_id,status&barcode_id=eq.' + encodeURIComponent(barcodeId));
      if (res && res.json && Array.isArray(res.json) && res.json.length > 0) {
        var stat = String(res.json[0].status || '').trim().toUpperCase();
        if (stat === 'SCANNED') {
          return { status: true, isDuplicate: true, message: 'Mã tem [' + barcodeId + '] đã được lưu trước đó!' };
        }
        return { status: true, isDuplicate: false, exists: true };
      }
      return { status: true, isDuplicate: false };
    }

    var sheet = getIpBarcodeLogSheet_();
    var data = sheet.getDataRange().getValues();
    if (!data || data.length < 2) return { status: true, isDuplicate: false };

    var headers = data[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
    var idxId = headers.indexOf('BARCODE_ID');
    var idxStatus = headers.indexOf('STATUS');

    for (var r = 1; r < data.length; r++) {
      var bId = String(data[r][idxId] || '').trim();
      var bStat = idxStatus >= 0 ? String(data[r][idxStatus] || '').trim().toUpperCase() : '';
      if (bId === barcodeId) {
        if (bStat === 'SCANNED') {
          return { status: true, isDuplicate: true, message: 'Mã tem [' + barcodeId + '] đã được lưu trước đó!' };
        }
        return { status: true, isDuplicate: false, exists: true };
      }
    }
    return { status: true, isDuplicate: false };
  } catch(e) {
    return { status: false, isDuplicate: false, error: e.message };
  }
}

function getScannedBarcodeListDirect_() {
  try {
    if (typeof isSupabaseEnabled === 'function' && isSupabaseEnabled()) {
      var res = supabaseFetch_('/rest/v1/ip_barcode_log?select=barcode_id&status=eq.SCANNED&limit=10000');
      var list = (res && res.json && Array.isArray(res.json)) ? res.json.map(function(r) { return String(r.barcode_id || '').trim(); }).filter(Boolean) : [];
      return { status: true, list: list };
    }

    var sheet = getIpBarcodeLogSheet_();
    var data = sheet.getDataRange().getValues();
    if (!data || data.length < 2) return { status: true, list: [] };

    var headers = data[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
    var idxId = headers.indexOf('BARCODE_ID');
    var idxStatus = headers.indexOf('STATUS');

    var list = [];
    for (var r = 1; r < data.length; r++) {
      var bId = String(data[r][idxId] || '').trim();
      var bStat = idxStatus >= 0 ? String(data[r][idxStatus] || '').trim().toUpperCase() : '';
      if (bId && bStat === 'SCANNED') {
        list.push(bId);
      }
    }
    return { status: true, list: list };
  } catch(e) {
    return { status: false, list: [], error: e.message };
  }
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/**
 * Dynamic module loader API (Lazy-load HTML/JS per module on demand)
 */
function getModuleHtml(moduleName) {
  var allowed = [
    'orderlist', 'shippinglist', 'orderbalance', 'salesorderreport', 'shippingreport',
    'ipproduction', 'productionplanning', 'productioninfo', 'barcodeproduction',
    'rawmaterial', 'compound', 'compoundorder', 'compoundreport', 'supplier', 'materialprice', 'rawmaterialorder', 'rawmaterialorderreport',
    'cpplanning', 'cpproduction', 'cpoutbound', 'cpinventory', 'cpinfo', 'cpbarcode', 'cpreport',
    'tmproduction', 'tmreport',
    'packingproduction', 'fgoutbound', 'fginventoryreport',
    'qualitydefects', 'qualityscrap', 'qualityreport',
    'mappingsettings', 'usermanagement', 'settings'
  ];
  var m = String(moduleName || '').toLowerCase().trim();
  if (allowed.indexOf(m) === -1) {
    return { status: false, message: 'Phân hệ không hợp lệ: ' + moduleName };
  }
  try {
    var content = HtmlService.createHtmlOutputFromFile(m).getContent();
    return { status: true, moduleName: m, html: content };
  } catch (e) {
    return { status: false, moduleName: m, message: e.message };
  }
}

function getWebAppUrl() {
  return ScriptApp.getService().getUrl();
}

function fixIpProductionDataAndEtd_() {
  try {
    var ss = getIpProductionSpreadsheet_();
    var prodSheet = ss.getSheetByName('IP_PRODUCTION');
    var logSheet = ss.getSheetByName('IP_BARCODE_LOG');

    var pData = prodSheet.getDataRange().getValues();
    var pHeaders = pData[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
    var idxPlan = pHeaders.indexOf('PLANNING CODE');
    var idxCust = pHeaders.indexOf('CUSTOMER NAME');
    var idxModel = pHeaders.indexOf('MODEL CODE');
    var idxPantone = pHeaders.indexOf('PANTONE CODE');
    var idxEtd = pHeaders.indexOf('FIXED ETD');
    var idxDate = pHeaders.indexOf('PRODUCT DATE');
    var idxShift = pHeaders.indexOf('SHIFT');
    var idxTotal = pHeaders.indexOf('TOTAL');
    var idxNote = pHeaders.indexOf('NOTE');
    var idxRec = pHeaders.indexOf('RECORD_ID');
    var idxCreated = pHeaders.indexOf('CREATED_AT');
    var idxUser = pHeaders.indexOf('CREATED_BY');
    var idxSize65 = pHeaders.indexOf('SIZE 6.5');

    // 1. Format all FIXED ETD in IP_PRODUCTION to yyyy/MM/dd and set number format
    if (idxEtd >= 0 && prodSheet.getLastRow() > 1) {
      prodSheet.getRange(2, idxEtd + 1, prodSheet.getLastRow() - 1, 1).setNumberFormat('yyyy/mm/dd');
    }

    for (var r = 1; r < pData.length; r++) {
      var rawEtd = pData[r][idxEtd];
      if (rawEtd) {
        var formattedEtd = formatFixedEtd_(rawEtd);
        if (formattedEtd && formattedEtd !== String(rawEtd)) {
          prodSheet.getRange(r + 1, idxEtd + 1).setValue(formattedEtd);
        }
      }
    }

    // 1.1 Deduplicate repeated notes in IP_PRODUCTION
    if (idxNote >= 0) {
      for (var r = 1; r < pData.length; r++) {
        var rawNote = String(pData[r][idxNote] || '').trim();
        if (rawNote && rawNote.indexOf(';') !== -1) {
          var cleanNote = deduplicateNoteString_(rawNote);
          if (cleanNote !== rawNote) {
            prodSheet.getRange(r + 1, idxNote + 1).setValue(cleanNote);
          }
        }
      }
    }

    // 2. Fix Row 4 (sheet row 5: NO = 4): restore Size 6.5 = empty, Total = 500, Note = 'Ca A', Fixed ETD = '2026/09/28'
    if (pData.length >= 5) {
      if (idxSize65 >= 0) prodSheet.getRange(5, idxSize65 + 1).setValue('');
      if (idxTotal >= 0) prodSheet.getRange(5, idxTotal + 1).setValue(500);
      if (idxNote >= 0) prodSheet.getRange(5, idxNote + 1).setValue('Ca A');
      if (idxEtd >= 0) prodSheet.getRange(5, idxEtd + 1).setValue('2026/09/28');
    }

    var idxNo = pHeaders.indexOf('NO');
    var idxType = pHeaders.indexOf('ORDER TYPE');
    var idxDiv = pHeaders.indexOf('DIVISION');
    var idxStage = pHeaders.indexOf('STAGE');
    var idxSize1 = pHeaders.indexOf('SIZE 1');
    var nowStr = Utilities.formatDate(new Date(), 'GMT+7', 'yyyy-MM-dd HH:mm:ss');

    // 3. Ensure the 3 barcode scan groups (total 120 pairs) exist in IP_PRODUCTION
    // Group A: 093114001TPG0928PW/NRM-26 (40 pairs, Size 6.5 = 40)
    var hasGroupA = false;
    for (var r = 1; r < pData.length; r++) {
      if (String(pData[r][idxPlan] || '').trim() === '093114001TPG0928PW/NRM-26' && Number(pData[r][idxTotal]) === 40) {
        hasGroupA = true;
        break;
      }
    }
    if (!hasGroupA) {
      var rowA = new Array(pHeaders.length).fill('');
      if (idxNo >= 0) rowA[idxNo] = prodSheet.getLastRow();
      if (idxRec >= 0) rowA[idxRec] = 'PRD-BC-' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd-HHmmss') + '-040';
      if (idxPlan >= 0) rowA[idxPlan] = '093114001TPG0928PW/NRM-26';
      if (idxType >= 0) rowA[idxType] = 'NRM';
      if (idxDiv >= 0) rowA[idxDiv] = 'IP';
      if (idxStage >= 0) rowA[idxStage] = 'PRD';
      if (idxCust >= 0) rowA[idxCust] = 'PROWELL';
      if (idxModel >= 0) rowA[idxModel] = 'ON093';
      if (idxPantone >= 0) rowA[idxPantone] = '11-4001TPG';
      if (idxEtd >= 0) rowA[idxEtd] = '2026/09/28';
      if (idxDate >= 0) rowA[idxDate] = '2026-09-25';
      if (idxShift >= 0) rowA[idxShift] = 'Ca A';
      if (idxTotal >= 0) rowA[idxTotal] = 40;
      if (idxSize65 >= 0) rowA[idxSize65] = 40;
      if (idxNote >= 0) rowA[idxNote] = 'Quét mã vạch (Barcode Scanner)';
      if (idxCreated >= 0) rowA[idxCreated] = nowStr;
      if (idxUser >= 0) rowA[idxUser] = 'thanhhien';
      prodSheet.appendRow(rowA);
    }

    // Group B: 093114001TPG0928AT/NRM-26 (50 pairs, Size 6.5 = 50)
    var hasGroupB = false;
    for (var r = 1; r < pData.length; r++) {
      if (String(pData[r][idxPlan] || '').trim() === '093114001TPG0928AT/NRM-26' && Number(pData[r][idxTotal]) === 50) {
        hasGroupB = true;
        break;
      }
    }
    if (!hasGroupB) {
      var rowB = new Array(pHeaders.length).fill('');
      if (idxNo >= 0) rowB[idxNo] = prodSheet.getLastRow();
      if (idxRec >= 0) rowB[idxRec] = 'PRD-BC-' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd-HHmmss') + '-050';
      if (idxPlan >= 0) rowB[idxPlan] = '093114001TPG0928AT/NRM-26';
      if (idxType >= 0) rowB[idxType] = 'NRM';
      if (idxDiv >= 0) rowB[idxDiv] = 'IP';
      if (idxStage >= 0) rowB[idxStage] = 'PRD';
      if (idxCust >= 0) rowB[idxCust] = 'ATHENA';
      if (idxModel >= 0) rowB[idxModel] = 'ON093';
      if (idxPantone >= 0) rowB[idxPantone] = '11-4001TPG';
      if (idxEtd >= 0) rowB[idxEtd] = '2026/09/28';
      if (idxDate >= 0) rowB[idxDate] = '2026-09-25';
      if (idxShift >= 0) rowB[idxShift] = 'Ca A';
      if (idxTotal >= 0) rowB[idxTotal] = 50;
      if (idxSize65 >= 0) rowB[idxSize65] = 50;
      if (idxNote >= 0) rowB[idxNote] = 'Quét mã vạch (Barcode Scanner)';
      if (idxCreated >= 0) rowB[idxCreated] = nowStr;
      if (idxUser >= 0) rowB[idxUser] = 'thanhhien';
      prodSheet.appendRow(rowB);
    }

    // Group C: 116IN193901TCX0925HW/NRM-26 (30 pairs, Size 1 = 30)
    var hasGroupC = false;
    for (var r = 1; r < pData.length; r++) {
      if (String(pData[r][idxPlan] || '').trim() === '116IN193901TCX0925HW/NRM-26' && Number(pData[r][idxTotal]) === 30) {
        hasGroupC = true;
        break;
      }
    }
    if (!hasGroupC) {
      var rowC = new Array(pHeaders.length).fill('');
      if (idxNo >= 0) rowC[idxNo] = prodSheet.getLastRow();
      if (idxRec >= 0) rowC[idxRec] = 'PRD-BC-' + Utilities.formatDate(new Date(), 'GMT+7', 'yyyyMMdd-HHmmss') + '-030';
      if (idxPlan >= 0) rowC[idxPlan] = '116IN193901TCX0925HW/NRM-26';
      if (idxType >= 0) rowC[idxType] = 'NRM';
      if (idxDiv >= 0) rowC[idxDiv] = 'IP';
      if (idxStage >= 0) rowC[idxStage] = 'PRD';
      if (idxCust >= 0) rowC[idxCust] = 'HOMEWELL';
      if (idxModel >= 0) rowC[idxModel] = 'ON116';
      if (idxPantone >= 0) rowC[idxPantone] = '19-3901TCX';
      if (idxEtd >= 0) rowC[idxEtd] = '2026/09/25';
      if (idxDate >= 0) rowC[idxDate] = '2026-09-25';
      if (idxShift >= 0) rowC[idxShift] = 'Ca A';
      if (idxTotal >= 0) rowC[idxTotal] = 30;
      if (idxSize1 >= 0) rowC[idxSize1] = 30;
      if (idxNote >= 0) rowC[idxNote] = 'Quét mã vạch (Barcode Scanner)';
      if (idxCreated >= 0) rowC[idxCreated] = nowStr;
      if (idxUser >= 0) rowC[idxUser] = 'thanhhien';
      prodSheet.appendRow(rowC);
    }

    // 4. Update IP_BARCODE_LOG to mark all 10 barcodes as SCANNED and format FIXED_ETD
    if (logSheet) {
      var lData = logSheet.getDataRange().getValues();
      var lHeaders = lData[0].map(function(h) { return String(h || '').trim().toUpperCase(); });
      var lIdxId = lHeaders.indexOf('BARCODE_ID');
      var lIdxStatus = lHeaders.indexOf('STATUS');
      var lIdxScannedAt = lHeaders.indexOf('SCANNED_AT');
      var lIdxScannedBy = lHeaders.indexOf('SCANNED_BY');
      var lIdxEtd = lHeaders.indexOf('FIXED_ETD');

      if (lIdxEtd >= 0 && logSheet.getLastRow() > 1) {
        logSheet.getRange(2, lIdxEtd + 1, logSheet.getLastRow() - 1, 1).setNumberFormat('yyyy/mm/dd');
      }

      for (var r = 1; r < lData.length; r++) {
        var bId = String(lData[r][lIdxId] || '').trim();
        if (bId.startsWith('BC260924-')) {
          if (lIdxStatus >= 0) logSheet.getRange(r + 1, lIdxStatus + 1).setValue('SCANNED');
          if (lIdxScannedAt >= 0) logSheet.getRange(r + 1, lIdxScannedAt + 1).setValue(nowStr);
          if (lIdxScannedBy >= 0) logSheet.getRange(r + 1, lIdxScannedBy + 1).setValue('thanhhien');
          if (lIdxEtd >= 0) {
            var rawEtd = lData[r][lIdxEtd];
            logSheet.getRange(r + 1, lIdxEtd + 1).setValue(formatFixedEtd_(rawEtd));
          }
        }
      }
    }

    // Đảm bảo định dạng cột FIXED ETD trong IP_PRODUCTION
    if (idxEtd >= 0 && prodSheet.getLastRow() > 1) {
      prodSheet.getRange(2, idxEtd + 1, prodSheet.getLastRow() - 1, 1).setNumberFormat('yyyy/mm/dd');
    }

    SpreadsheetApp.flush();
    return {
      status: true,
      message: 'Đã hoàn tất cập nhật FIXED ETD thành yyyy/mm/dd và khôi phục đủ 120 đôi (Row 40 đôi, Row 50 đôi, Row 30 đôi)!'
    };
  } catch (err) {
    return { status: false, message: 'Lỗi fix production: ' + err.message };
  }
}