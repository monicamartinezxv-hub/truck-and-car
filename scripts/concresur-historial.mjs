// Datos del reporte histórico del cliente "Concresur" (CI/RUC 80117673-5).
//
// Cada fila del historial es: [fecha, descripción, chapa, costo, condición, estado].
// `condición` es la del historial de trabajos (Deuda / Efectivo / Transferencia) y
// `estado` el de la sección cuentas_por_cobrar del reporte (PAGADO / PENDIENTE).
//
// El reporte repite los 3 trabajos de junio (2026-06-20 por 40.000, 2026-06-20 por
// 40.000 y 2026-06-23 por 60.000) con monto 0 en cuentas por cobrar: son las mismas
// cuentas ya cobradas, no trabajos nuevos, así que se cargan una sola vez.
export const CLIENT = {
  name: 'Concresur',
  ci_ruc: '80117673-5',
  phone: '',
  address: 'Km. 15 monday',
  condition: 'DEUDA',
  since: '2026-05-10',
  unit: 'principal',
  createdBy: 'admin',
};

export const RECORDS = [
  ['2026-06-20', 'Vulcanización', null, 40000, 'DEUDA', 'PAGADO'],
  ['2026-06-20', 'Vulcanización', null, 40000, 'DEUDA', 'PAGADO'],
  ['2026-06-23', 'Vulcanización', null, 60000, 'DEUDA', 'PAGADO'],
  ['2026-09-08', 'Vulcanización', null, 50000, 'DEUDA', 'PAGADO'],
  ['2026-09-08', 'Montaje', 'Tractor', 100000, 'DEUDA', 'PAGADO'],
  ['2026-09-14', 'Vulcanización', 'Tractor', 40000, 'DEUDA', 'PAGADO'],
  ['2026-09-17', 'Vulcanización', 'Tractor', 40000, 'DEUDA', 'PAGADO'],
  ['2026-09-22', 'Balanceo', 'AAUM 675', 150000, 'EFECTIVO', 'PAGADO'],
  ['2026-09-23', 'Cambio de bracito y muñequín, Alineación Camión', null, 300000, 'TRANSFERENCIA', 'PAGADO'],
  ['2026-09-28', 'Vulcanización', null, 40000, 'DEUDA', 'PAGADO'],
  ['2026-09-29', 'Vulcanización', null, 80000, 'DEUDA', 'PAGADO'],
  ['2026-10-01', 'Auxilio', null, 20000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-01', 'Montaje', null, 150000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-04', 'Auxilio', null, 20000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-08', 'Vulcanización', null, 40000, 'DEUDA', 'PENDIENTE'],
  ['2026-10-15', 'Vulcanización', null, 40000, 'DEUDA', 'PENDIENTE'],
];
