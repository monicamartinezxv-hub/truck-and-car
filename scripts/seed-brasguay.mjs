// Importación histórica del cliente "Brasguay S.R.L" (reporte de cuentas por cobrar).
//
// Uso: node scripts/seed-brasguay.mjs [--dry-run]
import { runHistory } from './lib/history-import.mjs';
import { CLIENT, RECORDS } from './brasguay-historial.mjs';

await runHistory({ client: CLIENT, records: RECORDS });
