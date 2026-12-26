/* Loads a backup downloaded from Settings into an EMPTY database.
   Usage (in the server folder, with DATABASE_URL set):  node src/restore.js path/to/backup.json */
const fs = require('fs');
const path = require('path');
const { pool, tx } = require('./db');

async function main() {
  const file = process.argv[2];
  if (!file) throw new Error('Give the backup file: node src/restore.js backup.json');
  const backup = JSON.parse(fs.readFileSync(file, 'utf8'));
  const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(schema);
  await pool.query(fs.readFileSync(path.join(__dirname, 'migrate.sql'), 'utf8'));
  // the order tables are created in is also an order they can be filled in
  const tables = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((m) => m[1]);
  const unknown = Object.keys(backup.tables).filter((t) => !tables.includes(t));
  if (unknown.length) throw new Error('The backup has tables this version does not know: ' + unknown.join(', '));

  await tx(async (c) => {
    for (const t of ['students', 'payments', 'inquiries', 'applications']) {
      const { rows } = await c.query(`SELECT 1 FROM ${t} LIMIT 1`);
      if (rows.length) throw new Error(`This database already has ${t}. Restore only into an empty database.`);
    }
    await c.query(`TRUNCATE ${tables.join(', ')} CASCADE`);
    for (const t of tables) {
      const rows = backup.tables[t] || [];
      if (rows.length) await c.query(`INSERT INTO ${t} SELECT * FROM json_populate_recordset(NULL::${t}, $1::json)`, [JSON.stringify(rows)]);
      const { rows: [s] } = await c.query(
        `SELECT pg_get_serial_sequence($1, 'id') AS seq FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = 'id'`, [t]);
      if (s?.seq) await c.query(`SELECT setval($1, COALESCE((SELECT MAX(id) FROM ${t}), 0) + 1, false)`, [s.seq]);
      console.log(`✓ ${t}: ${rows.length}`);
    }
  });
  console.log('Restore finished.');
}
main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => pool.end());
