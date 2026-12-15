# Mis finanzas — registro personal de ingresos, egresos y ahorros

Página web estática (HTML/JS, sin build) que guarda los movimientos en **tu propia hoja de Google Sheets** a través de un pequeño script de Google Apps Script, y se publica gratis en **GitHub Pages**.

- Registra ingresos, egresos y ahorros con título, monto, fecha, método de pago (débito, crédito, efectivo) y categoría (egresos).
- Resumen del mes (ingresos, egresos, ahorros, balance) y lista de movimientos, con navegación entre meses.
- PDF con gráfico de egresos por categoría y comparación mensual ingresos vs. egresos (con la diferencia).
- Editar (botón ✎) y eliminar movimientos desde un diálogo; eliminar es un borrado lógico (la fila queda en la hoja como anulada).
- Si no hay internet, el movimiento queda en cola y se envía solo al volver la conexión.

```
Navegador (GitHub Pages) ──fetch──▶ Apps Script (Web App) ──▶ Tu Google Sheet (privada)
```

Tu hoja **no se comparte con nadie**: el script corre con tu cuenta y solo responde a quien tenga tu **token** (clave secreta).

---

## Configuración paso a paso

> Estos pasos sirven igual para el dueño del proyecto y para cualquier persona que quiera su propia copia. Cada persona usa **su** hoja, **su** script y **su** token.

### 1. Crear la hoja y el script (≈5 min)

1. Entra a <https://sheets.new> y crea una hoja nueva (ponle el nombre que quieras, ej. "Finanzas").
2. Menú **Extensiones → Apps Script**.
3. Borra el contenido de `Código.gs` y pega todo el contenido de [`apps-script/Code.gs`](apps-script/Code.gs).
4. Menú **Configuración del proyecto** (⚙) → activa **"Mostrar archivo de manifiesto appsscript.json"**. Vuelve al editor, abre `appsscript.json` y reemplaza su contenido por el de [`apps-script/appsscript.json`](apps-script/appsscript.json). Guarda.
5. Selecciona la función **`setup`** en la barra superior y pulsa **Ejecutar**. Acepta los permisos (si aparece "Google no ha verificado esta aplicación": *Avanzado → Ir a … (no seguro)*; es tu propio script).
6. Abre **Ver → Registros de ejecución** y **copia el TOKEN** que aparece. Guárdalo (gestor de contraseñas). `setup()` también creó la hoja `Movimientos` con sus encabezados.

### 2. Publicar el script como Web App

1. **Implementar → Nueva implementación → ⚙ Aplicación web**.
2. *Ejecutar como*: **Yo**. *Quién tiene acceso*: **Cualquier usuario**.
3. **Implementar** y copia la **URL de la aplicación web** (termina en `/exec`).
4. Prueba en el navegador: `TU_URL/exec?action=ping&token=TU_TOKEN` debe responder `{"ok":true,...}`.

> Para cambiar el código del script más adelante: **Implementar → Administrar implementaciones → ✏ Editar → Versión: Nueva versión**. Así la URL **no cambia**. (Si creas una "Nueva implementación", la URL sí cambia.)

### 3. Publicar la página en GitHub Pages

**Si eres el dueño del proyecto** (subes el código por primera vez):

1. Crea un repositorio en GitHub (ej. `finanzas-personales`).
2. Sube el contenido de esta carpeta:
   - Por web: **Add file → Upload files** y arrastra todo (incluida la carpeta `js/vendor`).
   - O por terminal:
     ```bash
     git init -b main
     git add . && git commit -m "Primera versión"
     git remote add origin https://github.com/TU_USUARIO/finanzas-personales.git
     git push -u origin main
     ```

**Si eres otra persona**: haz **Fork** del repositorio (o **Use this template** si el dueño lo marcó como plantilla).

Luego, en tu repositorio: **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**. En ~1 minuto la página queda en `https://TU_USUARIO.github.io/NOMBRE_REPO/`.

### 4. Conectar la página con tu hoja

1. Abre la página y pulsa **⚙ Configuración**.
2. Pega la **URL `/exec`** y el **token**. Pulsa **Probar conexión** y luego **Guardar**.

La URL y el token se guardan **solo en ese navegador** (`localStorage`). Repite este paso en cada dispositivo (celular, computador).

### 5. Personalizar (opcional) — `config.js`

Edita [`config.js`](config.js) en tu repositorio (puedes hacerlo desde la web de GitHub con el ✏):

