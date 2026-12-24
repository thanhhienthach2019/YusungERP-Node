/**
 * ============================================================
 * DASHBOARD SERVICE
 *
 * Core DB:
 *   ERP_SYSTEM
 *
 * System Sheets:
 *   USERS
 *   ACTIVITY_LOG
 *   ERROR_LOG
 *   SETUP
 *
 * Business DB:
 *   PRODUCTION
 *   QUALITY
 *   INVENTORY 
 *   SALES
 *
 * ============================================================
 */


/**
 * ============================================================
 * MAIN DASHBOARD API
 *
 * Called from dashboard.html
 *
 * dashboard.html
 *      ↓
 * getDashboardData(sessionToken, filters)
 * ============================================================
 */
function getDashboardData(sessionToken, filters) {

  // ----------------------------------------------------------
  // 1. Validate Session
  // ----------------------------------------------------------

  const session =
    validateSession(sessionToken);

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


  // ----------------------------------------------------------
  // 2. Get Current User
  // ----------------------------------------------------------

  const user =
    getUserById_(
      session.user.userId
    );


  // ----------------------------------------------------------
  // 3. Normalize Filters
  // ----------------------------------------------------------

  filters =
    normalizeDashboardFilters_(
      filters
    );


  // ----------------------------------------------------------
  // 4. Calculate Date Range
  // ----------------------------------------------------------

  const dateRange =
    getDashboardDateRange_(
      filters.period
    );


  // ----------------------------------------------------------
  // 5. Read Production Data
  // ----------------------------------------------------------

  const production =
    getOptionalDatabaseData_(
      "PRODUCTION",
      [
        "PRODUCTION",
        "PRODUCTION_DATA"
      ]
    );


  // ----------------------------------------------------------
  // 6. Read Quality Data
  // ----------------------------------------------------------

  const quality =
    getOptionalDatabaseData_(
      "QUALITY",
      [
        "QUALITY",
        "QC",
        "QUALITY_DATA"
      ]
    );


  // ----------------------------------------------------------
  // 7. Read Inventory Data
  // ----------------------------------------------------------

  const inventory =
    getOptionalDatabaseData_(
      "INVENTORY",
      [
        "INVENTORY",
        "STOCK",
        "INVENTORY_DATA"
      ]
    );


  // ----------------------------------------------------------
  // 8. Read Sales / Order Data
  // ----------------------------------------------------------

  const sales =
    getOptionalDatabaseData_(
      "SALES",
      [
        "SALES",
        "ORDERS",
        "SALES_ORDER"
      ]
    );


  // ----------------------------------------------------------
  // 9. Build KPI
  // ----------------------------------------------------------

  const kpi =
    buildDashboardKPI_(
      production,
      quality,
      inventory,
      sales,
      dateRange,
      filters
    );


  // ----------------------------------------------------------
  // 10. Build OEE
  // ----------------------------------------------------------

  const oee =
    buildOEE_(
      production,
      quality,
      dateRange
    );


  // ----------------------------------------------------------
  // 11. Build Charts
  // ----------------------------------------------------------

  const charts = {

    productionTrend:
      buildProductionTrend_(
        production,
        dateRange,
        filters
      ),

    defects:
      buildDefectDistribution_(
        quality,
        production,
        dateRange
      ),

    downtime:
      buildDowntimeChart_(
        production,
        dateRange
      ),

    inventory:
      buildInventoryHealth_(
        inventory
      ),

    department:
      buildDepartmentPerformance_(
        production,
        dateRange
      )

  };


  // ----------------------------------------------------------
  // 12. Activity Log
  // ----------------------------------------------------------

  const activities =
    getRecentActivities_(
      10
    );


  // ----------------------------------------------------------
  // 13. Alerts
  // ----------------------------------------------------------

  const alerts =
    buildDashboardAlerts_(
      kpi,
      inventory,
      quality
    );


  // ----------------------------------------------------------
  // 14. Return Dashboard Data
  // ----------------------------------------------------------

  return {

    status: true,

    data: {

      user: user,

      filters: filters,

      kpi: kpi,

      oee: oee,

      charts: charts,

      activities: activities,

      alerts: alerts

    }

  };

}


/**
 * ============================================================
 * GET USER BY ID
 *
 * Reads from ERP_SYSTEM → USERS
 * ============================================================
 */
function getUserById_(userId) {
  if (!userId) {
    return {
      userId: "",
      username: "",
      fullName: "User",
      email: "",
      department: "",
      role: ""
    };
  }

  const lookupKey = String(userId).trim();
  const cacheKey = "ERP_USER_OBJ_" + lookupKey.toLowerCase();
  try {
    const cached = CacheService.getScriptCache().get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }
  } catch (e) {}

  // 1. Check Supabase first
  if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
    try {
      var enc = encodeURIComponent(lookupKey);
      var sbPath = "/rest/v1/users?or=(user_id.eq." + enc + ",username.ilike." + enc + ")&limit=1";
      var sbRes = supabaseFetch_(sbPath);
      var rows = (sbRes && sbRes.json && Array.isArray(sbRes.json)) ? sbRes.json : [];
      if (rows.length > 0) {
        var row = rows[0];
        var sbUserObj = {
          userId: row.user_id || "",
          username: row.username || "",
          fullName: row.full_name || row.username || "",
          email: row.email || "",
          department: row.department || "",
          role: row.role || ""
        };
        try {
          if (row.user_id) CacheService.getScriptCache().put("ERP_USER_OBJ_" + String(row.user_id).toLowerCase(), JSON.stringify(sbUserObj), 1800);
          if (row.username) CacheService.getScriptCache().put("ERP_USER_OBJ_" + String(row.username).toLowerCase(), JSON.stringify(sbUserObj), 1800);
        } catch (ce) {}
        return sbUserObj;
      }
    } catch (sbErr) {
      Logger.log("getUserById_ Supabase lookup error: " + sbErr.message);
    }
  }

  return {
    userId: userId,
    username: lookupKey,
    fullName: lookupKey,
    email: "",
    department: "",
    role: ""
  };
}


/**
 * ============================================================
 * NORMALIZE FILTERS
 * ============================================================
 */
function normalizeDashboardFilters_(filters) {

  filters =
    filters || {};


  const allowedPeriods = [

    "today",

    "7d",

    "30d",

    "month",

    "quarter"

  ];


  const period =
    allowedPeriods
      .includes(
        String(
          filters.period || "7d"
        )
          .toLowerCase()
      )

      ?

      String(
        filters.period || "7d"
      )
        .toLowerCase()

      :

      "7d";


  return {

    period:
      period,

    site:
      String(
        filters.site || "all"
      )
        .trim(),

    department:
      String(
        filters.department || "all"
      )
        .trim()

  };

}


/**
 * ============================================================
 * GET DATE RANGE
 * ============================================================
 */
function getDashboardDateRange_(period) {

  const now =
    new Date();


  const start =
    new Date(now);


  start.setHours(
    0,
    0,
    0,
    0
  );


  switch (period) {

    case "today":

      break;


    case "7d":

      start.setDate(
        start.getDate() - 6
      );

      break;


    case "30d":

      start.setDate(
        start.getDate() - 29
      );

      break;


    case "month":

      start.setDate(1);

      break;


    case "quarter":

      const month =
        start.getMonth();

      const quarterStart =
        Math.floor(
          month / 3
        ) * 3;

      start.setMonth(
        quarterStart,
        1
      );

      break;


    default:

      start.setDate(
        start.getDate() - 6
      );

  }


  return {

    start:
      start,

    end:
      now

  };

}


/**
 * ============================================================
 * GET OPTIONAL DATABASE DATA
 *
 * If database does not exist yet,
 * return null instead of crashing Dashboard.
 * ============================================================
 */
function getOptionalDatabaseData_(
  dbCode,
  sheetNames
) {

  try {

    const database =
      getDatabase(
        dbCode
      );


    for (
      let i = 0;
      i < sheetNames.length;
      i++
    ) {

      const sheet =
        database.getSheetByName(
          sheetNames[i]
        );


      if (sheet) {

        return {

          spreadsheet:
            database,

          sheet:
            sheet,

          values:
            sheet
              .getDataRange()
              .getValues()

        };

      }

    }


    return null;

  } catch (error) {

    // Database chưa được đăng ký trong SETUP
    // hoặc chưa có quyền truy cập.
    return null;

  }

}


/**
 * ============================================================
 * GET HEADERS
 * ============================================================
 */
