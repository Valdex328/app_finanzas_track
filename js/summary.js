(function () {
  'use strict';
  var C = window.APP_CONFIG;
  window.FP = window.FP || {};

  function totals(rows) {
    var t = { ingreso: 0, egreso: 0, ahorro: 0 };
    rows.forEach(function (r) { if (r.tipo in t) t[r.tipo] += r.monto; });
    return t;
  }

  function balance(t) {
    return t.ingreso - t.egreso - (C.BALANCE_INCLUDES_SAVINGS ? t.ahorro : 0);
  }

  // Egresos agrupados por categoría, de mayor a menor
  function byCategory(rows) {
    var m = {};
    rows.forEach(function (r) {
      if (r.tipo !== 'egreso') return;
      var k = r.categoria || 'Sin categoría';
      m[k] = (m[k] || 0) + r.monto;
    });
    return Object.keys(m).map(function (k) { return { name: k, total: m[k] }; })
      .sort(function (a, b) { return b.total - a.total; });
  }

  function byMethod(rows) {
    var m = {};
    rows.forEach(function (r) {
      if (r.tipo !== 'egreso') return;
      m[r.metodo_pago] = (m[r.metodo_pago] || 0) + r.monto;
    });
    return m;
  }

  FP.summary = { totals: totals, balance: balance, byCategory: byCategory, byMethod: byMethod };
})();
