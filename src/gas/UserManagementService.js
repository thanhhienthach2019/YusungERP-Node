/**
 * ============================================================
 * USER MANAGEMENT & PERMISSION SERVICE
 * Phân quyền truy cập menu ERP & Quản lý người dùng
 * Dành riêng cho Quản trị viên cấp cao (Role: Root / thanhhien)
 * Database: ERP_SYSTEM -> USERS & USER_PERMISSION (gid: 59995605)
 * ============================================================
 */

/**
 * Danh mục toàn bộ các menu / phân hệ trong hệ thống ERP
 * Tự động đồng bộ và hiển thị trong màn hình Phân quyền người dùng.
 * Bất cứ khi nào hệ thống có menu mới được thêm vào đây,
 * menu đó sẽ tự động xuất hiện trong danh mục phân quyền.
 */
var ERP_SYSTEM_MENUS = [
  // 1. Workspace
  {
    key: "dashboard",
    title: { vi: "Bảng Điều Khiển Tổng Quan", en: "Overview Dashboard", ko: "대시보드 개요", zh: "系统总览仪表盘" },
    icon: "fa-chart-pie",
    group: "workspace"
  },
  {
    key: "mapping-settings",
    title: { vi: "Dữ Liệu Danh Mục (Master Data)", en: "Master Data Settings", ko: "마스터 데이터 설정", zh: "主数据设置" },
    icon: "fa-sliders",
    group: "workspace"
  },

  // 2. Sales & Orders
  {
    key: "order-list",
    title: { vi: "Danh Sách Đơn Hàng (Order List)", en: "Order List", ko: "주문 목록", zh: "订单列表" },
    icon: "fa-list-check",
    group: "sales"
  },
  {
    key: "shipping-list",
    title: { vi: "Danh Sách Xuất Hàng (Shipping List)", en: "Shipping List", ko: "출하 목록", zh: "出货列表" },
    icon: "fa-truck-fast",
    group: "sales"
  },
  {
    key: "order-balance",
    title: { vi: "Báo Cáo Tồn Đơn Hàng (Order Balance)", en: "Order Balance Report", ko: "주문 잔량 보고서", zh: "订单余量报表" },
    icon: "fa-scale-balanced",
    group: "sales"
  },
  {
    key: "order-report",
    title: { vi: "Báo Cáo Đơn Hàng (Order Report)", en: "Order Report", ko: "주문 보고서", zh: "订单报表" },
    icon: "fa-chart-column",
    group: "sales"
  },
  {
    key: "shipping-report",
    title: { vi: "Báo Cáo Xuất Hàng (Shipping Report)", en: "Shipping Report", ko: "출하 보고서", zh: "出货报表" },
    icon: "fa-truck-ramp-box",
    group: "sales"
  },

  // 3. Purchasing & Material Management
  {
    key: "supplier",
    title: { vi: "Nhà Cung Cấp (Supplier)", en: "Supplier", ko: "공급업체", zh: "供应商" },
    icon: "fa-truck-field",
    group: "purchasing"
  },
  {
    key: "material-price",
    title: { vi: "Đơn Giá Nguyên Liệu", en: "Material Unit Price", ko: "원자재 단가", zh: "原材料单价" },
    icon: "fa-tags",
    group: "purchasing"
  },
  {
    key: "raw-material",
    title: { vi: "Nguyên Liệu Thô (Raw Material)", en: "Raw Material", ko: "원자재", zh: "原材料" },
    icon: "fa-cubes",
    group: "compound"
  },
  {
    key: "compound-main",
    title: { vi: "BOM (Batch M, L, S & Size BOM)", en: "BOM", ko: "BOM 관리", zh: "BOM 管理" },
    icon: "fa-layer-group",
    group: "compound"
  },
  {
    key: "raw-material-order",
    title: { vi: "Đặt Nguyên Liệu Thô (Raw Material Order)", en: "Raw Material Order", ko: "원자재 발주 (Raw Material Order)", zh: "原材料订购 (Raw Material Order)" },
    icon: "fa-flask",
    group: "purchasing"
  },
  {
    key: "raw-material-order-report",
    title: { vi: "Báo Cáo Đặt Hàng", en: "Order Report", ko: "발주 보고서", zh: "订购报表" },
    icon: "fa-chart-column",
    group: "purchasing"
  },
  {
    key: "compound-order",
    title: { vi: "Yêu Cầu & Đặt Trộn Liệu (S/L)", en: "Compound Batch Order", ko: "원료 배합(S/L) 요청 & 발주", zh: "混炼料(S/L)申请与订购" },
    icon: "fa-cart-flatbed",
    group: "compound"
  },
  {
    key: "compound-report",
    title: { vi: "Báo Cáo Đặt Trộn Liệu", en: "Compound Order Report", ko: "원료 배합 발주 보고서", zh: "混炼料订购报表" },
    icon: "fa-chart-pie",
    group: "compound"
  },

  // 4. Raw Material Production (CP Manufacturing)
  {
    key: "cp-planning",
    title: { vi: "Kế Hoạch Sản Xuất (CP)", en: "Production Planning (CP)", ko: "생산 계획 (CP)", zh: "生产计划 (CP)" },
    icon: "fa-calendar-check",
    group: "manufacturing_cp"
  },
  {
    key: "cp-production",
    title: { vi: "Tiến Độ Sản Xuất (CP)", en: "Production Progress (CP)", ko: "생산 진행 (CP)", zh: "生产进度 (CP)" },
    icon: "fa-clipboard-list",
    group: "manufacturing_cp"
  },
  {
    key: "cp-outbound",
    title: { vi: "Xuất Kho Nguyên Liệu (CP Outbound)", en: "Raw Material Outbound (CP)", ko: "자재 출고 (CP Outbound)", zh: "原料出库 (CP Outbound)" },
    icon: "fa-dolly",
    group: "manufacturing_cp"
  },
  {
    key: "cp-inventory",
    title: { vi: "Tồn Kho Nguyên Liệu (CP Inventory)", en: "Raw Material Inventory (CP)", ko: "자재 재고 (CP Inventory)", zh: "原料库存 (CP Inventory)" },
    icon: "fa-boxes-stacked",
    group: "manufacturing_cp"
  },
  {
    key: "cp-info",
    title: { vi: "Theo Dõi Kế Hoạch Sản Xuất (CP)", en: "Production Plan Tracking (CP)", ko: "생산 계획 추적 (CP)", zh: "生产计划跟踪 (CP)" },
    icon: "fa-circle-info",
    group: "manufacturing_cp"
  },
  {
    key: "cp-barcode",
    title: { vi: "In Tem Barcode (CP)", en: "Barcode Label Printing (CP)", ko: "바코드 라벨 인쇄 (CP)", zh: "条形码标签打印 (CP)" },
    icon: "fa-barcode",
    group: "manufacturing_cp"
  },
  {
    key: "cp-report",
    title: { vi: "Báo Cáo Sản Xuất (CP)", en: "Production Report (CP)", ko: "생산 보고서 (CP)", zh: "生产报告 (CP)" },
    icon: "fa-chart-pie",
    group: "manufacturing_cp"
  },

  // 5. IP Sole Molding (IP Manufacturing)
  {
    key: "production-planning",
    title: { vi: "Kế Hoạch Sản Xuất (IP)", en: "Production Planning (IP)", ko: "생산 계획 (IP)", zh: "生产计划 (IP)" },
    icon: "fa-calendar-check",
    group: "manufacturing_ip"
  },
  {
    key: "ip-production",
    title: { vi: "Tiến Độ Sản Xuất (IP)", en: "Production Progress (IP)", ko: "생산 진행 (IP)", zh: "生产进度 (IP)" },
    icon: "fa-clipboard-list",
    group: "manufacturing_ip"
  },
  {
    key: "production-info",
    title: { vi: "Theo Dõi Kế Hoạch Sản Xuất (IP)", en: "Production Plan Tracking (IP)", ko: "생산 계획 추적 (IP)", zh: "生产计划跟踪 (IP)" },
    icon: "fa-circle-info",
    group: "manufacturing_ip"
  },
  {
    key: "barcode-production",
    title: { vi: "In Tem Barcode (IP)", en: "Barcode Label Printing (IP)", ko: "바코드 라벨 인쇄 (IP)", zh: "条形码标签打印 (IP)" },
    icon: "fa-barcode",
    group: "manufacturing_ip"
  },

  // 6. Progress - Edge Trimming (TM Manufacturing)
  {
    key: "tm-production",
    title: { vi: "Nhập Sản Lượng Cắt Biên (TM)", en: "Trimming Output Entry (TM)", ko: "트리밍 생산 입력 (TM)", zh: "修边产出录入 (TM)" },
    icon: "fa-clipboard-list",
    group: "manufacturing_tm"
  },
  {
    key: "tm-report",
    title: { vi: "Báo Cáo Cắt Biên & W.I.P (TM)", en: "Trimming & W.I.P Report (TM)", ko: "트리밍 & 재공 보고서 (TM)", zh: "修边与在制品报表 (TM)" },
    icon: "fa-chart-pie",
    group: "manufacturing_tm"
  },

  // 6b. Packing & Finished Goods Warehouse
  {
    key: "packing-production",
    title: { vi: "Đóng Gói & Nhập Kho (Packing)", en: "Packing Entry (Auto Inbound)", ko: "포장 및 입고 등록 (Packing)", zh: "包装与入库录入 (Packing)" },
    icon: "fa-box-open",
    group: "packing_warehouse"
  },
  {
    key: "fg-outbound",
    title: { vi: "Xuất Kho Thành Phẩm (Outbound)", en: "Warehouse Outbound (FG)", ko: "완제품 출고 (Outbound)", zh: "成品出库 (Outbound)" },
    icon: "fa-dolly",
    group: "packing_warehouse"
  },
  {
    key: "fg-inventory-report",
    title: { vi: "Báo Cáo Tồn Kho Thành Phẩm", en: "FG Inventory Report", ko: "완제품 재고 보고서", zh: "成品库存报表" },
    icon: "fa-warehouse",
    group: "packing_warehouse"
  },

  // 7. Operations & Logistics
  {
    key: "inventory",
    title: { vi: "Kho Hàng (Inventory)", en: "Inventory Management", ko: "재고 관리 (Inventory)", zh: "库存管理 (Inventory)" },
    icon: "fa-boxes-stacked",
    group: "operations"
  },
  {
    key: "quality-defects",
    title: { vi: "Danh Mục Mã Lỗi (Defect Codes)", en: "Defect Codes", ko: "불량 코드 관리", zh: "不良代码管理" },
    icon: "fa-tags",
    group: "quality"
  },
  {
    key: "quality-scrap",
    title: { vi: "Nhập Số Lượng Hàng Phế (Scrap Entry)", en: "Scrap / Reject Entry", ko: "불량/폐기 수량 입력", zh: "报废/不良品录入" },
    icon: "fa-triangle-exclamation",
    group: "quality"
  },
  {
    key: "quality-report",
    title: { vi: "Báo Cáo Hàng Phế (Scrap Report)", en: "Scrap Analytics Report", ko: "불량/폐기 분석 보고서", zh: "报废统计报表" },
    icon: "fa-chart-pie",
    group: "quality"
  },
  {
    key: "reports",
    title: { vi: "Báo Cáo Tổng Hợp (Reports)", en: "General Reports", ko: "종합 보고서 (Reports)", zh: "综合报表 (Reports)" },
    icon: "fa-file-chart-column",
    group: "operations"
  },

  // 8. System & Admin
  {
    key: "user-management",
    title: { vi: "Quản Lý Người Dùng & Phân Quyền", en: "User Management & Permissions", ko: "사용자 관리 & 권한", zh: "用户管理与权限" },
    icon: "fa-users-gear",
    group: "system",
    rootOnly: true
  },
  {
    key: "settings",
    title: { vi: "Cài Đặt Hệ Thống (Settings)", en: "System Settings", ko: "시스템 설정", zh: "系统设置" },
    icon: "fa-gear",
    group: "system"
  }
];

