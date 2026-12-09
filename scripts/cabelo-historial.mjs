// Datos del reporte histórico del cliente "Luis Carlos Gomez (cabelo)" (CI/RUC 8486385).
//
// Cada fila del historial es:
// [fecha, descripción, chapa, costo, condición, estado, usuario].
export const CLIENT = {
  name: 'Luis Carlos Gomez (cabelo)',
  ci_ruc: '8486385',
  phone: '0982399924',
  address: '',
  condition: 'DEUDA',
  since: '2026-05-10',
  unit: 'principal',
  createdBy: 'admin',
  vehicles: [{ plate: 'XAL 799', brand: 'Scania', model: null, engine: null }],
};

export const RECORDS = [
  ['2026-06-20', 'Montaje, Rotación', null, 195000, 'DEUDA', 'PAGADO', 'admin'],
  ['2026-07-06', 'Montaje', 'XAL 799', 250000, 'DEUDA', 'PAGADO', 'admin'],
  ['2026-09-05', 'Montaje', null, 225000, 'DEUDA', 'PAGADO', 'usergomeria'],
  ['2026-09-15', 'Montaje', null, 375000, 'DEUDA', 'PAGADO', 'usergomeria'],
  ['2026-09-21', 'Montaje', null, 250000, 'DEUDA', 'PAGADO', 'usergomeria'],
  ['2026-09-29', 'Montaje', null, 250000, 'DEUDA', 'PAGADO', 'usergomeria'],
  ['2026-09-29', 'Montaje', null, 250000, 'DEUDA', 'PAGADO', 'usergomeria'],
  ['2026-10-07', 'Montaje, Rotación', null, 330000, 'DEUDA', 'PAGADO', 'usergomeria'],
  ['2026-10-14', 'Montaje', null, 250000, 'DEUDA', 'PENDIENTE', 'usergomeria'],
];