function getHeaders_(values) {

  if (
    !values ||
    values.length === 0
  ) {

    return [];

  }


  return values[0]
    .map(function(header) {

      return normalizeHeader_(
        header
      );

    });

}


/**
 * ============================================================
 * NORMALIZE HEADER
 * ============================================================
 */
function normalizeHeader_(
  header
) {

  return String(
    header || ""
  )
    .trim()
    .toUpperCase()
    .replace(
      /[^A-Z0-9]+/g,
      "_"
    )
    .replace(
      /^_+|_+$/g,
      ""
    );

}


/**
 * ============================================================
 * FIND COLUMN
 *
 * Supports multiple aliases.
 *
 * Example:
 *
 * findColumn_(
 *   headers,
 *   [
 *     "DATE",
 *     "PRODUCTION_DATE",
 *     "WORK_DATE"
 *   ]
 * )
 * ============================================================
 */
function findColumn_(
  headers,
  aliases
) {

  for (
    let i = 0;
    i < aliases.length;
    i++
  ) {

    const target =
      normalizeHeader_(
        aliases[i]
      );


    const index =
      headers.indexOf(
        target
      );


    if (
      index !== -1
    ) {

      return index;

    }

  }


  return -1;

}


/**
 * ============================================================
 * CHECK DATE
 * ============================================================
 */
function isDateInRange_(
  value,
  dateRange
) {

  if (
    !value
  ) {

    return false;

  }


  const date =
    value instanceof Date

      ?

      value

      :

      new Date(
        value
      );


  if (
    isNaN(
      date.getTime()
    )
  ) {

    return false;

  }


  return (

    date >=
    dateRange.start

    &&

    date <=
    dateRange.end

  );

}


/**
 * ============================================================
 * BUILD KPI
 * ============================================================
 */
function buildDashboardKPI_(
  production,
  quality,
  inventory,
  sales,
  dateRange,
  filters
) {

  let output =
    0;

  let totalQty =
    0;

  let rejectQty =
    0;

  let inventoryValue =
    0;

  let onTime =
    0;

  let delivered =
    0;


  // ----------------------------------------------------------
  // PRODUCTION
  // ----------------------------------------------------------

  if (
    production
  ) {

    const values =
      production.values;

    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "PRODUCTION_DATE",
          "WORK_DATE"
        ]
      );


    const outputCol =
      findColumn_(
        headers,
        [
          "OUTPUT",
          "QTY",
          "QUANTITY",
          "ACTUAL_QTY",
          "PRODUCTION_QTY",
          "TOTAL_QTY"
        ]
      );


    const targetCol =
      findColumn_(
        headers,
        [
          "TARGET",
          "TARGET_QTY",
          "PLAN_QTY"
        ]
      );


    const departmentCol =
      findColumn_(
        headers,
        [
          "DEPARTMENT",
          "DEPT"
        ]
      );


    const siteCol =
      findColumn_(
        headers,
        [
          "SITE",
          "PLANT",
          "LOCATION"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      const row =
        values[i];


      if (
        dateCol !== -1 &&

        !isDateInRange_(
          row[dateCol],
          dateRange
        )
      ) {

        continue;

      }


      if (
        filters.department !== "all" &&

        departmentCol !== -1 &&

        String(
          row[departmentCol]
        )
          .trim()
          .toLowerCase()

        !==

        filters.department
          .trim()
          .toLowerCase()
      ) {

        continue;

      }


      if (
        filters.site !== "all" &&

        siteCol !== -1 &&

        String(
          row[siteCol]
        )
          .trim()
          .toLowerCase()

        !==

        filters.site
          .trim()
          .toLowerCase()
      ) {

        continue;

      }


      if (
        outputCol !== -1
      ) {

        output +=
          toNumber_(
            row[outputCol]
          );

      }


      if (
        targetCol !== -1
      ) {

        totalQty +=
          toNumber_(
            row[targetCol]
          );

      }

    }

  }


  // ----------------------------------------------------------
  // QUALITY
  // ----------------------------------------------------------

  if (
    quality
  ) {

    const values =
      quality.values;

    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "QUALITY_DATE",
          "WORK_DATE"
        ]
      );


    const totalCol =
      findColumn_(
        headers,
        [
          "TOTAL_QTY",
          "TOTAL",
          "INSPECTED_QTY",
          "INSPECTION_QTY"
        ]
      );


    const rejectCol =
      findColumn_(
        headers,
        [
          "REJECT_QTY",
          "REJECT",
          "SCRAP_QTY",
          "NG_QTY"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      const row =
        values[i];


      if (
        dateCol !== -1 &&

        !isDateInRange_(
          row[dateCol],
          dateRange
        )
      ) {

        continue;

      }


      if (
        totalCol !== -1
      ) {

        totalQty +=
          toNumber_(
            row[totalCol]
          );

      }


      if (
        rejectCol !== -1
      ) {

        rejectQty +=
          toNumber_(
            row[rejectCol]
          );

      }

    }

  }


  // ----------------------------------------------------------
  // INVENTORY
  // ----------------------------------------------------------

  if (
    inventory
  ) {

    const values =
      inventory.values;

    const headers =
      getHeaders_(
        values
      );


    const valueCol =
      findColumn_(
        headers,
        [
          "VALUE",
          "INVENTORY_VALUE",
          "STOCK_VALUE",
          "TOTAL_VALUE"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      if (
        valueCol !== -1
      ) {

        inventoryValue +=
          toNumber_(
            values[i][valueCol]
          );

      }

    }

  }


  // ----------------------------------------------------------
  // SALES / OTD
  // ----------------------------------------------------------

  if (
    sales
  ) {

    const values =
      sales.values;

    const headers =
      getHeaders_(
        values
      );


    const onTimeCol =
      findColumn_(
        headers,
        [
          "ON_TIME",
          "ONTIME",
          "ON_TIME_DELIVERY",
          "DELIVERY_ON_TIME"
        ]
      );


    const deliveryStatusCol =
      findColumn_(
        headers,
        [
          "DELIVERY_STATUS",
          "STATUS"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      if (
        onTimeCol !== -1
      ) {

        delivered++;

        const value =
          String(
            values[i][onTimeCol]
          )
            .trim()
            .toUpperCase();


        if (
          value === "TRUE" ||
          value === "1" ||
          value === "YES" ||
          value === "ON_TIME"
        ) {

          onTime++;

        }

      }

      else if (
        deliveryStatusCol !== -1
      ) {

        const status =
          String(
            values[i][deliveryStatusCol]
          )
            .trim()
            .toUpperCase();


        if (
          status === "DELIVERED" ||
          status === "ON_TIME"
        ) {

          delivered++;

          onTime++;

        }

      }

    }

  }


  const qualityRate =

    totalQty > 0

      ?

      (
        (
          totalQty -
          rejectQty
        ) /
        totalQty
      ) * 100

      :

      0;


  const otd =

    delivered > 0

      ?

      (
        onTime /
        delivered
      ) * 100

      :

      0;


  return {

    output:
      roundNumber_(
        output
      ),

    quality:
      roundNumber_(
        qualityRate,
        1
      ),

    inventoryValue:
      roundNumber_(
        inventoryValue,
        2
      ),

    otd:
      roundNumber_(
        otd,
        1
      )

  };

}


/**
 * ============================================================
 * PRODUCTION TREND
 * ============================================================
 */
function buildProductionTrend_(
  production,
  dateRange,
  filters
) {

  const labels = [];

  const actualMap = {};

  const targetMap = {};


  // ----------------------------------------------------------
  // 1. Build date labels
  // ----------------------------------------------------------

  const labelCursor =
    new Date(
      dateRange.start
    );


  while (
    labelCursor <=
    dateRange.end
  ) {

    const key =
      formatDateKey_(
        labelCursor
      );


    labels.push(
      formatDateLabel_(
        labelCursor
      )
    );


    actualMap[key] = 0;

    targetMap[key] = 0;


    labelCursor.setDate(
      labelCursor.getDate() + 1
    );

  }


  // ----------------------------------------------------------
  // 2. Read production data
  // ----------------------------------------------------------

  if (
    production
  ) {

    const values =
      production.values;

    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "PRODUCTION_DATE",
          "WORK_DATE"
        ]
      );


    const actualCol =
      findColumn_(
        headers,
        [
          "OUTPUT",
          "QTY",
          "QUANTITY",
          "ACTUAL_QTY",
          "PRODUCTION_QTY",
          "TOTAL_QTY"
        ]
      );


    const targetCol =
      findColumn_(
        headers,
        [
          "TARGET",
          "TARGET_QTY",
          "PLAN_QTY"
        ]
      );


    const departmentCol =
      findColumn_(
        headers,
        [
          "DEPARTMENT",
          "DEPT"
        ]
      );


    const siteCol =
      findColumn_(
        headers,
        [
          "SITE",
          "PLANT",
          "LOCATION"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      const row =
        values[i];


      // Không có Date
      if (
        dateCol === -1
      ) {

        continue;

      }


      const date =
        row[dateCol];


      // Ngoài khoảng thời gian
      if (
        !isDateInRange_(
          date,
          dateRange
        )
      ) {

        continue;

      }


      // Filter Department
      if (
        filters.department !== "all" &&

        departmentCol !== -1 &&

        String(
          row[departmentCol] || ""
        )
          .trim()
          .toLowerCase()

        !==

        filters.department
          .trim()
          .toLowerCase()
      ) {

        continue;

      }


      // Filter Site
      if (
        filters.site !== "all" &&

        siteCol !== -1 &&

        String(
          row[siteCol] || ""
        )
          .trim()
          .toLowerCase()

        !==

        filters.site
          .trim()
          .toLowerCase()
      ) {

        continue;

      }


      const key =
        formatDateKey_(
          new Date(
            date
          )
        );


      // Actual Output
      if (
        actualMap[key] !== undefined
      ) {

        if (
          actualCol !== -1
        ) {

          actualMap[key] +=
            toNumber_(
              row[actualCol]
            );

        }


        // Target
        if (
          targetCol !== -1
        ) {

          targetMap[key] +=
            toNumber_(
              row[targetCol]
            );

        }

      }

    }

  }


  // ----------------------------------------------------------
  // 3. Convert map -> chart arrays
  // ----------------------------------------------------------

  const actual = [];

  const target = [];


  const dataCursor =
    new Date(
      dateRange.start
    );


  while (
    dataCursor <=
    dateRange.end
  ) {

    const key =
      formatDateKey_(
        dataCursor
      );


    actual.push(
      roundNumber_(
        actualMap[key] || 0
      )
    );


    target.push(
      roundNumber_(
        targetMap[key] || 0
      )
    );


    dataCursor.setDate(
      dataCursor.getDate() + 1
    );

  }


  // ----------------------------------------------------------
  // 4. Return chart data
  // ----------------------------------------------------------

  return {

    labels:
      labels,

    actual:
      actual,

    target:
      target

  };

}


