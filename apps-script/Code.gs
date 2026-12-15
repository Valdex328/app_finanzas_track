/**
 * Finanzas personales — API sobre Google Sheets (Apps Script Web App)
 * Pegar este archivo en Extensiones > Apps Script de TU hoja de cálculo.
 * Ejecutar setup() una vez, leer el TOKEN en el registro y desplegar como Web App.
 */

var VERSION = '1.1.0';
var SHEET_NAME = 'Movimientos';
var HEADERS = ['id', 'fecha', 'tipo', 'titulo', 'monto', 'metodo_pago', 'categoria', 'moneda', 'creado_en', 'anulado'];
var FORMATS = ['@', '@', '@', '@', '#,##0.##', '@', '@', '@', '@', 'General'];
var TIPOS = ['ingreso', 'egreso', 'ahorro'];
var METODOS = ['debito', 'credito', 'efectivo'];

/* ---------- Instalación (ejecutar UNA vez desde el editor) ---------- */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold');
  sh.setFrozenRows(1);
  for (var i = 0; i < FORMATS.length; i++) {
    sh.getRange(2, i + 1, sh.getMaxRows() - 1, 1).setNumberFormat(FORMATS[i]);
  }
  var props = PropertiesService.getScriptProperties();
  if (!props.getProperty('API_TOKEN')) {
    props.setProperty('API_TOKEN', Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, ''));
  }
  Logger.log('TOKEN (cópialo y guárdalo): ' + props.getProperty('API_TOKEN'));
}

/* ---------- Entradas HTTP ---------- */
function doGet(e) {
  return handle_((e && e.parameter) || {}, 'GET');
}

function doPost(e) {
  var body;
  try {
    body = JSON.parse(e.postData.contents);
  } catch (err) {
    return out_({ ok: false, code: 400, error: 'JSON inválido' });
  }
  return handle_(body, 'POST');
}

function handle_(p, method) {
  try {
    if (!authOk_(p.token)) return out_({ ok: false, code: 401, error: 'Token inválido' });
    var a = p.action;
    if (method === 'GET') {
      if (a === 'ping') return ok_({ version: VERSION, tz: Session.getScriptTimeZone() });
      if (a === 'list') return ok_({ rows: listMonth_(p.month) });
      if (a === 'range') return ok_({ months: range_(p.from, p.to) });
    } else {
      if (a === 'create') return create_(p);
      if (a === 'update') return update_(p);
      if (a === 'void') return void_(p);
    }
    return out_({ ok: false, code: 400, error: 'Acción desconocida' });
  } catch (err) {
    return out_({ ok: false, code: err.code || 500, error: String(err.message || err) });
  }
}

/* ---------- Utilidades ---------- */
function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function ok_(data) { return out_({ ok: true, data: data }); }
function fail_(code, msg) { var e = new Error(msg); e.code = code; throw e; }

function authOk_(token) {
  var real = PropertiesService.getScriptProperties().getProperty('API_TOKEN');
  if (!real || typeof token !== 'string' || token.length !== real.length) return false;
  var diff = 0; // comparación en tiempo constante
  for (var i = 0; i < real.length; i++) diff |= real.charCodeAt(i) ^ token.charCodeAt(i);
  return diff === 0;
}

function sheet_() {
  var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAME);
  if (!sh) fail_(500, 'Falta la hoja "' + SHEET_NAME + '". Ejecuta setup().');
  return sh;
}

function normDate_(v) {
  if (v instanceof Date) return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  return String(v).slice(0, 10);
}

function readRows_() {
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var vals = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  var rows = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    var voided = r[9] === true || String(r[9]).toUpperCase() === 'TRUE';
    if (!r[0] || voided) continue;
    rows.push({
      id: String(r[0]), fecha: normDate_(r[1]), tipo: String(r[2]), titulo: String(r[3]),
      monto: Number(r[4]) || 0, metodo_pago: String(r[5]), categoria: String(r[6]),
      moneda: String(r[7]), creado_en: String(r[8])
    });
  }
  return rows;
}

function checkMonth_(m) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(m))) fail_(400, 'Mes inválido (yyyy-MM)');
  return String(m);
}

function listMonth_(month) {
  month = checkMonth_(month);
  return readRows_().filter(function (r) { return r.fecha.slice(0, 7) === month; });
}

