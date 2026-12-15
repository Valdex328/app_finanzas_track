'use strict';
/**
 * Pruebas del backend (Code.gs) sin Google.
 *   node dev/test-backend.js
 * 1) Regresión: la versión v1.0 (tag de git) y la actual deben responder igual en ping/list/range/create/void
 *    y dejar la hoja idéntica (salvo el sello creado_en y la versión).
 * 2) Nuevo: update y void no tocan nada más que lo esperado.
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execSync } = require('child_process');
const { createBackend } = require('./mock-gas');
const seed = require('./seed');

const root = path.join(__dirname, '..');
const current = fs.readFileSync(path.join(root, 'apps-script', 'Code.gs'), 'utf8');
const v10 = execSync('git show v1.0:apps-script/Code.gs', { cwd: root, encoding: 'utf8', maxBuffer: 1 << 24 });

let passed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log('  ok   ' + name); }
  catch (e) { console.log('  FAIL ' + name + '\n       ' + (e.message || e).split('\n').join('\n       ')); process.exitCode = 1; }
}
const clone = (x) => JSON.parse(JSON.stringify(x));

/* ---------- 1) Regresión v1.0 vs actual ---------- */
console.log('Regresión v1.0 vs actual');
const A = createBackend(v10, seed), B = createBackend(current, seed);
function same(name, fa, fb) {
  test(name, () => {
    const a = fa(A), b = fb ? fb(B) : fa(B);
    if (a.data && a.data.version) { delete a.data.version; delete b.data.version; }
    assert.deepStrictEqual(clone(b), clone(a));
  });
}
same('ping (salvo versión)', (b) => b.get({ action: 'ping' }));
['2026-10', '2026-11', '2026-12', '2027-01'].forEach((m) => same('list ' + m, (b) => b.get({ action: 'list', month: m })));
same('range 2026-09..2027-01', (b) => b.get({ action: 'range', from: '2026-09', to: '2027-01' }));
same('list mes inválido', (b) => b.get({ action: 'list', month: '2026-13' }));
same('token inválido', (b) => b.get({ action: 'list', month: '2026-11', token: 'x' }));
same('acción desconocida', (b) => b.get({ action: 'nope' }));
same('JSON inválido', (b) => b.postRaw('{no es json'));

const nuevo = { id: 'bbbbbbbb-0001-4000-8000-000000000001', fecha: '2026-12-11', tipo: 'egreso', titulo: '  Café  ', monto: 8500, metodo_pago: 'efectivo', categoria: 'Ocio', moneda: 'COP' };
same('create válido', (b) => b.post(Object.assign({ action: 'create' }, nuevo)));
same('create repetido (duplicated)', (b) => b.post(Object.assign({ action: 'create' }, nuevo)));
[
  ['id inválido', { id: 'x' }], ['fecha inválida', { fecha: '2026-02-30' }], ['tipo inválido', { tipo: 'otro' }],
  ['método inválido', { metodo_pago: 'cheque' }], ['título vacío', { titulo: '   ' }], ['título largo', { titulo: 'x'.repeat(101) }],
  ['monto 0', { monto: 0 }], ['monto texto', { monto: 'abc' }], ['egreso sin categoría', { categoria: '' }], ['categoría larga', { categoria: 'c'.repeat(61) }]
].forEach(([n, patch]) => same('create rechaza: ' + n, (b) => b.post(Object.assign({ action: 'create' }, nuevo, { id: 'bbbbbbbb-0002-4000-8000-000000000002' }, patch))));
same('create ingreso ignora categoría', (b) => b.post({ action: 'create', id: 'bbbbbbbb-0003-4000-8000-000000000003', fecha: '2026-12-12', tipo: 'ingreso', titulo: 'Bono =SUMA(1)', monto: 100, metodo_pago: 'debito', categoria: 'Ocio' }));
same('void existente', (b) => b.post({ action: 'void', id: 'aaaaaaaa-0002-4000-8000-000000000002' }));
same('void inexistente', (b) => b.post({ action: 'void', id: 'no-existe-123' }));
same('list tras cambios', (b) => b.get({ action: 'list', month: '2026-12' }));
test('hoja idéntica tras la misma secuencia', () => {
  const norm = (b) => b.snapshot().map((r, i) => (i === 0 ? r : r.map((v, j) => (j === 8 && /^20\d\d-\d\d-\d\dT/.test(v) && !seed.some((s) => s[8] === v) ? 'CREADO' : v))));
  assert.deepStrictEqual(norm(B), norm(A));
});

