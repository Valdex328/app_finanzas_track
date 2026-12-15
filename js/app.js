(function () {
  'use strict';
  var C = window.APP_CONFIG, F = FP.format, A = FP.api, S = FP.summary;
  function $(id) { return document.getElementById(id); }
  var state = { month: F.currentMonth(), rows: [] };
  var reqId = 0, toastTimer;

  function toast(msg, isErr) {
    var t = $('toast'); t.textContent = msg; t.className = 'show' + (isErr ? ' error' : '');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.className = ''; }, isErr ? 5000 : 2500);
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e;
  }

  /* ---------- Render ---------- */
  function render() {
    var mn = F.monthName(state.month);
    $('monthLabel').textContent = mn.charAt(0).toUpperCase() + mn.slice(1);
    $('next').disabled = state.month >= F.currentMonth();
    var t = S.totals(state.rows), bal = S.balance(t);
    $('sIng').textContent = F.money(t.ingreso);
    $('sEgr').textContent = F.money(t.egreso);
    $('sAho').textContent = F.money(t.ahorro);
    $('sBal').textContent = F.money(bal);
    $('sBal').style.color = bal < 0 ? 'var(--neg)' : '';

    var rows = state.rows.slice().sort(function (a, b) {
      return b.fecha.localeCompare(a.fecha) || String(b.creado_en || '').localeCompare(String(a.creado_en || ''));
    });
    var ul = $('list'); ul.textContent = '';
    rows.forEach(function (r) {
      var li = el('li', r._pending ? 'pend' : '');
      var left = el('div');
      left.appendChild(el('div', 't', r.titulo));
      var meta = [r.fecha.slice(8) + '/' + r.fecha.slice(5, 7), F.tipoLabel[r.tipo] || r.tipo];
      if (r.categoria) meta.push(r.categoria);
      meta.push(F.metodoLabel[r.metodo_pago] || r.metodo_pago);
      if (r._pending) meta.push('pendiente de envío');
      left.appendChild(el('div', 'm', meta.join(' · ')));
      var sign = r.tipo === 'ingreso' ? '+' : r.tipo === 'egreso' ? '−' : '';
      li.appendChild(left);
      li.appendChild(el('div', 'a ' + r.tipo, sign + F.money(r.monto)));
      ul.appendChild(li);
    });
    $('empty').hidden = rows.length > 0;
  }

  function updatePending() {
    var n = A.queue().length, b = $('btnPending');
    b.hidden = !n;
    b.textContent = n + ' pendiente' + (n > 1 ? 's' : '') + ' · reintentar';
  }

  /* ---------- Carga ---------- */
  async function load() {
    if (!A.configured()) { state.rows = []; render(); return; }
    var id = ++reqId;
    try {
      var d = await A.list(state.month);
      if (id !== reqId) return;
      var ids = {}; d.rows.forEach(function (r) { ids[r.id] = true; });
      var pend = A.queue().filter(function (q) { return q.fecha.slice(0, 7) === state.month && !ids[q.id]; })
        .map(function (q) { return Object.assign({}, q, { _pending: true }); });
      state.rows = d.rows.concat(pend);
      render();
    } catch (e) { if (id === reqId) toast(e.message, true); }
  }

  async function flush() {
    if (!A.queue().length || !A.configured()) return;
    var r = await A.flush();
    updatePending();
    if (r.sent) toast(r.sent + ' movimiento(s) enviado(s)');
    if (r.dropped) toast(r.dropped + ' movimiento(s) pendiente(s) fueron rechazados por el servidor', true);
    if (r.sent || r.dropped) await load();
  }

  /* ---------- Formulario ---------- */
  function curTipo() { return document.querySelector('input[name=tipo]:checked').value; }
  function toggleCat() { $('catWrap').hidden = curTipo() !== 'egreso'; }
  function bad(msg, focusId) { toast(msg, true); $(focusId).focus(); return null; }

  function readForm() {
    var tipo = curTipo(), titulo = $('titulo').value.trim(), monto = F.parseAmount($('monto').value), fecha = $('fecha').value;
    if (!titulo) return bad('Escribe un título o motivo.', 'titulo');
    if (!isFinite(monto) || monto <= 0) return bad('Monto inválido.', 'monto');
    if (!fecha) return bad('Elige una fecha.', 'fecha');
    var year = Number(fecha.slice(0, 4)), thisYear = Number(F.today().slice(0, 4));
    if (year < 2000 || year > thisYear + 1) return bad('La fecha parece incorrecta.', 'fecha');
    var cat = $('categoria').value;
    if (tipo === 'egreso' && !cat) return bad('Elige una categoría.', 'categoria');
    return {
      id: F.uuid(), fecha: fecha, tipo: tipo, titulo: titulo.slice(0, 100),
      monto: Math.round(monto * 100) / 100, metodo_pago: $('metodo').value,
      categoria: tipo === 'egreso' ? cat : ''
    };
  }

  async function onSubmit(e) {
    e.preventDefault();
    if (!A.configured()) { openSettings(); return; }
    var m = readForm(); if (!m) return;
    var btn = $('btnSave'); btn.disabled = true;
    var inView = m.fecha.slice(0, 7) === state.month;
    var row = Object.assign({}, m, { moneda: C.CURRENCY, _pending: true });
    if (inView) { state.rows.push(row); render(); }
    try {
      await A.create(m);
      row._pending = false;
      toast(inView ? 'Guardado' : 'Guardado en ' + F.monthName(m.fecha.slice(0, 7)));
      clearForm();
    } catch (err) {
      if (A.isNetwork(err)) {
        A.enqueue(m); updatePending(); clearForm();
        toast('Sin conexión: se enviará automáticamente más tarde.');
      } else {
        state.rows = state.rows.filter(function (r) { return r !== row; });
        toast(err.message, true);
      }
    } finally { btn.disabled = false; render(); }
  }

  function clearForm() { $('titulo').value = ''; $('monto').value = ''; $('titulo').focus(); }

  /* ---------- Configuración ---------- */
  function openSettings() {
    $('cfgUrl').value = A.cfg.url; $('cfgToken').value = A.cfg.token; $('cfgMsg').textContent = '';
    $('dlg').showModal();
  }

  async function testConnection() {
    var msg = $('cfgMsg'); msg.textContent = 'Probando…';
    try {
      var d = await A.ping({ url: $('cfgUrl').value.trim(), token: $('cfgToken').value.trim() });
      msg.textContent = '✓ Conexión correcta (script v' + d.version + ', zona ' + d.tz + ')';
    } catch (e) { msg.textContent = '✗ ' + e.message; }
  }

  function saveSettings() {
    A.cfg.save($('cfgUrl').value, $('cfgToken').value);
    $('dlg').close();
    $('banner').hidden = A.configured();
    flush().then(load);
  }

  /* ---------- PDF ---------- */
  async function makePdf() {
    if (!A.configured()) { openSettings(); return; }
    var b = $('btnPdf'); b.disabled = true; b.textContent = 'Generando…';
    try {
      var back = Math.max(1, (C.PDF_MONTHS_BACK | 0) || 6);
      var r = await A.range(F.addMonths(state.month, -(back - 1)), state.month);
      await FP.pdf.generate({ month: state.month, rows: state.rows, range: r.months });
      toast('PDF generado');
    } catch (e) { toast(e.message, true); }
    finally { b.disabled = false; b.textContent = 'Generar PDF'; }
  }

  /* ---------- Inicio ---------- */
  function init() {
    document.title = C.APP_TITLE; $('appTitle').textContent = C.APP_TITLE;
    C.EXPENSE_CATEGORIES.forEach(function (c) { var o = el('option', '', c); o.value = c; $('categoria').appendChild(o); });
    $('fecha').value = F.today();
    toggleCat();
    document.querySelectorAll('input[name=tipo]').forEach(function (r) { r.addEventListener('change', toggleCat); });
    $('form').addEventListener('submit', onSubmit);
    $('prev').onclick = function () { state.month = F.addMonths(state.month, -1); load(); render(); };
    $('next').onclick = function () { state.month = F.addMonths(state.month, 1); load(); render(); };
    $('btnSettings').onclick = openSettings;
    $('cfgTest').onclick = testConnection;
    $('cfgSave').onclick = saveSettings;
    $('cfgCancel').onclick = function () { $('dlg').close(); };
    $('btnPdf').onclick = makePdf;
    $('btnPending').onclick = function () { flush(); };
    window.addEventListener('online', flush);
    $('banner').hidden = A.configured();
    updatePending(); render();
    if (!A.configured()) openSettings();
    else flush().then(load);
  }

  init();
})();
