// Importación histórica del cliente "Ecototal S.A." (reporte de cuentas por cobrar).
//
// Uso: node scripts/seed-ecototal.mjs [--dry-run]
import { runHistory } from './lib/history-import.mjs';
import { CLIENT, RECORDS } from './ecototal-historial.mjs';

await runHistory({ client: CLIENT, records: RECORDS });
