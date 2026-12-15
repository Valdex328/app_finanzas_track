# Changelog

Cada versión tiene un tag de git (`v1.0`, `v1.1`…). `VERSION` en `apps-script/Code.gs` indica la versión del script desplegado (se ve con `?action=ping`).

## v1.1 — editar y eliminar movimientos
- Botón ✎ en cada movimiento: abre un diálogo para editar todos los campos o eliminarlo (con confirmación).
- Backend: nueva acción `update` (solo reescribe fecha, tipo, título, monto, método y categoría de esa fila; conserva `id`, `moneda`, `creado_en` y `anulado`). La validación de `create` y `update` está compartida (`validate_`).
- Eliminar es borrado lógico (`anulado = TRUE`); las filas no se borran de la hoja.
- Sin cambios en el esquema de la hoja ni en `list`, `range`, `create`, `void`, `ping`.
- Nuevo en `dev/`: mock de Apps Script, servidor local y pruebas (`node dev/test-backend.js`) que verifican que v1.1 responde igual que v1.0 con los datos existentes.
- Edición y borrado requieren conexión (no usan la cola offline).

## v1.0 — primera versión
- Registro de ingresos, egresos y ahorros; resumen mensual; PDF; cola offline; backend en Google Apps Script.
