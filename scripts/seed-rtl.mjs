// Importación histórica del cliente "RTL RABERY TRANSLOG E.A.S".
//
// Uso: node scripts/seed-rtl.mjs [--dry-run]
import { runHistory } from './lib/history-import.mjs';
import { CLIENT, RECORDS } from './rtl-historial.mjs';

await runHistory({ client: CLIENT, records: RECORDS });