var ERP_MENU_GROUPS = [
  { key: "workspace", title: { vi: "Không Gian Làm Việc & Tổng Quan", en: "Workspace & Overview", ko: "워크스페이스 & 개요", zh: "工作区与概览" } },
  { key: "purchasing", title: { vi: "Mua Hàng (Purchasing)", en: "Purchasing", ko: "구매 관리 (Purchasing)", zh: "采购管理 (Purchasing)" } },
  { key: "sales", title: { vi: "Bán Hàng & Đơn Hàng (Sales & Orders)", en: "Sales & Orders", ko: "영업 & 주문 (Sales & Orders)", zh: "销售与订单 (Sales & Orders)" } },
  { key: "compound", title: { vi: "Quản Lý Vật Tư (Material Management)", en: "Material Management", ko: "자재 관리 (Material Management)", zh: "物料管理 (Material Management)" } },
  { key: "manufacturing_cp", title: { vi: "Sản Xuất Nguyên Liệu (CP Manufacturing)", en: "Raw Material Production (CP)", ko: "원자재 생산 (CP)", zh: "原材料生产 (CP)" } },
  { key: "manufacturing_ip", title: { vi: "Sản Xuất Ép Đế (IP Sole Molding)", en: "IP Sole Molding", ko: "IP 솔 몰딩 (IP Sole Molding)", zh: "IP 模压成型 (IP Sole Molding)" } },
  { key: "manufacturing_tm", title: { vi: "Công Đoạn - Cắt Biên (Edge Trimming)", en: "Process - Edge Trimming", ko: "트리밍 공정 (Edge Trimming)", zh: "修边工序 (Edge Trimming)" } },
  { key: "quality", title: { vi: "Chất Lượng (Quality)", en: "Quality Control (QC)", ko: "품질 관리 (Quality)", zh: "质量管理 (Quality)" } },
  { key: "packing_warehouse", title: { vi: "Đóng Gói & Kho Thành Phẩm (Packing & FG)", en: "Packing & Warehouse", ko: "포장 & 완제품 창고", zh: "包装与成品仓库" } },
  { key: "operations", title: { vi: "Kho Vận & Vận Hành (Operations)", en: "Operations & Logistics", ko: "운영 및 물류 (Operations)", zh: "运营与物流 (Operations)" } },
  { key: "system", title: { vi: "Hệ Thống & Quản Trị (System & Admin)", en: "System & Administration", ko: "시스템 & 관리", zh: "系统与管理" } }
];

