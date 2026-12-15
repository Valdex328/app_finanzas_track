(function () {
  'use strict';
  var C = window.APP_CONFIG;
  window.FP = window.FP || {};
  var TIMEOUT = 15000, QKEY = 'fp.queue';

  function ls(k, v) {
    try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; }
  }
  function apiError(code, msg) { var e = new Error(msg); e.code = code; return e; }

  var cfg = {
    get url() { return (ls('fp.apiUrl') || C.API_URL || '').trim(); },
    get token() { return (ls('fp.token') || '').trim(); },
    save: function (url, token) { ls('fp.apiUrl', url.trim()); ls('fp.token', token.trim()); }
  };

  function msgFor(code, fallback) {
    if (code === 401) return 'Token inválido. Revísalo en ⚙ Configuración.';
    if (code === 503) return 'El servidor está ocupado, intenta de nuevo.';
    return fallback || 'Error inesperado';
  }

  async function call(method, payload, overrides) {
    var url = (overrides && overrides.url) || cfg.url;
    var token = (overrides && overrides.token) || cfg.token;
    if (!url || !token) throw apiError('config', 'Falta configurar la URL y el token (⚙).');
    var ctl = new AbortController();
    var timer = setTimeout(function () { ctl.abort(); }, TIMEOUT);
    try {
      var res;
      var body = Object.assign({}, payload, { token: token });
      if (method === 'GET') {
        var q = new URLSearchParams(body).toString();
        res = await fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + q, { signal: ctl.signal, redirect: 'follow' });
      } else {
        res = await fetch(url, {
          method: 'POST', signal: ctl.signal, redirect: 'follow',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita preflight CORS
          body: JSON.stringify(body)
        });
      }
      var text = await res.text(), json;
      try { json = JSON.parse(text); }
      catch (e) { throw apiError('html', 'La URL no responde como API. Revisa que el despliegue sea "Cualquier usuario" y termine en /exec.'); }
      if (!json.ok) throw apiError(json.code || 500, msgFor(json.code, json.error));
      return json.data;
    } catch (err) {
      if (err.code) throw err;
      throw apiError('network', err.name === 'AbortError' ? 'Tiempo de espera agotado.' : 'Sin conexión con el servidor.');
    } finally { clearTimeout(timer); }
  }

  // Reintenta solo errores de red (lecturas, create con id, update y void son idempotentes)
  async function retry(fn) {
    for (var i = 0; ; i++) {
      try { return await fn(); }
      catch (e) {
        if (e.code !== 'network' || i >= 2) throw e;
        await new Promise(function (r) { setTimeout(r, 800 * (i + 1)); });
      }
    }
  }

  /* ---- Cola offline ---- */
  function queue() { try { return JSON.parse(ls(QKEY) || '[]'); } catch (e) { return []; } }
  function saveQueue(q) { ls(QKEY, JSON.stringify(q)); }

  FP.api = {
    cfg: cfg,
    configured: function () { return !!(cfg.url && cfg.token); },
    ping: function (o) { return call('GET', { action: 'ping' }, o); },
    list: function (month) { return retry(function () { return call('GET', { action: 'list', month: month }); }); },
    range: function (from, to) { return retry(function () { return call('GET', { action: 'range', from: from, to: to }); }); },
    create: function (m) {
      return retry(function () { return call('POST', Object.assign({ action: 'create', moneda: C.CURRENCY }, m)); });
    },
    // update y remove (void) son idempotentes, así que se pueden reintentar; no pasan por la cola offline.
    update: function (m) {
      return retry(function () { return call('POST', Object.assign({ action: 'update' }, m)); });
    },
    remove: function (id) {
      return retry(function () { return call('POST', { action: 'void', id: id }); });
    },
    isNetwork: function (e) { return e && e.code === 'network'; },
    queue: queue,
    enqueue: function (m) { var q = queue(); q.push(m); saveQueue(q); },
    // Envía la cola; se detiene ante errores de red o token. Descarta los rechazados por validación (400).
    flush: async function () {
      var q = queue(), sent = 0, dropped = 0;
      while (q.length) {
        try { await FP.api.create(q[0]); sent++; q.shift(); }
        catch (e) {
          if (e.code === 400) { dropped++; q.shift(); } else break;
        }
        saveQueue(q);
      }
      saveQueue(q);
      return { sent: sent, dropped: dropped, remaining: q.length };
    }
  };
})();
