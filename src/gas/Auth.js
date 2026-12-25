/**
 * ============================================================
 * AUTHENTICATION & USER MANAGEMENT SERVICE
 * - Password Hashing (SHA-256)
 * - Multi-language Error & Notification Support (VI, EN, KO, ZH)
 * - 5-Attempt Lockout Mechanism (FailedLogin & LockUntil)
 * - User Registration Flow (Default Status = 0, Pending Admin Approval)
 * Database Sheet: ERP_SYSTEM -> USERS (gid: 1683488563)
 * ============================================================
 */

/**
 * SHA-256 Password Hash Helper
 */
function hashPassword_(password) {
  if (!password) return "";
  try {
    const rawHash = Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256,
      String(password),
      Utilities.Charset.UTF_8
    );
    let hashStr = "";
    for (let i = 0; i < rawHash.length; i++) {
      let byteVal = rawHash[i];
      if (byteVal < 0) byteVal += 256;
      let byteHex = byteVal.toString(16);
      if (byteHex.length === 1) byteHex = "0" + byteHex;
      hashStr += byteHex;
    }
    return hashStr;
  } catch (err) {
    Logger.log("hashPassword_ error: " + err.message);
    return String(password);
  }
}

/**
 * Safe LockUntil Date Parser
 */
function parseLockUntilDate_(val) {
  if (!val || val === 0 || val === "0") return null;
  if (val instanceof Date) return val;
  if (typeof val === "number") {
    if (val > 100000000000) return new Date(val);
    if (val > 40000) return new Date((val - 25569) * 86400 * 1000);
    return null;
  }
  const str = String(val).trim();
  if (!str || str === "0") return null;
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) return parsed;
  const m = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?/);
  if (m) {
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0));
  }
  return null;
}

/**
 * Multi-language Dictionary for Auth Messages
 */