/**
 * ============================================================
 * DEFECT DISTRIBUTION
 * ============================================================
 */
function buildDefectDistribution_(
  quality,
  production,
  dateRange
) {

  const defectMap =
    {};


  function addDefect(
    name,
    quantity
  ) {

    if (
      !name ||
      quantity <= 0
    ) {

      return;

    }


    const key =
      String(name)
        .trim();


    defectMap[key] =
      (
        defectMap[key] ||
        0
      ) +

      quantity;

  }


  if (
    quality
  ) {

    const values =
      quality.values;

    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "QUALITY_DATE",
          "WORK_DATE"
        ]
      );


    const defectTypeCol =
      findColumn_(
        headers,
        [
          "DEFECT_TYPE",
          "REJECT_TYPE",
          "DEFECT",
          "REASON",
          "CATEGORY"
        ]
      );


    const rejectCol =
      findColumn_(
        headers,
        [
          "REJECT_QTY",
          "REJECT",
          "SCRAP_QTY",
          "NG_QTY"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      const row =
        values[i];


      if (
        dateCol !== -1 &&

        !isDateInRange_(
          row[dateCol],
          dateRange
        )
      ) {

        continue;

      }


      addDefect(

        defectTypeCol !== -1

          ?

          row[
            defectTypeCol
          ]

          :

          "Other",

        rejectCol !== -1

          ?

          toNumber_(
            row[rejectCol]
          )

          :

          0

      );

    }

  }


  // Fallback:
  // Production Reject1 / Reject2
  if (
    production
  ) {

    const values =
      production.values;

    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "PRODUCTION_DATE",
          "WORK_DATE"
        ]
      );


    const reject1Col =
      findColumn_(
        headers,
        [
          "REJECT1",
          "REJECT_1"
        ]
      );


    const reject2Col =
      findColumn_(
        headers,
        [
          "REJECT2",
          "REJECT_2"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      const row =
        values[i];


      if (
        dateCol !== -1 &&

        !isDateInRange_(
          row[dateCol],
          dateRange
        )
      ) {

        continue;

      }


      if (
        reject1Col !== -1
      ) {

        addDefect(
          "Reject 1",
          toNumber_(
            row[reject1Col]
          )
        );

      }


      if (
        reject2Col !== -1
      ) {

        addDefect(
          "Reject 2",
          toNumber_(
            row[reject2Col]
          )
        );

      }

    }

  }


  const sorted =
    Object.keys(
      defectMap
    )
      .map(
        function(key) {

          return {

            label:
              key,

            value:
              defectMap[key]

          };

        }
      )
      .sort(
        function(a, b) {

          return b.value -
                 a.value;

        }
      );


  const topFive =
    sorted.slice(
      0,
      5
    );


  return {

    labels:

      topFive.length

        ?

        topFive.map(
          item =>
            item.label
        )

        :

        [
          "No Data"
        ],


    values:

      topFive.length

        ?

        topFive.map(
          item =>
            item.value
        )

        :

        [
          0
        ]

  };

}


/**
 * ============================================================
 * DOWNTIME
 * ============================================================
 */
function buildDowntimeChart_(
  production,
  dateRange
) {

  const downtimeMap =
    {};


  if (
    !production
  ) {

    return {

      labels:
        [
          "No Data"
        ],

      values:
        [
          0
        ]

    };

  }


  const values =
    production.values;

  const headers =
    getHeaders_(
      values
    );


  const dateCol =
    findColumn_(
      headers,
      [
        "DATE",
        "PRODUCTION_DATE",
        "WORK_DATE"
      ]
    );


  const reasonCol =
    findColumn_(
      headers,
      [
        "DOWNTIME_REASON",
        "DOWNTIME_TYPE",
        "REASON"
      ]
    );


  const hoursCol =
    findColumn_(
      headers,
      [
        "DOWNTIME_HOURS",
        "DOWNTIME",
        "LOSS_HOURS"
      ]
    );


  for (
    let i = 1;
    i < values.length;
    i++
  ) {

    const row =
      values[i];


    if (
      dateCol !== -1 &&

      !isDateInRange_(
        row[dateCol],
        dateRange
      )
    ) {

      continue;

    }


    const reason =

      reasonCol !== -1

        ?

        String(
          row[reasonCol] || ""
        )
          .trim()

        :

        "Other";


    const hours =

      hoursCol !== -1

        ?

        toNumber_(
          row[hoursCol]
        )

        :

        0;


    if (
      hours > 0
    ) {

      downtimeMap[reason] =

        (
          downtimeMap[reason] ||
          0
        ) +

        hours;

    }

  }


  const sorted =
    Object.keys(
      downtimeMap
    )
      .map(
        function(key) {

          return {

            label:
              key,

            value:
              roundNumber_(
                downtimeMap[key],
                1
              )

          };

        }
      )
      .sort(
        function(a, b) {

          return b.value -
                 a.value;

        }
      )
      .slice(
        0,
        5
      );


  return {

    labels:

      sorted.length

        ?

        sorted.map(
          item =>
            item.label
        )

        :

        [
          "No Data"
        ],


    values:

      sorted.length

        ?

        sorted.map(
          item =>
            item.value
        )

        :

        [
          0
        ]

  };

}


/**
 * ============================================================
 * INVENTORY HEALTH
 * ============================================================
 */
function buildInventoryHealth_(
  inventory
) {

  const health = {

    Healthy:
      0,

    "Slow Moving":
      0,

    "Low Stock":
      0,

    Critical:
      0

  };


  if (
    !inventory
  ) {

    return {

      labels:
        Object.keys(
          health
        ),

      values:
        Object.values(
          health
        )

    };

  }


  const values =
    inventory.values;

  const headers =
    getHeaders_(
      values
    );


  const statusCol =
    findColumn_(
      headers,
      [
        "STOCK_STATUS",
        "INVENTORY_STATUS",
        "STATUS"
      ]
    );


  const qtyCol =
    findColumn_(
      headers,
      [
        "QTY",
        "QUANTITY",
        "STOCK_QTY"
      ]
    );


  for (
    let i = 1;
    i < values.length;
    i++
  ) {

    let status =
      statusCol !== -1

        ?

        String(
          values[i][statusCol] || ""
        )
          .trim()
          .toUpperCase()

        :

        "HEALTHY";


    const qty =
      qtyCol !== -1

        ?

        toNumber_(
          values[i][qtyCol]
        )

        :

        1;


    let key =
      "Healthy";


    if (
      status.includes(
        "CRITICAL"
      )
    ) {

      key =
        "Critical";

    }

    else if (
      status.includes(
        "LOW"
      )
    ) {

      key =
        "Low Stock";

    }

    else if (
      status.includes(
        "SLOW"
      )
    ) {

      key =
        "Slow Moving";

    }


    health[key] +=
      qty;

  }


  return {

    labels:
      Object.keys(
        health
      ),

    values:
      Object.values(
        health
      )

  };

}


