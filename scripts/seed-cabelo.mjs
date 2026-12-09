// Importación histórica del cliente "Luis Carlos Gomez (cabelo)".
//
// Uso: node scripts/seed-cabelo.mjs [--dry-run]
import { runHistory } from './lib/history-import.mjs';
import { CLIENT, RECORDS } from './cabelo-historial.mjs';

await runHistory({ client: CLIENT, records: RECORDS });
