/**
 * ============================================================
 * USER SESSION MANAGEMENT SERVICE (SUPABASE CLOUD)
 * Phục vụ xác thực, quản lý phiên và phân quyền ERP
 * Database Table: public.user_sessions
 * Tuyệt đối không kết nối Google Sheet.
 * ============================================================
 */

/**
 * ============================================================
 * CREATE USER SESSION (SUPABASE)
 * ============================================================
 */
function createSession(user, rememberMe) {
  if (!user || (!user.userId && !user.username)) {
    throw new Error("Invalid user for session creation.");
  }

  const now = new Date();
  const expire = new Date(now);

  if (rememberMe) {
    expire.setDate(expire.getDate() + 30);
  } else {
    expire.setHours(expire.getHours() + 8);
  }

  // Sinh Session Token duy nhất 64 ký tự hex
  const token =
    Utilities.getUuid().replace(/-/g, "") +
    Utilities.getUuid().replace(/-/g, "");

  const sessionRecord = {
    session_id: token,
    user_id: String(user.userId || ""),
    username: String(user.username || ""),
    login_time: now.toISOString(),
    expire_time: expire.toISOString(),
    ip_address: "",
    user_agent: "",
    last_activity: now.toISOString(),
    remember_me: !!rememberMe,
    status: "ACTIVE"
  };

  // Lưu phiên làm việc trực tiếp vào Supabase public.user_sessions
  supabaseFetch_("/rest/v1/user_sessions", {
    method: "post",
    payload: sessionRecord,
    headers: { "Prefer": "return=minimal" }
  });

  // Lưu User Profile và Session vào CacheService để truy xuất tức thì
  try {
    const userProfile = {
      userId: user.userId || "",
      username: user.username || "",
      fullName: user.fullName || user.username || "",
      email: user.email || "",
      department: user.department || "",
      role: user.role || ""
    };
    CacheService.getScriptCache().put("ERP_SESSION_" + token, JSON.stringify(userProfile), 1800);
    if (user.userId) CacheService.getScriptCache().put("ERP_USER_OBJ_" + String(user.userId).toLowerCase(), JSON.stringify(userProfile), 1800);
    if (user.username) CacheService.getScriptCache().put("ERP_USER_OBJ_" + String(user.username).toLowerCase(), JSON.stringify(userProfile), 1800);
  } catch (e) {}

  return token;
}

/**
 * ============================================================
 * VALIDATE SESSION (SUPABASE)
 * ============================================================
 */
function validateSession(sessionToken) {
  if (!sessionToken) {
    return { status: false };
  }

  const tokenStr = String(sessionToken).trim();
  if (!tokenStr) {
    return { status: false };
  }

  // 1. Kiểm tra Cache trước để phản hồi trong 1ms
  const cacheKey = "ERP_SESSION_" + tokenStr;
  try {
    const cached = CacheService.getScriptCache().get(cacheKey);
    if (cached) {
      const cachedProfile = JSON.parse(cached);
      return {
        status: true,
        user: cachedProfile
      };
    }
  } catch (e) {}

  // 2. Tra cứu trực tiếp trong Supabase user_sessions
  try {
    const sbPath = "/rest/v1/user_sessions?session_id=eq." + encodeURIComponent(tokenStr) + "&limit=1";
    const res = supabaseFetch_(sbPath);
    const rows = (res && res.json && Array.isArray(res.json)) ? res.json : [];

    if (!rows || rows.length === 0) {
      return { status: false };
    }

    const session = rows[0];
    if (session.status !== "ACTIVE") {
      return { status: false };
    }

    const expireDate = new Date(session.expire_time);
    const now = new Date();
    if (expireDate < now) {
      // Đã hết hạn -> Cập nhật trạng thái EXPIRED trong Supabase
      try {
        supabaseFetch_("/rest/v1/user_sessions?session_id=eq." + encodeURIComponent(tokenStr), {
          method: "patch",
          payload: { status: "EXPIRED" }
        });
      } catch (exErr) {}
      return { status: false };
    }

    // Lấy thông tin User Profile từ Supabase users
    const userProfile = getUserById_(session.user_id || session.username);

    // Ghi vào CacheService
    try {
      CacheService.getScriptCache().put(cacheKey, JSON.stringify(userProfile), 1800);
    } catch (ce) {}

    // Cập nhật LastActivity trong Supabase định kỳ (mỗi 5 phút một lần để tối ưu request)
    try {
      const lastAct = session.last_activity ? new Date(session.last_activity).getTime() : 0;
      if (now.getTime() - lastAct > 300000) {
        supabaseFetch_("/rest/v1/user_sessions?session_id=eq." + encodeURIComponent(tokenStr), {
          method: "patch",
          payload: { last_activity: now.toISOString() }
        });
      }
    } catch (laErr) {}

    return {
      status: true,
      user: userProfile
    };

  } catch (err) {
    Logger.log("validateSession Supabase error: " + (err.message || err));
    return { status: false };
  }
}

/**
 * ============================================================
 * LOGOUT USER SESSION (SUPABASE)
 * ============================================================
 */
function logout(sessionToken) {
  if (!sessionToken) {
    return { status: true, message: "Logged out" };
  }

  const tokenStr = String(sessionToken).trim();
  try {
    // Xóa bộ nhớ đệm CacheService
    try {
      CacheService.getScriptCache().remove("ERP_SESSION_" + tokenStr);
    } catch (ce) {}

    // Cập nhật trạng thái LOGGED_OUT trong Supabase user_sessions
    supabaseFetch_("/rest/v1/user_sessions?session_id=eq." + encodeURIComponent(tokenStr), {
      method: "patch",
      payload: { status: "LOGGED_OUT" }
    });
  } catch (err) {
    Logger.log("logout Supabase error: " + (err.message || err));
  }

  return { status: true, message: "Logged out successfully" };
}
