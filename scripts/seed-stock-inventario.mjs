// Productos del "Stock e Inventario" de Truck and Car (Casa Central).
//
// Uso: node scripts/seed-stock-inventario.mjs [--dry-run]
//
// Escribe SÓLO en el inventario general (`unit_id = 'principal'`, `section = 'general'`),
// que es el que muestra /stock. No toca el Stock de Artículos de Garaje 14
// (`section = 'garaje14'`). Idempotente: compara por nombre sin distinguir
// mayúsculas ni espacios extra y actualiza el producto si ya existe.
//
// Las categorías se guardan con los nombres que usa la app (STOCK_CATEGORIES) para que
// el descuento automático de stock por servicio (SERVICE_TO_STOCK_CATEGORY) las encuentre:
// "Cámara para moto" → "Cámara p/moto" y "Llanta" → "Llantas". "Otros" queda como texto libre.
import pg from 'pg';

const { Client } = pg;

const UNIT = 'principal';
const SECTION = 'general';

const PRODUCTS = [
  { name: '10W40 galon', category: 'Aceite', quantity: 0, price: 202000, supplier: 'Movil' },
  { name: '15w40 galon', category: 'Aceite', quantity: 10, price: 266000, supplier: 'Movil' },
  { name: '20w50 galon', category: 'Aceite', quantity: 3, price: 159000, supplier: 'Movil' },
  { name: '5w30 galon', category: 'Aceite', quantity: 4, price: 266000, supplier: 'Movil' },
  { name: '20W50', category: 'Aceite', quantity: 24, price: 40000, supplier: 'Movil' },
  { name: '15W40', category: 'Aceite', quantity: 22, price: 78000, supplier: 'Movil' },
  { name: '10W40', category: 'Aceite', quantity: 25, price: 49000, supplier: 'Movil' },
  { name: 'Camara 18', category: 'Cámara p/moto', quantity: 66, price: 25000, supplier: null },
  { name: 'Camara 17', category: 'Cámara p/moto', quantity: 91, price: 25000, supplier: null },
  { name: 'Camara 1000*20', category: 'Otros', quantity: 3, price: 160000, supplier: 'Ansa' },
  { name: 'Llanta 22.5', category: 'Llantas', quantity: 1, price: 400000, supplier: 'Externo' },
  { name: 'Cubierta 295', category: 'Cubierta usada', quantity: 0, price: 200000, supplier: 'Externo' },
  { name: 'Pico fino p/camion', category: 'Otros', quantity: 10, price: 25000, supplier: null },
  { name: 'Pico grueso p/camion', category: 'Otros', quantity: 10, price: 25000, supplier: null },
  {
    name: 'CUBIERTA 7.00 R 16 LT14PR 118/114L ECOMIX P1 SETXBRI',
    category: 'Cubierta nueva',
    quantity: 2,
    price: 750000,
    supplier: 'SUNSET',
  },
  {
    name: '295/80R22.5 18PR 152/149M 7S- 716 SEVEN STARS',
    category: 'Cubierta nueva',
    quantity: 12,
    price: 1100000,
    supplier: 'SUNSET',
  },
];

/** Nombre comparable: minúsculas, sin espacios repetidos ni extremos. */
const normalize = (name) => name.trim().replace(/\s+/g, ' ').toLowerCase();
const clean = (value) => (value === null || value === undefined ? '' : String(value).trim());
const fmt = (n) => Number(n).toLocaleString('es-PY');

async function main() {
  console.log(`Stock e Inventario · Casa Central (${SECTION}): ${PRODUCTS.length} productos`);
  if (process.argv.includes('--dry-run')) {
    for (const product of PRODUCTS) {
      console.log(`  ${product.name} · ${product.category} · ${product.quantity} · Gs ${fmt(product.price)} · ${product.supplier || 'sin proveedor'}`);
    }
    console.log('dry-run: no se escribió nada');
    return;
  }

  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  try {
    await db.query('BEGIN');
    const existing = await db.query(
      'SELECT id, product_name FROM stock_items WHERE unit_id = $1 AND section = $2 ORDER BY id',
      [UNIT, SECTION],
    );
    const byName = new Map(existing.rows.map((row) => [normalize(row.product_name), row]));

    const created = [];
    const updated = [];
    for (const product of PRODUCTS) {
      const match = byName.get(normalize(product.name));
      if (match) {
        await db.query(
          `UPDATE stock_items SET product_name = $1, category = $2, quantity = $3, price = $4, supplier = $5
           WHERE id = $6 AND unit_id = $7 AND section = $8`,
          [product.name, product.category, product.quantity, product.price, clean(product.supplier), match.id, UNIT, SECTION],
        );
        updated.push(product.name);
        continue;
      }
      await db.query(
        `INSERT INTO stock_items (product_name, category, quantity, price, supplier, section, unit_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [product.name, product.category, product.quantity, product.price, clean(product.supplier), SECTION, UNIT],
      );
      created.push(product.name);
    }
    await db.query('COMMIT');

    console.log(`Creados: ${created.length}`);
    for (const name of created) console.log(`  ${name}`);
    console.log(`Actualizados: ${updated.length}`);
    for (const name of updated) console.log(`  ${name}`);

    const rows = (
      await db.query(
        `SELECT product_name, category, quantity, price, supplier
         FROM stock_items WHERE unit_id = $1 AND section = $2 ORDER BY id`,
        [UNIT, SECTION],
      )
    ).rows;
    console.log(`Total en Stock e Inventario: ${rows.length}`);
    for (const row of rows) {
      console.log(`  ${row.product_name} · ${row.category} · ${row.quantity} u. · Gs ${fmt(row.price)} · ${row.supplier || 'sin proveedor'}`);
    }
    const garage = await db.query(
      "SELECT count(*)::int AS n FROM stock_items WHERE section = 'garaje14' OR unit_id <> 'principal'",
    );
    console.log(`Filas fuera de Stock e Inventario (sin tocar): ${garage.rows[0].n}`);
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    throw error;
  } finally {
    await db.end();
  }
}

await main();
