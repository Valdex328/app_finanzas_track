// ============================================================
//  CONFIGURACIÓN — edita este archivo para usar tu propia hoja
//  (NO pongas aquí el token: se introduce en ⚙ Configuración)
// ============================================================
window.APP_CONFIG = {
  // URL de tu Web App de Apps Script (termina en /exec).
  // Puedes dejarla vacía y pegarla desde ⚙ Configuración en la página.
  API_URL: "",

  APP_TITLE: "Mis finanzas",
  CURRENCY: "COP",          // código ISO: COP, USD, EUR, MXN...
  LOCALE: "es-CO",          // formato de números y fechas
  TIMEZONE: "America/Bogota",

  // Categorías disponibles para los egresos (evita emojis: el PDF no los soporta)
  EXPENSE_CATEGORIES: [
    "Alimentación", "Transporte", "Vivienda", "Servicios",
    "Salud", "Educación", "Entretenimiento", "Otros"
  ],

  // true: balance = ingresos − egresos − ahorros (dinero disponible)
  // false: balance = ingresos − egresos
  BALANCE_INCLUDES_SAVINGS: true,

  // Meses (incluido el actual) que muestra la gráfica comparativa del PDF
  PDF_MONTHS_BACK: 6
};
