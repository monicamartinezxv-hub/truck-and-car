// Funcionarios del "Reporte de Gestión de Funcionarios" del 2026-10-22.
//
// Uso: node scripts/seed-funcionarios.mjs [--dry-run]
//
// El reporte no trae producción ni deuda: se cargan en 0 y el nombre completo se
// guarda como nombre (primera palabra) + apellido (el resto).
// Idempotente: busca por CI dentro de la unidad y actualiza si ya existe.
import pg from 'pg';

const { Client } = pg;

const UNIT = 'principal';
const REPORT_DATE = '2026-10-22';

const EMPLOYEES = [
  { name: 'Ramon Martinez Mendez Gonzalez', ci: '1731421' },
  { name: 'Hugo Enrique Gonzalez', ci: '7242440' },
  { name: 'Junior Domingo Acosta Melgarejo', ci: '6015602' },
  { name: 'Salomon Bogarin Venegas', ci: '7323070' },
];

function splitName(full) {
  const [first, ...rest] = full.trim().split(/\s+/);
  return { first, last: rest.join(' ') };
}

async function main() {
  console.log(`Funcionarios del reporte ${REPORT_DATE}: ${EMPLOYEES.length}`);
  if (process.argv.includes('--dry-run')) {
    for (const employee of EMPLOYEES) {
      const { first, last } = splitName(employee.name);
      console.log(`  ${employee.ci} · ${first} | ${last}`);
    }
    console.log('dry-run: no se escribió nada');
    return;
  }

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    let created = 0;
    let updated = 0;
    for (const employee of EMPLOYEES) {
      const { first, last } = splitName(employee.name);
      const found = await db.query(
        'SELECT id FROM employees WHERE unit_id = $1 AND ci_ruc = $2 ORDER BY id LIMIT 1',
        [UNIT, employee.ci],
      );
      if (found.rows[0]) {
        await db.query(
          `UPDATE employees SET first_name = $1, last_name = $2, debt = 0 WHERE id = $3 AND unit_id = $4`,
          [first, last, found.rows[0].id, UNIT],
        );
        updated += 1;
        console.log(`Actualizado: ${first} ${last} (CI ${employee.ci})`);
        continue;
      }
      await db.query(
        `INSERT INTO employees
          (first_name, last_name, ci_ruc, phone, address, age, debt, unit_id, created_at)
         VALUES ($1, $2, $3, '', '', NULL, 0, $4, $5::date + time '09:00')`,
        [first, last, employee.ci, UNIT, REPORT_DATE],
      );
      created += 1;
      console.log(`Creado: ${first} ${last} (CI ${employee.ci})`);
    }
    await db.query('COMMIT');
    console.log(`Funcionarios: ${created} creados · ${updated} actualizados`);

    const rows = (
      await db.query(
        `SELECT e.id, e.first_name, e.last_name, e.ci_ruc, e.debt,
                COALESCE((SELECT sum(p.cost) FROM production_entries p WHERE p.employee_id = e.id), 0)::float8 AS produccion
         FROM employees e WHERE e.unit_id = $1 AND e.ci_ruc = ANY($2::text[]) ORDER BY e.id`,
        [UNIT, EMPLOYEES.map((employee) => employee.ci)],
      )
    ).rows;
    for (const row of rows) {
      console.log(
        `  ${row.first_name} ${row.last_name} · CI ${row.ci_ruc} · producción ${row.produccion} · deuda ${Number(row.debt)} · neto ${row.produccion - Number(row.debt)}`,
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
