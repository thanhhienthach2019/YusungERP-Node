(function () {
  if (window.google && window.google.script && window.google.script.run) {
    return;
  }

  var _erpBusyCount = 0;
  var _SILENT_RPC_RE = /^(checkLogin|checkSession|verifySession|logout|ping|getModuleHtml|getPrintLogo|getOrderFilterDropdownOptions|getRawMaterialOrderReportMeta|getCompoundMappingData|getErpSettings|getPublicSettings|getSystemHealth)/i;

  function _shouldSkipBusyLock(methodName) {
    var fn = String(methodName || '');
    if (_SILENT_RPC_RE.test(fn)) return true;
    // Do not freeze Dashboard inputs during silent background realtime refreshes once initial KPIs are loaded
    if (/^getExecutiveErpDashboardData$/i.test(fn)) {
      var kpiEl = document.getElementById('gfKpiOrderTotal');
      if (kpiEl && kpiEl.textContent && kpiEl.textContent.trim() !== '-' && kpiEl.textContent.trim() !== '0') {
        return true;
      }
    }
    return false;
  }

  function _collectBusyContainers() {
    var list = [];
    var mc = document.getElementById('mainContent');
    if (mc) list.push(mc);
    try {
      var modals = document.querySelectorAll('[role="dialog"], .modal-overlay, .modal-backdrop, [class*="-modal-backdrop"], [id$="Modal"], [id$="Backdrop"]');
      modals.forEach(function (m) {
        if (!m || (mc && mc.contains(m))) return;
        var cs = window.getComputedStyle ? window.getComputedStyle(m) : null;
        if (cs && cs.display !== 'none' && cs.visibility !== 'hidden') {
          list.push(m);
        }
      });
    } catch (_) {}
    return list;
  }

  function _applyBusyDomLocks() {
    var mc = document.getElementById('mainContent');
    if (mc) {
      mc.classList.add('erp-busy-locking');
      mc.setAttribute('aria-busy', 'true');
    }
    var containers = _collectBusyContainers();
    containers.forEach(function (box) {
      var controls = box.querySelectorAll('button, input, select, textarea');
      controls.forEach(function (el) {
        if (el.getAttribute('data-erp-busy-ignore') === '1') return;
        if (!el.disabled) {
          el.disabled = true;
          el.setAttribute('data-erp-busy-locked', '1');
        }
      });
    });
  }

  function erpClearBusyLocks() {
    _erpBusyCount = 0;
    var mc = document.getElementById('mainContent');
    if (mc) {
      mc.classList.remove('erp-busy-locking');
      mc.removeAttribute('aria-busy');
    }
    try {
      document.querySelectorAll('[data-erp-busy-locked="1"]').forEach(function (el) {
        el.disabled = false;
        el.removeAttribute('data-erp-busy-locked');
      });
    } catch (_) {}
  }

  function _acquireBusyLock() {
    _erpBusyCount++;
    _applyBusyDomLocks();
  }

  function _releaseBusyLock() {
    _erpBusyCount = Math.max(0, _erpBusyCount - 1);
    if (_erpBusyCount === 0) {
      erpClearBusyLocks();
    }
  }

  window.erpLockFormBusy = _acquireBusyLock;
  window.erpUnlockFormBusy = _releaseBusyLock;
  window.erpClearBusyLocks = erpClearBusyLocks;

  function createRunner(successHandler, failureHandler, userObject, silentOpt) {
    return new Proxy({}, {
      get: function (_target, prop) {
        if (prop === 'withSuccessHandler') {
          return function (fn) {
            return createRunner(fn, failureHandler, userObject, silentOpt);
          };
        }
        if (prop === 'withFailureHandler') {
          return function (fn) {
            return createRunner(successHandler, fn, userObject, silentOpt);
          };
        }
        if (prop === 'withUserObject') {
          return function (obj) {
            return createRunner(successHandler, failureHandler, obj, silentOpt);
          };
        }
        if (prop === 'withSilent') {
          return function () {
            return createRunner(successHandler, failureHandler, userObject, true);
          };
        }

        return function () {
          var args = Array.prototype.slice.call(arguments);
          var lockAcquired = !silentOpt && !_shouldSkipBusyLock(prop);
          if (lockAcquired) {
            _acquireBusyLock();
          }
          var fetchOpts = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ args: args })
          };
          if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
            fetchOpts.signal = AbortSignal.timeout(60000);
          }
          fetch('/api/rpc/' + encodeURIComponent(String(prop)), fetchOpts)
            .then(function (res) {
              return res.json().then(function (payload) {
                if (!res.ok || (payload && payload.__rpcError)) {
                  throw new Error((payload && payload.message) || ('RPC Error ' + res.status));
                }
                return payload.result;
              });
            })
            .then(function (result) {
              try {
                var fnStr = String(prop || '');
                if (/^(save|delete|add|update|adjust|seed|sync|create|remove)/i.test(fnStr) && (!result || result.status !== false)) {
                  var evtPayload = { type: 'erp:data_updated', fn: fnStr, ts: Date.now() };
                  if (typeof BroadcastChannel !== 'undefined') {
                    var bc = new BroadcastChannel('yusung_erp_realtime');
                    bc.postMessage(evtPayload);
                    bc.close();
                  }
                  try { localStorage.setItem('YUSUNG_ERP_REALTIME_PING', JSON.stringify(evtPayload)); } catch (_) {}
                }
              } catch (_) {}
              try {
                if (typeof successHandler === 'function') {
                  successHandler(result, userObject);
                }
              } finally {
                if (lockAcquired) _releaseBusyLock();
              }
            })
            .catch(function (err) {
              try {
                if (typeof failureHandler === 'function') {
                  failureHandler(err, userObject);
                } else {
                  console.error('[GAS Shim RPC Error]', String(prop), err);
                }
              } finally {
                if (lockAcquired) _releaseBusyLock();
              }
            });
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = createRunner(null, null, undefined, false);
  window.google.script.url = {
    getLocation: function (cb) {
      if (typeof cb === 'function') {
        cb({ parameter: {}, hash: window.location.hash || '' });
      }
    }
  };
})();
