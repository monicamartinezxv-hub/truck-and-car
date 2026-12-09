// Importación histórica del cliente "SUMAR TRANSPORTE SOCIEDAD ANONIMA".
//
// Uso: node scripts/seed-sumar.mjs [--dry-run]
import { runHistory } from './lib/history-import.mjs';
import { CLIENT, RECORDS } from './sumar-historial.mjs';

await runHistory({ client: CLIENT, records: RECORDS });