/**
 * Chuẩn hóa tên đăng nhập: loại bỏ @ ở đầu, bỏ khoảng trắng thừa, chuyển về chữ thường
 */
function normalizeUsername_(u) {
  return String(u || "").trim().toLowerCase().replace(/^@+/, "");
}

/**
 * Kiểm tra xem user có phải là Root Administrator không
 */
function isRootUser_(user) {
  if (!user) return false;
  var role = String(user.role || "").trim().toLowerCase();
  var username = normalizeUsername_(user.username);
  return role === "root" || username === "thanhhien";
}

/**
 * Xác thực Session Token và kiểm tra quyền Root
 */
function checkRootSession_(sessionToken) {
  if (!sessionToken) {
    throw new Error("Missing session token.");
  }
  var session = validateSession(sessionToken);
  if (!session || !session.status || !session.user) {
    throw new Error("Invalid or expired session. Please login again.");
  }
  if (!isRootUser_(session.user)) {
    throw new Error("Access Denied: Only Root Administrator (thanhhien) can perform this operation.");
  }
  return session;
}

/**
 * Trích xuất danh sách phân quyền từ ô dữ liệu trong Supabase JSONB
 */
function parsePermissionsCell_(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  var s = String(raw).trim();
  if (s === "*") return ["*"];
  if (s.startsWith("[") && s.endsWith("]")) {
    try {
      var arr = JSON.parse(s);
      if (Array.isArray(arr)) {
        return arr.map(function(item) { return String(item).trim(); }).filter(Boolean);
      }
    } catch(e) {}
  }
  if (s.indexOf(",") !== -1) {
    return s.split(",").map(function(item) {
      return item.trim().replace(/^['"\[\]]+|['"\[\]]+$/g, "");
    }).filter(Boolean);
  }
  if (s.length > 0) {
    return [s.replace(/^['"\[\]]+|['"\[\]]+$/g, "")];
  }
  return [];
}

/**
 * Lấy quyền truy cập menu của User hiện tại (gọi khi đăng nhập và khi mở Dashboard)
 */
function getUserPermissions(sessionToken) {
  try {
    if (!sessionToken) {
      return { status: false, message: "Missing session token." };
    }
    var session = validateSession(sessionToken);
    if (!session || !session.status || !session.user) {
      return { status: false, message: "Invalid session." };
    }

    var user = session.user;
    var isRoot = isRootUser_(user);

    // Nếu là Root hoặc thanhhien -> Toàn quyền truy cập tất cả menu (bao gồm user-management)
    if (isRoot) {
      return {
        status: true,
        isRoot: true,
        username: user.username,
        role: user.role || "Root",
        permissions: ["*"],
        allMenus: ERP_SYSTEM_MENUS,
        menuGroups: ERP_MENU_GROUPS
      };
    }

    var userPerms = null;
    var targetUser = normalizeUsername_(user.username);

    // 1. ĐỌC PHÂN QUYỀN TỪ SUPABASE CLOUD
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        var sbPath = "/rest/v1/user_permissions?username=ilike." + encodeURIComponent(user.username) + "&limit=1";
        var sbRes = supabaseFetch_(sbPath);
        var sbRows = (sbRes && sbRes.json && Array.isArray(sbRes.json)) ? sbRes.json : [];
        if (sbRows.length > 0) {
          userPerms = parsePermissionsCell_(sbRows[0].permissions);
        }
      } catch(sbErr) {
        Logger.log("getUserPermissions Supabase error: " + sbErr.message);
      }
    }

    // Nếu chưa có cấu hình trong Supabase -> cấp quyền mặc định theo Role
    if (userPerms === null || !Array.isArray(userPerms)) {
      var rLower = String(user.role || "").trim().toLowerCase();
      if (rLower === "admin") {
        // Admin: Tất cả các menu vận hành, trừ User Management
        userPerms = ERP_SYSTEM_MENUS
          .filter(function(m) { return !m.rootOnly; })
          .map(function(m) { return m.key; });
      } else {
        // User thông thường: Mặc định RỖNG [] (chờ Quản trị viên phân quyền)
        userPerms = [];
      }

      // Tự động lưu cấu hình ban đầu vào Supabase user_permissions
      try {
        saveUserPermissionsInternal_(user.username, user.role || "User", userPerms, "AUTO_DEFAULT", user.userId || "");
      } catch(ae) {}
    }

    // Bảo đảm non-root KHÔNG BAO GIỜ có quyền 'user-management'
    if (!isRoot) {
      userPerms = userPerms.filter(function(k) { return k !== "user-management" && k !== "*"; });
    }

    return {
      status: true,
      isRoot: false,
      username: user.username,
      role: user.role || "User",
      permissions: userPerms,
      allMenus: ERP_SYSTEM_MENUS,
      menuGroups: ERP_MENU_GROUPS
    };

  } catch(err) {
    Logger.log("getUserPermissions error: " + err.message);
    return {
      status: false,
      message: "Lỗi lấy thông tin phân quyền: " + err.message
    };
  }
}

/**
 * Lấy toàn bộ danh sách người dùng & phân quyền cho màn hình Quản lý người dùng (Root Only)
 */
function getUserManagementData(sessionToken) {
  try {
    checkRootSession_(sessionToken);

    // 1. ƯU TIÊN LẤY DỮ LIỆU TỪ SUPABASE CLOUD
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        var sbUsers = fetchAllSupabaseRows_("users", "*", "created_at.asc");
        var sbPerms = fetchAllSupabaseRows_("user_permissions", "*", "username.asc");

        if (Array.isArray(sbUsers) && sbUsers.length > 0) {
          var permMap = new Map();
          for (var p = 0; p < sbPerms.length; p++) {
            var pUname = normalizeUsername_(sbPerms[p].username);
            if (pUname) {
              permMap.set(pUname, parsePermissionsCell_(sbPerms[p].permissions));
            }
          }

          var users = [];
          var totalUsers = 0;
          var activeUsers = 0;
          var pendingUsers = 0;
          var rootAdminCount = 0;

          for (var i = 0; i < sbUsers.length; i++) {
            var u = sbUsers[i];
            var userId = String(u.user_id || "").trim();
            var username = String(u.username || "").trim();
            if (!username) continue;

            var fullName = String(u.full_name || "").trim() || username;
            var email = String(u.email || "").trim();
            var department = String(u.department || "").trim();
            var role = String(u.role || "User").trim();
            var status = String(u.status !== undefined && u.status !== null ? u.status : "1").trim();
            var failedLogin = parseInt(u.failed_login) || 0;
            var lockUntil = u.lock_until ? String(u.lock_until) : "";
            var lastLogin = u.last_login ? String(u.last_login) : "";

            totalUsers++;
            if (status === "1") activeUsers++;
            else pendingUsers++;

            var normUser = normalizeUsername_(username);
            var isRoot = role.toLowerCase() === "root" || normUser === "thanhhien";
            if (isRoot || role.toLowerCase() === "admin") {
              rootAdminCount++;
            }

            var userPermissions = permMap.get(normUser) || (isRoot ? ["*"] : []);

            users.push({
              rowNumber: i + 1,
              userId: userId,
              username: username,
              fullName: fullName,
              email: email,
              department: department,
              role: role,
              isRoot: isRoot,
              status: status,
              failedLogin: failedLogin,
              lockUntil: lockUntil,
              lastLogin: lastLogin,
              permissions: userPermissions
            });
          }

          return {
            status: true,
            isSupabase: true,
            data: {
              users: users,
              stats: {
                totalUsers: totalUsers,
                activeUsers: activeUsers,
                pendingUsers: pendingUsers,
                rootAdminCount: rootAdminCount
              },
              allMenus: ERP_SYSTEM_MENUS,
              menuGroups: ERP_MENU_GROUPS
            }
          };
        } else {
          return {
            status: true,
            isSupabase: true,
            data: {
              users: [],
              stats: { totalUsers: 0, activeUsers: 0, pendingUsers: 0, rootAdminCount: 0 },
              allMenus: ERP_SYSTEM_MENUS,
              menuGroups: ERP_MENU_GROUPS
            }
          };
        }
      } catch(sbErr) {
        Logger.log("getUserManagementData Supabase error: " + sbErr.message);
        return {
          status: false,
          message: "Lỗi kết nối Supabase: " + sbErr.message
        };
      }
    }

    return {
      status: false,
      message: "Hệ thống Supabase chưa được kích hoạt."
    };

  } catch(err) {
    Logger.log("getUserManagementData error: " + err.message);
    return {
      status: false,
      message: err.message || "Lỗi khi tải dữ liệu người dùng."
    };
  }
}

/**
 * Thêm mới hoặc Cập nhật thông tin người dùng (Root Only)
 */
function saveUser(sessionToken, userData) {
  try {
    var session = checkRootSession_(sessionToken);
    var currentAdmin = session.user.username;

    userData = userData || {};
    var isNew = !userData.rowNumber && !userData.isEdit;
    var username = String(userData.username || "").trim();
    var fullName = String(userData.fullName || "").trim();
    var email = String(userData.email || "").trim();
    var department = String(userData.department || "").trim();
    var role = String(userData.role || "User").trim();
    var status = String(userData.status !== undefined && userData.status !== null ? userData.status : "1").trim();
    var password = String(userData.password || "");

    if (!username || !fullName) {
      return { status: false, message: "Tên đăng nhập và Họ tên là bắt buộc." };
    }

    // 1. SUPABASE CLOUD
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        if (isNew) {
          // Kiểm tra trùng username
          var checkRes = supabaseFetch_("/rest/v1/users?username=ilike." + encodeURIComponent(username) + "&limit=1");
          if (checkRes && checkRes.json && checkRes.json.length > 0) {
            return { status: false, message: "Tên đăng nhập [" + username + "] đã tồn tại." };
          }

          if (!password || password.length < 6) {
            return { status: false, message: "Mật khẩu mới phải từ 6 ký tự trở lên." };
          }

          var newUserId = "USR_" + Utilities.getUuid().substring(0, 8).toUpperCase();
          var hashedPwd = hashPassword_(password);
          var nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");

          supabaseFetch_("/rest/v1/users", {
            method: "post",
            payload: {
              user_id: newUserId,
              username: username,
              password_hash: hashedPwd,
              full_name: fullName,
              email: email,
              department: department,
              role: role,
              status: status,
              failed_login: 0,
              lock_until: "",
              last_login: "",
              created_date: nowStr
            },
            headers: { "Prefer": "return=minimal" }
          });

          // Khi tạo user mới thì permissions sẽ RỖNG [] (trừ Root luôn có toàn quyền ["*"])
          var isRootRole = role.toLowerCase() === "root" || normalizeUsername_(username) === "thanhhien";
          var perms = isRootRole 
            ? ["*"] 
            : (Array.isArray(userData.permissions) && userData.permissions.length > 0 ? userData.permissions : []);

          saveUserPermissionsInternal_(username, role, perms, currentAdmin, newUserId);

          return { status: true, message: "Tạo tài khoản [" + username + "] thành công!" };

        } else {
          var updatePayload = {
            full_name: fullName,
            email: email,
            department: department,
            role: role,
            status: status
          };
          if (password && password.length >= 6) {
            updatePayload.password_hash = hashPassword_(password);
          }
          if (status === "1") {
            updatePayload.failed_login = 0;
            updatePayload.lock_until = "";
          }

          supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(username), {
            method: "patch",
            payload: updatePayload
          });

          // Cập nhật quyền sang user_permissions
          try {
            supabaseFetch_("/rest/v1/user_permissions?username=eq." + encodeURIComponent(username), {
              method: "patch",
              payload: {
                role: role,
                status: status,
                updated_date: Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss"),
                updated_by: currentAdmin
              }
            });
          } catch(pe) {}

          // Xóa cache & thu hồi phiên đăng nhập nếu đổi mật khẩu hoặc khóa/chuyển chờ duyệt
          try {
            CacheService.getScriptCache().remove("ERP_USER_OBJ_" + normalizeUsername_(username));
          } catch(ce) {}
          if ((password && password.length >= 6) || status !== "1") {
            if (typeof invalidateUserSessions === "function") {
              invalidateUserSessions(username);
            }
          }

          return { status: true, message: "Cập nhật tài khoản [" + username + "] thành công!" };
        }
      } catch(sbErr) {
        Logger.log("saveUser Supabase error: " + sbErr.message);
        return { status: false, message: "Lỗi lưu tài khoản Supabase: " + sbErr.message };
      }
    }

    return { status: false, message: "Hệ thống Supabase chưa được kích hoạt." };

  } catch(err) {
    Logger.log("saveUser error: " + err.message);
    return { status: false, message: err.message || "Lỗi khi lưu thông tin người dùng." };
  }
}

