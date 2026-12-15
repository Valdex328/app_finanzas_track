# Changelog

Cada versión tiene un tag de git (`v1.0`, `v1.1`…). `VERSION` en `apps-script/Code.gs` indica la versión del script desplegado (se ve con `?action=ping`).

## v1.1.1 — correcciones tras la revisión de código
- Eliminar: ya no se confirma con un doble clic; hay que esperar ~0,7 s tras el primer clic.
- Cambiar de mes vacía la lista y muestra "Cargando…" o "No se pudo cargar este mes."; ya no quedan visibles (ni editables) filas del mes anterior.
- Una carga en vuelo ya no repone una fila recién editada o eliminada.
- Editar: si el movimiento no tiene categoría, el selector muestra "Elige…" en vez de asignar la primera; se valida el método de pago; si el diálogo se cierra mientras se guarda y falla, el error se muestra como aviso.
- Backend: `void` valida el `id` (400 si es vacío o mal formado). `VERSION` = 1.1.1.
- Pruebas: corregido el test de columnas de `update` y agregados tests de `void` con id inválido y de títulos que empiezan por "=". `dev/mock-server.js` solo escucha en 127.0.0.1 y solo sirve los archivos del frontend.
- Comentarios y documentación alineados con el código.

## v1.1 — editar y eliminar movimientos
- Botón ✎ en cada movimiento: abre un diálogo para editar todos los campos o eliminarlo (con confirmación).
- Backend: nueva acción `update` (solo reescribe fecha, tipo, título, monto, método y categoría de esa fila; conserva `id`, `moneda`, `creado_en` y `anulado`). La validación de `create` y `update` está compartida (`validate_`).
- Eliminar es borrado lógico (`anulado = TRUE`); las filas no se borran de la hoja.
- Sin cambios en el esquema de la hoja ni en `list`, `range`, `create`, `void`, `ping`.
- Nuevo en `dev/`: mock de Apps Script, servidor local y pruebas (`node dev/test-backend.js`) que verifican que v1.1 responde igual que v1.0 con los datos existentes.
- Edición y borrado requieren conexión (no usan la cola offline).

## v1.0 — primera versión
- Registro de ingresos, egresos y ahorros; resumen mensual; PDF; cola offline; backend en Google Apps Script.
