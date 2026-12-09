// Importación histórica del reporte de "Lalo": crea/actualiza los clientes anotados a mano
// y carga sus trabajos con sus cuentas por cobrar pendientes.
//
// Uso: node scripts/seed-lalo.mjs [--dry-run]
//
// Idempotente: cada trabajo se inserta sólo si el cliente no tiene ya uno con la misma
// fecha, total y descripción; la cuenta adicional se inserta una sola vez.
import pg from 'pg';
import { CLIENTS, RECORDS, EXTRA_RECEIVABLE, UNIT } from './lalo-historial.mjs';

const { Client } = pg;
const fmt = (n) => Number(n).toLocaleString('es-PY');

/** La chapa nula, vacía o el guion del reporte se guardan como texto vacío. */
function plateOf(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value === '-' ? '' : value;
}

const sum = (rows, index) => rows.reduce((total, row) => total + Number(row[index]), 0);
const debt = RECORDS.filter((row) => row[5] === 'DEUDA');
const cash = RECORDS.filter((row) => row[5] !== 'DEUDA');

async function upsertClient(db, client, stats) {
  const found = await db.query(
    `SELECT id FROM clients WHERE unit_id = $1 AND lower(name) = lower($2) ORDER BY id LIMIT 1`,
    [UNIT, client.name],
  );
  if (found.rows[0]) {
    await db.query(
      `UPDATE clients SET ci_ruc = $1, phone = $2, address = $3, payment_condition = $4,
              client_since = $7::date
       WHERE id = $5 AND unit_id = $6`,
      [client.ci_ruc, client.phone, client.address, client.condition, found.rows[0].id, UNIT, client.since],
    );
    stats.updated += 1;
    return found.rows[0].id;
  }

  const next = (
    await db.query(
      `SELECT coalesce(max(nullif(regexp_replace(client_code, '\\D', '', 'g'), '')::int), 0) + 1 AS next
       FROM clients WHERE unit_id = $1 AND client_code ~ '^CLI-[0-9]+$'`,
      [UNIT],
    )
  ).rows[0].next;
  const inserted = await db.query(
    `INSERT INTO clients
      (client_code, name, ci_ruc, phone, address, payment_condition, unit_id, created_by,
       created_at, client_since)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date + time '09:00', $10::date)
     RETURNING id`,
    [
      `CLI-${String(next).padStart(4, '0')}`,
      client.name,
      client.ci_ruc,
      client.phone,
      client.address,
      client.condition,
      UNIT,
      RECORDS[0][6],
      client.since,
      client.since,
    ],
  );
  stats.created += 1;
  console.log(`Cliente creado: ${client.name} (CLI-${String(next).padStart(4, '0')})`);
  return inserted.rows[0].id;
}

