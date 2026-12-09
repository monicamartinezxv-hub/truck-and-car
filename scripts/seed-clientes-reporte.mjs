// Clientes del "Reporte de Gestión de Clientes" del 2026-10-22.
//
// Uso: node scripts/seed-clientes-reporte.mjs [--dry-run]
//
// Compara por nombre sin distinguir mayúsculas ni espacios extra: si el cliente ya
// existe no se toca; si no existe se crea con la condición de pago del reporte.
// La tabla `clients` no guarda deuda: la deuda del reporte se informa, no se escribe.
import pg from 'pg';

const { Client } = pg;

const UNIT = 'principal';
const REPORT_DATE = '2026-10-22';

const CLIENTS = [
  { name: 'Concresur', condition: 'DEUDA', debt: 250000 },
  { name: 'Ecototal S.A.', condition: 'DEUDA', debt: 8590000 },
  { name: 'Rotesma Paraguay S.A', condition: 'EFECTIVO', debt: 0 },
  { name: 'SUMAR TRANSPORTE SOCIEDAD ANONIMA', condition: 'EFECTIVO', debt: 0 },
  { name: 'RTL RABERY TRANSLOG E.A.S', condition: 'EFECTIVO', debt: 800000 },
  { name: 'B&E Transporte S.R.L.', condition: 'DEUDA', debt: 0 },
  { name: 'Luis Carlos Gomez (cabelo)', condition: 'DEUDA', debt: 250000 },
  { name: 'Ocacional', condition: 'EFECTIVO', debt: 300000 },
  { name: 'Brasguay S.R.L', condition: 'DEUDA', debt: 0 },
  { name: 'Negocios Inmobiliario SA', condition: 'TRANSFERENCIA', debt: 0 },
  { name: 'Lalo', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Porfirio Ortiz', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Osvaldo', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Derlis ortiz', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Castillo', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'INGESA', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Marcelino', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Rony', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Torales', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Eladio', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Juan Chavez', condition: 'EFECTIVO', debt: 3105000 },
  { name: 'Todo Evento', condition: 'EFECTIVO', debt: 3105000 },
];

/** Nombre comparable: minúsculas, sin espacios repetidos ni extremos. */
const normalize = (name) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const fmt = (n) => Number(n).toLocaleString('es-PY');

async function main() {
  console.log(`Clientes del reporte ${REPORT_DATE}: ${CLIENTS.length}`);
  if (process.argv.includes('--dry-run')) {
    console.log('dry-run: no se escribió nada');
    return;
  }

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    const existing = await db.query(
      'SELECT id, name FROM clients WHERE unit_id = $1 ORDER BY id',
      [UNIT],
    );
    const byName = new Map(existing.rows.map((row) => [normalize(row.name), row]));

    const skipped = [];
    const created = [];
    for (const client of CLIENTS) {
      const match = byName.get(normalize(client.name));
      if (match) {
        skipped.push(`${match.name} (id ${match.id})`);
        continue;
      }

      const next = (
        await db.query(
          `SELECT coalesce(max(nullif(regexp_replace(client_code, '\\D', '', 'g'), '')::int), 0) + 1 AS next
           FROM clients WHERE unit_id = $1 AND client_code ~ '^CLI-[0-9]+$'`,
          [UNIT],
        )
      ).rows[0].next;
      const code = `CLI-${String(next).padStart(4, '0')}`;
      const inserted = await db.query(
        `INSERT INTO clients
          (client_code, name, ci_ruc, phone, address, payment_condition, unit_id, created_by, created_at)
         VALUES ($1, $2, '', '', '', $3, $4, 'admin', $5::date + time '09:00')
         RETURNING id`,
        [code, client.name, client.condition, UNIT, REPORT_DATE],
      );
      created.push({ ...client, code, id: inserted.rows[0].id });
    }
    await db.query('COMMIT');

    console.log(`Omitidos (ya existían): ${skipped.length}`);
    for (const line of skipped) console.log(`  ${line}`);
    console.log(`Creados: ${created.length}`);
    for (const client of created) {
      console.log(
        `  ${client.code} · ${client.name} · ${client.condition} · deuda del reporte Gs ${fmt(client.debt)}`,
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
