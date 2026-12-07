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