| Opción | Qué hace |
|---|---|
| `API_URL` | URL `/exec` por defecto. Puede quedar vacía y usarse el panel ⚙ |
| `APP_TITLE` | Título de la página |
| `CURRENCY` / `LOCALE` | Moneda ISO (`COP`, `USD`…) y formato regional (`es-CO`, `en-US`…) |
| `TIMEZONE` | Zona horaria para la fecha por defecto (`America/Bogota`) |
| `EXPENSE_CATEGORIES` | Lista de categorías de egreso (sin emojis: el PDF no los soporta) |
| `BALANCE_INCLUDES_SAVINGS` | `true`: balance = ingresos − egresos − ahorros; `false`: ingresos − egresos |
| `PDF_MONTHS_BACK` | Meses que muestra la gráfica comparativa del PDF |

Si cambias categorías, los movimientos antiguos conservan su categoría original en los resúmenes.

---

## Seguridad y privacidad

- **No subas el token a GitHub.** Nunca lo pongas en `config.js`; solo en ⚙ Configuración (queda en tu navegador).
- El repositorio puede ser público: sin el token, la URL del script no devuelve datos (error 401).
- Límite aceptado: el token es visible en las herramientas de desarrollador de tu propio dispositivo y viaja en la URL de las lecturas. Es adecuado para uso personal; si crees que se filtró, cámbialo (abajo).
- Para **rotar el token**: Apps Script → ⚙ Configuración del proyecto → *Propiedades del script* → edita `API_TOKEN` y vuelve a ponerlo en ⚙ Configuración de la página.
- Las gráficas y el PDF se generan en tu navegador; ningún dato va a terceros. Las librerías (Chart.js y jsPDF) están incluidas en `js/vendor/`.

## Solución de problemas

| Síntoma | Causa probable |
|---|---|
| "La URL no responde como API" | El acceso no es *Cualquier usuario*, la URL no termina en `/exec` o es la de prueba `/dev` |
| "Token inválido" | Token mal copiado; revisa `API_TOKEN` en las propiedades del script |
| "Falta la hoja Movimientos" | No se ejecutó `setup()` o se renombró la hoja |
| Cambié el script y no se nota | Hay que publicar *Nueva versión* en **Administrar implementaciones** |
| La fecha sale un día corrido | Revisa `TIMEZONE` en `config.js` y `timeZone` en `appsscript.json` |
| Un movimiento queda "pendiente de envío" | No hubo conexión; se reenvía solo, o pulsa el aviso "N pendientes" |

## Estructura

```
index.html · config.js · css/styles.css · CHANGELOG.md
js/{format,api,summary,pdf,app}.js · js/vendor/ (Chart.js, jsPDF)
apps-script/{Code.gs, appsscript.json}
dev/  (mock de Apps Script y pruebas; no se despliega)
```

Datos en la hoja `Movimientos`: `id | fecha | tipo | titulo | monto | metodo_pago | categoria | moneda | creado_en | anulado`. Desde la app puedes **editar** (botón ✎ de cada movimiento) y **eliminar** movimientos. Eliminar es un borrado lógico: la fila queda en la hoja con `anulado = TRUE` y puedes recuperarla poniéndolo en `FALSE`. También puedes editar la hoja a mano.

## Actualizar de v1.0 a v1.1.1 (editar y eliminar)

No cambia el esquema de la hoja ni hace falta volver a ejecutar `setup()`; tus movimientos no se tocan.

1. **Respaldo:** en Google Sheets, *Archivo → Hacer una copia*.
2. Pega el nuevo `apps-script/Code.gs` en el editor de Apps Script y publica una **Nueva versión** (*Implementar → Administrar implementaciones → ✏ Editar → Nueva versión*). La URL no cambia. Comprueba `URL?action=ping&token=TOKEN`: debe decir `"version":"1.1.1"`.
3. Después publica el frontend (push a `main`). Si lo haces al revés, editar mostrará "Acción desconocida" hasta que actualices el script.

Para volver atrás: `git checkout v1.0` y, en Apps Script, selecciona la versión anterior en *Administrar implementaciones*.

## Pruebas locales (sin Google)

```
node dev/test-backend.js     # regresión v1.0 vs actual + update/void
node dev/mock-server.js      # app + API simulada en http://localhost:8787 (token TOKEN_DE_PRUEBA)
```

Licencias de terceros: Chart.js (MIT) y jsPDF (MIT).
