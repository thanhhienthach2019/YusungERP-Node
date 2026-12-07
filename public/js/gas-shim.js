(function () {
  if (window.google && window.google.script && window.google.script.run) {
    return;
  }

  function createRunner(successHandler, failureHandler, userObject) {
    return new Proxy({}, {
      get: function (_target, prop) {
        if (prop === 'withSuccessHandler') {
          return function (fn) {
            return createRunner(fn, failureHandler, userObject);
          };
        }
        if (prop === 'withFailureHandler') {
          return function (fn) {
            return createRunner(successHandler, fn, userObject);
          };
        }
        if (prop === 'withUserObject') {
          return function (obj) {
            return createRunner(successHandler, failureHandler, obj);
          };
        }

        return function () {
          var args = Array.prototype.slice.call(arguments);
          fetch('/api/rpc/' + encodeURIComponent(String(prop)), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ args: args })
          })
            .then(function (res) {
              return res.json().then(function (payload) {
                if (!res.ok || (payload && payload.__rpcError)) {
                  throw new Error((payload && payload.message) || ('RPC Error ' + res.status));
                }
                return payload.result;
              });
            })
            .then(function (result) {
              if (typeof successHandler === 'function') {
                successHandler(result, userObject);
              }
            })
            .catch(function (err) {
              if (typeof failureHandler === 'function') {
                failureHandler(err, userObject);
              } else {
                console.error('[GAS Shim RPC Error]', String(prop), err);
              }
            });
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = createRunner(null, null, undefined);
  window.google.script.url = {
    getLocation: function (cb) {
      if (typeof cb === 'function') {
        cb({ parameter: {}, hash: window.location.hash || '' });
      }
    }
  };
})();