function range_(from, to) {
  from = checkMonth_(from); to = checkMonth_(to);
  var months = [], y = +from.slice(0, 4), m = +from.slice(5, 7);
  while (true) {
    var key = y + '-' + (m < 10 ? '0' : '') + m;
    if (key > to || months.length >= 36) break;
    months.push({ mes: key, ingresos: 0, egresos: 0, ahorros: 0 });
    m++; if (m > 12) { m = 1; y++; }
  }
  var idx = {};
  months.forEach(function (x) { idx[x.mes] = x; });
  readRows_().forEach(function (r) {
    var x = idx[r.fecha.slice(0, 7)];
    if (!x) return;
    if (r.tipo === 'ingreso') x.ingresos += r.monto;
    else if (r.tipo === 'egreso') x.egresos += r.monto;
    else if (r.tipo === 'ahorro') x.ahorros += r.monto;
  });
  return months;
}

/* ---------- Escritura ---------- */
function withLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) fail_(503, 'Servidor ocupado, intenta de nuevo');
  try { return fn(); } finally { lock.releaseLock(); }
}

function validDate_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  var d = new Date(s + 'T00:00:00Z');
  return !isNaN(d) && d.toISOString().slice(0, 10) === s;
}

// Valida y normaliza los campos editables de un movimiento (comunes a create y update).
function validate_(p) {
  var fecha = String(p.fecha || '');
  if (!validDate_(fecha)) fail_(400, 'Fecha inválida');
  if (TIPOS.indexOf(p.tipo) < 0) fail_(400, 'Tipo inválido');
  if (METODOS.indexOf(p.metodo_pago) < 0) fail_(400, 'Método de pago inválido');
  var titulo = String(p.titulo || '').trim();
  if (!titulo || titulo.length > 100) fail_(400, 'Título vacío o de más de 100 caracteres');
  var monto = Number(p.monto);
  if (!isFinite(monto) || monto <= 0 || monto > 1e12) fail_(400, 'Monto inválido');
  var categoria = p.tipo === 'egreso' ? String(p.categoria || '').trim() : '';
  if (p.tipo === 'egreso' && (!categoria || categoria.length > 60)) fail_(400, 'Categoría obligatoria (máx. 60 caracteres)');
  return { fecha: fecha, tipo: p.tipo, titulo: titulo, monto: monto, metodo_pago: p.metodo_pago, categoria: categoria };
}

function checkId_(p) {
  var id = String(p.id || '');
  if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) fail_(400, 'id inválido');
  return id;
}

function create_(p) {
  var id = checkId_(p);
  var v = validate_(p);
  var moneda = String(p.moneda || 'COP').slice(0, 8);

  return withLock_(function () {
    var sh = sheet_();
    var last = sh.getLastRow();
    if (last >= 2) {
      var ids = sh.getRange(2, 1, last - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        if (String(ids[i][0]) === id) return ok_({ id: id, duplicated: true });
      }
    }
    var creado = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ssXXX");
    var rng = sh.getRange(last + 1, 1, 1, HEADERS.length);
    rng.setNumberFormats([FORMATS]);  // texto: evita que "=..." se interprete como fórmula
    rng.setValues([[id, v.fecha, v.tipo, v.titulo, v.monto, v.metodo_pago, v.categoria, moneda, creado, false]]);
    return ok_({ id: id, duplicated: false });
  });
}

// Edita un movimiento existente. Solo escribe fecha..categoria (columnas 2-7) de la fila con ese id;
// no toca id, moneda, creado_en, anulado ni ninguna otra fila.
function update_(p) {
  var id = checkId_(p);
  var v = validate_(p);
  return withLock_(function () {
    var sh = sheet_();
    var last = sh.getLastRow();
    if (last < 2) fail_(404, 'No encontrado');
    var vals = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][0]) !== id) continue;
      var voided = vals[i][9] === true || String(vals[i][9]).toUpperCase() === 'TRUE';
      if (voided) fail_(404, 'No encontrado');
      var rng = sh.getRange(i + 2, 2, 1, 6);
      rng.setNumberFormats([FORMATS.slice(1, 7)]);  // texto: evita fórmulas
      rng.setValues([[v.fecha, v.tipo, v.titulo, v.monto, v.metodo_pago, v.categoria]]);
      return ok_({ id: id, updated: true });
    }
    fail_(404, 'No encontrado');
  });
}

function void_(p) {
  var id = String(p.id || '');
  return withLock_(function () {
    var sh = sheet_();
    var last = sh.getLastRow();
    if (last < 2) fail_(404, 'No encontrado');
    var ids = sh.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === id) {
        sh.getRange(i + 2, 10).setValue(true);
        return ok_({ id: id, voided: true });
      }
    }
    fail_(404, 'No encontrado');
  });
}