function getAuthMsg_(key, lang, params) {
  lang = (lang || "vi").toLowerCase();
  params = params || {};

  const dict = {
    missing_credentials: {
      vi: "Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu.",
      en: "Please enter Username and Password.",
      ko: "아이디와 비밀번호를 모두 입력하십시오.",
      zh: "请输入用户名和密码。"
    },
    user_not_found: {
      vi: "Sai tên đăng nhập hoặc mật khẩu.",
      en: "Incorrect username or password.",
      ko: "아이디 또는 비밀번호가 잘못되었습니다.",
      zh: "用户名或密码不正确。"
    },
    account_pending: {
      vi: "Tài khoản của bạn đang ở trạng thái chờ Quản trị viên phê duyệt. Vui lòng liên hệ Admin để được kích hoạt trước khi đăng nhập.",
      en: "Your account is pending Administrator approval. Please contact Admin to activate it before logging in.",
      ko: "귀하의 계정은 관리자 승인 대기 중입니다. 로그인하기 전에 관리자에게 문의하여 계정을 활성화하십시오.",
      zh: "您的账户正在等待管理员审核批准。请联系管理员激活后再登录。"
    },
    account_admin_locked: {
      vi: "Tài khoản của bạn đã bị Quản trị viên khóa. Vui lòng liên hệ Root/Admin để mở khóa.",
      en: "Your account has been locked by Administrator. Please contact Admin to unlock.",
      ko: "귀하의 계정은 관리자에 의해 잠겼습니다. 잠금 해제를 위해 관리자에게 문의하십시오.",
      zh: "您的账户已被管理员锁定，请联系管理员解锁。"
    },
    account_locked: {
      vi: "Tài khoản đã bị tạm khoá do nhập sai mật khẩu quá 5 lần. Vui lòng thử lại sau " + (params.minutes || 15) + " phút hoặc liên hệ Quản trị viên.",
      en: "Account is temporarily locked due to 5 consecutive failed login attempts. Please try again in " + (params.minutes || 15) + " minute(s) or contact Admin.",
      ko: "비밀번호를 5회 연속 잘못 입력하여 계정이 일시적으로 잠겼습니다. " + (params.minutes || 15) + "분 후 다시 시도하거나 관리자에게 문의하십시오.",
      zh: "由于连续 5 次输入错误密码，账户已被临时锁定。请在 " + (params.minutes || 15) + " 分钟后重试或联系管理员。"
    },
    account_locked_just_now: {
      vi: "Bạn đã nhập sai mật khẩu 5 lần liên tiếp. Tài khoản đã bị tạm khoá 15 phút để đảm bảo an toàn. Vui lòng thử lại sau hoặc liên hệ Quản trị viên.",
      en: "You have entered the wrong password 5 consecutive times. Your account has been temporarily locked for 15 minutes. Please try again later or contact Admin.",
      ko: "비밀번호를 5회 연속 잘못 입력하여 계정이 15분간 잠겼습니다. 나중에 다시 시도하거나 관리자에게 문의하십시오.",
      zh: "您已连续 5 次输入错误密码。为保护账户安全，系统已临时锁定 15 分钟。请稍后再试或联系管理员。"
    },
    wrong_password_attempts: {
      vi: "Sai tên đăng nhập hoặc mật khẩu. Bạn còn " + (params.remain || 0) + " lần thử trước khi tài khoản bị tạm khoá.",
      en: "Incorrect username or password. You have " + (params.remain || 0) + " attempt(s) left before the account is locked.",
      ko: "아이디 또는 비밀번호가 잘못되었습니다. 계정 잠금까지 " + (params.remain || 0) + "회 남았습니다.",
      zh: "用户名或密码不正确。在账户锁定前您还有 " + (params.remain || 0) + " 次尝试机会。"
    },
    login_success: {
      vi: "Đăng nhập thành công!",
      en: "Login successful!",
      ko: "로그인에 성공했습니다!",
      zh: "登录成功！"
    },
    reg_missing_fields: {
      vi: "Vui lòng điền đầy đủ các thông tin bắt buộc (Tên đăng nhập, Mật khẩu, Họ tên).",
      en: "Please fill in all required fields (Username, Password, Full Name).",
      ko: "모든 필수 항목(아이디, 비밀번호, 성명)을 입력하십시오.",
      zh: "请填写所有必填字段（用户名、密码、姓名）。"
    },
    reg_user_exists: {
      vi: "Tên đăng nhập [" + (params.user || "") + "] đã tồn tại. Vui lòng chọn tên đăng nhập khác.",
      en: "Username [" + (params.user || "") + "] already exists. Please choose another username.",
      ko: "아이디 [" + (params.user || "") + "]는 이미 존재합니다. 다른 아이디를 선택하십시오.",
      zh: "用户名 [" + (params.user || "") + "] 已存在，请选择其他用户名。"
    },
    reg_pass_mismatch: {
      vi: "Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.",
      en: "Confirm password does not match. Please check again.",
      ko: "비밀번호 확인이 일치하지 않습니다. 다시 확인하십시오.",
      zh: "确认密码不匹配，请重新检查。"
    },
    reg_pass_short: {
      vi: "Mật khẩu phải có độ dài tối thiểu 6 ký tự.",
      en: "Password must be at least 6 characters long.",
      ko: "비밀번호는 최소 6자 이상이어야 합니다.",
      zh: "密码长度至少需要 6 个字符。"
    },
    reg_success: {
      vi: "Đăng ký tài khoản thành công! Tài khoản đang ở trạng thái chờ Quản trị viên phê duyệt. Vui lòng liên hệ Admin để kích hoạt trước khi đăng nhập.",
      en: "Registration successful! Your account is pending Administrator approval. Please contact Admin to activate it before logging in.",
      ko: "계정 등록이 완료되었습니다! 관리자 승인 대기 중입니다. 로그인하기 전에 관리자에게 문의하여 계정을 활성화하십시오.",
      zh: "账户注册成功！账户处于待管理员审核状态。请联系管理员激活后再登录。"
    }
  };

  const item = dict[key];
  if (!item) return key;
  return item[lang] || item["vi"] || item["en"] || key;
}

/**
 * CHECK LOGIN
 * - Verifies credentials with SHA-256 hashing (with backward compatibility)
 * - Checks lockout status (FailedLogin >= 5 and LockUntil)
 * - Checks status === 1 (rejects status === 0 with approval notice)
 */
