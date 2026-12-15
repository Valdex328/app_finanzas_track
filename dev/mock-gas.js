'use strict';
/**
 * Mock de Google Apps Script para probar apps-script/Code.gs en Node, sin Google.
 * Uso: const b = createBackend(codeSource, seedRows); b.get({...}); b.post({...}); b.data
 */
const vm = require('vm');

const HEADERS = ['id', 'fecha', 'tipo', 'titulo', 'monto', 'metodo_pago', 'categoria', 'moneda', 'creado_en', 'anulado'];
const TZ_OFFSET_MIN = -5 * 60; // America/Bogota (sin horario de verano)

function pad(n, w) { return String(n).padStart(w || 2, '0'); }

// Formatea soportando solo los patrones que usa Code.gs, en America/Bogota.
function formatDate(d, tz, fmt) {
  const s = new Date(d.getTime() + TZ_OFFSET_MIN * 60000);
  const map = {
    yyyy: pad(s.getUTCFullYear(), 4), MM: pad(s.getUTCMonth() + 1), dd: pad(s.getUTCDate()),
    HH: pad(s.getUTCHours()), mm: pad(s.getUTCMinutes()), ss: pad(s.getUTCSeconds()), XXX: '-05:00'
  };
  return fmt.replace(/'([^']*)'|yyyy|MM|dd|HH|mm|ss|XXX/g, (m, lit) => (lit !== undefined ? lit : map[m]));
}

/** seedRows: arreglo de filas (sin encabezado). Puede contener Date creados con ctx.Date (ver helper makeDate). */
function createBackend(codeSource, seedRows, opts) {
  opts = opts || {};
  const token = opts.token || 'TOKEN_DE_PRUEBA';
  // data[0] = encabezados; el resto, filas. formats[r][c] = formato de número.
  const data = [HEADERS.slice()];
  const formats = [HEADERS.map(() => 'General')];
  const props = { API_TOKEN: token };
  let locked = false;

  const ctx = vm.createContext({});
  const CtxDate = vm.runInContext('Date', ctx);
  const makeDate = (iso) => new CtxDate(iso);
  (seedRows || []).forEach((r) => {
    data.push(r.map((v) => (typeof v === 'object' && v && v.__date ? makeDate(v.__date) : v)));
    formats.push(['@', '@', '@', '@', '#,##0.##', '@', '@', '@', '@', 'General']);
  });

  function range(r, c, nr, nc) {
    return {
      getValues() {
        const out = [];
        for (let i = 0; i < nr; i++) {
          const row = [];
          for (let j = 0; j < nc; j++) { const v = (data[r - 1 + i] || [])[c - 1 + j]; row.push(v === undefined ? '' : v); }
          out.push(row);
        }
        return out;
      },
      setValues(vals) {
        for (let i = 0; i < nr; i++) {
          while (data.length <= r - 1 + i) { data.push(HEADERS.map(() => '')); formats.push(HEADERS.map(() => 'General')); }
          for (let j = 0; j < nc; j++) {
            let v = vals[i][j];
            // Como Sheets: en una celda con formato texto ('@') todo se guarda como texto.
            if (formats[r - 1 + i][c - 1 + j] === '@' && typeof v !== 'string') v = String(v);
            data[r - 1 + i][c - 1 + j] = v;
          }
        }
        return this;
      },
      setValue(v) { return this.setValues([[v]]); },
      setNumberFormats(f) {
        for (let i = 0; i < nr; i++) {
          while (formats.length <= r - 1 + i) { formats.push(HEADERS.map(() => 'General')); }
          for (let j = 0; j < nc; j++) formats[r - 1 + i][c - 1 + j] = f[i][j];
        }
        return this;
      },
      setNumberFormat(f) { for (let i = 0; i < nr; i++) for (let j = 0; j < nc; j++) formats[r - 1 + i][c - 1 + j] = f; return this; },
      setFontWeight() { return this; }
    };
  }
  const sheet = {
    getLastRow: () => data.length,
    getMaxRows: () => data.length + 100,
    setFrozenRows() {},
    getRange: (r, c, nr, nc) => range(r, c, nr || 1, nc || 1)
  };

  Object.assign(ctx, {
    SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet, insertSheet: () => sheet }) },
    PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => { if (locked) return false; locked = true; return true; }, releaseLock: () => { locked = false; } }) },
    Utilities: { formatDate, getUuid: () => '00000000-0000-4000-8000-000000000000' },
    Session: { getScriptTimeZone: () => 'America/Bogota' },
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (s) => ({ s, setMimeType() { return this; } })
    },
    Logger: { log() {} }
  });
  vm.runInContext(codeSource, ctx);

  const parse = (o) => JSON.parse(o.s);
  return {
    token, data, formats, ctx,
    get: (params) => parse(ctx.doGet({ parameter: Object.assign({ token }, params) })),
    post: (body, withToken) => parse(ctx.doPost({ postData: { contents: JSON.stringify(withToken === false ? body : Object.assign({ token }, body)) } })),
    postRaw: (raw) => parse(ctx.doPost({ postData: { contents: raw } })),
    snapshot: () => data.map((r) => r.map((v) => (v instanceof CtxDate ? 'DATE:' + v.toISOString() : v)))
  };
}

module.exports = { createBackend, HEADERS };
