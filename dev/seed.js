'use strict';
// Datos de ejemplo con el formato real de la hoja "Movimientos" (sin encabezado).
// { __date: ISO } se convierte en un objeto Date, como cuando Sheets reinterpreta una fecha.
const C = 'COP';
module.exports = [
  ['aaaaaaaa-0001-4000-8000-000000000001', '2026-11-03', 'ingreso', 'Salario noviembre', 4500000, 'debito', '', C, '2026-11-03T08:00:00-05:00', false],
  ['aaaaaaaa-0002-4000-8000-000000000002', '2026-11-05', 'egreso', 'Mercado semanal', 187450.5, 'credito', 'Alimentación', C, '2026-11-05T19:10:00-05:00', false],
  ['aaaaaaaa-0003-4000-8000-000000000003', '2026-11-09', 'ahorro', 'Fondo de emergencia', 500000, 'debito', '', C, '2026-11-09T09:00:00-05:00', false],
  ['aaaaaaaa-0004-4000-8000-000000000004', '2026-11-12', 'egreso', 'Cena (anulada)', 90000, 'efectivo', 'Ocio', C, '2026-11-12T21:00:00-05:00', true],
  ['aaaaaaaa-0005-4000-8000-000000000005', { __date: '2026-12-01T05:00:00Z' }, 'egreso', 'Arriendo', 1200000, 'debito', 'Vivienda', C, '2026-12-01T07:00:00-05:00', false],
  ['aaaaaaaa-0006-4000-8000-000000000006', '2026-12-02', 'ingreso', 'Venta usada', 350000, 'efectivo', '', C, '2026-12-02T12:00:00-05:00', false],
  ['aaaaaaaa-0007-4000-8000-000000000007', '2026-12-08', 'egreso', 'Transporte (anulado texto)', 12000, 'efectivo', 'Transporte', C, '2026-12-08T07:30:00-05:00', 'TRUE'],
  ['aaaaaaaa-0008-4000-8000-000000000008', '2026-12-10', 'egreso', 'Cine', 38000.75, 'credito', 'Ocio', C, '2026-12-10T20:00:00-05:00', false]
];