function checkLogin(username, password, rememberMe, lang) {
  username = String(username || "").trim();
  password = String(password || "");
  lang = String(lang || "vi").toLowerCase();

  if (!username || !password) {
    return {
      status: false,
      message: getAuthMsg_("missing_credentials", lang)
    };
  }

  const inputHash = hashPassword_(password);
  const now = new Date();
  const nowStr = Utilities.formatDate(now, "GMT+7", "yyyy-MM-dd HH:mm:ss");

  // 1. KIỂM TRA TRUY CẬP TỪ SUPABASE CLOUD
  if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
    try {
      var sbPath = "/rest/v1/users?username=ilike." + encodeURIComponent(username) + "&limit=1";
      var sbRes = supabaseFetch_(sbPath);
      var sbRows = (sbRes && sbRes.json && Array.isArray(sbRes.json)) ? sbRes.json : [];

      if (sbRows.length > 0) {
        var u = sbRows[0];
        var dbPassword = String(u.password_hash || "");
        var status = String(u.status !== undefined && u.status !== null ? u.status : "");
        var failedCount = parseInt(u.failed_login) || 0;
        var lockUntilVal = u.lock_until;

        // A. Kiểm tra LockUntil
        var lockDate = parseLockUntilDate_(lockUntilVal);
        if (lockDate && lockDate.getTime() > now.getTime()) {
          var remainMinutes = Math.max(1, Math.ceil((lockDate.getTime() - now.getTime()) / 60000));
          return {
            status: false,
            locked: true,
            remainMinutes: remainMinutes,
            message: getAuthMsg_("account_locked", lang, { minutes: remainMinutes })
          };
        } else if (lockDate && lockDate.getTime() <= now.getTime()) {
          // Hết hạn khóa -> Reset
          try {
            supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(u.username), {
              method: "patch",
              payload: { failed_login: 0, lock_until: "" }
            });
          } catch(e) {}
        }

        // B. Kiểm tra mật khẩu (hỗ trợ SHA-256 hash và plaintext)
        var passwordMatches = (dbPassword === inputHash) || (String(dbPassword) === String(password));

        if (!passwordMatches) {
          var newFailed = failedCount + 1;
          if (newFailed >= 5) {
            var lockTime = new Date(Date.now() + 15 * 60 * 1000);
            var lockTimeStr = Utilities.formatDate(lockTime, "GMT+7", "yyyy-MM-dd HH:mm:ss");
            try {
              supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(u.username), {
                method: "patch",
                payload: { failed_login: newFailed, lock_until: lockTimeStr }
              });
            } catch(e) {}
            return {
              status: false,
              locked: true,
              remainMinutes: 15,
              message: getAuthMsg_("account_locked_just_now", lang, { minutes: 15 })
            };
          } else {
            try {
              supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(u.username), {
                method: "patch",
                payload: { failed_login: newFailed }
              });
            } catch(e) {}
            var remain = 5 - newFailed;
            return {
              status: false,
              failedAttempts: newFailed,
              remainAttempts: remain,
              message: getAuthMsg_("wrong_password_attempts", lang, { remain: remain })
            };
          }
        }

        // C. Kiểm tra trạng thái tài khoản (Status = 1 mới cho phép đăng nhập)
        if (status !== "1") {
          try {
            supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(u.username), {
              method: "patch",
              payload: { failed_login: 0, lock_until: "" }
            });
          } catch(e) {}
          return {
            status: false,
            pendingApproval: status !== "2",
            message: getAuthMsg_(status === "2" ? "account_admin_locked" : "account_pending", lang)
          };
        }

        // D. Đăng nhập thành công -> Cập nhật Supabase
        try {
          var patchPayload = {
            failed_login: 0,
            lock_until: "",
            last_login: nowStr
          };
          if (String(dbPassword) === String(password) && dbPassword !== inputHash) {
            patchPayload.password_hash = inputHash; // Nâng cấp bảo mật SHA-256
          }
          supabaseFetch_("/rest/v1/users?username=eq." + encodeURIComponent(u.username), {
            method: "patch",
            payload: patchPayload
          });
        } catch(e) {
          Logger.log("checkLogin Supabase update error: " + e.message);
        }

        var userObj = {
          userId: u.user_id,
          username: u.username,
          fullName: u.full_name || u.username,
          email: u.email || "",
          department: u.department || "",
          role: u.role || "User"
        };

        var sessionToken = createSession(userObj, rememberMe === true);

        return {
          status: true,
          message: getAuthMsg_("login_success", lang),
          sessionToken: sessionToken,
          user: userObj
        };
      } else {
        return {
          status: false,
          message: getAuthMsg_("user_not_found", lang, { user: username })
        };
      }
    } catch(sbErr) {
      Logger.log("checkLogin Supabase error: " + sbErr.message);
      return {
        status: false,
        message: "Lỗi kết nối cơ sở dữ liệu Supabase: " + sbErr.message
      };
    }
  }

  return {
    status: false,
    message: "Hệ thống Supabase chưa sẵn sàng."
  };
}

