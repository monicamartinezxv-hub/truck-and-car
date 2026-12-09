// Reporte histórico de "Lalo" (CI/RUC 0): clientes anotados a mano + trabajos + cuentas por cobrar.
//
// Cada trabajo es [cliente, fecha, descripción, chapa, costo, pago, usuario]:
//   - pago: 'DEUDA' (genera cuenta por cobrar pendiente) | 'EFECTIVO' (pagado en efectivo).
export const USER = 'usergomeria';
export const UNIT = 'principal';
export const SINCE = '2026-06-10';

export const CLIENTS = [
  { name: 'Lalo', ci_ruc: '0', phone: '', address: '', condition: 'EFECTIVO', since: SINCE },
  { name: 'Osvaldo', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Derlis Ortiz', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Porfirio Ortiz', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Castillo', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Ingesa', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Marcelino', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Torales', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Eladio', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Juan Chavez', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
  { name: 'Todo evento', ci_ruc: '', phone: '', address: '', condition: 'DEUDA', since: SINCE },
];

export const RECORDS = [
  ['Osvaldo', '2026-10-05', 'Montaje', null, 275000, 'DEUDA', USER],
  ['Lalo', '2026-10-05', 'Montaje', null, 25000, 'DEUDA', USER],
  ['Derlis Ortiz', '2026-10-05', 'Montaje, Rotación', null, 140000, 'DEUDA', USER],
  ['Porfirio Ortiz', '2026-10-05', 'Montaje, Rotación', null, 180000, 'DEUDA', USER],
  ['Porfirio Ortiz', '2026-10-06', 'Rotación', null, 40000, 'DEUDA', USER],
  ['Castillo', '2026-10-06', 'Montaje, Venta de cubiertas usadas', null, 300000, 'DEUDA', null],
  ['Porfirio Ortiz', '2026-10-06', 'Montaje', null, 125000, 'EFECTIVO', USER],
  ['Osvaldo', '2026-10-06', 'Montaje', null, 550000, 'DEUDA', USER],
  ['Derlis Ortiz', '2026-10-07', 'Montaje, Rotación', null, 160000, 'DEUDA', USER],
  ['Ingesa', '2026-10-07', 'Montaje', null, 200000, 'DEUDA', USER],
  ['Lalo', '2026-10-07', 'Vulcanización, Montaje', null, 110000, 'DEUDA', USER],
  ['Marcelino', '2026-10-07', 'Montaje', null, 200000, 'EFECTIVO', USER],
  ['Derlis Ortiz', '2026-10-07', 'Vulcanización, Montaje', null, 85000, 'DEUDA', USER],
  ['Marcelino', '2026-10-08', 'Venta de cubiertas usadas', null, 200000, 'EFECTIVO', USER],
  ['Lalo', '2026-10-13', 'Montaje', null, 150000, 'DEUDA', USER],
  ['Osvaldo', '2026-10-14', 'Montaje', null, 200000, 'DEUDA', USER],
  ['Lalo', '2026-10-14', 'Montaje', null, 50000, 'DEUDA', USER],
  ['Lalo', '2026-10-15', 'Montaje', null, 75000, 'DEUDA', USER],
  ['Torales', '2026-10-15', 'Rotación', null, 40000, 'EFECTIVO', USER],
  ['Eladio', '2026-10-17', 'Montaje', null, 50000, 'DEUDA', USER],
  ['Juan Chavez', '2026-10-17', 'Montaje', null, 125000, 'DEUDA', null],
  ['Todo evento', '2026-10-17', 'Vulcanización', null, 60000, 'DEUDA', USER],
  ['Porfirio Ortiz', '2026-10-17', 'Montaje, Rotación', null, 315000, 'DEUDA', null],
];

// Cuenta por cobrar del reporte sin trabajo asociado: va a nombre de Lalo (cliente de la hoja).
export const EXTRA_RECEIVABLE = {
  client: 'Lalo',
  date: '2026-10-17',
  description: 'Montaje',
  amount: 100000,
  user: USER,
};
