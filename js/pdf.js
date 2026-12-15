(function () {
  'use strict';
  var C = window.APP_CONFIG;
  window.FP = window.FP || {};

  var PALETTE = ['#2a6f97', '#e07a5f', '#81b29a', '#f2cc8f', '#6d597a', '#b56576', '#48a9a6', '#8d99ae', '#d4a373', '#355070', '#a3a3a3'];
  var GREEN = '#2e7d4f', RED = '#c0392b', BLUE = '#2a6f97', PURPLE = '#6d597a';

  // jsPDF (fuente estándar) solo admite Latin-1: se limpian espacios especiales y emojis
  function clean(s) { return String(s).replace(/[  ]/g, ' ').replace(/[^\x20-\xFF]/g, ''); }
  function money(n) { return clean(FP.format.money(n)); }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function rgb(hex) { return [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16); }); }
  function color(doc, hex) { var c = rgb(hex); doc.setTextColor(c[0], c[1], c[2]); }
  function pct(n) { return n.toLocaleString(C.LOCALE, { maximumFractionDigits: 1 }) + '%'; }

  var whiteBg = {
    id: 'whiteBg',
    beforeDraw: function (ch) {
      var c = ch.ctx; c.save(); c.globalCompositeOperation = 'destination-over';
      c.fillStyle = '#fff'; c.fillRect(0, 0, ch.width, ch.height); c.restore();
    }
  };

  // Chart.js no dibuja en canvas con display:none: se usa un contenedor fuera de pantalla
  function chartImage(config, w, h) {
    var stage = document.createElement('div');
    stage.className = 'pdf-stage';
    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h; canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    stage.appendChild(canvas); document.body.appendChild(stage);
    config.options = Object.assign({ responsive: false, animation: false, devicePixelRatio: 2 }, config.options);
    config.plugins = [whiteBg];
    var chart = new Chart(canvas, config);
    var img = canvas.toDataURL('image/png');
    chart.destroy(); stage.remove();
    return img;
  }

  function topN(list, n) {
    if (list.length <= n) return list;
    var rest = list.slice(n).reduce(function (a, x) { return a + x.total; }, 0);
    return list.slice(0, n).concat([{ name: 'Otras', total: rest }]);
  }

  function table(doc, x, y, cols, rows) {
    var M = 15;
    function header(yy) {
      doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(107, 119, 133);
      var cx = x;
      cols.forEach(function (c) { doc.text(c.label, c.align === 'right' ? cx + c.w : cx, yy, { align: c.align || 'left' }); cx += c.w; });
      doc.setDrawColor(221, 227, 234); doc.line(x, yy + 1.8, cx, yy + 1.8);
      doc.setFont('helvetica', 'normal');
    }
    header(y); y += 6.5;
    rows.forEach(function (r) {
      if (y > 280) { doc.addPage(); y = M + 4; header(y); y += 6.5; }
      var cx = x; doc.setFontSize(10);
      cols.forEach(function (c, i) {
        var cell = r[i];
        color(doc, cell.color || '#1c2530');
        doc.text(clean(cell.text), c.align === 'right' ? cx + c.w : cx, y, { align: c.align || 'left' });
        cx += c.w;
      });
      y += 6;
    });
    return y;
  }

  async function generate(o) {
    if (!window.jspdf || !window.Chart) throw new Error('No se cargaron las librerías de PDF/gráficos.');
    var doc = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    var W = 210, M = 15, y = M;
    var rows = o.rows, t = FP.summary.totals(rows), bal = FP.summary.balance(t);
    var title = cap(FP.format.monthName(o.month));

    /* ---- Página 1: totales + egresos por categoría ---- */
    doc.setFont('helvetica', 'bold'); doc.setFontSize(20); doc.setTextColor(28, 37, 48);
    doc.text('Resumen financiero', M, y + 6);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(107, 119, 133);
    doc.text(clean(title) + '  |  Generado el ' + FP.format.today(), M, y + 13);
    y += 22;

    var boxes = [['Ingresos', t.ingreso, GREEN], ['Egresos', t.egreso, RED], ['Ahorros', t.ahorro, PURPLE], ['Balance', bal, bal < 0 ? RED : BLUE]];
    var bw = (W - 2 * M - 12) / 4;
    boxes.forEach(function (b, i) {
      var x = M + i * (bw + 4);
      doc.setDrawColor(221, 227, 234); doc.roundedRect(x, y, bw, 20, 2, 2, 'S');
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(107, 119, 133); doc.text(b[0], x + 3, y + 6);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(11); color(doc, b[2]); doc.text(money(b[1]), x + 3, y + 14);
    });
    y += 27;

    var met = FP.summary.byMethod(rows), ml = FP.format.metodoLabel;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(107, 119, 133);
    doc.text('Egresos por método: ' + ['debito', 'credito', 'efectivo'].map(function (k) { return clean(ml[k]) + ' ' + money(met[k] || 0); }).join('   |   '), M, y);
    y += 9;

    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(28, 37, 48);
    doc.text('Egresos por categoría', M, y); y += 4;

    var cats = topN(FP.summary.byCategory(rows), 10);
    if (!cats.length) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(10); doc.setTextColor(107, 119, 133);
      doc.text('Sin egresos en este mes.', M, y + 8); y += 14;
    } else {
      var img = chartImage({
        type: 'doughnut',
        data: { labels: cats.map(function (c) { return c.name; }), datasets: [{ data: cats.map(function (c) { return c.total; }), backgroundColor: PALETTE, borderColor: '#fff', borderWidth: 2 }] },
        options: { plugins: { legend: { position: 'right', labels: { font: { size: 13 } } } } }
      }, 640, 320);
      doc.addImage(img, 'PNG', M, y, W - 2 * M, (W - 2 * M) / 2);
      y += (W - 2 * M) / 2 + 6;
      var sum = cats.reduce(function (a, c) { return a + c.total; }, 0);
      y = table(doc, M, y, [{ label: 'Categoría', w: 90 }, { label: 'Monto', w: 55, align: 'right' }, { label: '%', w: 35, align: 'right' }],
        cats.map(function (c) { return [{ text: c.name }, { text: money(c.total) }, { text: pct(c.total / sum * 100) }]; }));
    }

    /* ---- Página 2: ingresos vs egresos por mes ---- */
    doc.addPage(); y = M;
    doc.setFont('helvetica', 'bold'); doc.setFontSize(13); doc.setTextColor(28, 37, 48);
    doc.text('Ingresos vs. egresos por mes', M, y + 4); y += 8;
    var months = o.range;
    var compact = new Intl.NumberFormat(C.LOCALE, { notation: 'compact' });
    var img2 = chartImage({
      type: 'bar',
      data: {
        labels: months.map(function (m) { return cap(FP.format.monthName(m.mes, 'short')); }),
        datasets: [
          { label: 'Ingresos', data: months.map(function (m) { return m.ingresos; }), backgroundColor: GREEN },
          { label: 'Egresos', data: months.map(function (m) { return m.egresos; }), backgroundColor: RED },
          { type: 'line', label: 'Diferencia (ingresos − egresos)', data: months.map(function (m) { return m.ingresos - m.egresos; }), borderColor: BLUE, backgroundColor: BLUE, borderWidth: 3, pointRadius: 4, tension: 0 }
        ]
      },
      options: { plugins: { legend: { position: 'bottom', labels: { font: { size: 13 } } } }, scales: { y: { ticks: { callback: function (v) { return compact.format(v); } } } } }
    }, 640, 320);
    doc.addImage(img2, 'PNG', M, y, W - 2 * M, (W - 2 * M) / 2);
    y += (W - 2 * M) / 2 + 8;

    table(doc, M, y,
      [{ label: 'Mes', w: 40 }, { label: 'Ingresos', w: 35, align: 'right' }, { label: 'Egresos', w: 35, align: 'right' }, { label: 'Ahorros', w: 35, align: 'right' }, { label: 'Diferencia', w: 35, align: 'right' }],
      months.map(function (m) {
        var d = m.ingresos - m.egresos;
        return [{ text: cap(FP.format.monthName(m.mes)) }, { text: money(m.ingresos) }, { text: money(m.egresos) }, { text: money(m.ahorros) }, { text: money(d), color: d < 0 ? RED : GREEN }];
      }));

    doc.save('resumen-finanzas-' + o.month + '.pdf');
  }

  FP.pdf = { generate: generate };
})();