/**
 * Xóa người dùng (Root Only - không cho phép xóa chính mình hoặc Root thanhhien)
 */
function deleteUser(sessionToken, targetUsername) {
  try {
    var session = checkRootSession_(sessionToken);
    var currentAdmin = normalizeUsername_(session.user.username);
    targetUsername = String(targetUsername || "").trim();
    var normTarget = normalizeUsername_(targetUsername);

    if (!targetUsername) {
      return { status: false, message: "Vui lòng chọn người dùng cần xóa." };
    }

    if (normTarget === "thanhhien") {
      return { status: false, message: "Không thể xóa tài khoản Quản trị viên tối cao [thanhhien]." };
    }

    if (normTarget === currentAdmin) {
      return { status: false, message: "Bạn không thể tự xóa tài khoản của chính mình." };
    }

    // 1. SUPABASE CLOUD
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(targetUsername), {
          method: "delete"
        });
        supabaseFetch_("/rest/v1/user_permissions?username=eq." + encodeURIComponent(targetUsername), {
          method: "delete"
        });
        try {
          CacheService.getScriptCache().remove("ERP_USER_OBJ_" + normTarget);
        } catch(ce) {}

        return { status: true, message: "Đã xóa tài khoản [" + targetUsername + "] thành công." };
      } catch(sbErr) {
        Logger.log("deleteUser Supabase error: " + sbErr.message);
        return { status: false, message: "Lỗi xóa tài khoản Supabase: " + sbErr.message };
      }
    }

    return { status: false, message: "Hệ thống Supabase chưa được kích hoạt." };

  } catch(err) {
    Logger.log("deleteUser error: " + err.message);
    return { status: false, message: err.message || "Lỗi khi xóa người dùng." };
  }
}

