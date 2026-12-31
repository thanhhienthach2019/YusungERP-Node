  /* ========================================================
     GLOBAL STATE & DASHBOARD TEMPLATE CAPTURE
  ======================================================== */

  let productionTrendChart;
  let defectChart;
  let downtimeChart;
  let inventoryChart;
  let departmentChart;

  let dashboardData = null;

  const chartTextColor = '#7b8799';
  const chartGridColor = 'rgba(148,163,184,.12)';

  // Lưu trữ HTML Dashboard nguyên bản để phục hồi sạch sẽ khi đổi user hoặc quay lại Dashboard
  window.ERP_DASHBOARD_TEMPLATE_HTML = (function() {
    var c = document.getElementById('mainContent');
    return c ? c.innerHTML : '';
  })();

  function destroyDashboardCharts() {
    var chartIds = ['productionTrendChart', 'defectChart', 'downtimeChart', 'inventoryChart', 'departmentChart'];
    chartIds.forEach(function(id) {
      try {
        if (typeof Chart !== 'undefined' && typeof Chart.getChart === 'function') {
          var existing = Chart.getChart(id) || Chart.getChart(document.getElementById(id));
          if (existing && typeof existing.destroy === 'function') existing.destroy();
        }
      } catch(e) {}
    });
    try { if (productionTrendChart && typeof productionTrendChart.destroy === 'function') productionTrendChart.destroy(); } catch(e) {}
    try { if (defectChart && typeof defectChart.destroy === 'function') defectChart.destroy(); } catch(e) {}
    try { if (downtimeChart && typeof downtimeChart.destroy === 'function') downtimeChart.destroy(); } catch(e) {}
    try { if (inventoryChart && typeof inventoryChart.destroy === 'function') inventoryChart.destroy(); } catch(e) {}
    try { if (departmentChart && typeof departmentChart.destroy === 'function') departmentChart.destroy(); } catch(e) {}
    productionTrendChart = null;
    defectChart = null;
    downtimeChart = null;
    inventoryChart = null;
    departmentChart = null;
  }
  window.destroyDashboardCharts = destroyDashboardCharts;

  function resetToDashboardView() {
    destroyDashboardCharts();
    var container = document.getElementById('mainContent');
    if (container && window.ERP_DASHBOARD_TEMPLATE_HTML) {
      container.innerHTML = window.ERP_DASHBOARD_TEMPLATE_HTML;
    }
    document.querySelectorAll('.nav a, .nav-submenu a').forEach(function(link) {
      link.classList.remove('active');
    });
    document.querySelectorAll('.nav-group').forEach(function(grp) {
      grp.classList.remove('open');
    });
    var dLink = document.querySelector('.nav a[data-page="dashboard"]');
    if (dLink) dLink.classList.add('active');
    var ptEl = document.getElementById('pageTitle');
    if (ptEl) ptEl.setAttribute('data-i18n', 'dash_executive_title');
    setText('pageTitle', typeof t === 'function' ? t('dash_executive_title', 'Executive Dashboard') : 'Executive Dashboard');

    try {
      initializeFilters();
      initializeCharts();
    } catch(e) {}
  }
  window.resetToDashboardView = resetToDashboardView;

  /* ========================================================
     PAGE INIT
  ======================================================== */

  /* ========================================================
     THEME MANAGEMENT (LIGHT / DARK MODE - DEFAULT DARK)
  ======================================================== */
  function initAppTheme() {
    var savedTheme = localStorage.getItem('erp_theme');
    if (!savedTheme) {
      savedTheme = 'dark';
    }
    applyAppTheme(savedTheme);
  }

  function applyAppTheme(theme) {
    var icon = document.getElementById('themeToggleIcon');
    var btn = document.getElementById('themeToggleBtn');
    var isDark = (theme === 'dark');
    var root = document.documentElement;

    // Freeze transitions/animations so every panel, sidebar, button & grid cell repaints atomically
    root.classList.add('erp-theme-switching');

    if (isDark) {
      root.classList.add('theme-dark');
      root.classList.remove('theme-light');
      document.body.classList.add('theme-dark');
      document.body.classList.remove('theme-light');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('theme-dark');
      root.classList.add('theme-light');
      document.body.classList.remove('theme-dark');
      document.body.classList.add('theme-light');
      root.style.colorScheme = 'light';
    }

    // Dynamic style update matching Lucian Obsidian / Light tokens
    var preload = document.getElementById('erp-theme-preload');
    var bg = isDark ? '#09090b' : '#f8fafc';
    var color = isDark ? '#f4f4f5' : '#0f172a';
    if (!preload) {
      preload = document.createElement('style');
      preload.id = 'erp-theme-preload';
      document.head.appendChild(preload);
    }
    preload.textContent = 'html, body { background-color: ' + bg + ' !important; color: ' + color + '; }';

    if (icon) {
      icon.className = isDark ? 'fa-solid fa-sun' : 'fa-solid fa-moon';
      icon.style.color = isDark ? '#f59e0b' : '';
    }
    if (btn) {
      btn.title = isDark 
        ? (typeof t === 'function' ? t('lbl_theme_dark', 'Chế độ: Tối (Bấm để chuyển Sáng)') : 'Chế độ: Tối (Bấm để chuyển Sáng)')
        : (typeof t === 'function' ? t('lbl_theme_light', 'Chế độ: Sáng (Bấm để chuyển Tối)') : 'Chế độ: Sáng (Bấm để chuyển Tối)');
    }

    // Flush computed styles before re-enabling transitions on next painted frame
    void root.offsetHeight;
    if (window._erpThemeSwitchRaf) cancelAnimationFrame(window._erpThemeSwitchRaf);
    window._erpThemeSwitchRaf = requestAnimationFrame(function() {
      window._erpThemeSwitchRaf = requestAnimationFrame(function() {
        root.classList.remove('erp-theme-switching');
      });
    });
  }

  function toggleAppTheme() {
    var isDark = document.body.classList.contains('theme-dark') || document.documentElement.classList.contains('theme-dark');
    var newTheme = isDark ? 'light' : 'dark';
    localStorage.setItem('erp_theme', newTheme);
    applyAppTheme(newTheme);
  }

  /* ========================================================
     APP INITIALIZATION & PARENT SPLASH SCREEN NOTIFIER
  ======================================================== */

  var _hasNotifiedParentReady = false;
  function notifyAppReadyToParent() {
    if (_hasNotifiedParentReady) return;
    _hasNotifiedParentReady = true;
    try {
      if (window.top && window.top !== window) {
        window.top.postMessage({ type: 'ERP_LOADED', status: 'ready' }, '*');
      }
    } catch (e) {}
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'ERP_LOADED', status: 'ready' }, '*');
      }
    } catch (e) {}
  }

  /* ========================================================
     PAGE INIT & AUTH FLOW
  ======================================================== */

  function initAppOnLoad() {
    initAppTheme();
    var token = getSessionToken();
    if (!token) {
      showAuthLoginScreen();
      setTimeout(notifyAppReadyToParent, 200);
    } else {
      var initPath = String(window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
      var isModuleDeepLink = (initPath !== '/' && initPath !== '/dashboard' && initPath !== '/login');
      if (isModuleDeepLink) {
        var mcInit = document.getElementById('mainContent');
        var deepKey = erpPathToPageKey(initPath);
        if (deepKey) window._erpCurrentCacheKey = deepKey;
        if (mcInit) {
          mcInit.innerHTML = (typeof erpRenderRouteLoadingHtml === 'function')
            ? erpRenderRouteLoadingHtml(deepKey)
            : '<div class="erp-route-loading"><div class="erp-route-loading-spinner"></div><div class="erp-route-loading-text">Loading...</div></div>';
        }
      }
      showAppDashboard();
      initializeSidebar();
      loadCurrentUser();
      if (isModuleDeepLink && typeof erpRouteByCurrentPath === 'function') {
        erpRouteByCurrentPath(initPath);
      } else {
        window._erpCurrentCacheKey = 'dashboard';
        if (typeof erpSetModuleUrl === 'function') erpSetModuleUrl('/');
        initializeFilters();
        initializeCharts();
        loadDashboard();
      }
      // Đảm bảo DOM và theme dark hoàn toàn vẽ xong trước khi tắt màn hình khởi động
      setTimeout(notifyAppReadyToParent, 350);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAppOnLoad);
  } else {
    initAppOnLoad();
  }

  // Smart Keep-Alive Heartbeat (prevents Render Free spin-down during active work)
  (function initErpKeepAlive_() {
    var lastPingAt = Date.now();
    function sendKeepAlivePing() {
      if (!document.body || !document.body.classList.contains('erp-authed')) return;
      lastPingAt = Date.now();
      try {
        fetch('/health', { method: 'GET', cache: 'no-store' }).catch(function() {});
      } catch (_e) {}
    }
    setInterval(sendKeepAlivePing, 4 * 60 * 1000);
    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'visible' && (Date.now() - lastPingAt) > 3 * 60 * 1000) {
        sendKeepAlivePing();
      }
    });
  })();


  /* ========================================================
     SESSION & AUTH OVERLAY MANAGEMENT
  ======================================================== */

  function getSessionToken() {
    return localStorage.getItem('ERP_SESSION');
  }

  function requireSession() {
    var token = getSessionToken();
    if (!token) {
      redirectToLogin();
      return null;
    }
    return token;
  }

  /* ========================================================
     MULTI-LANGUAGE AUTH DICTIONARY & HANDLERS
  ======================================================== */

  var authI18n = {
    vi: {
      brand_badge: "ERP PRODUCTION SYSTEM",
      subtitle_login: "Đăng nhập tài khoản để truy cập hệ thống quản trị",
      subtitle_register: "Đăng ký tài khoản người dùng mới (Chờ Admin phê duyệt)",
      tab_login: "Đăng Nhập",
      tab_register: "Tạo Tài Khoản",
      lbl_username: "Tên đăng nhập / Username",
      placeholder_username: "Nhập tên đăng nhập",
      lbl_password: "Mật khẩu / Password",
      placeholder_password: "Nhập mật khẩu",
      lbl_remember: "Ghi nhớ đăng nhập",
      link_forgot: "Quên mật khẩu?",
      btn_login: "Đăng Nhập Hệ Thống",
      btn_logging_in: "Đang xác thực thông tin...",
      lbl_no_account: "Chưa có tài khoản?",
      link_switch_register: "Tạo tài khoản mới",
      reg_notice: "Tài khoản mới sẽ ở trạng thái <b>Chờ duyệt (Status = 0)</b>. Quản trị viên (Admin) cập nhật <b>Status = 1</b> thì bạn mới có thể đăng nhập.",
      lbl_reg_username: "Tên đăng nhập (Username) *",
      placeholder_reg_username: "Nhập tên tài khoản (3-30 ký tự)",
      lbl_reg_fullname: "Họ và tên đầy đủ *",
      placeholder_reg_fullname: "Nhập họ và tên của bạn",
      lbl_reg_dept: "Bộ phận / Phòng ban *",
      lbl_reg_email: "Email liên hệ",
      placeholder_reg_email: "email@yusung.com (nếu có)",
      lbl_reg_password: "Mật khẩu (Tối thiểu 6 ký tự) *",
      placeholder_reg_password: "Nhập mật khẩu",
      lbl_reg_confirm_password: "Xác nhận lại mật khẩu *",
      placeholder_reg_confirm_password: "Nhập lại mật khẩu để xác nhận",
      btn_register: "Đăng Ký Tài Khoản",
      btn_registering: "Đang tạo tài khoản...",
      lbl_have_account: "Đã có tài khoản?",
      link_switch_login: "Đăng nhập ngay",
      security_text: "Hệ thống bảo mật SSL 256-Bit • Mã hoá Password • Trực tuyến 24/7",
      forgot_alert: "QUÊN MẬT KHẨU:\n\nĐể đảm bảo an toàn bảo mật sản xuất, vui lòng liên hệ trực tiếp Quản trị viên (Admin) hoặc Bộ phận IT để được cấp lại mật khẩu mới.",
      err_missing_login: "Vui lòng nhập đầy đủ Tên đăng nhập và Mật khẩu.",
      err_missing_reg: "Vui lòng điền đầy đủ các thông tin bắt buộc (Tên đăng nhập, Họ tên, Mật khẩu).",
      err_pass_short: "Mật khẩu phải có độ dài tối thiểu 6 ký tự.",
      err_pass_mismatch: "Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.",
      it_support_link: "Điện thoại / Zalo: 0975 448 616"
    },
    en: {
      brand_badge: "ERP PRODUCTION SYSTEM",
      subtitle_login: "Sign in to access ERP Production Management System",
      subtitle_register: "Register new user account (Pending Admin approval)",
      tab_login: "Sign In",
      tab_register: "Create Account",
      lbl_username: "Username",
      placeholder_username: "Enter your username",
      lbl_password: "Password",
      placeholder_password: "Enter your password",
      lbl_remember: "Remember me",
      link_forgot: "Forgot password?",
      btn_login: "Sign In to System",
      btn_logging_in: "Authenticating...",
      lbl_no_account: "Don't have an account?",
      link_switch_register: "Create new account",
      reg_notice: "New accounts are set to <b>Pending Approval (Status = 0)</b>. The Administrator must activate it to <b>Status = 1</b> before you can log in.",
      lbl_reg_username: "Username *",
      placeholder_reg_username: "Enter username (3-30 chars)",
      lbl_reg_fullname: "Full Name *",
      placeholder_reg_fullname: "Enter your full name",
      lbl_reg_dept: "Department *",
      lbl_reg_email: "Email Address",
      placeholder_reg_email: "email@yusung.com (optional)",
      lbl_reg_password: "Password (Min 6 chars) *",
      placeholder_reg_password: "Enter password",
      lbl_reg_confirm_password: "Confirm Password *",
      placeholder_reg_confirm_password: "Re-enter password to confirm",
      btn_register: "Register Account",
      btn_registering: "Registering account...",
      lbl_have_account: "Already have an account?",
      link_switch_login: "Sign in now",
      security_text: "256-Bit SSL Secured • Password Hashed • 24/7 Online",
      forgot_alert: "FORGOT PASSWORD:\n\nFor production security reasons, please contact the System Administrator or IT Department directly to reset your password.",
      err_missing_login: "Please enter Username and Password.",
      err_missing_reg: "Please fill in all required fields (Username, Full Name, Password).",
      err_pass_short: "Password must be at least 6 characters long.",
      err_pass_mismatch: "Confirm password does not match. Please check again.",
      it_support_link: "Phone / Zalo: 0975 448 616"
    },
    ko: {
      brand_badge: "ERP 생산 관리 시스템",
      subtitle_login: "ERP 생산 관리 시스템에 접속하기 위해 로그인하십시오",
      subtitle_register: "새 사용자 계정 등록 (관리자 승인 대기)",
      tab_login: "로그인",
      tab_register: "계정 생성",
      lbl_username: "아이디 (Username)",
      placeholder_username: "아이디를 입력하세요",
      lbl_password: "비밀번호 (Password)",
      placeholder_password: "비밀번호를 입력하세요",
      lbl_remember: "로그인 유지",
      link_forgot: "비밀번호 찾기",
      btn_login: "시스템 로그인",
      btn_logging_in: "인증 진행 중...",
      lbl_no_account: "계정이 없으신가요?",
      link_switch_register: "새 계정 만들기",
      reg_notice: "새 계정은 <b>승인 대기 (Status = 0)</b> 상태로 생성됩니다. 관리자가 <b>Status = 1</b>로 활성화해야 로그인할 수 있습니다.",
      lbl_reg_username: "아이디 (Username) *",
      placeholder_reg_username: "아이디 입력 (3-30자)",
      lbl_reg_fullname: "성명 (Full Name) *",
      placeholder_reg_fullname: "성명을 입력하세요",
      lbl_reg_dept: "부서 (Department) *",
      lbl_reg_email: "이메일 (Email)",
      placeholder_reg_email: "email@yusung.com (선택)",
      lbl_reg_password: "비밀번호 (최소 6자) *",
      placeholder_reg_password: "비밀번호를 입력하세요",
      lbl_reg_confirm_password: "비밀번호 확인 *",
      placeholder_reg_confirm_password: "비밀번호를 다시 입력하세요",
      btn_register: "계정 등록 신청",
      btn_registering: "계정 생성 중...",
      lbl_have_account: "이미 계정이 있으신가요?",
      link_switch_login: "지금 로그인",
      security_text: "256비트 SSL 보안 • 비밀번호 암호화 • 24/7 온라인",
      forgot_alert: "비밀번호 찾기:\n\n보안 유지를 위해 시스템 관리자(Admin) 또는 IT 부서에 직접 문의하여 비밀번호를 재설정하십시오.",
      err_missing_login: "아이디와 비밀번호를 모두 입력하십시오.",
      err_missing_reg: "모든 필수 항목(아이디, 성명, 비밀번호)을 입력하십시오.",
      err_pass_short: "비밀번호는 최소 6자 이상이어야 합니다.",
      err_pass_mismatch: "비밀번호 확인이 일치하지 않습니다. 다시 확인하십시오.",
      it_support_link: "전화 / Zalo: 0975 448 616"
    },
    zh: {
      brand_badge: "ERP 生产管理系统",
      subtitle_login: "登录以访问 ERP 生产管理系统",
      subtitle_register: "注册新用户账户（待管理员审核）",
      tab_login: "登录",
      tab_register: "创建账户",
      lbl_username: "用户名 (Username)",
      placeholder_username: "请输入用户名",
      lbl_password: "密码 (Password)",
      placeholder_password: "请输入密码",
      lbl_remember: "记住登录",
      link_forgot: "忘记密码？",
      btn_login: "登录系统",
      btn_logging_in: "正在验证信息...",
      lbl_no_account: "没有账户？",
      link_switch_register: "创建新账户",
      reg_notice: "新账户将处于 <b>待审核状态（Status = 0）</b>。管理员审核激活为 <b>Status = 1</b> 后方可登录。",
      lbl_reg_username: "用户名 *",
      placeholder_reg_username: "请输入用户名（3-30字符）",
      lbl_reg_fullname: "姓名 *",
      placeholder_reg_fullname: "请输入您的姓名",
      lbl_reg_dept: "部门 *",
      lbl_reg_email: "电子邮箱",
      placeholder_reg_email: "email@yusung.com（选填）",
      lbl_reg_password: "密码（至少 6 位） *",
      placeholder_reg_password: "请输入密码",
      lbl_reg_confirm_password: "确认密码 *",
      placeholder_reg_confirm_password: "请再次输入密码以确认",
      btn_register: "注册账户",
      btn_registering: "正在创建账户...",
      lbl_have_account: "已有账户？",
      link_switch_login: "立即登录",
      security_text: "256位 SSL 安全加密 • 密码加密存储 • 24/7 在线",
      forgot_alert: "忘记密码：\n\n为了保障生产安全，请直接联系系统管理员或 IT 部门重置密码。",
      err_missing_login: "请输入用户名和密码。",
      err_missing_reg: "请填写所有必填信息（用户名、姓名、密码）。",
      err_pass_short: "密码长度至少需要 6 个字符。",
      err_pass_mismatch: "两次输入的密码不一致，请重新检查。",
      it_support_link: "电话 / Zalo: 0975 448 616"
    }
  };

  var currentAuthTab = 'login';

  function getCurrentAuthLang() {
    return (localStorage.getItem('ERP_LANGUAGE') || localStorage.getItem('ERP_LANG') || 'en').toLowerCase();
  }

  function changeAuthLanguage(lang) {
    lang = (lang || 'en').toLowerCase();
    if (!authI18n[lang]) lang = 'en';

    try {
      localStorage.setItem('ERP_LANGUAGE', lang);
      localStorage.setItem('ERP_LANG', lang);
    } catch(e) {}

    // Update active class on language buttons
    document.querySelectorAll('.auth-lang-btn').forEach(function(btn) {
      if (btn.getAttribute('data-auth-lang') === lang) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Update texts in Auth card
    var t = authI18n[lang] || authI18n.vi;

    var badgeText = document.getElementById('authBrandBadgeText');
    if (badgeText) badgeText.textContent = t.brand_badge;

    var subtitle = document.getElementById('authBrandSubtitle');
    if (subtitle) {
      subtitle.textContent = (currentAuthTab === 'register') ? t.subtitle_register : t.subtitle_login;
    }

    var tabLoginLbl = document.getElementById('authTabLoginLabel');
    if (tabLoginLbl) tabLoginLbl.textContent = t.tab_login;

    var tabRegLbl = document.getElementById('authTabRegisterLabel');
    if (tabRegLbl) tabRegLbl.textContent = t.tab_register;

    // Login Form elements
    var lblUser = document.getElementById('authLblUsername');
    if (lblUser) lblUser.textContent = t.lbl_username;

    var inputUser = document.getElementById('authUsername');
    if (inputUser) inputUser.placeholder = t.placeholder_username;

    var lblPass = document.getElementById('authLblPassword');
    if (lblPass) lblPass.textContent = t.lbl_password;

    var inputPass = document.getElementById('authPassword');
    if (inputPass) inputPass.placeholder = t.placeholder_password;

    var lblRem = document.getElementById('authLblRemember');
    if (lblRem) lblRem.textContent = t.lbl_remember;

    var linkForgot = document.getElementById('authLinkForgot');
    if (linkForgot) linkForgot.textContent = t.link_forgot;

    var btnLoginText = document.getElementById('authLoginBtnText');
    if (btnLoginText) btnLoginText.textContent = t.btn_login;

    var lblNoAcc = document.getElementById('authLblNoAccount');
    if (lblNoAcc) lblNoAcc.textContent = t.lbl_no_account;

    var linkSwitchReg = document.getElementById('authLinkSwitchRegister');
    if (linkSwitchReg) linkSwitchReg.textContent = t.link_switch_register;

    // Register Form elements
    var regNotice = document.getElementById('authRegNoticeText');
    if (regNotice) regNotice.innerHTML = t.reg_notice;

    var lblRegUser = document.getElementById('authRegLblUsername');
    if (lblRegUser) lblRegUser.textContent = t.lbl_reg_username;

    var inputRegUser = document.getElementById('authRegUsername');
    if (inputRegUser) inputRegUser.placeholder = t.placeholder_reg_username;

    var lblRegName = document.getElementById('authRegLblFullName');
    if (lblRegName) lblRegName.textContent = t.lbl_reg_fullname;

    var inputRegName = document.getElementById('authRegFullName');
    if (inputRegName) inputRegName.placeholder = t.placeholder_reg_fullname;

    var lblRegDept = document.getElementById('authRegLblDepartment');
    if (lblRegDept) lblRegDept.textContent = t.lbl_reg_dept;

    var lblRegMail = document.getElementById('authRegLblEmail');
    if (lblRegMail) lblRegMail.textContent = t.lbl_reg_email;

    var inputRegMail = document.getElementById('authRegEmail');
    if (inputRegMail) inputRegMail.placeholder = t.placeholder_reg_email;

    var lblRegPass = document.getElementById('authRegLblPassword');
    if (lblRegPass) lblRegPass.textContent = t.lbl_reg_password;

    var inputRegPass = document.getElementById('authRegPassword');
    if (inputRegPass) inputRegPass.placeholder = t.placeholder_reg_password;

    var lblRegConf = document.getElementById('authRegLblConfirmPassword');
    if (lblRegConf) lblRegConf.textContent = t.lbl_reg_confirm_password;

    var inputRegConf = document.getElementById('authRegConfirmPassword');
    if (inputRegConf) inputRegConf.placeholder = t.placeholder_reg_confirm_password;

    var btnRegText = document.getElementById('authRegisterBtnText');
    if (btnRegText) btnRegText.textContent = t.btn_register;

    var lblHaveAcc = document.getElementById('authLblHaveAccount');
    if (lblHaveAcc) lblHaveAcc.textContent = t.lbl_have_account;

    var linkSwitchLog = document.getElementById('authLinkSwitchLogin');
    if (linkSwitchLog) linkSwitchLog.textContent = t.link_switch_login;

    var secText = document.getElementById('authSecurityText');
    if (secText) secText.textContent = t.security_text;

    var itLinkText = document.getElementById('authContactSupportText');
    if (itLinkText && t.it_support_link) itLinkText.textContent = t.it_support_link;

    // Sync with global i18n engine if loaded
    if (typeof setLanguage === 'function' && window.ERP_I18N && window.ERP_I18N.currentLang !== lang) {
      try { setLanguage(lang); } catch(e) {}
    } else if (typeof applyTranslations === 'function') {
      try { applyTranslations(); } catch(e) {}
    }
  }

  function switchAuthTab(tab) {
    currentAuthTab = 'login';
    var loginForm = document.getElementById('authLoginForm');
    var subtitle = document.getElementById('authBrandSubtitle');
    var lang = getCurrentAuthLang();
    var t = authI18n[lang] || authI18n.vi;

    if (loginForm) loginForm.style.display = 'block';
    if (subtitle && t.subtitle_login) subtitle.textContent = t.subtitle_login;
    setTimeout(function() {
      var el = document.getElementById('authUsername');
      if (el) el.focus();
    }, 100);
  }

  function showAuthLoginScreen() {
    document.body.classList.remove('erp-authed');
    try {
      var curP = String(window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
      if (curP !== '/' && curP !== '/login' && curP !== '/dashboard') {
        window._erpPendingPath = curP;
      }
      if (typeof erpSetModuleUrl === 'function') erpSetModuleUrl('/login');
    } catch (_e) {}
    var overlay = document.getElementById('authLoginOverlay');
    var app = document.querySelector('.app');
    if (overlay) {
      overlay.classList.add('active');
      overlay.style.display = 'flex';
    }
    if (app) {
      app.style.display = 'none';
    }

    var lang = getCurrentAuthLang();
    changeAuthLanguage(lang);
    switchAuthTab('login');

    setTimeout(function() {
      var uInput = document.getElementById('authUsername');
      if (uInput) {
        uInput.value = '';
        uInput.focus();
      }
      var pInput = document.getElementById('authPassword');
      if (pInput) pInput.value = '';
      notifyAppReadyToParent();
    }, 150);
  }

  function showAppDashboard() {
    document.body.classList.add('erp-authed');
    var overlay = document.getElementById('authLoginOverlay');
    var app = document.querySelector('.app');
    if (overlay) {
      overlay.classList.remove('active');
      overlay.style.display = 'none';
    }
    if (app) {
      app.style.display = 'flex';
    }
  }

  function redirectToLogin() {
    try {
      sessionStorage.clear();
      localStorage.removeItem('ERP_SESSION');
      localStorage.removeItem('ERP_USER');
      localStorage.removeItem('ERP_USER_PERMS');
      localStorage.removeItem('ERP_DASHBOARD_CACHE');
    } catch(e) {}
    window.currentUser = null;
    window.isRootUser = false;
    window.currentUserPermissions = null;
    try {
      var cacheHost = document.getElementById('erpModuleDomCache');
      if (cacheHost) cacheHost.innerHTML = '';
      window._erpCurrentCacheKey = 'dashboard';
      window._erpPendingPath = null;
    } catch (_e) {}

    var nameEl = document.getElementById('userName');
    if (nameEl) nameEl.textContent = 'User';
    var roleEl = document.getElementById('userRole');
    if (roleEl) roleEl.textContent = 'User';
    var avatarEl = document.getElementById('userAvatar');
    if (avatarEl) avatarEl.textContent = 'U';
    var welcomeEl = document.getElementById('welcomeText');
    if (welcomeEl) welcomeEl.textContent = 'Welcome';

    if (typeof resetToDashboardView === 'function') {
      resetToDashboardView();
    }

    // Reset sidebar restrictions/locks
    var navLinks = document.querySelectorAll('.nav a[data-page], .nav-submenu a[data-page]');
    navLinks.forEach(function(link) {
      link.classList.remove('menu-restricted');
      var lock = link.querySelector('.restricted-lock');
      if (lock) lock.remove();
    });

    showAuthLoginScreen();
  }

  function showAuthError(msg) {
    var banner = document.getElementById('authErrorBanner');
    var txt = document.getElementById('authErrorText');
    if (banner && txt) {
      txt.textContent = msg;
      banner.style.display = 'flex';
    }
    if (typeof showDashboardToast === 'function') {
      showDashboardToast(msg, 'error');
    }
  }
  function clearAuthError() {
    var banner = document.getElementById('authErrorBanner');
    if (banner) banner.style.display = 'none';
  }

  function handleAuthLogin() {
    clearAuthError();
    var uEl = document.getElementById('authUsername');
    var pEl = document.getElementById('authPassword');
    var rEl = document.getElementById('authRememberMe');

    var user = uEl ? uEl.value.trim() : '';
    var pass = pEl ? pEl.value : '';
    var rememberMe = rEl ? rEl.checked : false;
    var lang = getCurrentAuthLang();
    var t = authI18n[lang] || authI18n.en;

    if (!user || !pass) {
      showAuthError(t.err_missing_login);
      if (!user && uEl) uEl.focus();
      else if (!pass && pEl) pEl.focus();
      return;
    }

    setAuthLoginLoading(true);

    if (window.google && google.script && google.script.run) {
      google.script.run
        .withSuccessHandler(function(result) {
          setAuthLoginLoading(false);
          if (result && result.status === true) {
            // 1. Dọn dẹp sạch toàn bộ dữ liệu tạm & cache của user phiên trước
            try {
              sessionStorage.clear();
              localStorage.removeItem('ERP_DASHBOARD_CACHE');
              localStorage.removeItem('ERP_USER_PERMS');
            } catch(e) {}

            // 2. Lưu token phiên và thông tin tài khoản user mới
            try {
              localStorage.setItem('ERP_SESSION', result.sessionToken);
              if (result.user) {
                localStorage.setItem('ERP_USER', JSON.stringify(result.user));
              }
            } catch(e) {}

            // 3. Cập nhật ngay tức thì thông tin user mới lên header profile topbar & state
            if (result.user) {
              applyCurrentUser(result.user);
            }

            // 4. Đảm bảo load giao diện dark mode & áp dụng đúng ngôn ngữ đã chọn ở màn hình Login
            initAppTheme();
            if (typeof setLanguage === 'function') {
              try { setLanguage(lang); } catch(e) {}
            }

            // 5. Làm mới lại hoàn toàn giao diện về Dashboard ban đầu (xoá sạch form cũ đang thao tác)
            if (typeof resetToDashboardView === 'function') {
              resetToDashboardView();
            }

            // 6. Hiển thị Dashboard (cùng màn hình loading cho đến khi dữ liệu tải xong)
            showAppDashboard();
            initializeSidebar();
            initializeFilters();
            initializeCharts();
            if (typeof setLanguage === 'function') {
              try { setLanguage(lang); } catch(e) {}
            }

            // 7. Tải phân quyền menu và dữ liệu dashboard mới cho user
            fetchUserMenuPermissions();
            var pendingP = window._erpPendingPath;
            window._erpPendingPath = null;
            if (pendingP && typeof erpRouteByCurrentPath === 'function') {
              erpRouteByCurrentPath(pendingP);
            } else {
              if (typeof erpSetModuleUrl === 'function') erpSetModuleUrl('/');
              loadDashboard(true);
            }

            if (typeof showDashboardToast === 'function') {
              showDashboardToast(result.message || t.btn_login, 'success');
            }
          } else {
            var msg = (result && result.message) ? result.message : (t.err_invalid_login || 'Invalid username or password.');
            showAuthError(msg);
            if (pEl) {
              pEl.value = '';
              pEl.focus();
            }
          }
        })
        .withFailureHandler(function(err) {
          setAuthLoginLoading(false);
          showAuthError(err && err.message ? err.message : String(err));
        })
        .checkLogin(user, pass, rememberMe, lang);
    } else {
      setAuthLoginLoading(false);
      showAuthError('RPC service is unavailable.');
    }
  }

  function setAuthLoginLoading(loading) {
    var btn = document.getElementById('authLoginBtn');
    var btnText = document.getElementById('authLoginBtnText');
    var lang = getCurrentAuthLang();
    var t = authI18n[lang] || authI18n.vi;
    if (!btn) return;
    if (loading) {
      btn.disabled = true;
      btn.classList.add('loading');
      if (btnText) btnText.textContent = t.btn_logging_in;
    } else {
      btn.disabled = false;
      btn.classList.remove('loading');
      if (btnText) btnText.textContent = t.btn_login;
    }
  }

  function toggleAuthPasswordVisibility(inputId, iconId) {
    inputId = inputId || 'authPassword';
    iconId = iconId || 'authTogglePwdIcon';
    var pInput = document.getElementById(inputId);
    var icon = document.getElementById(iconId);
    if (!pInput || !icon) return;
    if (pInput.type === 'password') {
      pInput.type = 'text';
      icon.className = 'fa-regular fa-eye-slash';
    } else {
      pInput.type = 'password';
      icon.className = 'fa-regular fa-eye';
    }
  }

  function showAuthForgotNotice() {
    openContactSupportModal();
  }


  /* ========================================================
     CURRENT USER
  ======================================================== */

  function loadCurrentUser() {
    var raw = localStorage.getItem('ERP_USER');
    if (!raw) return;
    try {
      var user = JSON.parse(raw);
      applyCurrentUser(user);
    } catch (error) {
      console.warn('ERP_USER parse error:', error);
    }
  }


  function applyCurrentUser(user) {
    if (!user) return;
    window.currentUser = user;
    var fullName = user.fullName || user.username || 'User';
    var role = user.role || 'User';
    var avatar = fullName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map(function(part) { return part.charAt(0).toUpperCase(); })
      .join('');

    document.getElementById('userName').textContent = fullName;
    document.getElementById('userRole').textContent = role;
    document.getElementById('userAvatar').textContent = avatar || 'U';
    document.getElementById('welcomeText').textContent = 'Welcome back, ' + fullName;

    // Tự động tải phân quyền menu người dùng
    fetchUserMenuPermissions();
  }

  /* ========================================================
     USER PERMISSION & NAVIGATION GUARDS
  ======================================================== */
  window.isRootUser = false;
  window.currentUserPermissions = null;
  try {
    var cachedPerms = localStorage.getItem('ERP_USER_PERMISSIONS');
    if (cachedPerms) window.currentUserPermissions = JSON.parse(cachedPerms);
    var cachedIsRoot = localStorage.getItem('ERP_IS_ROOT');
    if (cachedIsRoot !== null) window.isRootUser = (cachedIsRoot === 'true');
  } catch (e) {}

  function getCurrentLanguage() {
    if (window.ERP_I18N && window.ERP_I18N.currentLang) {
      return window.ERP_I18N.currentLang;
    }
    try {
      var stored = localStorage.getItem('ERP_LANGUAGE') || localStorage.getItem('ERP_LANG');
      if (stored) return stored.toLowerCase();
    } catch(e) {}
    return 'en';
  }
  window.getCurrentLanguage = getCurrentLanguage;

  var ERP_SYSTEM_MENUS_CLIENT = [
    { key: "dashboard", title: { vi: "Bảng Điều Khiển Tổng Quan", en: "Overview Dashboard", ko: "대시보드 개요", zh: "系统总览仪表盘" } },
    { key: "mapping-settings", title: { vi: "Dữ Liệu Danh Mục (Master Data)", en: "Master Data Settings", ko: "마스터 데이터 설정", zh: "主数据设置" } },
    { key: "order-list", title: { vi: "Danh Sách Đơn Hàng (Order List)", en: "Order List", ko: "주문 목록", zh: "订单列表" } },
    { key: "shipping-list", title: { vi: "Danh Sách Xuất Hàng (Shipping List)", en: "Shipping List", ko: "출하 목록", zh: "出货列表" } },
    { key: "order-balance", title: { vi: "Báo Cáo Tồn Đơn Hàng (Order Balance)", en: "Order Balance Report", ko: "주문 잔량 보고서", zh: "订单余量报表" } },
    { key: "order-report", title: { vi: "Báo Cáo Đơn Hàng (Order Report)", en: "Order Report", ko: "주문 보고서", zh: "订单报表" } },
    { key: "shipping-report", title: { vi: "Báo Cáo Xuất Hàng (Shipping Report)", en: "Shipping Report", ko: "출하 보고서", zh: "出货报表" } },
    { key: "supplier", title: { vi: "Nhà Cung Cấp (Supplier)", en: "Supplier", ko: "공급업체", zh: "供应商" } },
    { key: "material-price", title: { vi: "Đơn Giá Nguyên Liệu", en: "Material Unit Price", ko: "원자재 단가", zh: "原材料单价" } },
    { key: "raw-material", title: { vi: "Nguyên Liệu Thô (Raw Material)", en: "Raw Material", ko: "원자재", zh: "原材料" } },
    { key: "compound-main", title: { vi: "BOM (Batch M, L, S & Size BOM)", en: "BOM", ko: "BOM 관리", zh: "BOM 管理" } },
    { key: "raw-material-order", title: { vi: "Yêu Cầu Nguyên Liệu Thô (BOM)", en: "Raw Material Order (BOM)", ko: "원자재 발주 요청 (BOM)", zh: "原材料采购申请 (BOM)" } },
    { key: "raw-material-order-report", title: { vi: "Báo Cáo Đặt Hàng", en: "Order Report", ko: "발주 보고서", zh: "订购报表" } },
    { key: "compound-order", title: { vi: "Yêu Cầu & Đặt Trộn Liệu (S/L)", en: "Compound Batch Order", ko: "원료 배합(S/L) 요청 & 발주", zh: "混炼料(S/L)申请与订购" } },
    { key: "compound-report", title: { vi: "Báo Cáo Đặt Trộn Liệu", en: "Compound Order Report", ko: "원료 배합 발주 보고서", zh: "混炼料订购报表" } },
    { key: "cp-planning", title: { vi: "Kế Hoạch Sản Xuất (CP)", en: "Production Planning (CP)", ko: "생산 계획 (CP)", zh: "生产计划 (CP)" } },
    { key: "cp-production", title: { vi: "Tiến Độ Sản Xuất (CP)", en: "Production Progress (CP)", ko: "생산 진행 (CP)", zh: "生产进度 (CP)" } },
    { key: "cp-outbound", title: { vi: "Xuất Kho Nguyên Liệu (CP)", en: "Raw Material Outbound (CP)", ko: "자재 출고 (CP)", zh: "原料出库 (CP)" } },
    { key: "cp-inventory", title: { vi: "Tồn Kho Nguyên Liệu (CP)", en: "Raw Material Inventory (CP)", ko: "자재 재고 (CP)", zh: "原料库存 (CP)" } },
    { key: "cp-info", title: { vi: "Theo Dõi Kế Hoạch Sản Xuất (CP)", en: "Production Plan Tracking (CP)", ko: "생산 계획 추적 (CP)", zh: "生产计划跟踪 (CP)" } },
    { key: "cp-barcode", title: { vi: "In Tem Barcode (CP)", en: "Barcode Label Printing (CP)", ko: "바코드 라벨 인쇄 (CP)", zh: "条形码标签打印 (CP)" } },
    { key: "cp-report", title: { vi: "Báo Cáo Sản Xuất (CP)", en: "Production Report (CP)", ko: "생산 보고서 (CP)", zh: "生产报告 (CP)" } },
    { key: "production-planning", title: { vi: "Kế Hoạch Sản Xuất (IP)", en: "Production Planning (IP)", ko: "생산 계획 (IP)", zh: "生产计划 (IP)" } },
    { key: "ip-production", title: { vi: "Tiến Độ Sản Xuất (IP)", en: "Production Progress (IP)", ko: "생산 진행 (IP)", zh: "生产进度 (IP)" } },
    { key: "production-info", title: { vi: "Theo Dõi Kế Hoạch Sản Xuất (IP)", en: "Production Plan Tracking (IP)", ko: "생산 계획 추적 (IP)", zh: "生产计划跟踪 (IP)" } },
    { key: "barcode-production", title: { vi: "In Tem Barcode (IP)", en: "Barcode Label Printing (IP)", ko: "바코드 라벨 인쇄 (IP)", zh: "条形码标签打印 (IP)" } },
    { key: "tm-production", title: { vi: "Nhập Sản Lượng Cắt Biên (TM)", en: "Trimming Output Entry (TM)", ko: "트리밍 생산 입력 (TM)", zh: "修边产出录入 (TM)" } },
    { key: "tm-report", title: { vi: "Báo Cáo Cắt Biên & W.I.P (TM)", en: "Trimming & W.I.P Report (TM)", ko: "트리밍 & 재공 보고서 (TM)", zh: "修边与在制品报表 (TM)" } },
    { key: "inventory", title: { vi: "Kho Hàng (Inventory)", en: "Inventory Management", ko: "재고 관리 (Inventory)", zh: "库存管理 (Inventory)" } },
    { key: "quality-defects", title: { vi: "Danh Mục Mã Lỗi (Defect Codes)", en: "Defect Codes", ko: "불량 코드 관리", zh: "不良代码管理" } },
    { key: "quality-scrap", title: { vi: "Nhập Số Lượng Hàng Phế (Scrap Entry)", en: "Scrap / Reject Entry", ko: "불량/폐기 수량 입력", zh: "报废/不良品录入" } },
    { key: "quality-report", title: { vi: "Báo Cáo Hàng Phế (Scrap Report)", en: "Scrap Analytics Report", ko: "불량/폐기 분석 보고서", zh: "报废统计报表" } },
    { key: "purchasing", title: { vi: "Mua Hàng (Purchasing)", en: "Purchasing", ko: "구매 관리 (Purchasing)", zh: "采购管理 (Purchasing)" } },
    { key: "reports", title: { vi: "Báo Cáo Tổng Hợp (Reports)", en: "General Reports", ko: "종합 보고서 (Reports)", zh: "综合报表 (Reports)" } },
    { key: "user-management", title: { vi: "Quản Lý Người Dùng & Phân Quyền (Root Only)", en: "User Management & Permissions (Root Only)", ko: "사용자 관리 & 권한 (Root 전용)", zh: "用户管理与权限 (仅限 Root)" } },
    { key: "settings", title: { vi: "Cài Đặt Hệ Thống (Settings)", en: "System Settings", ko: "시스템 설정", zh: "系统设置" } }
  ];

  function isCurrentUserRoot() {
    if (window.isRootUser === true) return true;
    if (window.currentUser) {
      var r = String(window.currentUser.role || '').toLowerCase();
      var u = String(window.currentUser.username || '').toLowerCase();
      return r === 'root' || u === 'thanhhien';
    }
    return false;
  }
  window.isCurrentUserRoot = isCurrentUserRoot;

  function canAccessMenu(menuKey) {
    if (!menuKey) return true;
    if (isCurrentUserRoot()) return true;
    if (menuKey === 'user-management' || menuKey === 'users') {
      return isCurrentUserRoot();
    }
    if (!window.currentUserPermissions) {
      return true;
    }
    if (window.currentUserPermissions.includes('*')) return true;
    return window.currentUserPermissions.includes(menuKey);
  }
  window.canAccessMenu = canAccessMenu;

  function fetchUserMenuPermissions() {
    var token = getSessionToken();
    if (!token) return;

    if (window.google && google.script && google.script.run) {
      google.script.run
        .withSuccessHandler(function(res) {
          if (res && res.status === false && res.code === 'UNAUTHORIZED') {
            if (typeof redirectToLogin === 'function') redirectToLogin();
            return;
          }
          if (res && res.status) {
            window.isRootUser = res.isRoot === true;
            window.currentUserPermissions = res.permissions || [];
            try {
              localStorage.setItem('ERP_USER_PERMISSIONS', JSON.stringify(window.currentUserPermissions));
              localStorage.setItem('ERP_IS_ROOT', String(window.isRootUser));
            } catch(e) {}
            applySidebarPermissions();
          }
        })
        .getUserPermissions(token);
    }
  }
  window.fetchUserMenuPermissions = fetchUserMenuPermissions;

  function applySidebarPermissions() {
    var navLinks = document.querySelectorAll('.nav a[data-page], .nav-submenu a[data-page]');
    navLinks.forEach(function(link) {
      var pageKey = link.getAttribute('data-page');
      if (!pageKey) return;
      if (pageKey === 'manufacturing' || pageKey === 'cp-mfg' || pageKey === 'compound' || pageKey === 'sales' || pageKey === 'tm-mfg' || pageKey === 'packing-warehouse' || pageKey === 'purchasing' || link.classList.contains('nav-parent')) return;

      var permKey = pageKey;
      if (pageKey === 'users') permKey = 'user-management';

      var allowed = canAccessMenu(permKey);
      var existingLock = link.querySelector('.restricted-lock');

      if (allowed) {
        link.classList.remove('menu-restricted');
        if (existingLock) existingLock.remove();
      } else {
        link.classList.add('menu-restricted');
        if (!existingLock) {
          var lockIcon = document.createElement('i');
          lockIcon.className = 'fa-solid fa-lock restricted-lock';
          link.appendChild(lockIcon);
        }
      }
    });
  }
  window.applySidebarPermissions = applySidebarPermissions;

  function showAccessDeniedModal(menuKey, linkEl) {
    var modal = document.getElementById('accessDeniedModal');
    if (!modal) return;

    var lang = (typeof getCurrentLanguage === 'function') ? getCurrentLanguage() : 'vi';

    var menuName = menuKey;
    if (linkEl) {
      var span = linkEl.querySelector('span[data-i18n], span');
      if (span) menuName = span.textContent.trim();
    } else {
      var menuObj = ERP_SYSTEM_MENUS_CLIENT.find(function(m) { return m.key === menuKey; });
      if (menuObj && menuObj.title) {
        menuName = menuObj.title[lang] || menuObj.title.vi || menuKey;
      }
    }

    var menuBadge = document.getElementById('accessDeniedMenuName');
    if (menuBadge) menuBadge.textContent = menuName;

    var titleEl = document.getElementById('accessDeniedTitle');
    var msgEl = document.getElementById('accessDeniedMessage');

    if (menuKey === 'user-management' || menuKey === 'users') {
      if (titleEl) titleEl.textContent = (typeof t === 'function' ? t('access_denied_title', 'Cảnh Báo: Quyền Truy Cập Bị Giới Hạn') : 'Cảnh Báo: Quyền Truy Cập Bị Giới Hạn');
      if (msgEl) msgEl.textContent = (typeof t === 'function' ? t('access_denied_root_only', 'Chức năng Quản lý Người dùng & Phân quyền chỉ dành riêng cho Quản trị viên cấp cao nhất (Role Root: thanhhien).') : 'Chức năng Quản lý Người dùng & Phân quyền chỉ dành riêng cho Quản trị viên cấp cao nhất (Role Root: thanhhien).');
    } else {
      if (titleEl) titleEl.textContent = (typeof t === 'function' ? t('access_denied_title', 'Cảnh Báo: Quyền Truy Cập Bị Giới Hạn') : 'Cảnh Báo: Quyền Truy Cập Bị Giới Hạn');
      if (msgEl) msgEl.textContent = (typeof t === 'function' ? t('access_denied_msg', 'Tài khoản của bạn chưa được cấp quyền truy cập vào phân hệ này. Vui lòng liên hệ Quản trị viên tối cao (Root: thanhhien) để được phân quyền sử dụng.') : 'Tài khoản của bạn chưa được cấp quyền truy cập vào phân hệ này. Vui lòng liên hệ Quản trị viên tối cao (Root: thanhhien) để được phân quyền sử dụng.');
    }

    modal.style.display = 'flex';
    modal.classList.add('active');

    if (typeof showToast === 'function') {
      var warnTitle = titleEl ? titleEl.textContent : 'Quyền truy cập bị giới hạn';
      showToast(warnTitle + ' (' + menuName + ')', 'warning');
    }
  }
  window.showAccessDeniedModal = showAccessDeniedModal;

  function closeAccessDeniedModal() {
    var modal = document.getElementById('accessDeniedModal');
    if (modal) {
      modal.classList.remove('active');
      modal.style.display = 'none';
    }
  }
  window.closeAccessDeniedModal = closeAccessDeniedModal;

  function openDashboardPage(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('dashboard')) {
      showAccessDeniedModal('dashboard');
      return;
    }
    if (typeof erpPrepareRouteTransition === 'function') {
      erpPrepareRouteTransition('dashboard', false);
    }
    window._erpCurrentCacheKey = 'dashboard';
    if (typeof erpSetModuleUrl === 'function') erpSetModuleUrl('/');
    document.body.classList.remove('sidebar-open');
    if (typeof resetToDashboardView === 'function') {
      resetToDashboardView();
    }
    showAppDashboard();
    loadDashboard();
  }
  window.openDashboardPage = openDashboardPage;

  // Keep-Alive DOM Cache & Clean URL Router
  var ERP_PAGE_ROUTES = {
    'dashboard': '/',
    'mapping-settings': '/master-data',
    'users': '/user-management',
    'user-management': '/user-management',
    'settings': '/settings',
    'order-list': '/sales-order',
    'shipping-list': '/shipping-list',
    'order-balance': '/order-balance',
    'order-report': '/order-report',
    'shipping-report': '/shipping-report',
    'supplier': '/supplier',
    'material-price': '/material-price',
    'raw-material': '/raw-material',
    'compound-main': '/compound',
    'raw-material-order': '/raw-material-order',
    'raw-material-order-report': '/raw-material-order-report',
    'compound-order': '/compound-order',
    'compound-report': '/compound-report',
    'cp-planning': '/cp-planning',
    'cp-production': '/cp-production',
    'cp-outbound': '/cp-outbound',
    'cp-inventory': '/cp-inventory',
    'cp-info': '/cp-info',
    'cp-barcode': '/cp-barcode',
    'cp-report': '/cp-report',
    'production-planning': '/production-planning',
    'ip-production': '/ip-production',
    'production-info': '/production-info',
    'barcode-production': '/barcode-production',
    'tm-production': '/tm-production',
    'tm-report': '/tm-report',
    'packing-production': '/packing-production',
    'fg-outbound': '/fg-outbound',
    'fg-inventory-report': '/fg-inventory-report',
    'quality-defects': '/quality-defects',
    'quality-scrap': '/quality-scrap',
    'quality-report': '/quality-report'
  };

  window._erpCurrentCacheKey = 'dashboard';
  var _erpModuleResetters = {};
  var _erpModuleToPageKey = {
    'mappingsettings': 'mapping-settings',
    'usermanagement': 'user-management',
    'settings': 'settings',
    'orderlist': 'order-list',
    'shippinglist': 'shipping-list',
    'orderbalance': 'order-balance',
    'salesorderreport': 'order-report',
    'shippingreport': 'shipping-report',
    'supplier': 'supplier',
    'materialprice': 'material-price',
    'rawmaterial': 'raw-material',
    'compound': 'compound-main',
    'rawmaterialorder': 'raw-material-order',
    'rawmaterialorderreport': 'raw-material-order-report',
    'compoundorder': 'compound-order',
    'compoundreport': 'compound-report',
    'cpplanning': 'cp-planning',
    'cpproduction': 'cp-production',
    'cpoutbound': 'cp-outbound',
    'cpinventory': 'cp-inventory',
    'cpinfo': 'cp-info',
    'cpbarcode': 'cp-barcode',
    'cpreport': 'cp-report',
    'productionplanning': 'production-planning',
    'ipproduction': 'ip-production',
    'productioninfo': 'production-info',
    'barcodeproduction': 'barcode-production',
    'tmproduction': 'tm-production',
    'tmreport': 'tm-report',
    'packingproduction': 'packing-production',
    'fgoutbound': 'fg-outbound',
    'fginventoryreport': 'fg-inventory-report',
    'qualitydefects': 'quality-defects',
    'qualityscrap': 'quality-scrap',
    'qualityreport': 'quality-report'
  };
  var _erpPageKeyToModule = {};
  Object.keys(_erpModuleToPageKey).forEach(function(mKey) {
    _erpPageKeyToModule[_erpModuleToPageKey[mKey]] = mKey;
  });

  function erpRegisterModuleReset(pageKey, resetFn) {
    if (!pageKey || typeof resetFn !== 'function') return;
    var normKey = (pageKey === 'users') ? 'user-management' : String(pageKey);
    _erpModuleResetters[normKey] = resetFn;
  }
  window.erpRegisterModuleReset = erpRegisterModuleReset;

  function erpRenderRouteLoadingHtml(targetKey) {
    var msgLoad = (typeof t === 'function') ? t('msg_loading_data', 'Loading module...') : 'Loading module...';
    var msgSub = (typeof t === 'function') ? t('msg_preparing_workspace', 'Preparing clean workspace & synchronizing master data...') : 'Preparing clean workspace & synchronizing master data...';
    return '' +
      '<div class="erp-route-loading">' +
        '<div class="erp-route-loading-hero">' +
          '<div class="erp-route-loading-left">' +
            '<div class="erp-route-loading-spinner"></div>' +
            '<div class="erp-route-loading-meta">' +
              '<div class="erp-route-loading-text">' + msgLoad + '</div>' +
              '<div class="erp-route-loading-sub">' + msgSub + '</div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="erp-route-skeleton-bar">' +
          '<div class="erp-route-skeleton-line" style="width:36%;"></div>' +
        '</div>' +
        '<div class="erp-route-skeleton-grid">' +
          '<div class="erp-route-skeleton-line" style="width:24%; height:14px;"></div>' +
          '<div class="erp-route-skeleton-rows">' +
            '<div class="erp-route-skeleton-line" style="width:100%;"></div>' +
            '<div class="erp-route-skeleton-line" style="width:94%;"></div>' +
            '<div class="erp-route-skeleton-line" style="width:97%;"></div>' +
            '<div class="erp-route-skeleton-line" style="width:88%;"></div>' +
            '<div class="erp-route-skeleton-line" style="width:92%;"></div>' +
          '</div>' +
        '</div>' +
      '</div>';
  }

  function erpCleanupActiveModule(nextKey) {
    var prevKey = window._erpCurrentCacheKey || 'dashboard';

    // 1. Destroy active Chart.js instances (Dashboard + Report/Settings modules + any remaining canvas in #mainContent)
    try { if (typeof destroyDashboardCharts === 'function') destroyDashboardCharts(); } catch (_) {}
    try { if (typeof destroySettingsCharts === 'function') destroySettingsCharts(); } catch (_) {}
    try { if (typeof destroyRmorCharts_ === 'function') destroyRmorCharts_(); } catch (_) {}
    try { if (typeof destroyQcReportCharts_ === 'function') destroyQcReportCharts_(); } catch (_) {}
    try {
      if (window.compoundReportState) {
        ['chartModel', 'chartRatio', 'chartTrend'].forEach(function(k) {
          if (window.compoundReportState[k] && typeof window.compoundReportState[k].destroy === 'function') {
            window.compoundReportState[k].destroy();
          }
          window.compoundReportState[k] = null;
        });
      }
    } catch (_) {}
    try {
      var mcCanvas = document.querySelectorAll('#mainContent canvas');
      if (typeof Chart !== 'undefined' && typeof Chart.getChart === 'function') {
        mcCanvas.forEach(function(cv) {
          var ch = Chart.getChart(cv);
          if (ch && typeof ch.destroy === 'function') ch.destroy();
        });
      }
    } catch (_) {}

    // 2. Clear active polling/health intervals
    try {
      if (window.stgHealthAutoTimer) {
        clearInterval(window.stgHealthAutoTimer);
        window.stgHealthAutoTimer = null;
      }
    } catch (_) {}

    // 3. Remove or hide transient floating modals/overlays left on document.body
    ['cpdoCustomModalBackdrop', 'rmorDetailModalWrap', 'cpdrDownloadModal', 'cpiDlModal', 'cpoDlModal'].forEach(function(id) {
      var el = document.getElementById(id);
      if (el && el.parentNode) el.parentNode.removeChild(el);
    });
    [
      'cpdoPrintModalBackdrop', 'cpdoSaveIndicator', 'cpoNewModal',
      'cpCreatePlanModal', 'cpPlanDetailModal', 'cpAddProdModal', 'cpBcScannerModal',
      'ipProdModalBackdrop', 'cpdMatModal', 'cpdPriceModal', 'cpdBomBatchModal', 'cpdBomMModal',
      'bcLoadingOverlay', 'cpBcLoadingOverlay', 'cpInfoProcessingOverlay',
      'cpPlanProcessingOverlay', 'cpProdProcessingOverlay',
      'accessDeniedModal', 'logoutConfirmModal'
    ].forEach(function(id) {
      var el = document.getElementById(id);
      if (!el) return;
      el.classList.remove('active', 'show');
      if (el.id === 'cpdoSaveIndicator' || el.id === 'bcLoadingOverlay' || el.id === 'cpBcLoadingOverlay' ||
          el.id === 'cpInfoProcessingOverlay' || el.id === 'cpPlanProcessingOverlay' || el.id === 'cpProdProcessingOverlay' ||
          el.id === 'accessDeniedModal' || el.id === 'logoutConfirmModal') {
        el.style.display = 'none';
      }
      if (el.id === 'cpdMatModal' || el.id === 'cpdPriceModal' || el.id === 'cpdBomBatchModal' || el.id === 'cpdBomMModal') {
        if (el.parentNode) el.parentNode.removeChild(el);
      }
    });

    document.body.classList.remove('sidebar-open');
    document.body.style.overflow = '';

    // 4. Reset previous module's transient filter/grid state when navigating away
    if (prevKey && nextKey && prevKey !== nextKey && typeof _erpModuleResetters[prevKey] === 'function') {
      try { _erpModuleResetters[prevKey](); } catch (e) { console.error('Module reset error:', prevKey, e); }
    }

    // 5. Reset scroll position
    var mc = document.getElementById('mainContent');
    if (mc) mc.scrollTop = 0;
    try { window.scrollTo(0, 0); } catch (_) {}
  }
  window.erpCleanupActiveModule = erpCleanupActiveModule;

  function erpPrepareRouteTransition(targetKey, showLoading) {
    var normKey = (targetKey === 'users') ? 'user-management' : String(targetKey || 'dashboard');
    var curKey = window._erpCurrentCacheKey || 'dashboard';
    var isSwitchingRoute = (normKey !== curKey);

    if (isSwitchingRoute) {
      if (typeof window.erpClearBusyLocks === 'function') window.erpClearBusyLocks();
      erpCleanupActiveModule(normKey);
      window._erpCurrentCacheKey = normKey;
      var mc = document.getElementById('mainContent');
      if (mc) {
        if (showLoading) {
          mc.innerHTML = erpRenderRouteLoadingHtml(normKey);
        } else {
          mc.innerHTML = '';
        }
      }
    }
    return isSwitchingRoute;
  }
  window.erpPrepareRouteTransition = erpPrepareRouteTransition;

  function getErpCacheHost_() {
    var host = document.getElementById('erpModuleDomCache');
    if (!host) {
      host = document.createElement('div');
      host.id = 'erpModuleDomCache';
      host.style.display = 'none';
      document.body.appendChild(host);
    }
    return host;
  }

  function erpPathToPageKey(p) {
    var pathNorm = String(p || '/').toLowerCase().replace(/\/+$/, '') || '/';
    if (pathNorm === '/sales-order' || pathNorm === '/order-list') return 'order-list';
    for (var k in ERP_PAGE_ROUTES) {
      if (k !== 'users' && ERP_PAGE_ROUTES[k] === pathNorm) return k;
    }
    return 'dashboard';
  }
  window.erpPathToPageKey = erpPathToPageKey;

  function erpActivateCachedView(targetKey) {
    var normKey = (targetKey === 'users') ? 'user-management' : String(targetKey || 'dashboard');
    var modName = _erpPageKeyToModule[normKey];
    var needFetch = !!(modName && !_loadedModules[modName]);
    erpPrepareRouteTransition(normKey, needFetch);
    return false;
  }
  window.erpActivateCachedView = erpActivateCachedView;

  // Global click interceptor for sidebar links (permissions, clean URLs, and Keep-Alive cache)
  document.addEventListener('click', function(e) {
    var link = e.target.closest('.nav a[data-page], .nav-submenu a[data-page]');
    if (!link) return;

    var pageKey = link.getAttribute('data-page');
    if (!pageKey || pageKey === 'manufacturing' || pageKey === 'cp-mfg' || pageKey === 'tm-mfg' || pageKey === 'compound' || pageKey === 'sales' || pageKey === 'packing-warehouse' || pageKey === 'purchasing' || link.classList.contains('nav-parent')) {
      return;
    }

    var permKey = pageKey;
    if (pageKey === 'users') permKey = 'user-management';

    if (!canAccessMenu(permKey)) {
      e.preventDefault();
      e.stopPropagation();
      showAccessDeniedModal(permKey, link);
      return;
    }

    // Always sync Clean URL even if a module overwrote window.open*
    var targetRoute = ERP_PAGE_ROUTES[pageKey];
    if (targetRoute && typeof erpSetModuleUrl === 'function') {
      erpSetModuleUrl(targetRoute);
    }

    // Restore cached DOM if this module was already opened (preserves filters & data)
    if (erpActivateCachedView(pageKey)) {
      e.preventDefault();
      e.stopPropagation();
      document.body.classList.remove('sidebar-open');
      document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
      link.classList.add('active');
      var parentGroup = link.closest('.nav-group');
      if (parentGroup) parentGroup.classList.add('open');
    }
  }, true);

  function getCurrentUserFullName() {
    if (window.currentUser && window.currentUser.fullName) {
      return String(window.currentUser.fullName).trim();
    }
    try {
      var raw = localStorage.getItem('ERP_USER');
      if (raw) {
        var u = JSON.parse(raw);
        if (u && u.fullName) return String(u.fullName).trim();
        if (u && u.username) return String(u.username).trim();
      }
    } catch (e) {}
    return 'User';
  }
  window.getCurrentUserFullName = getCurrentUserFullName;


  /* ========================================================
     LOAD DASHBOARD
  ======================================================== */

  var gfCharts_ = {};

  (function initErpRealtimeSse_() {
    var debounceTimer = null;
    var lastReloadAt = 0;
    var pendingReload = false;

    function scheduleRealtimeReload_(source, fnName) {
      if (!document.getElementById('gfFlowChart')) return;
      if (document.visibilityState !== 'visible') {
        pendingReload = true;
        return;
      }
      var now = Date.now();
      if (now - lastReloadAt < 2000) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(function() {
        lastReloadAt = Date.now();
        pendingReload = false;
        console.debug('[ERP Realtime] Reloading dashboard from', source, fnName || '');
        try { sessionStorage.removeItem('ERP_EXEC_DASH_CACHE'); } catch (_) {}
        loadDashboard();
      }, 450);
    }

    document.addEventListener('visibilitychange', function() {
      if (document.visibilityState === 'visible' && pendingReload) {
        scheduleRealtimeReload_('visibility', '');
      }
    });

    if (typeof EventSource !== 'undefined') {
      var connectSse = function() {
        try {
          var es = new EventSource('/api/events/erp');
          es.onmessage = function(ev) {
            try {
              var msg = JSON.parse(ev.data || '{}');
              if (msg && msg.type === 'erp:data_updated') {
                scheduleRealtimeReload_('sse', msg.fn);
              }
            } catch (_) {}
          };
          es.onerror = function() {
            if (es.readyState === 2) {
              try { es.close(); } catch (_) {}
              setTimeout(connectSse, 3000);
            }
          };
        } catch (_) {}
      };
      connectSse();
    }

    if (typeof BroadcastChannel !== 'undefined') {
      try {
        var bc = new BroadcastChannel('yusung_erp_realtime');
        bc.onmessage = function(ev) {
          if (ev && ev.data && ev.data.type === 'erp:data_updated') {
            scheduleRealtimeReload_('broadcast', ev.data.fn);
          }
        };
      } catch (_) {}
    }

    window.addEventListener('storage', function(ev) {
      if (ev && ev.key === 'YUSUNG_ERP_REALTIME_PING' && ev.newValue) {
        scheduleRealtimeReload_('storage', '');
      }
    });
  })();

  function setDashLoaderVisible(visible) {
    var loader = document.getElementById('gfDashLoader');
    if (loader) loader.style.display = visible ? 'flex' : 'none';
  }

  function loadDashboard(showLoader) {
    var token = requireSession();
    if (!token) return;
    if (!document.getElementById('gfFlowChart')) return;

    var mFromEl = document.getElementById('gfOrderMonthFrom');
    var mToEl = document.getElementById('gfOrderMonthTo');
    if (mFromEl && !mFromEl.value) {
      var today = new Date();
      var nextMo = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      var curYm = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
      var nextYm = nextMo.getFullYear() + '-' + String(nextMo.getMonth() + 1).padStart(2, '0');
      mFromEl.value = curYm;
      if (mToEl && !mToEl.value) mToEl.value = nextYm;
    }

    var filters = getFilters();
    var hasCached = false;
    try {
      var cachedRaw = sessionStorage.getItem('ERP_EXEC_DASH_CACHE');
      if (cachedRaw) {
        var cachedObj = JSON.parse(cachedRaw);
        if (cachedObj && cachedObj.data) {
          applyDashboardData(cachedObj.data);
          hasCached = true;
        }
      }
    } catch (e) {}

    if ((showLoader || !hasCached) && !lastAppliedDashSig_) {
      setDashLoaderVisible(true);
    }

    if (typeof google !== 'undefined' && google.script && google.script.run) {
      google.script.run
        .withSuccessHandler(function(result) {
          setDashLoaderVisible(false);
          if (!result || result.status === false) {
            if (result && result.code === 'UNAUTHORIZED') redirectToLogin();
            return;
          }
          var d = result.data || result;
          applyDashboardData(d);
          try { sessionStorage.setItem('ERP_EXEC_DASH_CACHE', JSON.stringify({ data: d, time: Date.now() })); } catch (_) {}
        })
        .withFailureHandler(function(err) {
          setDashLoaderVisible(false);
          handleDashboardError(err);
        })
        .getExecutiveErpDashboardData(token, filters);
    } else {
      setDashLoaderVisible(false);
    }
  }

  function handleDashboardError(error) {
    console.error('Dashboard error:', error);
  }

  function refreshDashboard() {
    if (typeof showToast === 'function') showToast('Refreshing live telemetry...');
    loadDashboard();
  }

  function initializeFilters() {}

  function getFilters() {
    return {
      orderMonthFrom: (document.getElementById('gfOrderMonthFrom') || {}).value || '',
      orderMonthTo: (document.getElementById('gfOrderMonthTo') || {}).value || ''
    };
  }

  var lastAppliedDashSig_ = '';
  function destroyDashboardCharts() {
    lastAppliedDashSig_ = '';
    Object.keys(gfCharts_).forEach(function(k) {
      try { if (gfCharts_[k]) gfCharts_[k].destroy(); } catch (_) {}
    });
    gfCharts_ = {};
  }
  window.destroyDashboardCharts = destroyDashboardCharts;

  function applyDashboardData(data) {
    if (!data || !document.getElementById('gfFlowChart')) return;
    var isDarkMode = document.body.classList.contains('theme-dark');
    var renderSig = (isDarkMode ? 'D:' : 'L:') + JSON.stringify(data);
    if (renderSig === lastAppliedDashSig_) return;
    lastAppliedDashSig_ = renderSig;
    var k = data.kpis || {};
    var dr = data.dateRange || {};
    setText('gfRangeLabel', (dr.orderMonthFrom || '') + ' → ' + (dr.orderMonthTo || ''));
    setText('gfDeliveryPeriodBadge', (dr.orderMonthFrom || '') + ' → ' + (dr.orderMonthTo || ''));
    if (window.ERP_APP_VERSION) setText('gfBuildVer', window.ERP_APP_VERSION);

    setText('gfKpiOrders', Number(k.orderTotalPairs || 0).toLocaleString());
    setText('gfKpiOrdersSub', (dr.orderMonthFrom || '') + ' ~ ' + (dr.orderMonthTo || ''));
    setText('gfKpiFulfill', (k.fulfillmentRate || 0) + '%');
    setText('gfKpiShippedSub', Number(k.shippedTotalPairs || 0).toLocaleString() + ' prs shipped');
    setText('gfKpiBalance', Number(k.totalBalancePairs || 0).toLocaleString());
    setText('gfKpiDueSoonSub', Number(k.dueSoonCount || 0) + ' due ≤ 3d');
    setText('gfKpiLate', Number(k.lateOrdersCount || 0).toLocaleString());
    setText('gfKpiLateSub', Number(k.latePairs || 0).toLocaleString() + ' prs overdue');
    setText('gfKpiIp', Number(k.ipProducedPairs || 0).toLocaleString());
    setText('gfKpiPackingSub', 'Plan: ' + Number(k.ipPlannedPairs || 0).toLocaleString() + ' | Pack: ' + Number(k.packingInboundPairs || 0).toLocaleString());
    setText('gfKpiFgStock', Number(k.fgStockOnhand || 0).toLocaleString());
    setText('gfKpiFgOutSub', Number(k.fgOutboundPairs || 0).toLocaleString() + ' prs outbound');
    setText('gfKpiScrap', Number(k.qcScrapPairs || 0).toLocaleString());
    setText('gfKpiScrapSub', (k.qcScrapRate || 0) + '% scrap rate');

    setText('gfKpiCp', Number(k.cpProducedKg || 0).toLocaleString());
    setText('gfKpiCpPlanSub', 'Plan: ' + Number(k.cpPlannedKg || 0).toLocaleString() + ' kg');
    setText('gfKpiCpInv', Number(k.cpInventoryKg || 0).toLocaleString());
    setText('gfKpiRmSub', Number(k.rmOrderCount || 0).toLocaleString() + ' RM POs (' + Number(k.rmOrderKg || 0).toLocaleString() + ' kg)');
    setText('gfKpiTrimmingWip', Number(k.trimmingWorkshopWip || 0).toLocaleString());
    setText('gfKpiTrimmingSub', 'Workshop D In: ' + Number(k.tmWorkshopIn || 0).toLocaleString() + ' | Out: ' + Number(k.tmOutsourceOut || 0).toLocaleString());
    setText('gfCpPlanRatio', 'Actual: ' + Number(k.cpProducedKg || 0).toLocaleString() + ' kg / Plan: ' + Number(k.cpPlannedKg || 0).toLocaleString() + ' kg');
    setText('gfCpdReqRatio', 'Req: ' + Number(k.cpdReqTotalKg || 0).toLocaleString() + ' kg | Net: ' + Number(k.cpdNetTotalKg || 0).toLocaleString() + ' kg');

    var lateCard = document.getElementById('gfCardLate');
    if (lateCard) {
      lateCard.classList.remove('gf-bg-green', 'gf-bg-amber', 'gf-bg-red');
      lateCard.classList.add(k.lateOrdersCount > 0 ? 'gf-bg-red' : 'gf-bg-green');
    }
    var fulfillCard = document.getElementById('gfCardFulfill');
    if (fulfillCard) {
      fulfillCard.classList.remove('gf-bg-green', 'gf-bg-amber', 'gf-bg-red');
      fulfillCard.classList.add('gf-theme-shipped');
    }
    var scrapCard = document.getElementById('gfCardScrap');
    if (scrapCard) {
      scrapCard.classList.remove('gf-bg-green', 'gf-bg-amber', 'gf-bg-red');
      scrapCard.classList.add(k.qcScrapPairs > 0 ? 'gf-bg-red' : 'gf-bg-green');
    }

    // Delivery Watchlist table (Model + Customer summary with Total footer)
    var delBody = document.getElementById('gfDeliveryBody');
    var delFoot = document.getElementById('gfDeliveryFoot');
    if (delBody) {
      var dw = data.deliveryWatchlist || [];
      if (!dw.length) {
        delBody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:#94a3b8;padding:18px;">No orders in selected period</td></tr>';
        if (delFoot) delFoot.innerHTML = '';
      } else {
        var sumOrd = 0, sumShip = 0, sumBal = 0;
        delBody.innerHTML = dw.map(function(r) {
          var ord = Number(r.ordered || 0);
          var shp = Number(r.shipped || 0);
          var bal = Number(r.balance || 0);
          sumOrd += ord; sumShip += shp; sumBal += bal;
          return '<tr onclick="openOrderBalance(event)">' +
            '<td style="font-weight:700;">' + r.modelCode + '</td>' +
            '<td>' + r.customer + '</td>' +
            '<td style="text-align:right;">' + ord.toLocaleString() + '</td>' +
            '<td class="gf-td-shipped" style="text-align:right;">' + shp.toLocaleString() + '</td>' +
            '<td style="text-align:right;font-weight:700;color:#fbbf24;">' + bal.toLocaleString() + '</td>' +
            '<td style="text-align:right;">' + r.progressPct + '%</td>' +
          '</tr>';
        }).join('');
        if (delFoot) {
          var totPct = sumOrd > 0 ? Math.round((sumShip / sumOrd) * 1000) / 10 : 0;
          delFoot.innerHTML = '<tr>' +
            '<td style="color:#38bdf8;">TOTAL (' + dw.length + ')</td>' +
            '<td></td>' +
            '<td style="text-align:right;">' + sumOrd.toLocaleString() + '</td>' +
            '<td class="gf-td-shipped" style="text-align:right;">' + sumShip.toLocaleString() + '</td>' +
            '<td style="text-align:right;color:#fbbf24;">' + sumBal.toLocaleString() + '</td>' +
            '<td style="text-align:right;color:#38bdf8;">' + totPct + '%</td>' +
          '</tr>';
        }
      }
    }

    // Pipeline table
    var pBody = document.getElementById('gfPipelineBody');
    if (pBody && Array.isArray(data.pipelineTable)) {
      pBody.innerHTML = data.pipelineTable.map(function(r) {
        var stCls = String(r.status || 'Idle').toLowerCase();
        return '<tr onclick="erpRouteByCurrentPath(\'' + r.route + '\')">' +
          '<td style="font-weight:700;">' + r.stage + '</td>' +
          '<td style="font-family:monospace;color:#94a3b8;">' + r.table + '</td>' +
          '<td style="text-align:right;">' + Number(r.records || 0).toLocaleString() + '</td>' +
          '<td style="text-align:right;font-weight:700;">' + Number(r.volume || 0).toLocaleString() + ' ' + r.unit + '</td>' +
          '<td><span class="gf-badge ' + stCls + '">' + r.status + '</span></td>' +
          '<td style="text-align:right;"><span style="color:#38bdf8;font-weight:700;">Open →</span></td>' +
        '</tr>';
      }).join('');
    }

    // Top defects table
    var dBody = document.getElementById('gfTopDefectsBody');
    if (dBody) {
      var defs = data.topDefects || [];
      if (!defs.length) {
        dBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:#94a3b8;padding:18px;">No scrap defects in selected period</td></tr>';
      } else {
        dBody.innerHTML = defs.map(function(d) {
          return '<tr>' +
            '<td style="font-family:monospace;font-weight:700;color:#60a5fa;">' + d.code + '</td>' +
            '<td>' + d.name + ' <span style="color:#64748b;font-size:11px;">(' + d.nameEn + ')</span></td>' +
            '<td style="text-align:right;font-weight:700;color:#f87171;">' + Number(d.qty || 0).toLocaleString() + '</td>' +
            '<td style="text-align:right;color:#fbbf24;">' + d.pct + '%</td>' +
          '</tr>';
        }).join('');
      }
    }

    // Render or smoothly update Grafana-style charts in-place (zero flicker on realtime updates)
    if (typeof Chart !== 'undefined') {
      var isDark = document.body.classList.contains('theme-dark');
      var tickCol = isDark ? '#94a3b8' : '#475569';
      var gridCol = isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.07)';
      var ts = data.timeSeries || { dates: [], ipOutput: [], packingIn: [], fgOut: [], qcScrap: [], scrapHot: [], scrapCold: [] };
      var shortDates = (ts.dates || []).map(function(d) { return d.slice(5); });

      var upsertGfChart_ = function(key, canvasEl, cfg) {
        if (!canvasEl) return;
        var existing = gfCharts_[key];
        if (existing && existing.canvas === canvasEl) {
          existing.data.labels = cfg.data.labels;
          for (var i = 0; i < cfg.data.datasets.length; i++) {
            if (existing.data.datasets[i]) {
              existing.data.datasets[i].data = cfg.data.datasets[i].data;
            } else {
              existing.data.datasets.push(cfg.data.datasets[i]);
            }
          }
          if (existing.options && existing.options.plugins && existing.options.plugins.legend && existing.options.plugins.legend.labels) {
            existing.options.plugins.legend.labels.color = tickCol;
          }
          if (existing.options && existing.options.scales) {
            ['x', 'y', 'r'].forEach(function(ax) {
              var sc = existing.options.scales[ax];
              if (sc) {
                if (sc.ticks) sc.ticks.color = tickCol;
                if (sc.grid && sc.grid.display !== false) sc.grid.color = gridCol;
                if (sc.angleLines) sc.angleLines.color = gridCol;
                if (sc.pointLabels) sc.pointLabels.color = tickCol;
              }
            });
          }
          existing.update('none');
          return;
        }
        if (existing) {
          try { existing.destroy(); } catch (_) {}
        }
        gfCharts_[key] = new Chart(canvasEl, cfg);
      };

      var c1 = document.getElementById('gfFlowChart');
      if (c1) {
        upsertGfChart_('flow', c1, {
          type: 'line',
          data: {
            labels: shortDates,
            datasets: [
              { label: 'IP Molding', data: ts.ipOutput, borderColor: '#38bdf8', backgroundColor: 'rgba(56,189,248,0.12)', fill: true, borderWidth: 2, pointRadius: 2.5, tension: 0.3 },
              { label: 'Packing IN', data: ts.packingIn, borderColor: '#fbbf24', backgroundColor: 'rgba(251,191,36,0.12)', fill: true, borderWidth: 2, pointRadius: 2.5, tension: 0.3 },
              { label: 'FG Outbound', data: ts.fgOut, borderColor: '#34d399', backgroundColor: 'rgba(52,211,153,0.12)', fill: true, borderWidth: 2, pointRadius: 2.5, tension: 0.3 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', align: 'start', labels: { color: tickCol, boxWidth: 10, boxHeight: 3, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } },
              y: { beginAtZero: true, ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } }
            }
          }
        });
      }

      var c2 = document.getElementById('gfScrapChart');
      if (c2) {
        upsertGfChart_('scrap', c2, {
          type: 'line',
          data: {
            labels: shortDates,
            datasets: [
              { label: 'Total Scrap', data: ts.qcScrap, borderColor: '#f43f5e', backgroundColor: 'rgba(244,63,94,0.14)', fill: true, borderWidth: 2, pointRadius: 2.5, tension: 0.3 },
              { label: 'IP Molding Scrap (Factory C)', data: ts.scrapHot, borderColor: '#fb923c', backgroundColor: 'rgba(251,146,60,0.08)', fill: false, borderWidth: 1.8, pointRadius: 2.2, tension: 0.3 },
              { label: 'Trimming & Buffing Scrap (Factory D)', data: ts.scrapCold, borderColor: '#60a5fa', backgroundColor: 'rgba(96,165,250,0.08)', fill: false, borderWidth: 1.8, pointRadius: 2.2, tension: 0.3 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', align: 'start', labels: { color: tickCol, boxWidth: 10, boxHeight: 3, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } },
              y: { beginAtZero: true, ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } }
            }
          }
        });
      }

      var c3 = document.getElementById('gfTopModelsChart');
      var tMods = data.topModels || [];
      if (c3) {
        upsertGfChart_('models', c3, {
          type: 'bar',
          data: {
            labels: tMods.map(function(m) { return m.modelCode; }),
            datasets: [
              { label: 'Orders', data: tMods.map(function(m) { return m.ordered; }), backgroundColor: '#5794f2', borderRadius: 4 },
              { label: 'IP Prod', data: tMods.map(function(m) { return m.ipProd; }), backgroundColor: '#73bf69', borderRadius: 4 },
              { label: 'FG Stock', data: tMods.map(function(m) { return m.fgStock; }), backgroundColor: '#b877d9', borderRadius: 4 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', align: 'start', labels: { color: tickCol, boxWidth: 10, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { display: false } },
              y: { beginAtZero: true, ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } }
            }
          }
        });
      }

      var c4 = document.getElementById('gfDeliveryHealthChart');
      var dh = data.deliveryHealth || {};
      if (c4) {
        upsertGfChart_('dh', c4, {
          type: 'doughnut',
          data: {
            labels: ['Completed', 'On-Track', 'Due ≤3d', 'Late / Overdue'],
            datasets: [{
              data: [dh.completedCount || 0, dh.onTrackCount || 0, dh.dueSoonCount || 0, dh.lateCount || 0],
              backgroundColor: ['#73bf69', '#5794f2', '#ff9830', '#f2495c'],
              borderWidth: 0
            }]
          },
          options: {
            responsive: true, maintainAspectRatio: false, cutout: '62%',
            plugins: { legend: { position: 'bottom', labels: { color: tickCol, boxWidth: 10, font: { size: 11 } } } }
          }
        });
      }

      var cPulse = document.getElementById('gfPulseRadarChart');
      if (cPulse) {
        var totalOrdersCnt = (dh.completedCount || 0) + (dh.onTrackCount || 0) + (dh.dueSoonCount || 0) + (dh.lateCount || 0);
        var onTimePct = totalOrdersCnt > 0 ? Math.max(0, Math.round(((totalOrdersCnt - (dh.lateCount || 0)) / totalOrdersCnt) * 1000) / 10) : 100;
        var ipPct = (k.ipPlannedPairs > 0) ? Math.min(100, Math.round((k.ipProducedPairs / k.ipPlannedPairs) * 1000) / 10) : (k.ipProducedPairs > 0 ? 100 : 0);
        var cpPct = (k.cpPlannedKg > 0) ? Math.min(100, Math.round((k.cpProducedKg / k.cpPlannedKg) * 1000) / 10) : (k.cpProducedKg > 0 ? 100 : 0);
        var qualityPassPct = Math.max(0, Math.round((100 - (k.qcScrapRate || 0)) * 10) / 10);
        var packingPct = (k.ipProducedPairs > 0) ? Math.min(100, Math.round((k.packingInboundPairs / k.ipProducedPairs) * 1000) / 10) : (k.packingInboundPairs > 0 ? 100 : 0);
        var fulfillPct = Math.min(100, Number(k.fulfillmentRate || 0));

        upsertGfChart_('pulse', cPulse, {
          type: 'radar',
          data: {
            labels: ['Fulfillment %', 'On-Time Delivery %', 'IP Plan %', 'CP Plan %', 'Quality Pass %', 'Packing Flow %'],
            datasets: [
              {
                label: 'Current Period (%)',
                data: [fulfillPct, onTimePct, ipPct, cpPct, qualityPassPct, packingPct],
                backgroundColor: 'rgba(56, 189, 248, 0.24)',
                borderColor: '#38bdf8',
                borderWidth: 2,
                pointBackgroundColor: '#38bdf8',
                pointBorderColor: '#0f172a',
                pointRadius: 3.5,
                pointHoverRadius: 5
              },
              {
                label: 'Target (100%)',
                data: [100, 100, 100, 100, 100, 100],
                backgroundColor: 'rgba(16, 185, 129, 0.05)',
                borderColor: 'rgba(16, 185, 129, 0.45)',
                borderWidth: 1.5,
                borderDash: [4, 4],
                pointRadius: 0
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
              r: {
                min: 0,
                max: 100,
                ticks: { stepSize: 25, color: tickCol, backdropColor: 'transparent', font: { size: 9 } },
                grid: { color: gridCol },
                angleLines: { color: gridCol },
                pointLabels: { color: tickCol, font: { size: 11, weight: '600' } }
              }
            },
            plugins: {
              legend: { position: 'bottom', labels: { color: tickCol, boxWidth: 10, font: { size: 11 } } }
            }
          }
        });
      }

      var c5 = document.getElementById('gfCustomerChart');
      var byCust = data.byCustomer || [];
      if (c5) {
        upsertGfChart_('cust', c5, {
          type: 'bar',
          data: {
            labels: byCust.map(function(c) { return c.customer; }),
            datasets: [
              { label: 'Ordered', data: byCust.map(function(c) { return c.ordered; }), backgroundColor: '#5794f2', borderRadius: 4 },
              { label: 'Shipped', data: byCust.map(function(c) { return c.shipped; }), backgroundColor: '#73bf69', borderRadius: 4 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', align: 'start', labels: { color: tickCol, boxWidth: 10, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { display: false } },
              y: { beginAtZero: true, ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } }
            }
          }
        });
      }

      var c6 = document.getElementById('gfCpDailyChart');
      if (c6) {
        upsertGfChart_('cpDaily', c6, {
          type: 'line',
          data: {
            labels: shortDates,
            datasets: [
              { label: 'CP Produced (kg)', data: ts.cpOutput || [], borderColor: '#73bf69', backgroundColor: 'rgba(115,191,105,0.16)', fill: true, borderWidth: 1.8, pointRadius: 2.5, tension: 0.25 }
            ]
          },
          options: {
            responsive: true, maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', align: 'start', labels: { color: tickCol, boxWidth: 10, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } },
              y: { beginAtZero: true, ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } }
            }
          }
        });
      }

      var c7 = document.getElementById('gfCpdReqDailyChart');
      if (c7) {
        upsertGfChart_('cpdReqDaily', c7, {
          type: 'bar',
          data: {
            labels: shortDates,
            datasets: [
              {
                label: 'Order Compound Net (kg)',
                type: 'line',
                data: ts.cpdNetKg || [],
                borderColor: '#38bdf8',
                backgroundColor: 'rgba(56,189,248,0.14)',
                fill: true,
                borderWidth: 2,
                pointRadius: 2.5,
                tension: 0.3,
                order: 1
              },
              {
                label: 'Required Material (kg)',
                data: ts.cpdReqKg || [],
                backgroundColor: 'rgba(245,158,11,0.72)',
                borderColor: '#f59e0b',
                borderWidth: 1,
                borderRadius: 4,
                order: 2
              }
            ]
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom', align: 'start', labels: { color: tickCol, boxWidth: 10, font: { size: 11 } } } },
            scales: {
              x: { ticks: { color: tickCol, font: { size: 10 } }, grid: { display: false } },
              y: { beginAtZero: true, ticks: { color: tickCol, font: { size: 10 } }, grid: { color: gridCol } }
            }
          }
        });
      }
    }

    if (Array.isArray(data.alerts)) {
      renderAlerts(data.alerts);
    }

    notifyAppReadyToParent();
  }


  /* ========================================================
     OEE
  ======================================================== */

  function updateOEE(oee) {
    var value = Number(oee.value || 0);
    var availability = Number(oee.availability || 0);
    var performance = Number(oee.performance || 0);
    var quality = Number(oee.quality || 0);

    setText('oeeValue', Math.round(value) + '%');
    setText('oeeAvailability', Math.round(availability) + '%');
    setText('oeePerformance', Math.round(performance) + '%');
    setText('oeeQuality', Math.round(quality) + '%');

    var gauge = document.getElementById('oeeGauge');
    if (gauge) {
      var safeValue = Math.max(0, Math.min(100, value));
      gauge.style.background =
        'conic-gradient(#22d3ee 0 ' + safeValue + '%, rgba(255,255,255,.10) ' + safeValue + '% 100%)';
    }
  }


  /* ========================================================
     CHART INITIALIZATION
  ======================================================== */

  function initializeCharts() {
    destroyDashboardCharts();
  }


  function baseChartOptions(options) {
    options = options || {};
    var stacked = options.stacked || false;
    var showLegend = (options.showLegend !== undefined) ? options.showLegend : true;

    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: {
        duration: 850,
        easing: 'easeOutQuart'
      },
      interaction: {
        mode: 'index',
        intersect: false
      },
      plugins: {
        legend: {
          display: showLegend,
          labels: {
            color: chartTextColor,
            usePointStyle: true,
            boxWidth: 8,
            boxHeight: 8,
            font: { size: 10, weight: 600 }
          }
        },
        tooltip: {
          backgroundColor: '#111827',
          titleColor: '#fff',
          bodyColor: '#dbeafe',
          borderColor: 'rgba(255,255,255,.08)',
          borderWidth: 1,
          padding: 11,
          cornerRadius: 10,
          displayColors: true
        }
      },
      scales: {
        x: {
          stacked: stacked,
          grid: { display: false },
          ticks: {
            color: chartTextColor,
            font: { size: 10 }
          },
          border: { display: false }
        },
        y: {
          stacked: stacked,
          beginAtZero: true,
          grid: { color: chartGridColor },
          ticks: {
            color: chartTextColor,
            font: { size: 10 }
          },
          border: { display: false }
        }
      }
    };
  }


  function createProductionTrendChart(data) {
    return new Chart(
      document.getElementById('productionTrendChart'),
      {
        data: {
          labels: data.labels,
          datasets: [
            {
              type: 'bar',
              label: 'Actual Output',
              data: data.actual,
              backgroundColor: 'rgba(37,99,235,.78)',
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 30,
              order: 2
            },
            {
              type: 'line',
              label: 'Target',
              data: data.target,
              borderColor: '#7c3aed',
              backgroundColor: 'rgba(124,58,237,.08)',
              borderWidth: 2.5,
              pointRadius: 4,
              pointHoverRadius: 6,
              pointBackgroundColor: '#fff',
              pointBorderWidth: 2,
              pointBorderColor: '#7c3aed',
              tension: .35,
              fill: false,
              order: 1
            }
          ]
        },
        options: baseChartOptions({ showLegend: true })
      }
    );
  }


  function createDefectChart(data) {
    return new Chart(
      document.getElementById('defectChart'),
      {
        type: 'doughnut',
        data: {
          labels: data.labels,
          datasets: [{
            data: data.values,
            backgroundColor: [
              '#2563eb', '#7c3aed', '#0891b2', '#f59e0b', '#ef4444'
            ],
            borderWidth: 0,
            hoverOffset: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '68%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                color: chartTextColor,
                usePointStyle: true,
                boxWidth: 8,
                font: { size: 9, weight: 600 }
              }
            },
            tooltip: {
              backgroundColor: '#111827',
              padding: 11,
              cornerRadius: 10
            }
          }
        }
      }
    );
  }


  function createDowntimeChart(data) {
    return new Chart(
      document.getElementById('downtimeChart'),
      {
        type: 'bar',
        data: {
          labels: data.labels,
          datasets: [{
            label: 'Hours',
            data: data.values,
            backgroundColor: [
              '#2563eb', '#22c55e', '#f59e0b', '#ef4444', '#7c3aed'
            ],
            borderRadius: 7,
            borderSkipped: false,
            maxBarThickness: 28
          }]
        },
        options: Object.assign(baseChartOptions({ showLegend: false }), { indexAxis: 'y' })
      }
    );
  }


  function createInventoryChart(data) {
    return new Chart(
      document.getElementById('inventoryChart'),
      {
        type: 'doughnut',
        data: {
          labels: data.labels,
          datasets: [{
            data: data.values,
            backgroundColor: ['#16a34a', '#2563eb', '#f59e0b', '#ef4444'],
            borderWidth: 0,
            hoverOffset: 6
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          cutout: '63%',
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                color: chartTextColor,
                usePointStyle: true,
                boxWidth: 8,
                font: { size: 9, weight: 600 }
              }
            }
          }
        }
      }
    );
  }


  function createDepartmentChart(data) {
    return new Chart(
      document.getElementById('departmentChart'),
      {
        type: 'bar',
        data: {
          labels: data.labels,
          datasets: [
            {
              label: 'Output',
              data: data.output,
              backgroundColor: 'rgba(37,99,235,.78)',
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 40
            },
            {
              label: 'Target',
              data: data.target,
              backgroundColor: 'rgba(124,58,237,.22)',
              borderColor: '#7c3aed',
              borderWidth: 1.5,
              borderRadius: 8,
              borderSkipped: false,
              maxBarThickness: 40
            }
          ]
        },
        options: baseChartOptions({ showLegend: true })
      }
    );
  }


  /* ========================================================
     UPDATE EXISTING CHARTS
  ======================================================== */

  function updateCharts(charts) {
    if (charts.productionTrend && productionTrendChart) {
      productionTrendChart.data.labels = charts.productionTrend.labels;
      productionTrendChart.data.datasets[0].data = charts.productionTrend.actual;
      productionTrendChart.data.datasets[1].data = charts.productionTrend.target;
      productionTrendChart.update();
    }

    if (charts.defects && defectChart) {
      defectChart.data.labels = charts.defects.labels;
      defectChart.data.datasets[0].data = charts.defects.values;
      defectChart.update();
    }

    if (charts.downtime && downtimeChart) {
      downtimeChart.data.labels = charts.downtime.labels;
      downtimeChart.data.datasets[0].data = charts.downtime.values;
      downtimeChart.update();
    }

    if (charts.inventory && inventoryChart) {
      inventoryChart.data.labels = charts.inventory.labels;
      inventoryChart.data.datasets[0].data = charts.inventory.values;
      inventoryChart.update();
    }

    if (charts.department && departmentChart) {
      departmentChart.data.labels = charts.department.labels;
      departmentChart.data.datasets[0].data = charts.department.output;
      departmentChart.data.datasets[1].data = charts.department.target;
      departmentChart.update();
    }
  }


  /* ========================================================
     ACTIVITIES
  ======================================================== */

  function renderActivities(activities) {
    var tbody = document.getElementById('activityTableBody');
    if (!tbody) return;

    tbody.innerHTML = activities.map(function(item) {
      return '<tr>' +
        '<td>' + escapeHtml(item.time || '') + '</td>' +
        '<td><strong>' + escapeHtml(item.user || '') + '</strong></td>' +
        '<td>' + escapeHtml(item.module || '') + '</td>' +
        '<td>' + escapeHtml(item.activity || '') + '</td>' +
        '<td>' + renderStatusBadge(item.status || 'Info') + '</td>' +
        '</tr>';
    }).join('');
  }


  function renderStatusBadge(status) {
    var normalized = String(status).toLowerCase();
    var css = 'info';

    if (['success', 'closed', 'approved', 'completed'].indexOf(normalized) !== -1) css = 'success';
    else if (['warning', 'posted', 'pending'].indexOf(normalized) !== -1) css = 'warning';
    else if (['danger', 'failed', 'error', 'rejected'].indexOf(normalized) !== -1) css = 'danger';

    return '<span class="badge ' + css + '">' + escapeHtml(status) + '</span>';
  }


  /* ========================================================
     ALERTS
  ======================================================== */

  function renderAlerts(alerts) {
    var container = document.querySelector('.alert-list');
    if (!container) return;

    container.innerHTML = alerts.map(function(item) {
      var type = item.type || 'info';
      var icon = item.icon || 'fa-circle-info';
      return '<div class="alert-item ' + escapeHtml(type) + '">' +
        '<div class="alert-icon"><i class="fa-solid ' + escapeHtml(icon) + '"></i></div>' +
        '<div class="alert-text">' +
        '<strong>' + escapeHtml(item.title || '') + '</strong>' +
        '<span>' + escapeHtml(item.message || '') + '</span>' +
        '</div></div>';
    }).join('');
  }


  /* ========================================================
     LOGOUT
  ======================================================== */

  function logout() {
    var modal = document.getElementById('erpLogoutConfirmModal');
    if (modal) {
      if (typeof applyTranslations === 'function') applyTranslations();
      modal.style.display = 'flex';
      return;
    }
    confirmLogoutAction();
  }

  function closeLogoutConfirmModal() {
    var modal = document.getElementById('erpLogoutConfirmModal');
    if (modal) modal.style.display = 'none';
  }
  window.closeLogoutConfirmModal = closeLogoutConfirmModal;

  function confirmLogoutAction() {
    closeLogoutConfirmModal();
    var lang = getCurrentLanguage();
    var token = getSessionToken();
    try {
      sessionStorage.clear();
      localStorage.removeItem('ERP_SESSION');
      localStorage.removeItem('ERP_USER');
      localStorage.removeItem('ERP_USER_PERMS');
      localStorage.removeItem('ERP_DASHBOARD_CACHE');
    } catch(e) {}

    if (window.google && google.script && google.script.run && token) {
      try {
        google.script.run.logout(token);
      } catch(e) {}
    }

    redirectToLogin();

    if (typeof showDashboardToast === 'function') {
      showDashboardToast(lang === 'vi' ? 'Đã đăng xuất thành công.' : 'Logged out successfully.', 'info');
    }
  }
  window.confirmLogoutAction = confirmLogoutAction;


  /* ========================================================
     SIDEBAR
  ======================================================== */

  function toggleSidebarCollapse() {
    var isCollapsed = document.body.classList.toggle('sidebar-collapsed');
    document.documentElement.classList.toggle('sidebar-collapsed', isCollapsed);
    try {
      localStorage.setItem('erp_sidebar_collapsed', isCollapsed ? '1' : '0');
    } catch (e) {}
    updateSidebarCollapseUI(isCollapsed);
  }

  function updateSidebarCollapseUI(isCollapsed) {
    if (typeof isCollapsed !== 'boolean') {
      isCollapsed = document.body.classList.contains('sidebar-collapsed') || document.documentElement.classList.contains('sidebar-collapsed');
    }
    var icon = document.getElementById('sidebarCollapseIcon');
    if (icon) {
      icon.className = isCollapsed ? 'fa-solid fa-angles-right' : 'fa-solid fa-angles-left';
    }
    var btn = document.getElementById('sidebarCollapseBtn');
    if (btn) {
      btn.setAttribute('title', isCollapsed ? 'Mở rộng menu (Expand)' : 'Thu nhỏ menu (Collapse)');
      btn.setAttribute('aria-label', isCollapsed ? 'Expand menu' : 'Collapse menu');
    }
  }

  function initializeSidebar() {
    try {
      var isCollapsed = localStorage.getItem('erp_sidebar_collapsed') !== '0';
      if (isCollapsed && window.innerWidth > 980) {
        document.body.classList.add('sidebar-collapsed');
        document.documentElement.classList.add('sidebar-collapsed');
        updateSidebarCollapseUI(true);
      } else {
        document.body.classList.remove('sidebar-collapsed');
        document.documentElement.classList.remove('sidebar-collapsed');
        updateSidebarCollapseUI(false);
      }
    } catch(e) {}

    var toggle = document.getElementById('menuToggle');

    if (toggle) {
      toggle.addEventListener('click', function(e) {
        if (e && e.preventDefault) e.preventDefault();
        if (window.innerWidth <= 980) {
          document.body.classList.toggle('sidebar-open');
        } else {
          toggleSidebarCollapse();
        }
      });
    }

    document.querySelectorAll('.nav a').forEach(function(link) {
      var span = link.querySelector('span');
      if (span && !link.getAttribute('title')) {
        link.setAttribute('title', span.textContent.trim());
      }

      link.addEventListener('click', function(event) {
        var page = link.dataset.page;

        // If link already has onclick handler or is an implemented module or parent nav group, skip generic routing toast
        if (link.getAttribute('onclick') ||
            link.classList.contains('nav-parent') ||
            page === 'sales' || page === 'order-list' || page === 'shipping-list' ||
            page === 'order-balance' || page === 'order-report' || page === 'shipping-report' || page === 'reports' || page === 'manufacturing' ||
            page === 'production-planning' || page === 'ip-production' || page === 'production-info' ||
            page === 'barcode-production' || page === 'tm-production' || page === 'tm-report' ||
            page === 'cp-planning' || page === 'cp-production' || page === 'cp-info' || page === 'cp-barcode' || page === 'cp-report' ||
            page === 'compound-main' || page === 'raw-material-order' || page === 'raw-material-order-report' || page === 'compound-order' || page === 'compound-report' ||
            page === 'packing-warehouse' || page === 'packing-production' || page === 'fg-outbound' || page === 'fg-inventory-report' ||
            page === 'mapping-settings' || page === 'users' ||
            (page && (page.startsWith('compound') || page.startsWith('cp') || page.startsWith('tm') || page === 'cp-mfg' || page === 'tm-mfg' || page.indexOf('cp') !== -1 || page.indexOf('tm') !== -1))) {
          return;
        }

        event.preventDefault();

        if (page === 'dashboard') {
          document.body.classList.remove('sidebar-open');
          window.location.reload();
          return;
        }

        showToast(page.charAt(0).toUpperCase() + page.slice(1) + ' module is ready for routing integration.');
        document.body.classList.remove('sidebar-open');
      });
    });
  }

  function toggleNavGroup(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (event && event.stopPropagation) event.stopPropagation();
    var group = event.currentTarget.closest('.nav-group');
    if (group) {
      group.classList.toggle('open');
    }
  }
  window.toggleNavGroup = toggleNavGroup;
  window.toggleCompoundNavGroup = toggleNavGroup;
  window.toggleSalesMenu = toggleNavGroup;




  /* ========================================================
     DEMO DATA
  ======================================================== */

  function getDemoDashboardData() {
    return {
      kpi: {
        output: 128450,
        quality: 98.7,
        inventoryValue: 2480000,
        otd: 96.4
      },
      oee: {
        value: 84,
        availability: 91,
        performance: 93,
        quality: 99
      },
      charts: {
        productionTrend: {
          labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
          actual: [15600, 17100, 16200, 18900, 20100, 18400, 22150],
          target: [16000, 16500, 16500, 18000, 19500, 19000, 21000]
        },
        defects: {
          labels: ['Scratch', 'Color', 'Dimension', 'Crack', 'Other'],
          values: [38, 24, 18, 12, 8]
        },
        downtime: {
          labels: ['Setup', 'Material', 'Machine', 'Quality', 'Other'],
          values: [14, 11, 8, 6, 4]
        },
        inventory: {
          labels: ['Healthy', 'Slow Moving', 'Low Stock', 'Critical'],
          values: [61, 18, 14, 7]
        },
        department: {
          labels: ['Molding', 'Painting', 'Assembly', 'Packing', 'Warehouse'],
          output: [92, 84, 96, 88, 77],
          target: [90, 90, 95, 90, 82]
        }
      },
      activities: [
        { time: '10:42', user: 'Thach Thanh Hien', module: 'Production', activity: 'Approved daily production plan', status: 'Success' },
        { time: '10:18', user: 'Admin', module: 'Inventory', activity: 'Updated safety stock rules', status: 'Updated' },
        { time: '09:55', user: 'QC Manager', module: 'Quality', activity: 'Closed quality issue Q-2026-081', status: 'Closed' },
        { time: '09:31', user: 'Warehouse', module: 'Inventory', activity: 'Material issue posted for order P-10245', status: 'Posted' }
      ],
      alerts: [
        { type: 'danger', icon: 'fa-triangle-exclamation', title: 'Quality rejection above threshold', message: 'Line 03 has exceeded the daily reject limit.' },
        { type: 'warning', icon: 'fa-box-open', title: 'Low inventory level', message: 'Material RM-204 is below the safety stock level.' },
        { type: 'info', icon: 'fa-calendar-check', title: 'Production plan due', message: 'Weekly production plan requires supervisor approval.' },
        { type: 'warning', icon: 'fa-wrench', title: 'Maintenance window approaching', message: 'Machine M-12 scheduled for preventive maintenance.' }
      ]
    };
  }


  /* ========================================================
     UTILITIES
  ======================================================== */

  function setText(id, value) {
    var element = document.getElementById(id);
    if (element) {
      if (id === 'pageTitle' && document.activeElement !== element) {
        var isDashActive = !!document.querySelector('.nav a[data-page="dashboard"].active');
        if (!isDashActive) {
          element.removeAttribute('data-i18n');
        }
      }
      element.textContent = value;
    }
  }


  function formatNumber(value) {
    return Number(value || 0).toLocaleString('en-US');
  }


  function formatPercent(value) {
    return Number(value || 0).toFixed(1) + '%';
  }


  function formatCurrencyShort(value) {
    var n = Number(value || 0);
    if (n >= 1000000) return '$' + (n / 1000000).toFixed(2) + 'M';
    if (n >= 1000) return '$' + (n / 1000).toFixed(1) + 'K';
    return '$' + n.toLocaleString('en-US');
  }


  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }


  function showToast(message) {
    var toast = document.getElementById('toast');
    var text = document.getElementById('toastMessage');

    if (!toast || !text) return;

    text.textContent = message;
    toast.classList.add('show');

    clearTimeout(window.__erpToastTimer);

    window.__erpToastTimer = setTimeout(function() {
      toast.classList.remove('show');
    }, 2600);
  }

  // React to language change in dashboard
  window.addEventListener('erpLanguageChanged', function() {
    var activeDash = document.querySelector('.nav a[data-page="dashboard"].active');
    if (activeDash && typeof applyTranslations === 'function') {
      applyTranslations();
    }
  });

  /* ========================================================
     LAZY MODULE DYNAMIC LOADER (ON-DEMAND MODULAR ARCHITECTURE)
  ======================================================== */
  var _loadedModules = {};
  var _loadingModules = {};

  function loadModuleAndExecute(moduleName, onReady, pageKeyOverride) {
    var m = String(moduleName || '').toLowerCase().trim();
    var targetPageKey = pageKeyOverride || _erpModuleToPageKey[m] || m;

    if (typeof erpPrepareRouteTransition === 'function') {
      erpPrepareRouteTransition(targetPageKey, !_loadedModules[m]);
    }

    if (_loadedModules[m]) {
      if (typeof onReady === 'function') onReady();
      return;
    }

    var mcWait = document.getElementById('mainContent');
    if (mcWait && !mcWait.querySelector('.erp-route-loading') && mcWait.innerHTML.trim() === '') {
      mcWait.innerHTML = erpRenderRouteLoadingHtml(targetPageKey);
    }

    if (_loadingModules[m]) {
      _loadingModules[m].push(onReady);
      return;
    }

    _loadingModules[m] = [onReady];

    google.script.run
      .withSuccessHandler(function(res) {
        if (!res || !res.status) {
          var errPrefix = typeof t === 'function' ? t('loading_module_error', 'Lỗi nạp phân hệ: ') : 'Lỗi nạp phân hệ: ';
          showToast(errPrefix + (res ? res.message : 'Unknown'), 'error');
          delete _loadingModules[m];
          return;
        }

        injectModuleContent(res.html);
        _loadedModules[m] = true;

        if (typeof applyTranslations === 'function') {
          applyTranslations(document.body);
        }

        var callbacks = _loadingModules[m] || [];
        delete _loadingModules[m];

        // Avoid rendering a stale module if the user navigated elsewhere mid-flight
        if (window._erpCurrentCacheKey && targetPageKey && window._erpCurrentCacheKey !== targetPageKey) {
          return;
        }

        callbacks.forEach(function(cb) {
          if (typeof cb === 'function') {
            try { cb(); } catch(e) { console.error('Error executing module callback:', e); }
          }
        });
      })
      .withFailureHandler(function(err) {
        var netErrPrefix = typeof t === 'function' ? t('loading_module_network_error', 'Không thể kết nối tải phân hệ: ') : 'Không thể kết nối tải phân hệ: ';
        showToast(netErrPrefix + (err.message || err), 'error');
        delete _loadingModules[m];
      })
      .getModuleHtml(m);
  }

  function injectModuleContent(html) {
    var container = document.createElement('div');
    container.innerHTML = html;

    // 1. Move styles to head
    var styles = container.querySelectorAll('style, link[rel="stylesheet"]');
    styles.forEach(function(st) {
      document.head.appendChild(st);
    });

    // 2. Extract scripts so browser executes them
    var scripts = container.querySelectorAll('script');
    var scriptList = [];
    scripts.forEach(function(sc) {
      scriptList.push({ src: sc.src, text: sc.textContent, type: sc.type });
      sc.remove();
    });

    // 3. Move remaining DOM nodes into body
    while (container.firstChild) {
      document.body.appendChild(container.firstChild);
    }

    // 4. Execute scripts sequentially in window context
    scriptList.forEach(function(s) {
      var scriptEl = document.createElement('script');
      if (s.src) {
        scriptEl.src = s.src;
      } else {
        scriptEl.textContent = s.text;
      }
      if (s.type) scriptEl.type = s.type;
      document.body.appendChild(scriptEl);
    });
  }

  /* ========================================================
     MODULAR NAVIGATION ENTRY DISPATCHERS
  ======================================================== */

  // --- 1. IP Manufacturing ---
  function openProductionPlanning(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('production-planning')) {
      showAccessDeniedModal('production-planning');
      return;
    }
    erpSetModuleUrl('/production-planning');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('mfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="production-planning"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('productionplanning', function() {
      if (typeof window._openProductionPlanningDirect === 'function') window._openProductionPlanningDirect(event);
      else if (typeof openProductionPlanning === 'function') openProductionPlanning(event);
    });
  }
  window.openProductionPlanning = openProductionPlanning;

  function openIpProduction(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('ip-production')) {
      showAccessDeniedModal('ip-production');
      return;
    }
    erpSetModuleUrl('/ip-production');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('mfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="ip-production"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('ipproduction', function() {
      if (typeof window._openIpProductionDirect === 'function') window._openIpProductionDirect(event);
      else if (typeof renderIpProductionPage === 'function') { renderIpProductionPage(); if (typeof loadIpProductionData === 'function') loadIpProductionData(); }
    });
  }
  window.openIpProduction = openIpProduction;

  function openProductionInfo(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('production-info')) {
      showAccessDeniedModal('production-info');
      return;
    }
    erpSetModuleUrl('/production-info');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('mfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="production-info"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('productioninfo', function() {
      if (typeof window.openProductionInfoDirect === 'function') window.openProductionInfoDirect(event);
      else if (typeof renderProductionInfoPage === 'function') { renderProductionInfoPage(); if (typeof loadProductionInfoData === 'function') loadProductionInfoData(); }
    });
  }
  window.openProductionInfo = openProductionInfo;

  function openBarcodeProduction(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('barcode-production')) {
      showAccessDeniedModal('barcode-production');
      return;
    }
    erpSetModuleUrl('/barcode-production');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('mfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="barcode-production"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('barcodeproduction', function() {
      if (typeof window.openBarcodeProduction === 'function') window.openBarcodeProduction(event);
    });
  }
  window.openBarcodeProduction = openBarcodeProduction;

  // --- 2. CP Manufacturing ---
  function openCpPlanning(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('cp-planning')) {
      showAccessDeniedModal('cp-planning');
      return;
    }
    erpSetModuleUrl('/cp-planning');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('cpMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="cp-planning"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('cpplanning', function() {
      if (typeof window.openCpPlanningPage === 'function') window.openCpPlanningPage(event);
      else if (typeof renderCpPlanningPage === 'function') renderCpPlanningPage();
    });
  }
  window.openCpPlanning = openCpPlanning;

  function openCpProduction(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('cp-production')) {
      showAccessDeniedModal('cp-production');
      return;
    }
    erpSetModuleUrl('/cp-production');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('cpMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="cp-production"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('cpproduction', function() {
      if (typeof window.openCpProductionPage === 'function') window.openCpProductionPage(event);
      else if (typeof renderCpProductionPage === 'function') renderCpProductionPage();
    });
  }
  window.openCpProduction = openCpProduction;

  function openCpOutbound(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('cp-outbound')) {
      showAccessDeniedModal('cp-outbound');
      return;
    }
    erpSetModuleUrl('/cp-outbound');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('cpMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="cp-outbound"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('cpoutbound', function() {
      if (typeof window.openCpOutboundDirect === 'function') window.openCpOutboundDirect(event);
      else if (typeof window.renderCpOutboundPage === 'function') renderCpOutboundPage();
    });
  }
  window.openCpOutbound = openCpOutbound;

  function openCpInventory(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('cp-inventory')) {
      showAccessDeniedModal('cp-inventory');
      return;
    }
    erpSetModuleUrl('/cp-inventory');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('cpMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="cp-inventory"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('cpinventory', function() {
      if (typeof window.openCpInventoryDirect === 'function') window.openCpInventoryDirect(event);
      else if (typeof window.renderCpInventoryPage === 'function') renderCpInventoryPage();
    });
  }
  window.openCpInventory = openCpInventory;

  function openCpInfo(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('cp-info')) {
      showAccessDeniedModal('cp-info');
      return;
    }
    erpSetModuleUrl('/cp-info');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('cpMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="cp-info"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('cpinfo', function() {
      if (typeof window.openCpInfoPage === 'function') window.openCpInfoPage(event);
      else if (typeof renderCpInfoPage === 'function') renderCpInfoPage();
    });
  }
  window.openCpInfo = openCpInfo;

  function openCpBarcode(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('cp-barcode')) {
      showAccessDeniedModal('cp-barcode');
      return;
    }
    erpSetModuleUrl('/cp-barcode');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('cpMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="cp-barcode"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('cpbarcode', function() {
      if (typeof window.openCpBarcodeDirect === 'function') window.openCpBarcodeDirect(event);
      else if (typeof renderCpBarcodePage === 'function') { renderCpBarcodePage(); if (typeof loadCpBarcodeData === 'function') loadCpBarcodeData(); }
    });
  }
  window.openCpBarcode = openCpBarcode;
  window.openCpBarcodePage = openCpBarcode;

  function openCpReport(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('cp-report')) {
      showAccessDeniedModal('cp-report');
      return;
    }
    erpSetModuleUrl('/cp-report');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('cpMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="cp-report"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('cpreport', function() {
      if (typeof window.openCpReportDirect === 'function') window.openCpReportDirect(event);
      else if (typeof renderCpReportPage === 'function') {
        renderCpReportPage();
        if (typeof loadCpReportMappingData === 'function') loadCpReportMappingData();
        if (typeof loadCpReportData === 'function') loadCpReportData();
      }
    });
  }
  window.openCpReport = openCpReport;

  // --- 3. TM Manufacturing ---
  function openTmProduction(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('tm-production')) {
      showAccessDeniedModal('tm-production');
      return;
    }
    erpSetModuleUrl('/tm-production');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('tmMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="tm-production"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('tmproduction', function() {
      if (typeof window._openTmProductionDirect === 'function') window._openTmProductionDirect(event);
      else if (typeof openTmProductionPage === 'function') openTmProductionPage(event);
    });
  }
  window.openTmProduction = openTmProduction;

  function openTmReport(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('tm-report')) {
      showAccessDeniedModal('tm-report');
      return;
    }
    erpSetModuleUrl('/tm-report');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('tmMfgNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="tm-report"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('tmreport', function() {
      if (typeof window._openTmReportDirect === 'function') window._openTmReportDirect(event);
      else if (typeof openTmReport === 'function') openTmReport(event);
    });
  }
  window.openTmReport = openTmReport;

  // --- 3b. Packing & Finished Goods Warehouse ---
  function openPackingProduction(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('packing-production')) { showAccessDeniedModal('packing-production'); return; }
    erpSetModuleUrl('/packing-production');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('packingNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="packing-production"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_packing_production', 'Packing Entry (Inbound)') : 'Packing Entry (Inbound)');
    loadModuleAndExecute('packingproduction', function() {
      if (typeof openPackingProductionPage === 'function') openPackingProductionPage();
    });
  }
  window.openPackingProduction = openPackingProduction;

  function openFgOutbound(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('fg-outbound')) { showAccessDeniedModal('fg-outbound'); return; }
    erpSetModuleUrl('/fg-outbound');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('packingNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="fg-outbound"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_fg_outbound', 'Warehouse Outbound') : 'Warehouse Outbound');
    loadModuleAndExecute('fgoutbound', function() {
      if (typeof openFgOutboundPage === 'function') openFgOutboundPage();
    });
  }
  window.openFgOutbound = openFgOutbound;

  function openFgInventoryReport(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('fg-inventory-report')) { showAccessDeniedModal('fg-inventory-report'); return; }
    erpSetModuleUrl('/fg-inventory-report');
    document.body.classList.remove('sidebar-open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="fg-inventory-report"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_inventory', 'Inventory') : 'Inventory');
    loadModuleAndExecute('fginventoryreport', function() {
      if (typeof openFgInventoryReportPage === 'function') openFgInventoryReportPage();
    });
  }
  window.openFgInventoryReport = openFgInventoryReport;

  // --- 3c. Quality Control (QC) ---
  function openQualityDefects(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('quality-defects')) { showAccessDeniedModal('quality-defects'); return; }
    erpSetModuleUrl('/quality-defects');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('qualityNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="quality-defects"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_quality_defects', 'Defect Codes') : 'Defect Codes');
    loadModuleAndExecute('qualitydefects', function() {
      if (typeof openQualityDefectsPage === 'function') openQualityDefectsPage();
    });
  }
  window.openQualityDefects = openQualityDefects;

  function openQualityScrap(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('quality-scrap')) { showAccessDeniedModal('quality-scrap'); return; }
    erpSetModuleUrl('/quality-scrap');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('qualityNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="quality-scrap"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_quality_scrap', 'Scrap Entry') : 'Scrap Entry');
    loadModuleAndExecute('qualityscrap', function() {
      if (typeof openQualityScrapPage === 'function') openQualityScrapPage();
    });
  }
  window.openQualityScrap = openQualityScrap;

  function openQualityReport(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('quality-report')) { showAccessDeniedModal('quality-report'); return; }
    erpSetModuleUrl('/quality-report');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('qualityNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="quality-report"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_quality_report', 'Scrap Report') : 'Scrap Report');
    loadModuleAndExecute('qualityreport', function() {
      if (typeof openQualityReportPage === 'function') openQualityReportPage();
    });
  }
  window.openQualityReport = openQualityReport;

  // --- 4. Compound ---
  function openSupplierModule(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('supplier')) {
      showAccessDeniedModal('supplier');
      return;
    }
    erpSetModuleUrl('/supplier');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('purchasingNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="supplier"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_supplier', 'Supplier') : 'Supplier');
    loadModuleAndExecute('supplier', function() {
      if (typeof window._openSupplierDirect === 'function') window._openSupplierDirect(event);
      else if (typeof renderSupplierPage === 'function') renderSupplierPage();
    });
  }
  window.openSupplierModule = openSupplierModule;

  function openMaterialPriceModule(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('material-price')) {
      showAccessDeniedModal('material-price');
      return;
    }
    erpSetModuleUrl('/material-price');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('purchasingNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="material-price"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_material_price', 'Material Unit Price') : 'Material Unit Price');
    loadModuleAndExecute('materialprice', function() {
      if (typeof window._openMaterialPriceDirect === 'function') window._openMaterialPriceDirect(event);
      else if (typeof renderMaterialPricePage === 'function') renderMaterialPricePage();
    });
  }
  window.openMaterialPriceModule = openMaterialPriceModule;

  function openRawMaterialModule(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('raw-material')) {
      showAccessDeniedModal('raw-material');
      return;
    }
    erpSetModuleUrl('/raw-material');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('compoundNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="raw-material"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_raw_material', 'Raw Material') : 'Raw Material');
    loadModuleAndExecute('rawmaterial', function() {
      if (typeof window._openRawMaterialDirect === 'function') window._openRawMaterialDirect(event);
      else if (typeof renderRawMaterialPage === 'function') renderRawMaterialPage();
    });
  }
  window.openRawMaterialModule = openRawMaterialModule;

  function openCompoundModule(event, tab) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('compound-main')) {
      showAccessDeniedModal('compound-main');
      return;
    }
    erpSetModuleUrl('/compound');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('compoundNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="compound-main"]'); if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_bom', 'BOM') : 'BOM');
    var targetTab = (!tab || tab === 'materials' || tab === 'prices') ? 'bom_batch_m' : tab;
    loadModuleAndExecute('compound', function() {
      if (typeof window._openCompoundModule === 'function') window._openCompoundModule(event, targetTab);
      else if (typeof renderCompoundPage === 'function') renderCompoundPage(targetTab);
    });
  }
  window.openCompoundModule = openCompoundModule;

  function openRawMaterialOrderModule(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('raw-material-order')) {
      showAccessDeniedModal('raw-material-order');
      return;
    }
    erpSetModuleUrl('/raw-material-order');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('purchasingNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="raw-material-order"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('rawmaterialorder', function() {
      if (typeof window._openRawMaterialOrderDirect === 'function') window._openRawMaterialOrderDirect(event);
      else if (typeof renderRawMaterialOrderPage === 'function') renderRawMaterialOrderPage();
    });
  }
  window.openRawMaterialOrderModule = openRawMaterialOrderModule;

  function openRawMaterialOrderReportModule(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('raw-material-order-report')) {
      showAccessDeniedModal('raw-material-order-report');
      return;
    }
    erpSetModuleUrl('/raw-material-order-report');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('purchasingNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="raw-material-order-report"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('rawmaterialorderreport', function() {
      if (typeof window._openRawMaterialOrderReportDirect === 'function') window._openRawMaterialOrderReportDirect(event);
      else if (typeof renderRawMaterialOrderReportPage === 'function') renderRawMaterialOrderReportPage();
    });
  }
  window.openRawMaterialOrderReportModule = openRawMaterialOrderReportModule;

  function openCompoundOrderModule(event, tab) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('compound-order')) {
      showAccessDeniedModal('compound-order');
      return;
    }
    erpSetModuleUrl('/compound-order');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('compoundNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="compound-order"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('compoundorder', function() {
      if (typeof window._openCompoundOrderModule === 'function') window._openCompoundOrderModule(event, tab);
      else if (typeof renderCompoundOrderPage === 'function') renderCompoundOrderPage(tab);
    });
  }
  window.openCompoundOrderModule = openCompoundOrderModule;

  function openCompoundReportModule(event, tab) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('compound-report')) {
      showAccessDeniedModal('compound-report');
      return;
    }
    erpSetModuleUrl('/compound-report');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('compoundNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="compound-report"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('compoundreport', function() {
      if (typeof window._openCompoundReportModule === 'function') window._openCompoundReportModule(event, tab);
      else if (typeof renderCompoundReportPage === 'function') renderCompoundReportPage(tab);
    });
  }
  window.openCompoundReportModule = openCompoundReportModule;

  // --- Clean URL Router (History API) ---
  function erpSetModuleUrl(slug) {
    try {
      if (window.history && typeof window.history.pushState === 'function') {
        var targetPath = slug.startsWith('/') ? slug : ('/' + slug);
        if (window.location.pathname !== targetPath) {
          window.history.pushState({ erpPath: targetPath }, '', targetPath);
        }
      }
    } catch (_e) {}
  }
  window.erpSetModuleUrl = erpSetModuleUrl;

  function erpRouteByCurrentPath(pathnameOverride) {
    var p = String(pathnameOverride || window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
    var routeMap = {
      '/master-data': function() { if (typeof openMappingSettingsModule === 'function') openMappingSettingsModule(); },
      '/user-management': function() { if (typeof openUserManagement === 'function') openUserManagement(); },
      '/settings': function() { if (typeof openSettingsPage === 'function') openSettingsPage(); },
      '/sales-order': function() { if (typeof openOrderList === 'function') openOrderList(); },
      '/order-list': function() { if (typeof openOrderList === 'function') openOrderList(); },
      '/shipping-list': function() { if (typeof openShippingList === 'function') openShippingList(); },
      '/order-balance': function() { if (typeof openOrderBalance === 'function') openOrderBalance(); },
      '/order-report': function() { if (typeof openOrderReport === 'function') openOrderReport(); },
      '/shipping-report': function() { if (typeof openShippingReport === 'function') openShippingReport(); },
      '/supplier': function() { if (typeof openSupplierModule === 'function') openSupplierModule(); },
      '/material-price': function() { if (typeof openMaterialPriceModule === 'function') openMaterialPriceModule(); },
      '/raw-material': function() { if (typeof openRawMaterialModule === 'function') openRawMaterialModule(); },
      '/compound': function() { if (typeof openCompoundModule === 'function') openCompoundModule(); },
      '/raw-material-order': function() { if (typeof openRawMaterialOrderModule === 'function') openRawMaterialOrderModule(); },
      '/raw-material-order-report': function() { if (typeof openRawMaterialOrderReportModule === 'function') openRawMaterialOrderReportModule(); },
      '/compound-order': function() { if (typeof openCompoundOrderModule === 'function') openCompoundOrderModule(); },
      '/compound-report': function() { if (typeof openCompoundReportModule === 'function') openCompoundReportModule(); },
      '/cp-planning': function() { if (typeof openCpPlanning === 'function') openCpPlanning(); },
      '/cp-production': function() { if (typeof openCpProduction === 'function') openCpProduction(); },
      '/cp-outbound': function() { if (typeof openCpOutbound === 'function') openCpOutbound(); },
      '/cp-inventory': function() { if (typeof openCpInventory === 'function') openCpInventory(); },
      '/cp-info': function() { if (typeof openCpInfo === 'function') openCpInfo(); },
      '/cp-barcode': function() { if (typeof openCpBarcode === 'function') openCpBarcode(); },
      '/cp-report': function() { if (typeof openCpReport === 'function') openCpReport(); },
      '/production-planning': function() { if (typeof openProductionPlanning === 'function') openProductionPlanning(); },
      '/ip-production': function() { if (typeof openIpProduction === 'function') openIpProduction(); },
      '/production-info': function() { if (typeof openProductionInfo === 'function') openProductionInfo(); },
      '/barcode-production': function() { if (typeof openBarcodeProduction === 'function') openBarcodeProduction(); },
      '/tm-production': function() { if (typeof openTmProduction === 'function') openTmProduction(); },
      '/tm-report': function() { if (typeof openTmReport === 'function') openTmReport(); },
      '/packing-production': function() { if (typeof openPackingProduction === 'function') openPackingProduction(); },
      '/fg-outbound': function() { if (typeof openFgOutbound === 'function') openFgOutbound(); },
      '/fg-inventory-report': function() { if (typeof openFgInventoryReport === 'function') openFgInventoryReport(); },
      '/quality-defects': function() { if (typeof openQualityDefects === 'function') openQualityDefects(); },
      '/quality-scrap': function() { if (typeof openQualityScrap === 'function') openQualityScrap(); },
      '/quality-report': function() { if (typeof openQualityReport === 'function') openQualityReport(); }
    };
    if (routeMap[p]) routeMap[p]();
  }
  window.erpRouteByCurrentPath = erpRouteByCurrentPath;

  window.addEventListener('popstate', function() {
    if (!document.body.classList.contains('erp-authed')) return;
    var p = String(window.location.pathname || '/').toLowerCase().replace(/\/+$/, '') || '/';
    if (p === '/' || p === '/dashboard') {
      if (typeof openDashboardPage === 'function') openDashboardPage();
    } else {
      erpRouteByCurrentPath(p);
    }
  });

  // --- 5. Sales & Orders ---
  function openOrderList(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('order-list')) {
      showAccessDeniedModal('order-list');
      return;
    }
    erpSetModuleUrl('/sales-order');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('salesNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="order-list"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('orderlist', function() {
      if (typeof window.openOrderListDirect === 'function') window.openOrderListDirect(event);
      else if (typeof window._openOrderListDirect === 'function') window._openOrderListDirect(event);
      else if (typeof renderOrderListPage === 'function') {
        renderOrderListPage();
        if (typeof loadOrderList === 'function') loadOrderList();
        if (typeof loadOrderListMapping === 'function') loadOrderListMapping();
      }
    });
  }
  window.openOrderList = openOrderList;

  function openShippingList(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('shipping-list')) {
      showAccessDeniedModal('shipping-list');
      return;
    }
    erpSetModuleUrl('/shipping-list');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('salesNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="shipping-list"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('shippinglist', function() {
      if (typeof window.openShippingListDirect === 'function') window.openShippingListDirect(event);
      else if (typeof window._openShippingListDirect === 'function') window._openShippingListDirect(event);
      else if (typeof renderShippingListPage === 'function') {
        renderShippingListPage();
        if (typeof loadShippingList === 'function') loadShippingList();
        if (typeof loadShippingListMapping === 'function') loadShippingListMapping();
      }
    });
  }
  window.openShippingList = openShippingList;

  function openOrderBalance(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('order-balance')) {
      showAccessDeniedModal('order-balance');
      return;
    }
    erpSetModuleUrl('/order-balance');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('salesNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="order-balance"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('orderbalance', function() {
      if (typeof window.openOrderBalanceDirect === 'function') window.openOrderBalanceDirect(event);
      else if (typeof window._openOrderBalanceDirect === 'function') window._openOrderBalanceDirect(event);
      else if (typeof renderOrderBalancePage === 'function') {
        renderOrderBalancePage();
        if (typeof loadOrderBalanceReport === 'function') loadOrderBalanceReport();
      }
    });
  }
  window.openOrderBalance = openOrderBalance;

  function openOrderReport(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('order-report')) {
      showAccessDeniedModal('order-report');
      return;
    }
    erpSetModuleUrl('/order-report');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('salesNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="order-report"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('salesorderreport', function() {
      if (typeof window.openOrderReportDirect === 'function') window.openOrderReportDirect(event);
      else if (typeof renderSalesOrderReportPage === 'function') {
        renderSalesOrderReportPage();
        if (typeof loadSalesOrderReport === 'function') loadSalesOrderReport(false);
      }
    });
  }
  window.openOrderReport = openOrderReport;

  function openShippingReport(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('shipping-report')) {
      showAccessDeniedModal('shipping-report');
      return;
    }
    erpSetModuleUrl('/shipping-report');
    document.body.classList.remove('sidebar-open');
    var g = document.getElementById('salesNavGroup'); if (g) g.classList.add('open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="shipping-report"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('shippingreport', function() {
      if (typeof window.openShippingReportDirect === 'function') window.openShippingReportDirect(event);
      else if (typeof renderShippingReportPage === 'function') {
        renderShippingReportPage();
        if (typeof showShippingReportInitialPrompt === 'function') showShippingReportInitialPrompt();
      }
    });
  }
  window.openShippingReport = openShippingReport;

  // --- 6. System & Master Data ---
  function openMappingSettingsModule(event, tab) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('mapping-settings')) {
      showAccessDeniedModal('mapping-settings');
      return;
    }
    erpSetModuleUrl('/master-data');
    document.body.classList.remove('sidebar-open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="mapping-settings"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('mappingsettings', function() {
      if (typeof window._openMappingSettingsModule === 'function') window._openMappingSettingsModule(event, tab);
      else if (typeof renderMappingSettingsPage === 'function') renderMappingSettingsPage(tab);
    });
  }
  window.openMappingSettingsModule = openMappingSettingsModule;

  function openUserManagement(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('user-management')) {
      showAccessDeniedModal('user-management');
      return;
    }
    erpSetModuleUrl('/user-management');
    document.body.classList.remove('sidebar-open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="users"]'); if (target) target.classList.add('active');
    loadModuleAndExecute('usermanagement', function() {
      if (typeof window._openUserManagementDirect === 'function') {
        window._openUserManagementDirect(event);
      } else if (typeof window.openUserManagementDirect === 'function') {
        window.openUserManagementDirect(event);
      } else if (typeof renderUserManagementPage === 'function') {
        renderUserManagementPage();
        if (typeof loadUserManagementData === 'function') {
          loadUserManagementData();
        }
      }
    });
  }
  window.openUserManagement = openUserManagement;

  function openSettingsPage(event) {
    if (event && event.preventDefault) event.preventDefault();
    if (!canAccessMenu('settings')) {
      showAccessDeniedModal('settings');
      return;
    }
    erpSetModuleUrl('/settings');
    document.body.classList.remove('sidebar-open');
    document.querySelectorAll('.nav a').forEach(function(el) { el.classList.remove('active'); });
    var target = document.querySelector('.nav a[data-page="settings"]');
    if (target) target.classList.add('active');
    setText('pageTitle', typeof t === 'function' ? t('nav_settings', 'Settings') : 'Settings');
    loadModuleAndExecute('settings', function() {
      if (typeof renderSettingsModulePage === 'function') {
        renderSettingsModulePage();
      } else if (typeof loadSettingsModuleData === 'function') {
        loadSettingsModuleData();
      }
    });
  }
  window.openSettingsPage = openSettingsPage;

  /* ========================================================
     CONTACT & IT SUPPORT MODAL HANDLERS
  ======================================================== */
  function openContactSupportModal(e) {
    if (e && e.preventDefault) e.preventDefault();
    var m = document.getElementById('contactSupportModal');
    if (m) {
      var curLang = typeof getCurrentLanguage === 'function' ? getCurrentLanguage() : 'en';
      if (m.dataset.i18nLang !== curLang && typeof applyTranslations === 'function') {
        applyTranslations(m);
        m.dataset.i18nLang = curLang;
      }
      m.classList.add('show');
    }
  }

  function closeContactSupportModal() {
    var m = document.getElementById('contactSupportModal');
    if (m) {
      m.classList.remove('show');
    }
  }

  function copyContactText(text, labelKey) {
    if (!text) return;
    var label = (typeof t === 'function' && labelKey) ? t(labelKey, labelKey) : (labelKey || '');
    var copiedPrefix = (typeof t === 'function') ? t('it_support_copied_toast', 'Đã sao chép') : 'Đã sao chép';
    var msg = copiedPrefix + (label ? ' ' + label : '') + ': ' + text;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function() {
        showToast(msg);
      }).catch(function() {
        fallbackCopyText(text, label);
      });
    } else {
      fallbackCopyText(text, label);
    }
  }

  function fallbackCopyText(text, label) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var copiedPrefix = (typeof t === 'function') ? t('it_support_copied_toast', 'Đã sao chép') : 'Đã sao chép';
    var failPrefix = (typeof t === 'function') ? t('it_support_copy_failed_toast', 'Không thể sao chép') : 'Không thể sao chép';
    try {
      document.execCommand('copy');
      showToast(copiedPrefix + (label ? ' ' + label : '') + ': ' + text);
    } catch(err) {
      showToast(failPrefix + ': ' + text);
    }
    if (ta.parentNode) document.body.removeChild(ta);
  }

  function copyAllContactInfo() {
    var getTxt = function(k, fb) { return typeof t === 'function' ? t(k, fb) : fb; };
    var header = getTxt('it_support_summary_header', 'THÔNG TIN LIÊN HỆ & HỖ TRỢ KỸ THUẬT ERP');
    var name = getTxt('it_support_name', 'Thạch Thanh Hiền');
    var role = getTxt('it_support_role', 'Senior IT Specialist | ERP Systems & Infrastructure');
    var company = getTxt('it_support_company_name', 'YUSUNG ATECH VINA CO.,LTD');
    var addr = getTxt('it_support_address_val', '16B Vsip II-A, Road No. 26, Vietnam - Singapore Industrial Park II-A, Vinh Tan Ward, Ho Chi Minh City, Vietnam');
    var labelAll = getTxt('it_support_copy_all_btn', 'toàn bộ thông tin hỗ trợ');

    var info = header + ":\n" +
      "• Name: " + name + "\n" +
      "• Title: " + role + "\n" +
      "• Mobile: 0975 448 616\n" +
      "• Email: it-hienthach@yusungms.com\n" +
      "• Company: " + company + "\n" +
      "• Tax Code: 3702493376\n" +
      "• Address: " + addr;
    copyContactText(info, labelAll);
  }

  window.openContactSupportModal = openContactSupportModal;
  window.closeContactSupportModal = closeContactSupportModal;
  window.copyContactText = copyContactText;
  window.copyAllContactInfo = copyAllContactInfo;

  /**
   * Lấy logo công ty (cache toàn cục) và dựng HTML logo chuẩn cho tất cả Print Report
   */
  window.getErpPrintLogoHtml = function(callback) {
    var buildHtml = function(b64) {
      var dataUrl = '';
      if (b64 && b64.length > 20) {
        dataUrl = b64.indexOf('data:image/') === 0
          ? b64
          : ('data:' + (b64.indexOf('iVBOR') === 0 ? 'image/png' : 'image/jpeg') + ';base64,' + b64);
      }
      var html = dataUrl
        ? '<img src="' + dataUrl + '" alt="YUSUNG ADVANCED TECH" style="height:46px;max-width:210px;object-fit:contain;display:block;" />'
        : '<div style="font-weight:900;font-size:15px;color:#1e3a8a;">YUSUNG ADVANCED TECH</div>';
      if (typeof callback === 'function') callback(html, dataUrl);
    };

    if (window.__erpCompanyLogoBase64) {
      buildHtml(window.__erpCompanyLogoBase64);
      return;
    }
    if (typeof google !== 'undefined' && google.script && google.script.run) {
      google.script.run
        .withSuccessHandler(function(res) {
          var b64 = (res && res.logoBase64) ? res.logoBase64 : '';
          window.__erpCompanyLogoBase64 = b64;
          buildHtml(b64);
        })
        .withFailureHandler(function() { buildHtml(''); })
        .getCompoundLogo();
    } else {
      buildHtml('');
    }
  };

  /**
   * Dựng Header chuẩn đồng bộ với COMPOUND PRODUCTION PLANNING REPORT:
   * Trái: Tên công ty + tên phân hệ + tên báo cáo; Phải: Logo công ty
   */
  window.buildErpPrintHeaderHtml = function(systemSubtitle, reportTitle, logoHtml) {
    var esc = function(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    };
    return '<div class="hdr" style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #1e3a8a;padding-bottom:6px;margin-bottom:8px;">' +
      '<div>' +
        '<div style="font-size:14px;font-weight:900;color:#1e3a8a;">YUSUNG VINA TECH CO., LTD</div>' +
        '<div style="font-size:10px;color:#475569;margin-top:2px;">' + esc(systemSubtitle || 'Enterprise Resource Planning System') + '</div>' +
        '<div style="font-size:14.5px;font-weight:900;margin-top:5px;">' + esc(reportTitle || '') + '</div>' +
      '</div>' +
      '<div style="text-align:right;">' + (logoHtml || '<div style="font-weight:900;font-size:15px;color:#1e3a8a;">YUSUNG ADVANCED TECH</div>') + '</div>' +
    '</div>';
  };

  /**
   * In tài liệu HTML qua hidden iframe để giữ đúng URL bottom-left & số trang bottom-right của trang hiện tại
   */
  window.printErpHtmlDocument = function(frameId, htmlDoc) {
    var id = frameId || 'erpGlobalPrintFrame';
    var frame = document.getElementById(id);
    if (frame && frame.parentNode) frame.parentNode.removeChild(frame);
    frame = document.createElement('iframe');
    frame.id = id;
    frame.style.position = 'fixed';
    frame.style.right = '0';
    frame.style.bottom = '0';
    frame.style.width = '0';
    frame.style.height = '0';
    frame.style.border = '0';
    frame.style.visibility = 'hidden';
    document.body.appendChild(frame);
    var doc = frame.contentWindow.document;
    doc.open();
    doc.write(htmlDoc);
    doc.close();
    setTimeout(function() {
      try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) {}
    }, 220);
  };


  /* ==========================================================================
     GLOBAL UNIFIED GRID LOADING & PAGINATION HELPERS (ALL FORMS)
     ========================================================================== */
  window._erpPagerHandlers = window._erpPagerHandlers || {};

  window.erpRenderTableLoading = function(colspan, title, subtitle) {
    var cs = Number(colspan) > 0 ? Number(colspan) : 1;
    var msg = title || (typeof t === 'function' ? t('msg_loading_data', 'Loading data...') : 'Loading data...');
    var sub = subtitle || (typeof t === 'function' ? t('msg_please_wait', 'Please wait a moment') : 'Please wait a moment');
    var esc = function(s) {
      return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    };
    return '<tr><td colspan="' + cs + '" class="erp-grid-loading-cell">' +
      '<div class="erp-grid-loading-box">' +
        '<div class="erp-grid-spinner"></div>' +
        '<div class="erp-grid-loading-title">' + esc(msg) + '</div>' +
        '<div class="erp-grid-loading-sub">' + esc(sub) + '</div>' +
      '</div>' +
    '</td></tr>';
  };

  window.erpPaginateArray = function(items, page, pageSize) {
    var list = Array.isArray(items) ? items : [];
    var total = list.length;
    var size = Math.max(1, Number(pageSize) || 15);
    var totalPages = Math.max(1, Math.ceil(total / size));
    var p = Math.min(Math.max(1, Number(page) || 1), totalPages);
    var startIdx = (p - 1) * size;
    var endIdx = Math.min(startIdx + size, total);
    return {
      slice: list.slice(startIdx, endIdx),
      page: p,
      pageSize: size,
      total: total,
      totalPages: totalPages,
      start: total === 0 ? 0 : startIdx + 1,
      end: endIdx
    };
  };

  window.erpRenderPagination = function(targetEl, opts) {
    var el = typeof targetEl === 'string' ? document.getElementById(targetEl) : targetEl;
    if (!el || !opts) return;
    var id = el.id || ('erpPager_' + Math.random().toString(36).slice(2, 8));
    if (!el.id) el.id = id;

    var total = Math.max(0, Number(opts.total) || 0);
    var pageSize = Math.max(1, Number(opts.pageSize) || 15);
    var totalPages = Math.max(1, Math.ceil(total / pageSize));
    var page = Math.min(Math.max(1, Number(opts.page) || 1), totalPages);
    var start = total === 0 ? 0 : (page - 1) * pageSize + 1;
    var end = Math.min(page * pageSize, total);
    var sizes = Array.isArray(opts.pageSizes) && opts.pageSizes.length ? opts.pageSizes : [15, 25, 50, 100];
    var unit = opts.unit || 'records';

    window._erpPagerHandlers[id] = {
      onPage: typeof opts.onPage === 'function' ? opts.onPage : null,
      onPageSize: typeof opts.onPageSize === 'function' ? opts.onPageSize : null
    };

    var pages = [];
    if (totalPages <= 7) {
      for (var i = 1; i <= totalPages; i++) pages.push(i);
    } else {
      pages.push(1);
      if (page > 3) pages.push('...');
      var s = Math.max(2, page - 1);
      var e = Math.min(totalPages - 1, page + 1);
      for (var j = s; j <= e; j++) pages.push(j);
      if (page < totalPages - 2) pages.push('...');
      pages.push(totalPages);
    }

    var safeId = id.replace(/'/g, "\\'");
    var btnsHtml =
      '<button type="button" class="erp-pager-btn" title="First" ' + (page <= 1 ? 'disabled' : '') + ' onclick="window._erpPagerGo(\'' + safeId + '\', 1)"><i class="fa-solid fa-angles-left"></i></button>' +
      '<button type="button" class="erp-pager-btn" title="Previous" ' + (page <= 1 ? 'disabled' : '') + ' onclick="window._erpPagerGo(\'' + safeId + '\', ' + (page - 1) + ')"><i class="fa-solid fa-chevron-left"></i></button>' +
      pages.map(function(p) {
        if (p === '...') return '<span class="erp-pager-ellipsis">&hellip;</span>';
        return '<button type="button" class="erp-pager-btn ' + (p === page ? 'active' : '') + '" onclick="window._erpPagerGo(\'' + safeId + '\', ' + p + ')">' + p + '</button>';
      }).join('') +
      '<button type="button" class="erp-pager-btn" title="Next" ' + (page >= totalPages ? 'disabled' : '') + ' onclick="window._erpPagerGo(\'' + safeId + '\', ' + (page + 1) + ')"><i class="fa-solid fa-chevron-right"></i></button>' +
      '<button type="button" class="erp-pager-btn" title="Last" ' + (page >= totalPages ? 'disabled' : '') + ' onclick="window._erpPagerGo(\'' + safeId + '\', ' + totalPages + ')"><i class="fa-solid fa-angles-right"></i></button>';

    var sizeOpts = sizes.map(function(sz) {
      return '<option value="' + sz + '" ' + (sz === pageSize ? 'selected' : '') + '>' + sz + ' / page</option>';
    }).join('');

    el.innerHTML =
      '<div class="erp-pager">' +
        '<div class="erp-pager-left">' +
          '<span class="erp-pager-info">Showing <strong>' + start.toLocaleString() + '</strong> &ndash; <strong>' + end.toLocaleString() + '</strong> of <strong>' + total.toLocaleString() + '</strong> ' + unit + '</span>' +
          (window._erpPagerHandlers[id].onPageSize
            ? '<select class="erp-pager-size" onchange="window._erpPagerResize(\'' + safeId + '\', this.value)">' + sizeOpts + '</select>'
            : '') +
        '</div>' +
        '<div class="erp-pager-btns">' + btnsHtml + '</div>' +
      '</div>';
  };

  window._erpPagerGo = function(id, page) {
    var h = window._erpPagerHandlers && window._erpPagerHandlers[id];
    if (h && typeof h.onPage === 'function') h.onPage(Number(page) || 1);
  };

  window._erpPagerResize = function(id, size) {
    var h = window._erpPagerHandlers && window._erpPagerHandlers[id];
    if (h && typeof h.onPageSize === 'function') h.onPageSize(Number(size) || 15);
  };