/**
 * ============================================================
 * DEPARTMENT PERFORMANCE
 * ============================================================
 */
function buildDepartmentPerformance_(
  production,
  dateRange
) {

  const result =
    {};


  if (
    production
  ) {

    const values =
      production.values;

    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "PRODUCTION_DATE",
          "WORK_DATE"
        ]
      );


    const departmentCol =
      findColumn_(
        headers,
        [
          "DEPARTMENT",
          "DEPT"
        ]
      );


    const actualCol =
      findColumn_(
        headers,
        [
          "OUTPUT",
          "QTY",
          "QUANTITY",
          "ACTUAL_QTY",
          "PRODUCTION_QTY"
        ]
      );


    const targetCol =
      findColumn_(
        headers,
        [
          "TARGET",
          "TARGET_QTY",
          "PLAN_QTY"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      const row =
        values[i];


      if (
        dateCol !== -1 &&

        !isDateInRange_(
          row[dateCol],
          dateRange
        )
      ) {

        continue;

      }


      const department =

        departmentCol !== -1

          ?

          String(
            row[departmentCol] || ""
          )
            .trim()

          :

          "Other";


      if (
        !result[
          department
        ]
      ) {

        result[
          department
        ] = {

          output:
            0,

          target:
            0

        };

      }


      if (
        actualCol !== -1
      ) {

        result[
          department
        ].output +=
          toNumber_(
            row[actualCol]
          );

      }


      if (
        targetCol !== -1
      ) {

        result[
          department
        ].target +=
          toNumber_(
            row[targetCol]
          );

      }

    }

  }


  const sorted =
    Object.keys(
      result
    )
      .map(
        function(key) {

          return {

            label:
              key,

            output:
              roundNumber_(
                result[key]
                  .output
              ),

            target:
              roundNumber_(
                result[key]
                  .target
              )

          };

        }
      )
      .sort(
        function(a, b) {

          return b.output -
                 a.output;

        }
      )
      .slice(
        0,
        8
      );


  return {

    labels:

      sorted.length

        ?

        sorted.map(
          item =>
            item.label
        )

        :

        [
          "No Data"
        ],


    output:

      sorted.length

        ?

        sorted.map(
          item =>
            item.output
        )

        :

        [
          0
        ],


    target:

      sorted.length

        ?

        sorted.map(
          item =>
            item.target
        )

        :

        [
          0
        ]

  };

}


/**
 * ============================================================
 * OEE
 *
 * Uses explicit OEE fields if present.
 * ============================================================
 */
function buildOEE_(
  production,
  quality,
  dateRange
) {

  let availability = [];
  let performance = [];
  let qualityRate = [];


  if (
    production
  ) {

    const values =
      production.values;

    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "PRODUCTION_DATE",
          "WORK_DATE"
        ]
      );


    const availabilityCol =
      findColumn_(
        headers,
        [
          "AVAILABILITY",
          "AVAILABILITY_RATE"
        ]
      );


    const performanceCol =
      findColumn_(
        headers,
        [
          "PERFORMANCE",
          "PERFORMANCE_RATE"
        ]
      );


    const qualityCol =
      findColumn_(
        headers,
        [
          "QUALITY_RATE",
          "QUALITY",
          "QUALITY_PERCENT"
        ]
      );


    for (
      let i = 1;
      i < values.length;
      i++
    ) {

      const row =
        values[i];


      if (
        dateCol !== -1 &&

        !isDateInRange_(
          row[dateCol],
          dateRange
        )
      ) {

        continue;

      }


      if (
        availabilityCol !== -1
      ) {

        availability.push(
          normalizePercentValue_(
            row[
              availabilityCol
            ]
          )
        );

      }


      if (
        performanceCol !== -1
      ) {

        performance.push(
          normalizePercentValue_(
            row[
              performanceCol
            ]
          )
        );

      }


      if (
        qualityCol !== -1
      ) {

        qualityRate.push(
          normalizePercentValue_(
            row[
              qualityCol
            ]
          )
        );

      }

    }

  }


  const A =
    average_(
      availability
    );


  const P =
    average_(
      performance
    );


  const Q =
    average_(
      qualityRate
    );


  const oee =
    (
      A *
      P *
      Q
    ) / 10000;


  return {

    value:
      roundNumber_(
        oee,
        1
      ),

    availability:
      roundNumber_(
        A,
        1
      ),

    performance:
      roundNumber_(
        P,
        1
      ),

    quality:
      roundNumber_(
        Q,
        1
      )

  };

}


/**
 * ============================================================
 * RECENT ACTIVITIES
 * ============================================================
 */
function getRecentActivities_(
  limit
) {

  try {

    const sheet =
      getSystemSheet(
        "ACTIVITY_LOG"
      );


    const values =
      sheet
        .getDataRange()
        .getValues();


    if (
      values.length <= 1
    ) {

      return [];

    }


    const headers =
      getHeaders_(
        values
      );


    const dateCol =
      findColumn_(
        headers,
        [
          "DATE",
          "TIMESTAMP",
          "DATETIME",
          "CREATED_DATE"
        ]
      );


    const userCol =
      findColumn_(
        headers,
        [
          "USERNAME",
          "USER",
          "USER_NAME"
        ]
      );


    const moduleCol =
      findColumn_(
        headers,
        [
          "MODULE"
        ]
      );


    const activityCol =
      findColumn_(
        headers,
        [
          "ACTIVITY",
          "ACTION",
          "DESCRIPTION"
        ]
      );


    const statusCol =
      findColumn_(
        headers,
        [
          "STATUS",
          "RESULT"
        ]
      );


    const result =
      [];


    for (
      let i = values.length - 1;

      i >= 1 &&

      result.length < limit;

      i--
    ) {

      const row =
        values[i];


      result.push({

        time:

          dateCol !== -1

            ?

            formatDateTime_(
              row[
                dateCol
              ]
            )

            :

            "",


        user:

          userCol !== -1

            ?

            String(
              row[
                userCol
              ] || ""
            )

            :

            "",


        module:

          moduleCol !== -1

            ?

            String(
              row[
                moduleCol
              ] || ""
            )

            :

            "",


        activity:

          activityCol !== -1

            ?

            String(
              row[
                activityCol
              ] || ""
            )

            :

            "",


        status:

          statusCol !== -1

            ?

            String(
              row[
                statusCol
              ] || ""
            )

            :

            "Info"

      });

    }


    return result;

  } catch (error) {

    return [];

  }

}


/**
 * ============================================================
 * ALERTS
 * ============================================================
 */
function buildDashboardAlerts_(
  kpi,
  inventory,
  quality
) {

  const alerts =
    [];


  // Quality alert
  if (
    kpi.quality > 0 &&

    kpi.quality < 95
  ) {

    alerts.push({

      type:
        "danger",

      icon:
        "fa-triangle-exclamation",

      title:
        "Quality rejection above threshold",

      message:
        "Current quality rate is " +
        kpi.quality +
        "%."

    });

  }


  // Inventory alert
  if (
    inventory
  ) {

    const values =
      inventory.values;

    const headers =
      getHeaders_(
        values
      );


    const statusCol =
      findColumn_(
        headers,
        [
          "STOCK_STATUS",
          "INVENTORY_STATUS",
          "STATUS"
        ]
      );


    if (
      statusCol !== -1
    ) {

      let critical =
        0;


      for (
        let i = 1;
        i < values.length;
        i++
      ) {

        const status =
          String(
            values[i][statusCol] ||
            ""
          )
            .trim()
            .toUpperCase();


        if (
          status.includes(
            "CRITICAL"
          )
        ) {

          critical++;

        }

      }


      if (
        critical > 0
      ) {

        alerts.push({

          type:
            "warning",

          icon:
            "fa-box-open",

          title:
            "Critical inventory level",

          message:
            critical +
            " inventory item(s) require attention."

        });

      }

    }

  }


  if (
    alerts.length === 0
  ) {

    alerts.push({

      type:
        "info",

      icon:
        "fa-circle-check",

      title:
        "No critical exceptions detected",

      message:
        "Dashboard has no active critical alerts."

    });

  }


  return alerts;

}