/**
 * Lưu danh sách phân quyền menu cho một user (Root Only)
 */
function saveUserPermissions(sessionToken, targetUsername, permissionsList) {
  try {
    var session = checkRootSession_(sessionToken);
    var currentAdmin = session.user.username;
    targetUsername = String(targetUsername || "").trim();

    if (!targetUsername) {
      return { status: false, message: "Tên người dùng không hợp lệ." };
    }

    if (!Array.isArray(permissionsList)) {
      permissionsList = [];
    }

    var normTarget = normalizeUsername_(targetUsername);
    var role = "User";
    var userId = "";

    // Tìm user trên Supabase
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        var uRes = supabaseFetch_("/rest/v1/users?username=ilike." + encodeURIComponent(targetUsername) + "&limit=1");
        if (uRes && uRes.json && uRes.json.length > 0) {
          role = uRes.json[0].role || "User";
          userId = uRes.json[0].user_id || "";
        }
      } catch(e) {}
    }

    // Nếu là Root hoặc thanhhien thì luôn giữ toàn quyền
    if (role.toLowerCase() === "root" || normTarget === "thanhhien") {
      permissionsList = ["*"];
    }

    saveUserPermissionsInternal_(targetUsername, role, permissionsList, currentAdmin, userId);

    try {
      CacheService.getScriptCache().remove("ERP_USER_OBJ_" + normTarget);
      CacheService.getScriptCache().remove("ERP_SESSION_" + normTarget);
    } catch(ce) {}

    return {
      status: true,
      message: "Đã cập nhật phân quyền cho tài khoản [" + targetUsername + "] thành công!"
    };

  } catch(err) {
    Logger.log("saveUserPermissions error: " + err.message);
    return { status: false, message: err.message || "Lỗi khi lưu phân quyền người dùng." };
  }
}

