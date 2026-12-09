// Fichas y vehículos del "Reporte detallado del cliente" del 2026-10-22.
//
// Uso: node scripts/seed-clientes-ficha.mjs [--dry-run]
//
// Actualiza (o crea) cada cliente por nombre y registra sus vehículos por chapa.
// Idempotente: se puede ejecutar las veces que haga falta. Los nulos del reporte
// (teléfono, listas de vehículos vacías) se guardan como vacío, nunca como "-".
import pg from 'pg';

const { Client } = pg;

const UNIT = 'principal';
const REPORT_DATE = '2026-10-22';
const CREATED_BY = 'admin';

const CLIENTS = [
  {
    name: 'Negocios Inmobiliario SA',
    ciRuc: '80074233-8',
    phone: '0986288866',
    address: 'Km. 15 monday',
    condition: 'TRANSFERENCIA',
    since: '2026-05-10',
    vehicles: [{ plate: 'BLS544', brand: 'Volkswagen', model: 'Gol', engine: '1.6' }],
  },
  {
    name: 'B&E Transporte S.R.L.',
    ciRuc: '80124957-0',
    phone: '0991738695',
    address: 'Barrio 8 de Diciembre',
    condition: 'DEUDA',
    since: '2026-05-10',
    vehicles: [],
  },
  {
    name: 'Rotesma Paraguay S.A',
    ciRuc: '80073711',
    phone: null,
    address: 'km 16, monday',
    condition: 'EFECTIVO',
    since: '2026-05-10',
    vehicles: [],
  },
];

/** Nombre comparable: minúsculas, sin espacios repetidos ni extremos. */
const normalize = (name) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const clean = (value) => (value === null || value === undefined ? '' : String(value).trim());

async function nextClientCode(db) {
  const row = (
    await db.query(
      `SELECT coalesce(max(nullif(regexp_replace(client_code, '\\D', '', 'g'), '')::int), 0) + 1 AS next
       FROM clients WHERE unit_id = $1 AND client_code ~ '^CLI-[0-9]+$'`,
      [UNIT],
    )
  ).rows[0];
  return `CLI-${String(row.next).padStart(4, '0')}`;
}

async function main() {
  console.log(`Fichas del reporte ${REPORT_DATE}: ${CLIENTS.length} clientes`);
  if (process.argv.includes('--dry-run')) {
    for (const client of CLIENTS) {
      const plates = client.vehicles.map((vehicle) => vehicle.plate).join(', ') || 'sin vehículos';
      console.log(`  ${client.name} · ${client.condition} · desde ${client.since} · ${plates}`);
    }
    console.log('dry-run: no se escribió nada');
    return;
  }

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    const existing = await db.query('SELECT id, name FROM clients WHERE unit_id = $1 ORDER BY id', [UNIT]);
    const byName = new Map(existing.rows.map((row) => [normalize(row.name), row]));

    const created = [];
    const updated = [];
    const vehicles = [];

    for (const client of CLIENTS) {
      const match = byName.get(normalize(client.name));
      let clientId;
      if (match) {
        await db.query(
          `UPDATE clients SET ci_ruc = $1, phone = $2, address = $3, payment_condition = $4,
             client_since = $5::date
           WHERE id = $6 AND unit_id = $7`,
          [client.ciRuc, clean(client.phone), client.address, client.condition, client.since, match.id, UNIT],
        );
        clientId = match.id;
        updated.push(`${match.name} (id ${clientId})`);
      } else {
        const code = await nextClientCode(db);
        const inserted = await db.query(
          `INSERT INTO clients
            (client_code, name, ci_ruc, phone, address, payment_condition, unit_id, created_by, created_at, client_since)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::date + time '09:00', $10::date)
           RETURNING id`,
          [
            code,
            client.name,
            client.ciRuc,
            clean(client.phone),
            client.address,
            client.condition,
            UNIT,
            CREATED_BY,
            REPORT_DATE,
            client.since,
          ],
        );
        clientId = inserted.rows[0].id;
        created.push(`${code} · ${client.name} (id ${clientId})`);
      }

      for (const vehicle of client.vehicles) {
        const found = await db.query(
          'SELECT id FROM client_vehicles WHERE client_id = $1 AND plate = $2 ORDER BY id LIMIT 1',
          [clientId, vehicle.plate],
        );
        if (found.rows[0]) {
          await db.query(
            'UPDATE client_vehicles SET brand = $1, model = $2, engine = $3 WHERE id = $4',
            [vehicle.brand, vehicle.model, vehicle.engine, found.rows[0].id],
          );
          vehicles.push(`${client.name} · ${vehicle.plate} ${vehicle.brand} ${vehicle.model} (actualizado)`);
        } else {
          await db.query(
            'INSERT INTO client_vehicles (client_id, brand, model, engine, plate) VALUES ($1, $2, $3, $4, $5)',
            [clientId, vehicle.brand, vehicle.model, vehicle.engine, vehicle.plate],
          );
          vehicles.push(`${client.name} · ${vehicle.plate} ${vehicle.brand} ${vehicle.model} (nuevo)`);
        }
      }
    }

    await db.query('COMMIT');

    console.log(`Actualizados: ${updated.length}`);
    for (const line of updated) console.log(`  ${line}`);
    console.log(`Creados: ${created.length}`);
    for (const line of created) console.log(`  ${line}`);
    console.log(`Vehículos: ${vehicles.length}`);
    for (const line of vehicles) console.log(`  ${line}`);

    const rows = (
      await db.query(
        `SELECT c.id, c.client_code, c.name, c.ci_ruc, c.phone, c.address, c.payment_condition, to_char(c.client_since, 'YYYY-MM-DD') AS client_since,
                coalesce((SELECT string_agg(v.plate || ' ' || v.brand || ' ' || v.model, ', ')
                          FROM client_vehicles v WHERE v.client_id = c.id), '') AS vehicles
         FROM clients c
         WHERE c.unit_id = $1 AND lower(c.name) = ANY($2::text[])
         ORDER BY c.id`,
        [UNIT, CLIENTS.map((client) => normalize(client.name))],
      )
    ).rows;
    for (const row of rows) {
      const since = row.client_since || '-';
      console.log(
        `  ${row.client_code} · ${row.name} · RUC ${row.ci_ruc || '-'} · tel ${row.phone || '-'} · ${row.address} · ${row.payment_condition} · desde ${since} · ${row.vehicles || 'sin vehículos'}`,
      );
    }
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await db.end();
  }
}

await main();
