// Importador histórico reutilizable: cliente + trabajos + líneas + cuentas por cobrar.
//
// Lo usan los seeds de cada cliente histórico. Cada registro es
// [fecha, descripción, chapa, costo, condición, estado, usuario?]:
//   - condición: 'DEUDA' | 'EFECTIVO' (condición de pago del trabajo).
//   - estado: 'PAGADO' | 'PENDIENTE' (estado de la cuenta por cobrar del reporte).
//   - usuario: opcional; quién registró el trabajo (por defecto `CLIENT.createdBy`).
// Si `CLIENT.vehicles` trae vehículos, se registran en `client_vehicles` (sin duplicar la chapa).
// Sólo las condiciones DEUDA generan cuenta por cobrar, y las PAGADO generan
// además su pago en `debt_payments`. No descuenta stock: son registros históricos.
//
// Idempotente: si el cliente ya tiene trabajos cargados no inserta trabajos;
// sólo actualiza los datos del cliente.
import pg from 'pg';

const { Client } = pg;
const METHOD = 'Efectivo';
const fmt = (n) => Number(n).toLocaleString('es-PY');

/** La chapa nula, vacía o el guion del reporte se guardan como texto vacío. */
function plateOf(raw) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  return value === '-' ? '' : value;
}

function summarize(records) {
  const sum = (rows) => rows.reduce((total, row) => total + Number(row[3]), 0);
  const debt = records.filter((row) => row[4] === 'DEUDA');
  const paid = debt.filter((row) => row[5] === 'PAGADO');
  const pending = debt.filter((row) => row[5] === 'PENDIENTE');
  const cash = records.filter((row) => row[4] !== 'DEUDA');
  return {
    count: records.length,
    total: sum(records),
    paidCount: paid.length,
    paidTotal: sum(paid),
    pendingCount: pending.length,
    pendingTotal: sum(pending),
    cashCount: cash.length,
    cashTotal: sum(cash),
  };
}