/**
 * ============================================================
 * NUMERIC HELPERS
 * ============================================================
 */
function toNumber_(
  value
) {

  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {

    return 0;

  }


  if (
    typeof value ===
    "number"
  ) {

    return isNaN(
      value
    )

      ?

      0

      :

      value;

  }


  const number =
    Number(
      String(value)
        .replace(
          /,/g,
          ""
        )
        .replace(
          /%/g,
          ""
        )
        .trim()
    );


  return isNaN(
    number
  )

    ?

    0

    :

    number;

}


function normalizePercentValue_(
  value
) {

  const number =
    toNumber_(
      value
    );


  if (
    number <= 1
  ) {

    return number *
      100;

  }


  return number;

}


function average_(
  array
) {

  if (
    !array ||
    array.length === 0
  ) {

    return 0;

  }


  return (
    array.reduce(
      function(sum, value) {

        return sum +
          Number(value || 0);

      },

      0
    ) /

    array.length
  );

}


function roundNumber_(
  value,
  decimals
) {

  decimals =
    decimals === undefined

      ?

      0

      :

      decimals;


  const factor =
    Math.pow(
      10,
      decimals
    );


  return Math.round(
    Number(value || 0) *
    factor
  ) / factor;

}


/**
 * ============================================================
 * DATE HELPERS
 * ============================================================
 */
function formatDateKey_(
  date
) {

  const timezone =
    Session.getScriptTimeZone();


  return Utilities.formatDate(

    new Date(
      date
    ),

    timezone,

    "yyyy-MM-dd"

  );

}


function formatDateLabel_(
  date
) {

  const timezone =
    Session.getScriptTimeZone();


  return Utilities.formatDate(

    new Date(
      date
    ),

    timezone,

    "dd/MM"

  );

}


function formatDateTime_(
  value
) {

  if (
    !value
  ) {

    return "";

  }


  const date =
    value instanceof Date

      ?

      value

      :

      new Date(
        value
      );


  if (
    isNaN(
      date.getTime()
    )
  ) {

    return String(
      value
    );

  }


  const timezone =
    Session.getScriptTimeZone();


  return Utilities.formatDate(

    date,

    timezone,

    "yyyy-MM-dd HH:mm"

  );

}


/**
 * ============================================================
 * TEST DASHBOARD
 *
 * Run manually:
 *
 * testDashboard(sessionToken)
 *
 * ============================================================
 */
function testDashboard(
  sessionToken
) {

  const result =
    getDashboardData(

      sessionToken,

      {

        period:
          "7d",

        site:
          "all",

        department:
          "all"

      }

    );


  Logger.log(
    JSON.stringify(
      result,
      null,
      2
    )
  );


  return result;

}

/**
 * ============================================================
 * EXECUTIVE END-TO-END ERP DASHBOARD (SUPABASE LIVE TELEMETRY)
 * Aggregates live metrics across:
 *   Purchasing, Sales & Orders, Compound, CP, IP, TM, Quality, Packing & FG
 * ============================================================
 */
function execDashFetchAllSafe_(paths) {
  const baseHeaders = {
    'apikey': SUPABASE_CONFIG.API_KEY,
    'Authorization': 'Bearer ' + SUPABASE_CONFIG.API_KEY,
    'Content-Type': 'application/json'
  };
  const makePageUrl = function(p, offset) {
    const clean = String(p).replace(/([?&])limit=\d+&?/g, '$1').replace(/([?&])offset=\d+&?/g, '$1').replace(/[?&]$/, '');
    const sep = clean.indexOf('?') === -1 ? '?' : '&';
    return SUPABASE_CONFIG.URL + clean + sep + 'limit=1000&offset=' + offset;
  };
  const reqs = paths.map(function(p) {
    return {
      url: makePageUrl(p, 0),
      method: 'get',
      headers: baseHeaders,
      muteHttpExceptions: true
    };
  });
  try {
    const responses = UrlFetchApp.fetchAll(reqs);
    const results = responses.map(function(resp) {
      try {
        if (!resp || resp.getResponseCode() < 200 || resp.getResponseCode() >= 300) return [];
        const txt = resp.getContentText();
        const parsed = (txt && txt.length > 0) ? JSON.parse(txt) : [];
        return Array.isArray(parsed) ? parsed : [];
      } catch (_) {
        return [];
      }
    });

    // Auto-paginate any table that hit Supabase PostgREST's 1000-row per-request limit
    let offset = 1000;
    let needMore = [];
    for (let i = 0; i < results.length; i++) {
      if (results[i].length === 1000) needMore.push(i);
    }
    while (needMore.length > 0 && offset < 20000) {
      const nextReqs = needMore.map(function(idx) {
        return {
          url: makePageUrl(paths[idx], offset),
          method: 'get',
          headers: baseHeaders,
          muteHttpExceptions: true
        };
      });
      const nextResps = UrlFetchApp.fetchAll(nextReqs);
      const stillMore = [];
      for (let j = 0; j < needMore.length; j++) {
        const idx = needMore[j];
        const resp = nextResps[j];
        let chunk = [];
        try {
          if (resp && resp.getResponseCode() >= 200 && resp.getResponseCode() < 300) {
            const txt = resp.getContentText();
            const parsed = (txt && txt.length > 0) ? JSON.parse(txt) : [];
            if (Array.isArray(parsed)) chunk = parsed;
          }
        } catch (_) {}
        if (chunk.length > 0) {
          results[idx] = results[idx].concat(chunk);
        }
        if (chunk.length === 1000) {
          stillMore.push(idx);
        }
      }
      needMore = stillMore;
      offset += 1000;
    }

    return results;
  } catch (e) {
    return paths.map(function(p) { return execDashFetchSafe_(p); });
  }
}

function execDashFetchSafe_(path) {
  try {
    const res = supabaseFetch_(path);
    return (res && Array.isArray(res.json)) ? res.json : [];
  } catch (e) {
    return [];
  }
}