/**
 * Hàm nội bộ lưu phân quyền vào Supabase Cloud (Hỗ trợ cả Insert và Update chính xác)
 */
function saveUserPermissionsInternal_(username, role, permissionsList, updatedBy, userId) {
  var nowStr = Utilities.formatDate(new Date(), "GMT+7", "yyyy-MM-dd HH:mm:ss");

  if (typeof isSupabaseEnabled !== "function" || !isSupabaseEnabled()) {
    throw new Error("Supabase chưa được kích hoạt.");
  }

  // 1. Kiểm tra xem username đã có trong bảng user_permissions chưa
  var checkRes = supabaseFetch_("/rest/v1/user_permissions?username=ilike." + encodeURIComponent(username) + "&limit=1");
  var existing = (checkRes && checkRes.json && Array.isArray(checkRes.json)) ? checkRes.json : [];

  if (existing.length > 0) {
    // 2A. ĐÃ CÓ: Dùng PATCH để cập nhật permissions trực tiếp theo id / username
    var targetId = existing[0].id;
    var patchPath = (targetId !== undefined && targetId !== null) 
      ? ("/rest/v1/user_permissions?id=eq." + encodeURIComponent(targetId)) 
      : ("/rest/v1/user_permissions?username=eq." + encodeURIComponent(existing[0].username || username));

    supabaseFetch_(patchPath, {
      method: "patch",
      payload: {
        role: role || existing[0].role || "User",
        permissions: permissionsList,
        status: "1",
        updated_date: nowStr,
        updated_by: updatedBy || "ADMIN",
        user_id: userId || existing[0].user_id || ""
      }
    });
  } else {
    // 2B. CHƯA CÓ: Dùng POST với on_conflict=username để tạo mới
    supabaseFetch_("/rest/v1/user_permissions?on_conflict=username", {
      method: "post",
      payload: {
        user_id: userId || "",
        username: username,
        role: role || "User",
        permissions: permissionsList,
        status: "1",
        updated_date: nowStr,
        updated_by: updatedBy || "ADMIN"
      },
      headers: { "Prefer": "resolution=merge-duplicates,return=minimal" }
    });
  }
}