export async function runHistory({ client: CLIENT, records: RECORDS }) {
  const SUM = summarize(RECORDS);
  console.log(`Cliente: ${CLIENT.name} (CI/RUC ${CLIENT.ci_ruc})`);
  console.log(`Registros a importar: ${SUM.count} · total Gs ${fmt(SUM.total)}`);
  console.log(`  Deuda pagada: ${SUM.paidCount} · Gs ${fmt(SUM.paidTotal)}`);
  console.log(`  Deuda pendiente: ${SUM.pendingCount} · Gs ${fmt(SUM.pendingTotal)}`);
  console.log(`  Contado (efectivo/transferencia): ${SUM.cashCount} · Gs ${fmt(SUM.cashTotal)}`);

  if (process.argv.includes('--dry-run')) {
    console.log('dry-run: no se escribió nada');
    return;
  }

  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      `SELECT id FROM clients WHERE unit_id = $1 AND lower(name) = lower($2) ORDER BY id LIMIT 1`,
      [CLIENT.unit, CLIENT.name],
    );
    let clientId = existing.rows[0]?.id;

    if (clientId) {
      await client.query(
        `UPDATE clients SET ci_ruc = $1, phone = $2, address = $3, payment_condition = $4,
                client_since = $7::date
         WHERE id = $5 AND unit_id = $6`,
        [CLIENT.ci_ruc, CLIENT.phone, CLIENT.address, CLIENT.condition, clientId, CLIENT.unit, CLIENT.since],
      );
      console.log(`Cliente actualizado: ${CLIENT.name} (id ${clientId})`);
    } else {
      const next = (
        await client.query(`SELECT count(*)::int + 1 AS next FROM clients WHERE unit_id = $1`, [
          CLIENT.unit,
        ])
      ).rows[0].next;
      const inserted = await client.query(
        `INSERT INTO clients
          (client_code, name, ci_ruc, phone, address, payment_condition, unit_id, created_by,
           created_at, client_since)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date + time '09:00', $10::date)
         RETURNING id`,
        [
          `CLI-${String(next).padStart(4, '0')}`,
          CLIENT.name,
          CLIENT.ci_ruc,
          CLIENT.phone,
          CLIENT.address,
          CLIENT.condition,
          CLIENT.unit,
          CLIENT.createdBy,
          CLIENT.since, // created_at
          CLIENT.since, // client_since
        ],
      );
      clientId = inserted.rows[0].id;
      console.log(`Cliente creado: ${CLIENT.name} (id ${clientId}) desde ${CLIENT.since}`);
    }

    for (const vehicle of CLIENT.vehicles || []) {
      const plate = plateOf(vehicle.plate);
      if (!plate) continue;
      const found = await client.query(
        'SELECT 1 FROM client_vehicles WHERE client_id = $1 AND upper(plate) = upper($2)',
        [clientId, plate],
      );
      if (found.rowCount > 0) continue;
      await client.query(
        `INSERT INTO client_vehicles (client_id, brand, model, engine, plate)
         VALUES ($1, $2, $3, $4, $5)`,
        [clientId, vehicle.brand || '', vehicle.model || '', vehicle.engine || '', plate],
      );
      console.log(`Vehículo registrado: ${plate} ${vehicle.brand || ''}`.trim());
    }

    const jobsFound = (
      await client.query('SELECT count(*)::int AS n FROM jobs WHERE client_id = $1', [clientId])
    ).rows[0].n;
    if (jobsFound > 0) {
      await client.query('COMMIT');
      console.log(`Ya importado: el cliente tiene ${jobsFound} trabajos. No se insertó nada más.`);
      return;
    }

    let accounts = 0;
    let payments = 0;
    for (const [date, description, plate, cost, condition, state, createdBy = CLIENT.createdBy] of RECORDS) {
      const chapa = plateOf(plate);
      const total = Number(cost);
      const isDebt = condition === 'DEUDA';
      const isPaid = isDebt && state === 'PAGADO';

      const job = await client.query(
        `INSERT INTO jobs
          (client_id, client_name, plate, service_date, payment_condition, total, description,
           created_by, unit_id, created_at)
         VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $4::date + time '12:00')
         RETURNING id`,
        [
          clientId,
          CLIENT.name,
          chapa,
          date,
          condition,
          total,
          description,
          createdBy,
          CLIENT.unit,
        ],
      );
      const jobId = job.rows[0].id;

      await client.query(
        `INSERT INTO job_items (job_id, service, quantity, unit_price, kind)
         VALUES ($1, $2, 1, $3, 'item')`,
        [jobId, description, total],
      );

      if (!isDebt) continue;

      const receivable = await client.query(
        `INSERT INTO receivables
          (client_id, job_id, client_name, plate, description, service_date, currency,
           original_balance, balance, applied_amount, paid, payment_date, payment_method,
           created_by, unit_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6::date, 'PYG', $7, $8, $9, $10,
           CASE WHEN $10 THEN $6::date + time '12:00' END, $11, $12, $13, $6::date + time '12:00')
         RETURNING id`,
        [
          clientId,
          jobId,
          CLIENT.name,
          chapa,
          description,
          date,
          total,
          isPaid ? 0 : total,
          isPaid ? total : 0,
          isPaid,
          isPaid ? METHOD : '',
          createdBy,
          CLIENT.unit,
        ],
      );
      accounts += 1;

      if (isPaid) {
        payments += 1;
        await client.query(
          `INSERT INTO debt_payments
            (client_id, client_name, receivable_id, amount, payment_type, payment_method,
             currency, notes, created_by, unit_id, created_at)
           VALUES ($1, $2, $3, $4, 'total', $5, 'PYG', $6, $7, $8, $9::date + time '12:00')`,
          [
            clientId,
            CLIENT.name,
            receivable.rows[0].id,
            total,
            METHOD,
            'Cobro histórico del reporte',
            createdBy,
            CLIENT.unit,
            date,
          ],
        );
      }
    }

    await client.query('COMMIT');
    console.log(`Trabajos insertados: ${SUM.count}`);
    console.log(`Cuentas por cobrar creadas: ${accounts} (${payments} cobradas)`);

    const jobsCheck = (
      await client.query(
        `SELECT count(*)::int AS n, coalesce(sum(total), 0)::float8 AS total
         FROM jobs WHERE client_id = $1`,
        [clientId],
      )
    ).rows[0];
    const accountsCheck = (
      await client.query(
        `SELECT count(*)::int AS n,
                coalesce(sum(applied_amount), 0)::float8 AS cobrado,
                coalesce(sum(balance) FILTER (WHERE NOT paid), 0)::float8 AS pendiente
         FROM receivables WHERE client_id = $1`,
        [clientId],
      )
    ).rows[0];
    console.log(`Verificación: ${jobsCheck.n} trabajos por Gs ${fmt(jobsCheck.total)}`);
    console.log(
      `Cuentas: ${accountsCheck.n} · cobrado Gs ${fmt(accountsCheck.cobrado)} · pendiente Gs ${fmt(
        accountsCheck.pendiente,
      )}`,
    );
    if (payments) console.log(`Pagos históricos registrados: ${payments}`);
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await client.end();
  }
}
