(function () {
  'use strict';
  var C = window.APP_CONFIG;
  window.FP = window.FP || {};

  var nf = new Intl.NumberFormat(C.LOCALE, {
    style: 'currency', currency: C.CURRENCY,
    maximumFractionDigits: C.CURRENCY === 'COP' ? 0 : 2
  });

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function addMonths(ym, n) {
    var p = ym.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1 + n, 1));
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1);
  }

  function monthName(ym, style) {
    var p = ym.split('-').map(Number);
    return new Intl.DateTimeFormat(C.LOCALE, { month: style || 'long', year: style === 'short' ? '2-digit' : 'numeric', timeZone: 'UTC' })
      .format(new Date(Date.UTC(p[0], p[1] - 1, 1)));
  }

  // Acepta "1.250.000", "1250000", "1,250,000.50", "1250,5"
  function parseAmount(str) {
    var s = String(str).replace(/[^\d.,]/g, '');
    if (!s) return NaN;
    var dot = s.indexOf('.') >= 0, comma = s.indexOf(',') >= 0;
    if (dot && comma) {
      var dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
      var th = dec === '.' ? ',' : '.';
      s = s.split(th).join('').replace(dec, '.');
    } else if (dot) {
      if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    } else if (comma) {
      s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
    }
    return Number(s);
  }

  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }

  FP.format = {
    money: function (n) { return nf.format(n); },
    today: function () {
      return new Intl.DateTimeFormat('en-CA', { timeZone: C.TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    },
    currentMonth: function () { return FP.format.today().slice(0, 7); },
    addMonths: addMonths,
    monthName: monthName,
    parseAmount: parseAmount,
    uuid: uuid,
    tipoLabel: { ingreso: 'Ingreso', egreso: 'Egreso', ahorro: 'Ahorro' },
    metodoLabel: { debito: 'Débito', credito: 'Crédito', efectivo: 'Efectivo' }
  };
})();