/* ---------- 2) update / void en la versión actual ---------- */
console.log('update y void (versión actual)');
const ID = 'aaaaaaaa-0002-4000-8000-000000000002';
const rowIdx = (b, id) => b.data.findIndex((r, i) => i > 0 && String(r[0]) === id);

test('ping informa 1.1.1', () => assert.strictEqual(createBackend(current, seed).get({ action: 'ping' }).data.version, '1.1.1'));

test('update cambia solo columnas 2-7 de esa fila', () => {
  const b = createBackend(current, seed);
  const before = b.snapshot(), i = rowIdx(b, 'aaaaaaaa-0008-4000-8000-000000000008');
  const r = b.post({ action: 'update', id: 'aaaaaaaa-0008-4000-8000-000000000008', fecha: '2026-12-09', tipo: 'egreso', titulo: ' Cine y palomitas ', monto: 52000.5, metodo_pago: 'debito', categoria: 'Transporte' });
  assert.deepStrictEqual(r, { ok: true, data: { id: 'aaaaaaaa-0008-4000-8000-000000000008', updated: true } });
  const after = b.snapshot();
  after.forEach((row, ri) => row.forEach((v, ci) => {
    const changed = ri === i && ci >= 1 && ci <= 6; // columnas 2-7 de la hoja = índices 1..6
    if (!changed) assert.strictEqual(v, before[ri][ci], 'celda (' + ri + ',' + ci + ') cambió');
  }));
  assert.deepStrictEqual(after[i].slice(1, 7), ['2026-12-09', 'egreso', 'Cine y palomitas', 52000.5, 'debito', 'Transporte']);
  assert.strictEqual(after[i][8], before[i][8], 'creado_en intacto');
  assert.strictEqual(after[i][7], 'COP'); assert.strictEqual(after[i][9], false);
});

test('update refleja el cambio en list y range', () => {
  const b = createBackend(current, seed);
  b.post({ action: 'update', id: ID, fecha: '2026-12-03', tipo: 'ingreso', titulo: 'Reembolso', monto: 1000, metodo_pago: 'debito' });
  assert.ok(b.get({ action: 'list', month: '2026-12' }).data.rows.some((r) => r.id === ID && r.tipo === 'ingreso' && r.categoria === ''));
  assert.ok(!b.get({ action: 'list', month: '2026-11' }).data.rows.some((r) => r.id === ID), 'salió de noviembre');
});

test('update de egreso a ingreso limpia la categoría', () => {
  const b = createBackend(current, seed);
  b.post({ action: 'update', id: ID, fecha: '2026-11-05', tipo: 'ingreso', titulo: 'x', monto: 5, metodo_pago: 'efectivo', categoria: 'Ocio' });
  assert.strictEqual(b.data[rowIdx(b, ID)][6], '');
});

test('update de fila con fecha tipo Date funciona', () => {
  const b = createBackend(current, seed), id = 'aaaaaaaa-0005-4000-8000-000000000005';
  b.post({ action: 'update', id, fecha: '2026-12-01', tipo: 'egreso', titulo: 'Arriendo diciembre', monto: 1250000, metodo_pago: 'debito', categoria: 'Vivienda' });
  assert.strictEqual(b.data[rowIdx(b, id)][1], '2026-12-01');
});

const base = { action: 'update', id: ID, fecha: '2026-11-05', tipo: 'egreso', titulo: 't', monto: 10, metodo_pago: 'debito', categoria: 'Ocio' };
[['id inválido', { id: 'x' }], ['fecha inválida', { fecha: '2026-02-30' }], ['tipo inválido', { tipo: 'otro' }], ['método inválido', { metodo_pago: 'x' }],
 ['título vacío', { titulo: ' ' }], ['monto negativo', { monto: -1 }], ['egreso sin categoría', { categoria: '' }]].forEach(([n, patch]) => {
  test('update rechaza (400) y no escribe: ' + n, () => {
    const b = createBackend(current, seed), before = b.snapshot();
    const r = b.post(Object.assign({}, base, patch));
    assert.strictEqual(r.ok, false); assert.strictEqual(r.code, 400);
    assert.deepStrictEqual(b.snapshot(), before);
  });
});