/**
 * Đồng bộ danh sách tài khoản sang bảng USER_PERMISSION (Root Only)
 */
function syncUserPermissions(sessionToken) {
  try {
    checkRootSession_(sessionToken);

    var addedCount = 0;

    // 1. SUPABASE CLOUD
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        var sbUsers = fetchAllSupabaseRows_("users", "*", "username.asc");
        var sbPerms = fetchAllSupabaseRows_("user_permissions", "*", "username.asc");

        var existingSet = new Set();
        for (var p = 0; p < sbPerms.length; p++) {
          var u = normalizeUsername_(sbPerms[p].username);
          if (u) existingSet.add(u);
        }

        for (var i = 0; i < sbUsers.length; i++) {
          var uObj = sbUsers[i];
          var uname = String(uObj.username || "").trim();
          if (!uname) continue;

          var norm = normalizeUsername_(uname);
          if (!existingSet.has(norm)) {
            var role = String(uObj.role || "User").trim();
            var isRoot = role.toLowerCase() === "root" || norm === "thanhhien";
            var perms = isRoot ? ["*"] : [];
            saveUserPermissionsInternal_(uname, role, perms, "AUTO_SYNC", uObj.user_id || "");
            existingSet.add(norm);
            addedCount++;
          }
        }

        return {
          status: true,
          message: "Đồng bộ Supabase hoàn tất! Đã kiểm tra và cập nhật " + addedCount + " tài khoản mới vào bảng user_permissions.",
          addedCount: addedCount
        };
      } catch(sbErr) {
        Logger.log("syncUserPermissions Supabase error: " + sbErr.message);
        return {
          status: false,
          message: "Lỗi đồng bộ Supabase: " + sbErr.message
        };
      }
    }

    return {
      status: false,
      message: "Hệ thống Supabase chưa được kích hoạt."
    };

  } catch(err) {
    Logger.log("syncUserPermissions error: " + err.message);
    return {
      status: false,
      message: "Lỗi đồng bộ phân quyền: " + err.message
    };
  }
}

