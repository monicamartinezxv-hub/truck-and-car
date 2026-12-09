// Datos del reporte histórico del cliente "RTL RABERY TRANSLOG E.A.S" (CI/RUC 80125342-0).
//
// Cada fila del historial es: [fecha, descripción, chapa, costo, condición, estado].
// `condición` es la del historial de trabajos y `estado` el de la sección
// cuentas_por_cobrar del reporte (PAGADO / PENDIENTE).
export const CLIENT = {
  name: 'RTL RABERY TRANSLOG E.A.S',
  ci_ruc: '80125342-0',
  phone: '',
  address: '',
  condition: 'EFECTIVO',
  since: '2026-05-10',
  unit: 'principal',
  createdBy: 'admin',
};

export const RECORDS = [
  ['2026-06-20', 'Montaje, Vulcanización', null, 110000, 'DEUDA', 'PAGADO'],
  ['2026-06-23', 'Montaje', null, 50000, 'DEUDA', 'PAGADO'],
  ['2026-07-02', 'Montaje, Venta de cubiertas usadas', null, 325000, 'DEUDA', 'PAGADO'],
  ['2026-09-23', 'Montaje', 'AATK 363', 25000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-30', 'Montaje, Vulcanización, Venta de cubiertas usadas', 'BHS 508', 610000, 'DEUDA', 'PENDIENTE'],
  ['2026-09-30', 'Montaje', 'ABAJ271', 50000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-01', 'Montaje', null, 50000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-06', 'Montaje', 'AAXH 183', 100000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-14', 'Montaje, Venta de cubiertas usadas', null, 650000, 'DEUDA', 'PENDIENTE'],
];
