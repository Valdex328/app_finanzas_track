# app_finanzas_track — contexto para Claude Code

App web personal para registrar **ingresos, egresos y ahorros**. Frontend estático (HTML/JS vanilla) en GitHub Pages; datos en **Google Sheets** a través de un **Google Apps Script** (Web App) que actúa como API. UI y textos en español.

- Repo: `github.com/valdex328/app_finanzas_track` (rama `main`, `index.html` en la raíz)
- Página: `https://valdex328.github.io/app_finanzas_track/`

## Arquitectura

```
Navegador (GitHub Pages) ──fetch──▶ Apps Script Web App ──▶ Google Sheet privada (hoja "Movimientos")
```
- El frontend no lleva credenciales de Google. Solo guarda la URL `/exec` y un **token** en `localStorage` (`fp.apiUrl`, `fp.token`). `config.js` nunca debe contener el token.
- El script corre como el dueño ("Ejecutar como: Yo", acceso "Cualquier usuario") y rechaza toda petición sin token válido (code 401).
- Gráficos y PDF se generan en el navegador (Chart.js 4 + jsPDF 2, incluidos en `js/vendor/`, sin CDN).

## Estructura

```
index.html · config.js · css/styles.css
js/format.js    Intl (moneda/fechas), parseAmount (acepta "1.250.000"), uuid
js/api.js       fetch a Apps Script, timeout 15 s, reintentos solo en error de red, cola offline (localStorage 'fp.queue')
js/summary.js   totales, balance, egresos por categoría/método (funciones puras)
js/pdf.js       Chart.js en canvas fuera de pantalla → jsPDF (2 páginas A4)
js/app.js       formulario, render, navegación de meses, editar/eliminar (diálogo ✎), configuración ⚙, PDF
js/vendor/      chart.umd.min.js, jspdf.umd.min.js
apps-script/    Code.gs, appsscript.json (timeZone America/Bogota)
dev/            mock-gas.js (Apps Script simulado), mock-server.js (app + /exec local), seed.js, test-backend.js
README.md       guía de configuración (dueño y terceros)
```
Convenciones: scripts clásicos (sin módulos ES, funcionan abriendo el HTML), cada archivo es un IIFE que cuelga de `window.FP`; DOM con `textContent` (nunca `innerHTML` con datos del usuario); sin build ni dependencias de npm.

## Datos — hoja `Movimientos` (fila 1 = encabezados)

`id | fecha | tipo | titulo | monto | metodo_pago | categoria | moneda | creado_en | anulado`

| Campo | Regla |
|---|---|
| id | UUID v4 generado por el cliente (idempotencia) |
| fecha | texto `yyyy-MM-dd` (columna con formato texto, evita desfase de zona horaria) |
| tipo | `ingreso` \| `egreso` \| `ahorro` |
| titulo | 1–100 caracteres |
| monto | número > 0 y ≤ 1e12 (la app trabaja con hasta 2 decimales) |
| metodo_pago | `debito` \| `credito` \| `efectivo` |
| categoria | obligatoria solo en egresos (≤60); vacía en los demás |
| anulado | `TRUE` = borrado lógico (se ignora al leer) |

## API (Apps Script, siempre HTTP 200; el estado va en el JSON `{ok, data|error, code}`)

| Método | action | Parámetros | Respuesta |
|---|---|---|---|
| GET | `ping` | token | `{version, tz}` |
| GET | `list` | token, month=`yyyy-MM` | `{rows:[...]}` |
| GET | `range` | token, from, to (meses) | `{months:[{mes, ingresos, egresos, ahorros}]}` (máx. 36) |
| POST | `create` | token + campos del movimiento | `{id, duplicated}` |
| POST | `update` | token, id + campos del movimiento (sin moneda) | `{id, updated}` (solo reescribe fecha..categoria; 404 si no existe o está anulado) |
| POST | `void` | token, id | `{id, voided}` (borrado lógico, idempotente; 400 si el id es inválido) |

Códigos: 400 validación, 401 token, 404 no encontrado, 503 lock ocupado, 500 otros. `setup()` crea la hoja, formatos y genera el token (`API_TOKEN` en Script Properties; se muestra en el registro).

## Decisiones clave (no romper)

