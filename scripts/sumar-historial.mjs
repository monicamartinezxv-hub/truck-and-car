// Datos del reporte histórico del cliente "SUMAR TRANSPORTE SOCIEDAD ANONIMA"
// (CI/RUC 80130051-7).
//
// Cada fila del historial es: [fecha, descripción, chapa, costo, condición, estado].
// `condición` es la del historial de trabajos (Deuda / Efectivo / Transferencia) y
// `estado` el de la sección cuentas_por_cobrar del reporte (PAGADO / PENDIENTE).
//
// Las últimas 5 filas son los registros de `cuentas_por_cobrar_adicionales` de la
// segunda hoja: cuentas pendientes que no traen chapa ni condición propia.
export const CLIENT = {
  name: 'SUMAR TRANSPORTE SOCIEDAD ANONIMA',
  ci_ruc: '80130051-7',
  phone: '',
  address: '',
  condition: 'EFECTIVO',
  since: '2026-05-10',
  unit: 'principal',
  createdBy: 'admin',
};

export const RECORDS = [
  ['2026-06-20', 'Montaje, Pico p/camión', null, 150000, 'DEUDA', 'PAGADO'],
  ['2026-06-20', 'Montaje, Rotación, Vulcanización', null, 185000, 'DEUDA', 'PAGADO'],
  ['2026-06-20', 'Montaje', null, 100000, 'DEUDA', 'PAGADO'],
  ['2026-06-20', 'Montaje', null, 60000, 'DEUDA', 'PAGADO'],
  ['2026-07-02', 'Vulcanización, Rotación', null, 80000, 'DEUDA', 'PAGADO'],
  ['2026-09-03', 'Venta de cubiertas usadas, Montaje', 'SUMA 022', 550000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-05', 'Montaje', 'SUMA 027', 50000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-07', 'Montaje, Rotación', 'SUMA 012', 260000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-09', 'Montaje', 'SUMA 022', 50000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-10', 'Vulcanización', 'SUMA 014', 60000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-17', 'Vulcanización, Rotación', 'SUMA 014', 110000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-17', 'Montaje', 'SUMA 025', 50000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-18', 'Vulcanización', 'SUMA 029', 120000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-25', 'Montaje, Rotación', 'SUMA 002', 150000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-28', 'Vulcanización', null, 60000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-17', 'Vulcanización', null, 60000, 'DEUDA', 'PENDIENTE'],
  // cuentas_por_cobrar_adicionales (segunda hoja)
  ['2026-09-10', 'Vulcanización', null, 60000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-17', 'Vulcanización, Rotación', null, 110000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-18', 'Montaje', null, 50000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-25', 'Vulcanización', null, 120000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-28', 'Montaje, Rotación', null, 150000, 'DEUDA', 'PENDIENTE'],
];
