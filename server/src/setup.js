/* One-time setup: creates tables, the first admin, default settings and the 13-course catalogue.
   Safe to run again — existing data is never overwritten. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const { pool } = require('./db');

const DEFAULT_SETTINGS = {
  institute_name: 'Pak Skills Hub',
  institute_tagline: 'Learn real digital skills. Get hired or start freelancing.',
  institute_phone: '+92 310 1619142',
  institute_email: '',
  institute_city: 'Abdullah Pull, Samundri Road, Faisalabad',
  payment_note: 'Pay the registration fee by bank transfer, JazzCash or EasyPaisa and enter the transaction ID in the form — or choose "Pay at campus".',
  payment_accounts: '',
};

/* Databases set up under the old name: update a setting only while it still holds the old default. */
const OLD_DEFAULTS = {
  institute_name: 'Purelogics Digital Institute',
  institute_phone: '+92 332 6776725',
  institute_email: 'muzaffar@purelogics.org',
  institute_city: 'Faisalabad, Punjab, Pakistan',
};

async function main() {
  await pool.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  await pool.query(fs.readFileSync(path.join(__dirname, 'migrate.sql'), 'utf8'));
  console.log('✓ tables ready');

  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) {
    await pool.query(`INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO NOTHING`, [k, v]);
  }

  for (const [k, old] of Object.entries(OLD_DEFAULTS)) {
    await pool.query(`UPDATE settings SET value = $3 WHERE key = $1 AND value = $2`, [k, old, DEFAULT_SETTINGS[k]]);
  }

  const username = (process.env.ADMIN_USERNAME || 'admin').trim();
  const { rows: existing } = await pool.query(`SELECT 1 FROM users WHERE role = 'admin' LIMIT 1`);
  if (!existing.length) {
    const password = process.env.ADMIN_PASSWORD || crypto.randomBytes(9).toString('base64url');
    await pool.query(
      `INSERT INTO users (username, password, name, role, must_change_password) VALUES ($1,$2,'Administrator','admin',$3)`,
      [username, await bcrypt.hash(password, 11), !process.env.ADMIN_PASSWORD]);
    console.log(`✓ admin created\n   username: ${username}\n   password: ${password}${process.env.ADMIN_PASSWORD ? '' : '   (change it at first login)'}`);
  } else {
    console.log('✓ admin already exists');
  }

  const { rows: [{ n }] } = await pool.query(`SELECT COUNT(*)::int AS n FROM courses`);
  if (n === 0) {
    const courses = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed', 'courses.json'), 'utf8'));
    let i = 0;
    for (const c of courses) {
      await pool.query(
        `INSERT INTO courses (code,name,tagline,category,level,duration_weeks,total_hours,prerequisites,modules,outcomes,sort_order,is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10::jsonb,$11,FALSE)`,
        [c.code, c.name, c.tagline, c.category, c.level, c.duration_weeks, c.total_hours, c.prerequisites,
         JSON.stringify(c.modules), JSON.stringify(c.outcomes), i++]);
    }
    console.log(`✓ ${courses.length} courses added (hidden from the public site until you set fees and activate them)`);
  }
  await pool.end();
}
main().catch((e) => { console.error('Setup failed:', e.message); process.exit(1); });