/**
 * Đặt lại mật khẩu trực tiếp cho người dùng (Root Only)
 */
function resetUserPasswordDirect(sessionToken, targetUsername, newPassword) {
  try {
    checkRootSession_(sessionToken);
    targetUsername = String(targetUsername || "").trim();
    newPassword = String(newPassword || "");

    if (!targetUsername) {
      return { status: false, message: "Tên người dùng không hợp lệ." };
    }

    if (!newPassword || newPassword.length < 6) {
      return { status: false, message: "Mật khẩu mới phải từ 6 ký tự trở lên." };
    }

    var hashed = hashPassword_(newPassword);

    // SUPABASE CLOUD ONLY
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(targetUsername), {
          method: "patch",
          payload: {
            password_hash: hashed,
            failed_login: 0,
            lock_until: ""
          }
        });

        if (typeof invalidateUserSessions === "function") {
          invalidateUserSessions(targetUsername);
        }

        return { status: true, message: "Đã đặt lại mật khẩu mới cho tài khoản [" + targetUsername + "] thành công!" };
      } catch(sbErr) {
        Logger.log("resetUserPasswordDirect Supabase error: " + sbErr.message);
        return { status: false, message: "Lỗi đổi mật khẩu Supabase: " + sbErr.message };
      }
    }

    return { status: false, message: "Hệ thống Supabase chưa sẵn sàng." };

  } catch(err) {
    Logger.log("resetUserPasswordDirect error: " + err.message);
    return { status: false, message: err.message || "Lỗi khi đổi mật khẩu người dùng." };
  }
}

/**
 * Bật / Tắt trạng thái kích hoạt tài khoản nhanh (Root Only)
 */
function toggleUserStatus(sessionToken, targetUsername, newStatus) {
  try {
    checkRootSession_(sessionToken);
    targetUsername = String(targetUsername || "").trim();
    var rawSt = String(newStatus === undefined || newStatus === null ? "0" : newStatus).trim();
    newStatus = (rawSt === "1") ? "1" : ((rawSt === "2") ? "2" : "0");

    var normTarget = normalizeUsername_(targetUsername);
    if (normTarget === "thanhhien" && newStatus !== "1") {
      return { status: false, message: "Không thể vô hiệu hóa tài khoản Quản trị viên tối cao [thanhhien]." };
    }

    // SUPABASE CLOUD ONLY
    if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
      try {
        var patchPayload = { status: newStatus };
        if (newStatus === "1") {
          patchPayload.failed_login = 0;
          patchPayload.lock_until = "";
        }
        supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(targetUsername), {
          method: "patch",
          payload: patchPayload
        });
        if (newStatus !== "1" && typeof invalidateUserSessions === "function") {
          invalidateUserSessions(targetUsername);
        }
        try {
          supabaseFetch_("/rest/v1/user_permissions?username=eq." + encodeURIComponent(targetUsername), {
            method: "patch",
            payload: { status: newStatus }
          });
        } catch(pe) {}

        var msg = newStatus === "1" ? "Đã kích hoạt tài khoản [" + targetUsername + "]." : "Đã khóa/chờ duyệt tài khoản [" + targetUsername + "].";
        return { status: true, message: msg };
      } catch(sbErr) {
        Logger.log("toggleUserStatus Supabase error: " + sbErr.message);
        return { status: false, message: "Lỗi cập nhật trạng thái Supabase: " + sbErr.message };
      }
    }

    return { status: false, message: "Hệ thống Supabase chưa sẵn sàng." };

  } catch(err) {
    Logger.log("toggleUserStatus error: " + err.message);
    return { status: false, message: err.message || "Lỗi khi cập nhật trạng thái người dùng." };
  }
}