async function main() {
  console.log(`Clientes del reporte: ${CLIENTS.length}`);
  console.log(`Trabajos a importar: ${RECORDS.length} · total Gs ${fmt(sum(RECORDS, 4))}`);
  console.log(`  Deuda pendiente: ${debt.length} · Gs ${fmt(sum(debt, 4))}`);
  console.log(`  Efectivo: ${cash.length} · Gs ${fmt(sum(cash, 4))}`);
  console.log(
    `  Cuenta adicional (${EXTRA_RECEIVABLE.client}): Gs ${fmt(EXTRA_RECEIVABLE.amount)}`,
  );

  if (process.argv.includes('--dry-run')) {
    console.log('dry-run: no se escribió nada');
    return;
  }

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');

    const stats = { created: 0, updated: 0 };
    const ids = new Map();
    for (const client of CLIENTS) {
      ids.set(client.name, await upsertClient(db, client, stats));
    }
    console.log(`Clientes: ${stats.created} creados · ${stats.updated} actualizados`);

    let jobs = 0;
    let skipped = 0;
    let accounts = 0;
    for (const [clientName, date, description, plate, cost, payment, user] of RECORDS) {
      const clientId = ids.get(clientName);
      const total = Number(cost);
      const exists = await db.query(
        `SELECT id FROM jobs
         WHERE client_id = $1 AND unit_id = $2 AND service_date = $3::date
           AND total = $4 AND description = $5
         LIMIT 1`,
        [clientId, UNIT, date, total, description],
      );
      if (exists.rowCount > 0) {
        // Ya cargado: sólo se sincroniza el usuario asignado al trabajo y a su cuenta.
        await db.query('UPDATE jobs SET created_by = $1 WHERE id = $2', [
          user || '',
          exists.rows[0].id,
        ]);
        await db.query('UPDATE receivables SET created_by = $1 WHERE job_id = $2', [
          user || '',
          exists.rows[0].id,
        ]);
        skipped += 1;
        continue;
      }

      const chapa = plateOf(plate);
      const job = await db.query(
        `INSERT INTO jobs
          (client_id, client_name, plate, service_date, payment_condition, total, description,
           created_by, unit_id, created_at)
         VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $4::date + time '12:00')
         RETURNING id`,
        [clientId, clientName, chapa, date, payment, total, description, user || '', UNIT],
      );
      await db.query(
        `INSERT INTO job_items (job_id, service, quantity, unit_price, kind)
         VALUES ($1, $2, 1, $3, 'item')`,
        [job.rows[0].id, description, total],
      );
      jobs += 1;

      if (payment !== 'DEUDA') continue;
      await db.query(
        `INSERT INTO receivables
          (client_id, job_id, client_name, plate, description, service_date, currency,
           original_balance, balance, applied_amount, paid, payment_method,
           created_by, unit_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::date, 'PYG', $7, $7, 0, false, '', $8, $9,
           $6::date + time '12:00')`,
        [
          clientId,
          job.rows[0].id,
          clientName,
          chapa,
          description,
          date,
          total,
          user || '',
          UNIT,
        ],
      );
      accounts += 1;
    }
    console.log(`Trabajos insertados: ${jobs}${skipped ? ` · ya existentes: ${skipped}` : ''}`);
    console.log(`Cuentas por cobrar pendientes creadas: ${accounts}`);

    const extraClientId = ids.get(EXTRA_RECEIVABLE.client);
    const extraFound = await db.query(
      `SELECT 1 FROM receivables
       WHERE client_id = $1 AND unit_id = $2 AND service_date = $3::date
         AND original_balance = $4 AND description = $5`,
      [
        extraClientId,
        UNIT,
        EXTRA_RECEIVABLE.date,
        EXTRA_RECEIVABLE.amount,
        EXTRA_RECEIVABLE.description,
      ],
    );
    if (extraFound.rowCount === 0) {
      await db.query(
        `INSERT INTO receivables
          (client_id, job_id, client_name, plate, description, service_date, currency,
           original_balance, balance, applied_amount, paid, payment_method,
           created_by, unit_id, created_at)
         VALUES ($1, NULL, $2, '', $3, $4::date, 'PYG', $5, $5, 0, false, '', $6, $7,
           $4::date + time '12:00')`,
        [
          extraClientId,
          EXTRA_RECEIVABLE.client,
          EXTRA_RECEIVABLE.description,
          EXTRA_RECEIVABLE.date,
          EXTRA_RECEIVABLE.amount,
          EXTRA_RECEIVABLE.user,
          UNIT,
        ],
      );
      console.log(`Cuenta adicional creada: ${EXTRA_RECEIVABLE.client} · Gs ${fmt(EXTRA_RECEIVABLE.amount)}`);
    } else {
      console.log('Cuenta adicional: ya existía');
    }

    await db.query('COMMIT');

    const rows = (
      await db.query(
        `SELECT c.name,
                count(j.id)::int AS trabajos,
                coalesce(sum(j.total), 0)::float8 AS total,
                coalesce((SELECT sum(r.balance) FROM receivables r
                          WHERE r.client_id = c.id AND NOT r.paid), 0)::float8 AS pendiente
         FROM clients c
         LEFT JOIN jobs j ON j.client_id = c.id
         WHERE c.id = ANY($1::int[])
         GROUP BY c.id, c.name
         ORDER BY c.name`,
        [[...ids.values()]],
      )
    ).rows;
    console.log('Resumen por cliente:');
    for (const row of rows) {
      console.log(
        `  ${row.name}: ${row.trabajos} trabajos · Gs ${fmt(row.total)} · pendiente Gs ${fmt(row.pendiente)}`,
      );
    }
    const totals = rows.reduce(
      (acc, row) => ({
        trabajos: acc.trabajos + row.trabajos,
        total: acc.total + row.total,
        pendiente: acc.pendiente + row.pendiente,
      }),
      { trabajos: 0, total: 0, pendiente: 0 },
    );
    console.log(
      `Total: ${totals.trabajos} trabajos · Gs ${fmt(totals.total)} · pendiente Gs ${fmt(totals.pendiente)}`,
    );
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await db.end();
  }
}

await main();
