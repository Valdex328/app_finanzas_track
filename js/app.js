(function () {
  'use strict';
  var C = window.APP_CONFIG, F = FP.format, A = FP.api, S = FP.summary;
  function $(id) { return document.getElementById(id); }
  var state = { month: F.currentMonth(), rows: [], status: A.configured() ? 'loading' : 'ready' }; // status: loading | ready | error
  var EMPTY_TEXT = { loading: 'Cargando…', error: 'No se pudo cargar este mes.', ready: 'Sin movimientos este mes.' };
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
      if (!r._pending) {
        var eb = el('button', 'edit', '✎'); eb.type = 'button'; eb.title = 'Editar';
        eb.setAttribute('aria-label', 'Editar ' + r.titulo);
        eb.onclick = function () { openEdit(r.id); };
        li.appendChild(eb);
      }
      ul.appendChild(li);
    });
    $('empty').textContent = EMPTY_TEXT[state.status] || EMPTY_TEXT.ready;
    $('empty').hidden = rows.length > 0;
  }

  function updatePending() {
    var n = A.queue().length, b = $('btnPending');
    b.hidden = !n;
    b.textContent = n + ' pendiente' + (n > 1 ? 's' : '') + ' · reintentar';
  }

  /* ---------- Carga ---------- */
  async function load() {
    if (!A.configured()) { state.rows = []; state.status = 'ready'; render(); return; }
    var id = ++reqId;
    try {
      var d = await A.list(state.month);
      if (id !== reqId) return;
      var ids = {}; d.rows.forEach(function (r) { ids[r.id] = true; });
      var pend = A.queue().filter(function (q) { return q.fecha.slice(0, 7) === state.month && !ids[q.id]; })
        .map(function (q) { return Object.assign({}, q, { _pending: true }); });
      state.rows = d.rows.concat(pend);
      state.status = 'ready';
      render();
    } catch (e) {
      if (id !== reqId) return;
      if (!state.rows.length) { state.status = 'error'; render(); }
      toast(e.message, true);
    }
  }

  async function flush() {
    if (!A.queue().length || !A.configured()) return;
    var r = await A.flush();
    updatePending();
    if (r.sent) toast(r.sent + ' movimiento(s) enviado(s)');
    if (r.dropped) toast(r.dropped + ' movimiento(s) pendiente(s) fueron rechazados por el servidor', true);
    if (r.sent || r.dropped) await load();
  }

  // Cambia de mes vaciando la lista: así nunca se ven (ni se editan) filas del mes anterior bajo la etiqueta del nuevo.
  function goMonth(n) {
    state.month = F.addMonths(state.month, n);
    state.rows = []; state.status = 'loading';
    load(); render();
  }

  /* ---------- Formulario ---------- */
  // Ids de los campos del formulario principal y del diálogo de edición
  var MAIN = { tipo: 'tipo', titulo: 'titulo', monto: 'monto', fecha: 'fecha', metodo: 'metodo', cat: 'categoria' };
  var EDIT = { tipo: 'etipo', titulo: 'eTitulo', monto: 'eMonto', fecha: 'eFecha', metodo: 'eMetodo', cat: 'eCategoria' };

  function curTipo(f) { return document.querySelector('input[name=' + f.tipo + ']:checked').value; }
  function toggleCat() { $('catWrap').hidden = curTipo(MAIN) !== 'egreso'; }
  function toggleEditCat() { $('eCatWrap').hidden = curTipo(EDIT) !== 'egreso'; }
  function bad(msg, focusId) { toast(msg, true); $(focusId).focus(); return null; }

  // Lee y valida un formulario; ante un error llama fail(msg, idDelCampo), que debe devolver null.
  function readFields(f, fail) {
    var tipo = curTipo(f), titulo = $(f.titulo).value.trim(), monto = F.parseAmount($(f.monto).value), fecha = $(f.fecha).value;
    if (!titulo) return fail('Escribe un título o motivo.', f.titulo);
    if (!isFinite(monto) || monto <= 0) return fail('Monto inválido.', f.monto);
    if (!fecha) return fail('Elige una fecha.', f.fecha);
    var year = Number(fecha.slice(0, 4)), thisYear = Number(F.today().slice(0, 4));
    if (year < 2000 || year > thisYear + 1) return fail('La fecha parece incorrecta.', f.fecha);
    if (!$(f.metodo).value) return fail('Elige un método de pago.', f.metodo);
    var cat = $(f.cat).value;
    if (tipo === 'egreso' && !cat) return fail('Elige una categoría.', f.cat);
    return {
      fecha: fecha, tipo: tipo, titulo: titulo.slice(0, 100),
      monto: Math.round(monto * 100) / 100, metodo_pago: $(f.metodo).value,
      categoria: tipo === 'egreso' ? cat : ''
    };
  }

  function readForm() {
    var m = readFields(MAIN, bad);
    return m && Object.assign({ id: F.uuid() }, m);
  }

  function fillCategories(select, extra, blank) {
    select.textContent = '';
    if (blank) { var o0 = el('option', '', 'Elige…'); o0.value = ''; select.appendChild(o0); } // sin categoría: que el usuario elija, no asignar la primera
    var list = C.EXPENSE_CATEGORIES.slice();
    if (extra && list.indexOf(extra) < 0) list.push(extra); // categoría que ya no está en config.js: no la perdemos al editar
    list.forEach(function (c) { var o = el('option', '', c); o.value = c; select.appendChild(o); });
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

  /* ---------- Editar / eliminar ---------- */
  var edit = { id: null, busy: false, confirming: false, armedAt: 0 };
  var CONFIRM_DELAY_MS = 700; // un doble clic en Eliminar no debe confirmar sin que se lea el aviso

  function setEditMsg(t) { $('eMsg').textContent = t || ''; }
  function resetDelete() {
    edit.confirming = false;
    var b = $('eDelete'); b.textContent = 'Eliminar'; b.classList.remove('confirm');
  }
  function setEditBusy(on) {
    edit.busy = on;
    ['eSave', 'eDelete', 'eCancel'].forEach(function (id) { $(id).disabled = on; });
  }
  function closeEdit() { if ($('dlgEdit').open) $('dlgEdit').close(); edit.id = null; }

  function openEdit(id) {
    var r = state.rows.filter(function (x) { return x.id === id; })[0];
    if (!r || r._pending) return;
    edit.id = id; resetDelete(); setEditBusy(false); setEditMsg('');
    var found = false;
    document.querySelectorAll('input[name=etipo]').forEach(function (x) { x.checked = x.value === r.tipo; found = found || x.checked; });
    if (!found) document.querySelector('input[name=etipo][value=egreso]').checked = true;
    fillCategories($('eCategoria'), r.categoria, !r.categoria);
    $('eCategoria').value = r.categoria || '';
    $('eTitulo').value = r.titulo;
    // La app maneja montos de hasta 2 decimales (al crear también se redondea); así "100.123" no se confunde con miles.
    $('eMonto').value = String(Math.round(r.monto * 100) / 100);
    $('eFecha').value = r.fecha;
    $('eMetodo').value = r.metodo_pago;
    toggleEditCat();
    $('dlgEdit').showModal();
    $('eTitulo').focus();
  }

  function editFailed(err) {
    if (err.code === 404) { // ya no existe (p. ej. se eliminó desde otro dispositivo)
      closeEdit(); toast('Este movimiento ya no existe; se actualizó la lista.', true); load(); return;
    }
    var msg = A.isNetwork(err) ? 'Sin conexión: no se pudo completar. Intenta de nuevo.' : err.message;
    if ($('dlgEdit').open) setEditMsg(msg); else toast(msg, true); // el diálogo pudo cerrarse (Esc) mientras se enviaba
  }

  async function onEditSubmit(e) {
    e.preventDefault();
    if (edit.busy || !edit.id) return;
    setEditMsg('');
    var m = readFields(EDIT, function (msg, focusId) { setEditMsg(msg); $(focusId).focus(); return null; });
    if (!m) return;
    m.id = edit.id;
    setEditBusy(true);
    try {
      await A.update(m);
      reqId++; // descarta cargas en vuelo con datos anteriores a esta edición
      var inView = m.fecha.slice(0, 7) === state.month;
      var cur = state.rows.filter(function (x) { return x.id === m.id; })[0];
      if (inView && cur) Object.assign(cur, m);
      else state.rows = state.rows.filter(function (x) { return x.id !== m.id; });
      closeEdit(); render();
      toast(inView ? 'Cambios guardados' : 'Movido a ' + F.monthName(m.fecha.slice(0, 7)));
      if (inView && !cur) load();
    } catch (err) { editFailed(err); }
    finally { setEditBusy(false); }
  }

  async function onEditDelete() {
    if (edit.busy || !edit.id) return;
    if (!edit.confirming) { // primer clic: pedir confirmación
      edit.confirming = true; edit.armedAt = Date.now();
      var b = $('eDelete'); b.textContent = '¿Seguro? Confirmar'; b.classList.add('confirm');
      return;
    }
    if (Date.now() - edit.armedAt < CONFIRM_DELAY_MS) return;
    var id = edit.id;
    setEditBusy(true);
    try {
      await A.remove(id);
      reqId++; // descarta cargas en vuelo que traerían la fila ya eliminada
      state.rows = state.rows.filter(function (x) { return x.id !== id; });
      closeEdit(); render(); toast('Movimiento eliminado');
    } catch (err) { editFailed(err); resetDelete(); }
    finally { setEditBusy(false); }
  }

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
    fillCategories($('categoria'));
    $('fecha').value = F.today();
    toggleCat();
    document.querySelectorAll('input[name=tipo]').forEach(function (r) { r.addEventListener('change', toggleCat); });
    $('form').addEventListener('submit', onSubmit);
    document.querySelectorAll('input[name=etipo]').forEach(function (r) { r.addEventListener('change', toggleEditCat); });
    $('editForm').addEventListener('submit', onEditSubmit);
    $('eDelete').onclick = onEditDelete;
    $('eCancel').onclick = closeEdit;
    $('dlgEdit').addEventListener('cancel', function (e) { if (edit.busy) e.preventDefault(); });
    $('dlgEdit').addEventListener('close', resetDelete);
    $('prev').onclick = function () { goMonth(-1); };
    $('next').onclick = function () { goMonth(1); };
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