- **CORS:** los POST usan `Content-Type: text/plain;charset=utf-8` con cuerpo JSON y `redirect:'follow'`, sin cabeceras propias → no hay preflight (Apps Script no responde OPTIONS).
- **Zona horaria:** la fecha por defecto se calcula con `Intl.DateTimeFormat('en-CA',{timeZone})`, nunca con `toISOString()`. El filtro de mes compara el prefijo `yyyy-MM` del texto.
- **Idempotencia:** el servidor busca el `id` bajo `LockService` antes de escribir; por eso reintentos y cola offline no duplican.
- **Inyección de fórmulas:** las celdas de la fila nueva se escriben con formato texto (`@`).
- **Balance:** `ingresos − egresos − ahorros` si `BALANCE_INCLUDES_SAVINGS` (true por defecto); la diferencia del PDF es `ingresos − egresos`.
- **Offline:** ante error de red el movimiento va a la cola y se reenvía al evento `online`, al abrir la app o desde el badge "N pendientes". Los rechazados por validación (400) se descartan.
- **PDF:** jsPDF usa Latin-1; `pdf.js` limpia emojis y espacios especiales. Evitar emojis en categorías. Los canvas se dibujan fuera de pantalla porque Chart.js no renderiza con `display:none`.
- La lista de categorías vive en `config.js` (`EXPENSE_CATEGORIES`); el servidor solo exige texto no vacío.

## Configuración (`config.js`)

`API_URL` (opcional, mejor vía ⚙), `APP_TITLE`, `CURRENCY` (COP), `LOCALE` (es-CO), `TIMEZONE` (America/Bogota), `EXPENSE_CATEGORIES`, `BALANCE_INCLUDES_SAVINGS`, `PDF_MONTHS_BACK` (6).

## Despliegue

1. Hoja nueva → Extensiones → Apps Script → pegar `Code.gs` y `appsscript.json` → ejecutar `setup()` → copiar el token del registro.
2. Implementar como Web App (Yo / Cualquier usuario) → URL `/exec`. Probar `URL?action=ping&token=TOKEN`. Para cambios: *Administrar implementaciones → Editar → Nueva versión* (la URL se conserva).
3. Repo público → Settings → Pages → `main` / root.
4. En la página: ⚙ → pegar URL y token → Probar conexión → Guardar (por navegador).
Para otra persona: fork o plantilla, con su propia hoja, script y token.

## Probar en local

- Rápido: `node dev/test-backend.js` (regresión del backend contra el tag v1.0 y pruebas de update/void) y `node dev/mock-server.js` (frontend + API simulada en :8787; en ⚙ usar `http://localhost:8787/exec` y token `TOKEN_DE_PRUEBA`).
- Frontend solo: `python3 -m http.server 8080` en la raíz del repo.
- El mock (`dev/mock-gas.js`) carga `Code.gs` en Node (`vm`) con mocks de `SpreadsheetApp`, `PropertiesService`, `LockService`, `Utilities`, `Session` y `ContentService`; imita que las celdas con formato `@` guardan texto.
- Antes de cambiar el backend: ejecutar `node dev/test-backend.js`; compara el comportamiento contra el tag `v1.0` para no romper datos existentes.

## Estado

- **v1.0** (tag `v1.0`): crear/listar movimientos, resumen, PDF, cola offline. Verificada por el usuario contra su hoja real y GitHub Pages funcionando.
- **v1.1** (tag `v1.1`): editar (✎ → diálogo) y eliminar (borrado lógico) movimientos; acción `update` en el backend; mock y pruebas en `dev/`. Probada contra el mock; pendiente de verificar en la hoja real tras desplegar el script.
- **v1.1.1** (tag `v1.1.1`): correcciones tras la revisión de código (ver `CHANGELOG.md`). Requiere publicar el script otra vez (Nueva versión) para que `void` valide el id; `ping` debe decir `1.1.1`.
- Versiones: ver `CHANGELOG.md`. Cada versión lleva un tag git; `VERSION` en `Code.gs` debe coincidir (se ve en `ping`).

## Pendientes / ideas

- Verificar el flujo real: `setup()`, despliegue, `ping`, crear movimiento, PDF.
- Edición/borrado sin conexión (hoy `update`/`void` no pasan por la cola offline).
- Poder editar/descartar movimientos aún pendientes de envío.
- Opcional: columna `editado_en` (implica migrar la hoja existente).
- Aviso suave de posible duplicado (misma fecha, monto y título).
- Opcional: limitar frecuencia de peticiones con `CacheService`; cachear el resumen si la hoja supera ~10k filas.
- Limitación aceptada: el token queda visible en las DevTools del propio dispositivo y viaja en la URL de las lecturas (GET). Para algo más robusto habría que migrar a OAuth/Google Identity.
