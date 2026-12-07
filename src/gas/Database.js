/**
 * ============================================================
 * DATABASE CONFIGURATION
 * ============================================================
 */

const CORE_DATABASE_PROPERTY = "ERP_CORE_DATABASE_ID";


/**
 * ============================================================
 * SETUP CORE DATABASE
 * Chạy một lần duy nhất
 * ============================================================
 */
function setupCoreDatabase() {

  const coreDatabaseId =
    "1gWLJGPrj2IbfZIITPug5wh_adUVntGB_FFaKcbA54VU";

  PropertiesService
    .getScriptProperties()
    .setProperty(
      CORE_DATABASE_PROPERTY,
      coreDatabaseId
    );

  Logger.log(
    "Core Database configured successfully."
  );
}


/**
 * ============================================================
 * GET CORE DATABASE ID
 * ============================================================
 */
function getCoreDatabaseId() {

  const databaseId =
    PropertiesService
      .getScriptProperties()
      .getProperty(
        CORE_DATABASE_PROPERTY
      );

  if (!databaseId) {

    throw new Error(
      "ERP Core Database has not been configured."
    );

  }

  return databaseId.trim();
}


/**
 * ============================================================
 * GET CORE DATABASE
 *
 * Trả về ERP_SYSTEM
 * ============================================================
 */
function getCoreDatabase() {

  return SpreadsheetApp.openById(
    getCoreDatabaseId()
  );

}


/**
 * ============================================================
 * GET SYSTEM SHEET
 *
 * Dùng cho các sheet nằm trong ERP_SYSTEM
 *
 * Ví dụ:
 * getSystemSheet("USERS")
 * getSystemSheet("ROLE")
 * getSystemSheet("PERMISSION")
 * getSystemSheet("SETUP")
 * ============================================================
 */
function getSystemSheet(sheetName) {

  if (!sheetName) {

    throw new Error(
      "System sheet name is required."
    );

  }

  const ss =
    getCoreDatabase();

  const sheet =
    ss.getSheetByName(sheetName);

  if (!sheet) {

    throw new Error(
      'System sheet "' +
      sheetName +
      '" not found in ERP_SYSTEM.'
    );

  }

  return sheet;
}


/**
 * ============================================================
 * GET DATABASE BY CODE
 *
 * Ví dụ:
 *
 * getDatabase("ERP_SYSTEM")
 * getDatabase("PRODUCTION")
 * getDatabase("INVENTORY")
 * ============================================================
 */
function getDatabase(dbCode) {

  dbCode =
    String(dbCode || "")
      .trim()
      .toUpperCase();

  if (!dbCode) {

    throw new Error(
      "Database code is required."
    );

  }

  // Ưu tiên các Database đặc thù cố định
  if (dbCode === "IP_PRODUCTION" || dbCode === "PRODUCTION" || dbCode === "ERP_PRODUCTION") {
    try {
      return SpreadsheetApp.openById("15XJUA3xLY6zrlnxr7kl43ItwZPiv_qkj1qb6xCaBzbs");
    } catch(e) {}
  }
  if (dbCode === "CP_PRODUCTION" || dbCode === "COMPOUND") {
    try {
      return SpreadsheetApp.openById("1s6yIys6hNXeie4WfMsUUtQCT_zQOrs1XGG_7DdnkeBs");
    } catch(e) {}
  }
  if (dbCode === "TM_PRODUCTION" || dbCode === "TRIMMING" || dbCode === "TM_MANUFACTURING" || dbCode === "TM") {
    try {
      return SpreadsheetApp.openById("1YdOniOnsTkOyogsgsVDMfj1Zh_L0Vegi_RbveLFk7Kc");
    } catch(e) {}
  }

  // 1. KIỂM TRA RAM CACHE (0.001s) - Tối ưu tốc độ mở Database
  const cache = CacheService.getScriptCache();
  const cacheKey = "ERP_DB_FILE_ID_" + dbCode;
  const cachedFileId = cache.get(cacheKey);

  if (cachedFileId) {
    try {
      return SpreadsheetApp.openById(cachedFileId);
    } catch (e) {
      cache.remove(cacheKey);
    }
  }


  // 2. SETUP nằm trong Core Database ERP_SYSTEM
  const setupSheet =
    getSystemSheet("SETUP");

  const data =
    setupSheet
      .getDataRange()
      .getValues();


  if (!data || data.length < 2) {

    throw new Error(
      "SETUP does not contain database configuration."
    );

  }


  // Header
  const headers =
    data[0].map(function(header) {

      return String(header || "")
        .trim()
        .toUpperCase();

    });


  const dbCodeCol =
    headers.indexOf("DB_CODE");

  const fileIdCol =
    headers.indexOf("FILE_ID");

  const statusCol =
    headers.indexOf("STATUS");


  if (
    dbCodeCol === -1 ||
    fileIdCol === -1
  ) {

    throw new Error(
      "SETUP must contain DB_CODE and FILE_ID columns."
    );

  }

  // Tối ưu: Lưu toàn bộ danh mục Database vào RAM Cache 6 tiếng
  const allDbCache = {};
  for (let k = 1; k < data.length; k++) {
    const cCode = String(data[k][dbCodeCol] || "").trim().toUpperCase();
    const cFid = String(data[k][fileIdCol] || "").trim();
    if (cCode && cFid) {
      allDbCache["ERP_DB_FILE_ID_" + cCode] = cFid;
    }
  }
  if (Object.keys(allDbCache).length > 0) {
    try {
      cache.putAll(allDbCache, 21600);
    } catch (e) {}
  }


  // Tìm Database
  for (
    let i = 1;
    i < data.length;
    i++
  ) {

    const currentDbCode =
      String(
        data[i][dbCodeCol] || ""
      )
        .trim()
        .toUpperCase();


    if (
      currentDbCode !== dbCode
    ) {

      continue;

    }


    // Kiểm tra Status
    if (
      statusCol !== -1
    ) {

      const status =
        String(
          data[i][statusCol] || ""
        )
          .trim()
          .toUpperCase();

      if (
        status !== "1" &&
        status !== "TRUE" &&
        status !== "ACTIVE"
      ) {

        throw new Error(
          'Database "' +
          dbCode +
          '" is inactive.'
        );

      }

    }


    // Lấy FILE_ID
    const fileId =
      String(
        data[i][fileIdCol] || ""
      ).trim();


    if (!fileId) {

      throw new Error(
        'Database "' +
        dbCode +
        '" does not have FILE_ID.'
      );

    }


    // Mở Database
    try {

      return SpreadsheetApp
        .openById(fileId);

    } catch (error) {

      throw new Error(
        'Cannot open database "' +
        dbCode +
        '".\n' +
        error.message
      );

    }

  }


  throw new Error(
    'Database "' +
    dbCode +
    '" was not found in SETUP.'
  );

}


/**
 * ============================================================
 * GET DATA SHEET
 *
 * Ví dụ:
 *
 * getDataSheet(
 *   "PRODUCTION",
 *   "PRODUCTION"
 * );
 *
 * ============================================================
 */
function getDataSheet(
  dbCode,
  sheetName
) {

  const ss =
    getDatabase(dbCode);

  const sheet =
    ss.getSheetByName(sheetName);


  if (!sheet) {

    throw new Error(
      'Sheet "' +
      sheetName +
      '" not found in database "' +
      dbCode +
      '".'
    );

  }


  return sheet;

}