/**
 * REGISTER USER
 * - Appends new user with Status = 0 (Pending Admin Approval)
 * - Hashes password using SHA-256
 * - Validates uniqueness of username
 */
function registerUser(regData, lang) {
  regData = regData || {};
  lang = String(lang || "vi").toLowerCase();

  const username = String(regData.username || "").trim();
  const password = String(regData.password || "");
  const confirmPassword = String(regData.confirmPassword || "");
  const fullName = String(regData.fullName || "").trim();
  const email = String(regData.email || "").trim();
  const department = String(regData.department || "").trim();

  // Validate inputs
  if (!username || !password || !fullName) {
    return {
      status: false,
      message: getAuthMsg_("reg_missing_fields", lang)
    };
  }

  if (password.length < 6) {
    return {
      status: false,
      message: getAuthMsg_("reg_pass_short", lang)
    };
  }

  if (password !== confirmPassword) {
    return {
      status: false,
      message: getAuthMsg_("reg_pass_mismatch", lang)
    };
  }

  // Format username (letters, numbers, underscores)
  const usernameRegex = /^[a-zA-Z0-9_.-]{3,30}$/;
  if (!usernameRegex.test(username)) {
    return {
      status: false,
      message: (lang === "vi") 
        ? "Tên đăng nhập không hợp lệ. Vui lòng dùng 3-30 ký tự (chữ cái, chữ số, dấu gạch dưới)."
        : (lang === "ko")
        ? "유효하지 않은 아이디입니다. 3-30자의 영문, 숫자, 밑줄을 사용하십시오."
        : (lang === "zh")
        ? "用户名无效。请使用 3-30 个字符（字母、数字、下划线）。"
        : "Invalid username. Please use 3-30 alphanumeric characters or underscores."
    };
  }

  // 1. ĐĂNG KÝ VÀO SUPABASE CLOUD NẾU SẴN SÀNG
  if (typeof isSupabaseEnabled === "function" && isSupabaseEnabled()) {
    try {
      var checkPath = "/rest/v1/users?username=ilike." + encodeURIComponent(username) + "&limit=1";
      var checkRes = supabaseFetch_(checkPath);
      if (checkRes && checkRes.json && checkRes.json.length > 0) {
        return {
          status: false,
          message: getAuthMsg_("reg_user_exists", lang, { user: username })
        };
      }

      var sbNewUserId = "USR_" + Utilities.getUuid().substring(0, 8).toUpperCase();
      var sbPasswordHash = hashPassword_(password);
      var sbNow = new Date();
      var sbCreatedDateStr = Utilities.formatDate(sbNow, "GMT+7", "yyyy-MM-dd HH:mm:ss");

      // Thêm vào Supabase users
      supabaseFetch_("/rest/v1/users", {
        method: "post",
        payload: {
          user_id: sbNewUserId,
          username: username,
          password_hash: sbPasswordHash,
          full_name: fullName,
          email: email,
          department: department || "IP",
          role: "User",
          status: "0", // Chờ duyệt
          failed_login: 0,
          lock_until: "",
          last_login: "",
          created_date: sbCreatedDateStr
        },
        headers: { "Prefer": "return=minimal" }
      });

      // Tạo quyền mặc định trong Supabase user_permissions (mặc định rỗng [])
      var defaultMenus = [];
      try {
        supabaseFetch_("/rest/v1/user_permissions", {
          method: "post",
          payload: {
            user_id: sbNewUserId,
            username: username,
            role: "User",
            permissions: defaultMenus,
            status: "0",
            updated_date: sbCreatedDateStr,
            updated_by: "REGISTER"
          },
          headers: { "Prefer": "return=minimal" }
        });
      } catch(pe) {}

      return {
        status: true,
        message: getAuthMsg_("reg_success", lang),
        userId: sbNewUserId,
        username: username
      };

    } catch(sbErr) {
      Logger.log("registerUser Supabase error: " + sbErr.message);
      return {
        status: false,
        message: "Lỗi tạo tài khoản Supabase: " + sbErr.message
      };
    }
  }

  return {
    status: false,
    message: "Hệ thống Supabase chưa sẵn sàng."
  };
}