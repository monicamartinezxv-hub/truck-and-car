// Importación histórica del cliente "Ocacional" (tel. 9999).
//
// Carga los trabajos del reporte histórico en `jobs`, una línea `item` por trabajo en
// `job_items` y una cuenta por cobrar en `receivables` sólo para los pagos "Deuda".
// Idempotente: si el cliente ya tiene trabajos cargados, no inserta nada.
// No descuenta stock: son registros históricos, el inventario actual no cambia.
//
// Uso: node scripts/seed-ocasional.mjs [--dry-run]
import pg from 'pg';
import { CLIENT, RECORDS } from './ocasional-historial.mjs';

const { Client } = pg;

// Condición de pago del trabajo según el método del reporte.
const CONDITION = { Efectivo: 'EFECTIVO', Transferencia: 'TRANSFERENCIA', Deuda: 'DEUDA' };

/** La chapa nula o el guion del reporte se guardan como texto vacío, nunca "undefined". */
function plateOf(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value === '-' ? '' : value;
}

function summarize(records) {
  const byMethod = { EFECTIVO: 0, TRANSFERENCIA: 0, DEUDA: 0 };
  for (const [, , , , cost, payment] of records) {
    byMethod[CONDITION[payment]] += Number(cost);
  }
  return {
    records: records.length,
    total: byMethod.EFECTIVO + byMethod.TRANSFERENCIA + byMethod.DEUDA,
    byMethod,
    pendingCount: records.filter(([, , , , , payment]) => payment === 'Deuda').length,
  };
}

const fmt = (n) => Number(n).toLocaleString('es-PY');
const SUM = summarize(RECORDS);

async function main() {
  console.log(`Registros a importar: ${SUM.records}`);
  console.log(`Total histórico: Gs ${fmt(SUM.total)}`);
  for (const [method, value] of Object.entries(SUM.byMethod)) {
    console.log(`  ${method}: Gs ${fmt(value)}`);
  }
  console.log(`Cuentas por cobrar a generar: ${SUM.pendingCount} por Gs ${fmt(SUM.byMethod.DEUDA)}`);

  if (process.argv.includes('--dry-run')) {
    console.log('dry-run: no se escribió nada');
    return;
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');

    let clientId = (
      await client.query(
        `SELECT id FROM clients WHERE unit_id = $1 AND lower(name) = lower($2) ORDER BY id LIMIT 1`,
        [CLIENT.unit, CLIENT.name],
      )
    ).rows[0]?.id;

    if (clientId) {
      await client.query(
        `UPDATE clients SET phone = $1, payment_condition = $2, client_since = $3::date
         WHERE id = $4 AND unit_id = $5`,
        [CLIENT.phone, CLIENT.condition, CLIENT.since, clientId, CLIENT.unit],
      );
      console.log(`Cliente existente: ${CLIENT.name} (id ${clientId})`);
    } else {
      const inserted = await client.query(
        `INSERT INTO clients (name, phone, payment_condition, unit_id, created_by, created_at, client_since)
         VALUES ($1, $2, $3, $4, $5, $6::date + time '09:00', $6::date)
         RETURNING id`,
        [CLIENT.name, CLIENT.phone, CLIENT.condition, CLIENT.unit, CLIENT.createdBy, CLIENT.since],
      );
      clientId = inserted.rows[0].id;
      console.log(`Cliente creado: ${CLIENT.name} (id ${clientId})`);
    }

    const existing = (
      await client.query('SELECT count(*)::int AS n FROM jobs WHERE client_id = $1', [clientId])
    ).rows[0].n;
    if (existing > 0) {
      await client.query('ROLLBACK');
      console.log(`Ya importado: el cliente tiene ${existing} trabajos. No se insertó nada.`);
      return;
    }

    let receivables = 0;
    for (const [username, date, description, plate, cost, payment] of RECORDS) {
      const condition = CONDITION[payment];
      const total = Number(cost);
      const chapa = plateOf(plate);

      const job = await client.query(
        `INSERT INTO jobs
          (client_id, client_name, plate, service_date, payment_condition, total, description,
           created_by, unit_id, created_at)
         VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $4::date + time '12:00')
         RETURNING id`,
        [clientId, CLIENT.name, chapa, date, condition, total, description, username, CLIENT.unit],
      );
      const jobId = job.rows[0].id;

      await client.query(
        `INSERT INTO job_items (job_id, service, quantity, unit_price, kind)
         VALUES ($1, $2, 1, $3, 'item')`,
        [jobId, description, total],
      );

      if (condition === 'DEUDA') {
        await client.query(
          `INSERT INTO receivables
            (client_id, job_id, client_name, plate, description, service_date, currency,
             original_balance, balance, applied_amount, paid, created_by, unit_id, created_at)
           VALUES ($1, $2, $3, $4, $5, $6::date, 'PYG', $7, $7, 0, false, $8, $9, $6::date + time '12:00')`,
          [clientId, jobId, CLIENT.name, chapa, description, date, total, username, CLIENT.unit],
        );
        receivables += 1;
      }
    }

    await client.query('COMMIT');
    console.log(`Trabajos insertados: ${RECORDS.length}`);
    console.log(`Cuentas por cobrar creadas: ${receivables}`);

    const check = (
      await client.query(
        `SELECT count(*)::int AS jobs, coalesce(sum(total), 0)::float AS total
         FROM jobs WHERE client_id = $1`,
        [clientId],
      )
    ).rows[0];
    const debt = (
      await client.query(
        `SELECT count(*)::int AS n, coalesce(sum(balance), 0)::float AS balance
         FROM receivables WHERE client_id = $1 AND NOT paid`,
        [clientId],
      )
    ).rows[0];
    console.log(`Verificación: ${check.jobs} trabajos por Gs ${fmt(check.total)}`);
    console.log(`Deuda pendiente: ${debt.n} cuentas por Gs ${fmt(debt.balance)}`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}

await main();