function execDashNormDate_(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  if (/^\d{4}\/\d{2}\/\d{2}/.test(s)) return s.slice(0, 10).replace(/\//g, '-');
  const m = /^(\d{2})[\/-](\d{2})[\/-](\d{4})/.exec(s);
  if (m) return m[3] + '-' + m[2] + '-' + m[1];
  return s.slice(0, 10).replace(/\//g, '-');
}

function getExecutiveErpDashboardData(sessionToken, filters) {
  const session = validateSession(sessionToken);
  if (!session || session.status !== true) {
    return { status: false, code: 'UNAUTHORIZED', message: 'Session expired.' };
  }

  try {
    filters = filters || {};
    const today = new Date();
    const fmtIso = function(d) {
      return Utilities.formatDate(d, 'GMT+7', 'yyyy-MM-dd');
    };
    const todayIso = fmtIso(today);

    // Order Period From -> Order Period To (YYYY-MM, default current month)
    let orderMonthFrom = String(filters.orderMonthFrom || '').trim();
    let orderMonthTo = String(filters.orderMonthTo || '').trim();
    if (!/^\d{4}-\d{2}$/.test(orderMonthFrom)) orderMonthFrom = todayIso.slice(0, 7);
    if (!/^\d{4}-\d{2}$/.test(orderMonthTo)) orderMonthTo = orderMonthFrom;
    if (orderMonthTo < orderMonthFrom) {
      const tmp = orderMonthFrom; orderMonthFrom = orderMonthTo; orderMonthTo = tmp;
    }

    const yrTo = parseInt(orderMonthTo.slice(0, 4), 10);
    const moTo = parseInt(orderMonthTo.slice(5, 7), 10);
    const lastDayTo = new Date(yrTo, moTo, 0).getDate();
    const fromDate = orderMonthFrom + '-01';
    const toDate = orderMonthTo + '-' + String(lastDayTo).padStart(2, '0');

    // Build set of valid period tokens (MM-YYYY, YYYY-MM, MM/YYYY, YYYY/MM) between orderMonthFrom and orderMonthTo
    const periodTokens = [];
    let curY = parseInt(orderMonthFrom.slice(0, 4), 10);
    let curM = parseInt(orderMonthFrom.slice(5, 7), 10);
    while (curY < yrTo || (curY === yrTo && curM <= moTo)) {
      const mm = String(curM).padStart(2, '0');
      periodTokens.push(curY + '-' + mm, mm + '-' + curY, curY + '/' + mm, mm + '/' + curY);
      curM++;
      if (curM > 12) { curM = 1; curY++; }
      if (periodTokens.length > 144) break;
    }

    const inRange = function(dtStr) {
      const d = execDashNormDate_(dtStr);
      if (!d) return false;
      if (fromDate && d < fromDate) return false;
      if (toDate && d > toDate) return false;
      return true;
    };

    const matchPeriodOnly = function(pVal) {
      const p = String(pVal || '').trim();
      if (!p) return false;
      for (let i = 0; i < periodTokens.length; i++) {
        if (p.indexOf(periodTokens[i]) !== -1) return true;
      }
      return false;
    };

    const matchOrderPeriod = function(r) {
      const p = String(r.period || '').trim();
      if (p) return matchPeriodOnly(p);
      const etd = execDashNormDate_(r.fixed_etd || r.order_date);
      return etd ? inRange(etd) : false;
    };

    // Parallel batch fetch across all active ERP tables (pushing date filters to Supabase where applicable)
    const encFrom = encodeURIComponent(fromDate);
    const encTo = encodeURIComponent(toDate);
    const batchResults = execDashFetchAllSafe_([
      '/rest/v1/raw_material_orders?select=id,order_date,total_qty,created_at&limit=3000',
      '/rest/v1/order_list?select=id,period,order_date,fixed_etd,model_code,pantone_code,customer_name,total&order=id.desc&limit=5000',
      '/rest/v1/shipped_list?select=*&order=id.desc&limit=5000',
      '/rest/v1/cpd_order_request?select=id,order_date,total_kg,created_at&limit=3000',
      '/rest/v1/cpd_stock?select=*&limit=1000',
      '/rest/v1/cp_production_plan?plan_date=gte.' + encFrom + '&plan_date=lte.' + encTo + '&select=id,plan_date,target_qty,planned_qty,total_qty&limit=3000',
      '/rest/v1/cp_production?prod_date=gte.' + encFrom + '&prod_date=lte.' + encTo + '&select=id,prod_date,actual_qty,model_code&limit=3000',
      '/rest/v1/raw_material_transactions?select=id,tx_type,qty,quantity,total_qty&limit=3000',
      '/rest/v1/ip_production_plan?plan_date=gte.' + encFrom + '&plan_date=lte.' + encTo + '&select=id,plan_date,total&limit=3000',
      '/rest/v1/ip_production?product_date=gte.' + encFrom + '&product_date=lte.' + encTo + '&select=id,product_date,model_code,total&limit=3000',
      '/rest/v1/pk_production?select=id&limit=1000',
      '/rest/v1/fg_transactions?select=id,tx_id,tx_type,tx_date,model_code,total&order=id.desc&limit=4000',
      '/rest/v1/qc_scrap_records?scrap_date=gte.' + encFrom + '&scrap_date=lte.' + encTo + '&select=id,record_id,scrap_date,location,workshop,shift,model_code,total_qty,defect_details&order=id.desc&limit=3000',
      '/rest/v1/qc_defect_codes?select=defect_code,defect_name,defect_name_en,note&limit=300',
      '/rest/v1/tm_in_internal?select=total_pairs',
      '/rest/v1/tm_out_internal?select=total_pairs',
      '/rest/v1/cpd_requirement?reg_date=gte.' + encFrom + '&reg_date=lte.' + encTo + '&select=reg_date,req_material_kg,net_total_kg'
    ]);

    const rmOrders = batchResults[0];
    const orders = batchResults[1];
    const shipped = batchResults[2];
    const cpdOrders = batchResults[3];
    const cpdStock = batchResults[4];
    const cpPlan = batchResults[5];
    const cpProd = batchResults[6];
    const rmTx = batchResults[7];
    const ipPlan = batchResults[8];
    const ipProd = batchResults[9];
    const pkProd = batchResults[10];
    const fgTx = batchResults[11];
    const qcScrap = batchResults[12];
    const qcDefs = batchResults[13];
    const tmInRows = batchResults[14] || [];
    const tmOutRows = batchResults[15] || [];
    const cpdReqRows = batchResults[16] || [];

    let tmWorkshopIn = 0;
    tmInRows.forEach(function(r) { tmWorkshopIn += Math.abs(Number(r.total_pairs || 0)); });
    let tmOutsourceOut = 0;
    tmOutRows.forEach(function(r) { tmOutsourceOut += Math.abs(Number(r.total_pairs || 0)); });
    const trimmingWorkshopWip = Math.max(0, tmWorkshopIn - tmOutsourceOut);

    // 1. Purchasing
    let rmOrderKg = 0;
    let rmOrderRangeCount = 0;
    rmOrders.forEach(function(r) {
      const dt = execDashNormDate_(r.order_date || r.created_at);
      if (!dt || inRange(dt)) {
        rmOrderRangeCount++;
        rmOrderKg += Number(r.total_qty || 0);
      }
    });

    // 2. Sales & Orders + Shipped + Delivery Health
    let orderTotalPairs = 0;
    let orderRangeCount = 0;
    const modelTotals = {};
    const custMap = {};
    const orderGroupMap = {};

    const shippedByMp = {};
    let shippedTotalPairs = 0;
    shipped.forEach(function(r) {
      const hasPeriodCol = (r.period !== undefined);
      const dt = execDashNormDate_(r.ship_date);
      const matched = hasPeriodCol ? matchPeriodOnly(r.period) : (!dt || inRange(dt));
      if (!matched) return;
      const q = Number(r.total || 0);
      shippedTotalPairs += q;
      const mpKey = String(r.model_code || '').trim().toUpperCase() + '|||' + String(r.pantone_code || '').trim().toUpperCase();
      shippedByMp[mpKey] = (shippedByMp[mpKey] || 0) + q;
    });

    orders.forEach(function(r) {
      if (!matchOrderPeriod(r)) return;
      const q = Number(r.total || 0);
      orderTotalPairs += q;
      orderRangeCount++;
      const mc = String(r.model_code || '').trim();
      const pc = String(r.pantone_code || '').trim();
      const cust = String(r.customer_name || '').trim() || 'Other';
      const etd = execDashNormDate_(r.fixed_etd);
      if (mc) {
        if (!modelTotals[mc]) modelTotals[mc] = { modelCode: mc, ordered: 0, shipped: 0, ipProd: 0, fgStock: 0, scrap: 0 };
        modelTotals[mc].ordered += q;
      }
      if (!custMap[cust]) custMap[cust] = { customer: cust, ordered: 0, shipped: 0 };
      custMap[cust].ordered += q;

      const gk = [mc, pc, cust, etd].join('|||');
      if (!orderGroupMap[gk]) {
        orderGroupMap[gk] = { modelCode: mc, pantoneCode: pc, customer: cust, fixedEtd: etd, ordered: 0, orderCount: 0 };
      }
      orderGroupMap[gk].ordered += q;
      orderGroupMap[gk].orderCount += 1;
    });

    // Allocate shipped quantities across matching order groups (FIFO by ETD)
    const remainingShippedMp = Object.assign({}, shippedByMp);
    const orderedGroups = Object.keys(orderGroupMap).map(function(k) { return orderGroupMap[k]; })
      .sort(function(a, b) { return String(a.fixedEtd || '9999').localeCompare(String(b.fixedEtd || '9999')); });

    const todayMs = new Date(todayIso + 'T00:00:00Z').getTime();
    const deliveryHealth = {
      completedCount: 0, onTrackCount: 0, dueSoonCount: 0, lateCount: 0,
      completedPairs: 0, onTrackPairs: 0, dueSoonPairs: 0, latePairs: 0
    };
    const deliveryWatchlist = [];

    orderedGroups.forEach(function(g) {
      const mpKey = String(g.modelCode || '').toUpperCase() + '|||' + String(g.pantoneCode || '').toUpperCase();
      const avail = remainingShippedMp[mpKey] || 0;
      const allocated = Math.min(g.ordered, avail);
      remainingShippedMp[mpKey] = Math.max(0, avail - allocated);
      const bal = Math.max(0, g.ordered - allocated);
      const pct = g.ordered > 0 ? Math.round((allocated / g.ordered) * 1000) / 10 : 100;

      if (modelTotals[g.modelCode]) modelTotals[g.modelCode].shipped += allocated;
      if (custMap[g.customer]) custMap[g.customer].shipped += allocated;

      let status = 'On-Track';
      let daysLate = 0;
      if (bal <= 0) {
        status = 'Completed';
        deliveryHealth.completedCount++;
        deliveryHealth.completedPairs += g.ordered;
      } else if (g.fixedEtd) {
        const etdMs = new Date(g.fixedEtd + 'T00:00:00Z').getTime();
        const diffDays = Math.round((etdMs - todayMs) / 86400000);
        if (diffDays < 0) {
          status = 'Late';
          daysLate = Math.abs(diffDays);
          deliveryHealth.lateCount += (g.orderCount || 1);
          deliveryHealth.latePairs += bal;
        } else if (diffDays <= 3) {
          status = 'Due Soon';
          deliveryHealth.dueSoonCount += (g.orderCount || 1);
          deliveryHealth.dueSoonPairs += bal;
        } else {
          status = 'On-Track';
          deliveryHealth.onTrackCount += (g.orderCount || 1);
          deliveryHealth.onTrackPairs += bal;
        }
      } else {
        deliveryHealth.onTrackCount += (g.orderCount || 1);
        deliveryHealth.onTrackPairs += bal;
      }

      deliveryWatchlist.push({
        modelCode: g.modelCode,
        pantoneCode: g.pantoneCode,
        customer: g.customer,
        fixedEtd: g.fixedEtd || '-',
        ordered: g.ordered,
        shipped: allocated,
        balance: bal,
        progressPct: pct,
        status: status,
        daysLate: daysLate
      });
    });

    deliveryWatchlist.sort(function(a, b) {
      const rank = { 'Late': 0, 'Due Soon': 1, 'On-Track': 2, 'Completed': 3 };
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status];
      if (a.daysLate !== b.daysLate) return b.daysLate - a.daysLate;
      return b.balance - a.balance;
    });

    const totalBalancePairs = Math.max(0, orderTotalPairs - shippedTotalPairs);
    const fulfillmentRate = orderTotalPairs > 0 ? Math.min(100, Math.round((shippedTotalPairs / orderTotalPairs) * 1000) / 10) : 0;

    // 3. Compound & Compound Stock
    let cpdTotalKg = 0;
    let cpdRangeCount = 0;
    cpdOrders.forEach(function(r) {
      const dt = execDashNormDate_(r.order_date || r.created_at);
      if (!dt || inRange(dt)) {
        cpdRangeCount++;
        cpdTotalKg += Number(r.total_kg || 0);
      }
    });

    let cpdStockKg = 0;
    let cpdStockCount = 0;
    const compoundStockTop = [];
    cpdStock.forEach(function(r) {
      const q = Number(r.stock_qty !== undefined ? r.stock_qty : (r.qty !== undefined ? r.qty : (r.quantity !== undefined ? r.quantity : (r.total_kg || 0))));
      if (q > 0) cpdStockCount++;
      cpdStockKg += q;
      compoundStockTop.push({
        name: String(r.compound_code || r.material_code || r.code || r.name || ('Item #' + r.id)),
        qty: q
      });
    });
    compoundStockTop.sort(function(a, b) { return b.qty - a.qty; });

    // 4. CP Production & CP Inventory
    let cpPlannedKg = 0;
    cpPlan.forEach(function(r) {
      const dt = execDashNormDate_(r.plan_date);
      if (!dt || inRange(dt)) {
        cpPlannedKg += Number(r.planned_qty || r.target_qty || r.total_qty || 0);
      }
    });

    let cpProducedKg = 0;
    let cpRangeCount = 0;

    let cpInventoryKg = 0;
    rmTx.forEach(function(r) {
      const t = String(r.tx_type || '').toUpperCase();
      const q = Number(r.qty !== undefined ? r.qty : (r.quantity !== undefined ? r.quantity : (r.total_qty || 0)));
      if (t === 'OUT') cpInventoryKg -= q;
      else cpInventoryKg += q;
    });

    // Daily time-series map
    const dailyMap = {};
    const ensureDay = function(d) {
      if (!d) return null;
      if (!dailyMap[d]) {
        dailyMap[d] = { date: d, cpOutput: 0, ipOutput: 0, packingIn: 0, fgOut: 0, qcScrap: 0, scrapHot: 0, scrapCold: 0, cpdReqKg: 0, cpdNetKg: 0 };
      }
      return dailyMap[d];
    };

    try {
      const d1 = new Date(fromDate + 'T00:00:00Z');
      const d2 = new Date(toDate + 'T00:00:00Z');
      const diffDays = Math.round((d2 - d1) / 86400000);
      if (diffDays >= 0 && diffDays <= 125) {
        for (let i = 0; i <= diffDays; i++) {
          const cur = new Date(d1.getTime() + i * 86400000);
          ensureDay(cur.toISOString().slice(0, 10));
        }
      }
    } catch (_) {}

    let cpdReqTotalKg = 0;
    let cpdNetTotalKg = 0;
    cpdReqRows.forEach(function(r) {
      const dt = execDashNormDate_(r.reg_date);
      if (!dt || inRange(dt)) {
        const reqKg = Number(r.req_material_kg || 0);
        const netKg = Number(r.net_total_kg || 0);
        cpdReqTotalKg += reqKg;
        cpdNetTotalKg += netKg;
        const dm = ensureDay(dt);
        if (dm) {
          dm.cpdReqKg += reqKg;
          dm.cpdNetKg += netKg;
        }
      }
    });

    cpProd.forEach(function(r) {
      const dt = execDashNormDate_(r.prod_date || r.created_at);
      const q = Number(r.actual_qty || 0);
      if (!dt || inRange(dt)) {
        cpRangeCount++;
        cpProducedKg += q;
        const dm = ensureDay(dt);
        if (dm) dm.cpOutput += q;
      }
    });

    // 5. IP Molding (Planned vs Produced)
    let ipPlannedPairs = 0;
    ipPlan.forEach(function(r) {
      const dt = execDashNormDate_(r.plan_date);
      if (!dt || inRange(dt)) {
        ipPlannedPairs += Number(r.total || 0);
      }
    });
    let ipProducedPairs = 0;
    let ipRangeCount = 0;
    ipProd.forEach(function(r) {
      const dt = execDashNormDate_(r.product_date || r.created_at);
      const q = Number(r.total || 0);
      if (!dt || inRange(dt)) {
        ipRangeCount++;
        ipProducedPairs += q;
        const dm = ensureDay(dt);
        if (dm) dm.ipOutput += q;
        const mc = String(r.model_code || '').trim();
        if (mc) {
          if (!modelTotals[mc]) modelTotals[mc] = { modelCode: mc, ordered: 0, shipped: 0, ipProd: 0, fgStock: 0, scrap: 0 };
          modelTotals[mc].ipProd += q;
        }
      }
    });

    // 6. Packing & FG Warehouse
    let packingInboundPairs = 0;
    let fgOutboundPairs = 0;
    let fgInTotalAll = 0;
    let fgOutTotalAll = 0;
    fgTx.forEach(function(r) {
      const tType = String(r.tx_type || '').toUpperCase();
      const q = Number(r.total || 0);
      const dt = execDashNormDate_(r.tx_date || r.created_at);
      const mc = String(r.model_code || '').trim();
      if (tType === 'IN') fgInTotalAll += q;
      else if (tType === 'OUT') fgOutTotalAll += q;
      if (mc) {
        if (!modelTotals[mc]) modelTotals[mc] = { modelCode: mc, ordered: 0, shipped: 0, ipProd: 0, fgStock: 0, scrap: 0 };
        modelTotals[mc].fgStock += (tType === 'IN' ? q : -q);
      }
      if (!dt || inRange(dt)) {
        const dm = ensureDay(dt);
        if (tType === 'IN') {
          packingInboundPairs += q;
          if (dm) dm.packingIn += q;
        } else if (tType === 'OUT') {
          fgOutboundPairs += q;
          if (dm) dm.fgOut += q;
        }
      }
    });
    const fgStockOnhand = fgInTotalAll - fgOutTotalAll;

    // 7. Quality Control (Scrap)
    const defMeta = {};
    qcDefs.forEach(function(d) {
      defMeta[d.defect_code] = {
        code: d.defect_code,
        name: d.defect_name || d.defect_code,
        nameEn: d.defect_name_en || d.defect_name || d.defect_code,
        note: d.note || ''
      };
    });

    let qcScrapPairs = 0;
    let qcRangeCount = 0;
    let scrapHotTotal = 0;
    let scrapColdTotal = 0;
    let scrapYs1Total = 0;
    let scrapYs2Total = 0;
    const defAgg = {};

    qcScrap.forEach(function(r) {
      const dt = execDashNormDate_(r.scrap_date || r.created_at);
      if (!dt || inRange(dt)) {
        qcRangeCount++;
        const q = Number(r.total_qty || 0);
        qcScrapPairs += q;
        const dm = ensureDay(dt);
        const ws = String(r.workshop || '').trim().toUpperCase();
        const loc = String(r.location || '').trim().toUpperCase();
        if (ws === 'CHUYỀN NÓNG' || ws === 'FACTORY C') scrapHotTotal += q;
        else if (ws === 'CHUYỀN LẠNH' || ws === 'FACTORY D') scrapColdTotal += q;
        if (loc === 'YS1') scrapYs1Total += q;
        else if (loc === 'YS2') scrapYs2Total += q;

        if (dm) {
          dm.qcScrap += q;
          if (ws === 'CHUYỀN NÓNG' || ws === 'FACTORY C') dm.scrapHot += q;
          else if (ws === 'CHUYỀN LẠNH' || ws === 'FACTORY D') dm.scrapCold += q;
        }
        const mc = String(r.model_code || '').trim();
        if (mc) {
          if (!modelTotals[mc]) modelTotals[mc] = { modelCode: mc, ordered: 0, shipped: 0, ipProd: 0, fgStock: 0, scrap: 0 };
          modelTotals[mc].scrap += q;
        }
        const det = (r.defect_details && typeof r.defect_details === 'object') ? r.defect_details : {};
        Object.keys(det).forEach(function(dc) {
          defAgg[dc] = (defAgg[dc] || 0) + Number(det[dc] || 0);
        });
      }
    });

    const prodBase = ipProducedPairs + packingInboundPairs;
    const qcScrapRate = prodBase > 0 ? Math.round((qcScrapPairs / prodBase) * 1000) / 10 : 0;

    const topDefects = Object.keys(defAgg).map(function(dc) {
      const m = defMeta[dc] || { code: dc, name: dc, nameEn: dc, note: '' };
      const qty = defAgg[dc];
      return {
        code: dc, name: m.name, nameEn: m.nameEn, note: m.note, qty: qty,
        pct: qcScrapPairs > 0 ? Math.round((qty / qcScrapPairs) * 1000) / 10 : 0
      };
    }).sort(function(a, b) { return b.qty - a.qty; }).slice(0, 8);

    const topModels = Object.keys(modelTotals).map(function(mc) { return modelTotals[mc]; })
      .sort(function(a, b) { return (b.ordered + b.ipProd + b.fgStock + b.scrap) - (a.ordered + a.ipProd + a.fgStock + a.scrap); })
      .slice(0, 8);

    const byCustomer = Object.keys(custMap).map(function(c) { return custMap[c]; })
      .sort(function(a, b) { return b.ordered - a.ordered; }).slice(0, 6);

    const sortedDays = Object.keys(dailyMap).sort();
    const timeSeries = {
      dates: sortedDays,
      cpOutput: sortedDays.map(function(d) { return dailyMap[d].cpOutput; }),
      ipOutput: sortedDays.map(function(d) { return dailyMap[d].ipOutput; }),
      packingIn: sortedDays.map(function(d) { return dailyMap[d].packingIn; }),
      fgOut: sortedDays.map(function(d) { return dailyMap[d].fgOut; }),
      qcScrap: sortedDays.map(function(d) { return dailyMap[d].qcScrap; }),
      scrapHot: sortedDays.map(function(d) { return dailyMap[d].scrapHot; }),
      scrapCold: sortedDays.map(function(d) { return dailyMap[d].scrapCold; }),
      cpdReqKg: sortedDays.map(function(d) { return dailyMap[d].cpdReqKg; }),
      cpdNetKg: sortedDays.map(function(d) { return dailyMap[d].cpdNetKg; })
    };

    const pipelineTable = [
      { stage: 'Purchasing (Raw Material)', table: 'raw_material_orders', records: rmOrderRangeCount, volume: rmOrderKg, unit: 'kg', status: rmOrderRangeCount > 0 ? 'Active' : 'Idle', route: '/raw-material-order' },
      { stage: 'Sales & Orders', table: 'order_list', records: orderRangeCount, volume: orderTotalPairs, unit: 'prs', status: deliveryHealth.lateCount > 0 ? 'Alert' : (orderRangeCount > 0 ? 'Active' : 'Idle'), route: '/order-list' },
      { stage: 'Compound Stock & Batch', table: 'cpd_stock', records: cpdStockCount, volume: cpdStockKg, unit: 'kg', status: cpdStockKg > 0 ? 'Healthy' : 'Idle', route: '/compound' },
      { stage: 'CP Raw Material Prod', table: 'cp_production', records: cpRangeCount, volume: cpProducedKg, unit: 'kg', status: cpRangeCount > 0 ? 'Healthy' : 'Idle', route: '/cp-production' },
      { stage: 'CP Inventory Stock', table: 'raw_material_transactions', records: rmTx.length, volume: cpInventoryKg, unit: 'kg', status: cpInventoryKg > 0 ? 'Healthy' : 'Idle', route: '/cp-inventory' },
      { stage: 'IP Sole Molding', table: 'ip_production', records: ipRangeCount, volume: ipProducedPairs, unit: 'prs', status: ipRangeCount > 0 ? 'Healthy' : 'Idle', route: '/ip-production' },
      { stage: 'Quality Control (Scrap)', table: 'qc_scrap_records', records: qcRangeCount, volume: qcScrapPairs, unit: 'pcs', status: qcScrapRate > 5 ? 'Alert' : 'Healthy', route: '/quality-report' },
      { stage: 'Packing Entry (Inbound)', table: 'pk_production', records: pkProd.length, volume: packingInboundPairs, unit: 'prs', status: packingInboundPairs > 0 ? 'Healthy' : 'Idle', route: '/packing-production' },
      { stage: 'FG Warehouse & Outbound', table: 'fg_transactions', records: fgTx.length, volume: fgStockOnhand, unit: 'prs', status: fgStockOnhand >= 0 ? 'Healthy' : 'Alert', route: '/fg-inventory-report' }
    ];

    return {
      status: true,
      data: {
        dateRange: { orderMonthFrom: orderMonthFrom, orderMonthTo: orderMonthTo, fromDate: fromDate, toDate: toDate },
        kpis: {
          orderTotalPairs: orderTotalPairs,
          shippedTotalPairs: shippedTotalPairs,
          totalBalancePairs: totalBalancePairs,
          fulfillmentRate: fulfillmentRate,
          lateOrdersCount: deliveryHealth.lateCount,
          latePairs: deliveryHealth.latePairs,
          dueSoonCount: deliveryHealth.dueSoonCount,
          rmOrderCount: rmOrderRangeCount,
          rmOrderKg: rmOrderKg,
          cpdRangeCount: cpdRangeCount,
          cpdTotalKg: cpdTotalKg,
          cpdStockKg: cpdStockKg,
          cpdStockCount: cpdStockCount,
          cpdReqTotalKg: cpdReqTotalKg,
          cpdNetTotalKg: cpdNetTotalKg,
          trimmingWorkshopWip: trimmingWorkshopWip,
          tmWorkshopIn: tmWorkshopIn,
          tmOutsourceOut: tmOutsourceOut,
          cpPlannedKg: cpPlannedKg,
          cpProducedKg: cpProducedKg,
          cpInventoryKg: cpInventoryKg,
          ipPlannedPairs: ipPlannedPairs,
          ipProducedPairs: ipProducedPairs,
          packingInboundPairs: packingInboundPairs,
          fgOutboundPairs: fgOutboundPairs,
          fgStockOnhand: fgStockOnhand,
          qcScrapPairs: qcScrapPairs,
          qcScrapRate: qcScrapRate,
          scrapHotTotal: scrapHotTotal,
          scrapColdTotal: scrapColdTotal,
          scrapYs1Total: scrapYs1Total,
          scrapYs2Total: scrapYs2Total
        },
        deliveryHealth: deliveryHealth,
        deliveryWatchlist: deliveryWatchlist.slice(0, 15),
        byCustomer: byCustomer,
        compoundStockTop: compoundStockTop.slice(0, 8),
        pipelineTable: pipelineTable,
        timeSeries: timeSeries,
        topDefects: topDefects,
        topModels: topModels
      }
    };
  } catch (e) {
    return { status: false, message: e.message };
  }
}