test('update de id inexistente → 404 sin cambios', () => {
  const b = createBackend(current, seed), before = b.snapshot();
  const r = b.post(Object.assign({}, base, { id: 'no-existe-12345' }));
  assert.strictEqual(r.code, 404); assert.deepStrictEqual(b.snapshot(), before);
});

test('update de fila anulada (booleano y texto TRUE) → 404', () => {
  const b = createBackend(current, seed), before = b.snapshot();
  assert.strictEqual(b.post(Object.assign({}, base, { id: 'aaaaaaaa-0004-4000-8000-000000000004' })).code, 404);
  assert.strictEqual(b.post(Object.assign({}, base, { id: 'aaaaaaaa-0007-4000-8000-000000000007' })).code, 404);
  assert.deepStrictEqual(b.snapshot(), before);
});

test('update sin token → 401 sin cambios', () => {
  const b = createBackend(current, seed), before = b.snapshot();
  assert.strictEqual(b.post(base, false).code, 401); assert.deepStrictEqual(b.snapshot(), before);
});

test('update con lock ocupado → 503', () => {
  const b = createBackend(current, seed);
  b.ctx.LockService.getScriptLock().tryLock();
  assert.strictEqual(b.post(base).code, 503);
});

test('update guarda "=fórmula" como texto', () => {
  const b = createBackend(current, seed);
  b.post(Object.assign({}, base, { titulo: '=HYPERLINK("x")' }));
  assert.strictEqual(b.data[rowIdx(b, ID)][3], '=HYPERLINK("x")');
  assert.strictEqual(b.formats[rowIdx(b, ID)][3], '@');
});

test('void solo marca anulado en esa fila; no borra filas', () => {
  const b = createBackend(current, seed), before = b.snapshot(), n = before.length;
  assert.deepStrictEqual(b.post({ action: 'void', id: ID }), { ok: true, data: { id: ID, voided: true } });
  const after = b.snapshot(), i = rowIdx(b, ID);
  assert.strictEqual(after.length, n);
  after.forEach((row, ri) => row.forEach((v, ci) => { if (!(ri === i && ci === 9)) assert.strictEqual(v, before[ri][ci]); }));
  assert.strictEqual(after[i][9], true);
  assert.ok(!b.get({ action: 'list', month: '2026-11' }).data.rows.some((r) => r.id === ID));
});

test('create guarda un título que empieza por "=" como texto', () => {
  const b = createBackend(current, seed);
  const id = 'cccccccc-0001-4000-8000-000000000001';
  assert.strictEqual(b.post({ action: 'create', id, fecha: '2026-12-12', tipo: 'ingreso', titulo: '=HYPERLINK("x")', monto: 1, metodo_pago: 'debito' }).ok, true);
  const i = rowIdx(b, id);
  assert.strictEqual(b.data[i][3], '=HYPERLINK("x")'); assert.strictEqual(b.formats[i][3], '@');
});

test('void con id vacío o mal formado → 400 y no toca filas (ni las que no tienen id)', () => {
  const sinId = ['', '2026-12-01', 'egreso', 'Fila sin id', 5, 'debito', 'Ocio', 'COP', '2026-12-01T10:00:00-05:00', false];
  const b = createBackend(current, seed.concat([sinId])), before = b.snapshot();
  ['', 'x', 'id con espacios!!'].forEach((id) => {
    const r = b.post({ action: 'void', id });
    assert.strictEqual(r.ok, false); assert.strictEqual(r.code, 400);
  });
  assert.strictEqual(b.post({ action: 'void' }).code, 400);
  assert.deepStrictEqual(b.snapshot(), before);
});

test('void es idempotente y luego update → 404', () => {
  const b = createBackend(current, seed);
  b.post({ action: 'void', id: ID });
  assert.strictEqual(b.post({ action: 'void', id: ID }).ok, true);
  assert.strictEqual(b.post(base).code, 404);
});

test('create con id de una fila anulada sigue siendo duplicado (no la revive)', () => {
  const b = createBackend(current, seed);
  b.post({ action: 'void', id: ID });
  const r = b.post(Object.assign({ moneda: 'COP' }, base, { action: 'create' }));
  assert.strictEqual(r.data.duplicated, true);
});

console.log('\n' + passed + ' pruebas OK' + (process.exitCode ? ' — HAY FALLOS' : ''));
