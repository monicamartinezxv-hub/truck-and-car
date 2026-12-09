// Datos del reporte histórico del cliente "Brasguay S.R.L" (CI/RUC 8001261-8).
//
// Cada fila del historial es: [fecha, descripción, chapa, costo, condición, estado].
// `condición` es la del historial de trabajos y `estado` el de la sección
// cuentas_por_cobrar del reporte (PAGADO / PENDIENTE); el historial los marca
// a todos como "Deuda".
export const CLIENT = {
  name: 'Brasguay S.R.L',
  ci_ruc: '8001261-8',
  phone: '0973866238',
  address: 'Km 14 Acaray',
  condition: 'DEUDA',
  since: '2026-05-10',
  unit: 'principal',
  createdBy: 'admin',
};

export const RECORDS = [
  ['2026-07-04', 'Alineación de Vehículos', 'AAPB576', 50000, 'DEUDA', 'PAGADO'],
  ['2026-06-24', 'Montaje, Balanceo, Alineación de Vehículos', null, 130000, 'DEUDA', 'PAGADO'],
  ['2026-07-04', 'Alineación de Vehículos', null, 50000, 'DEUDA', 'PAGADO'],
  ['2026-09-01', 'Montaje, Balanceo, Alineación de Vehículos', 'WOCE 652', 150000, 'DEUDA', 'PAGADO'],
  ['2026-09-02', 'Alineación de Vehículos', 'CBR929', 100000, 'DEUDA', 'PAGADO'],
  ['2026-09-17', 'Alineación de Vehículos', 'WOCE 652', 50000, 'DEUDA', 'PENDIENTE'],
];
