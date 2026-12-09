// Importación histórica del cliente "Concresur" (reporte de cuentas por cobrar).
//
// Uso: node scripts/seed-concresur.mjs [--dry-run]
import { runHistory } from './lib/history-import.mjs';
import { CLIENT, RECORDS } from './concresur-historial.mjs';

await runHistory({ client: CLIENT, records: RECORDS });
