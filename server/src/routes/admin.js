/** Institute settings and staff accounts. Admin only. */
const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int } = require('../util');
const { genPassword } = require('../services/people');

const router = express.Router();
const admin = auth('admin');
const KEYS = ['institute_name', 'institute_tagline', 'institute_phone', 'institute_email', 'institute_city', 'payment_note', 'payment_accounts', 'student_prefix'];

router.get('/settings', admin, wrap(async (_req, res) => {
  const { rows } = await query(`SELECT key, value FROM settings`);
  res.json({ success: true, data: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
}));

router.put('/settings', admin, wrap(async (req, res) => {
  const b = req.body || {};
  for (const k of KEYS) {
    if (b[k] === undefined) continue;
    const v = typeof b[k] === 'string' ? b[k].trim().slice(0, 2000) : JSON.stringify(b[k]).slice(0, 4000);
    await query(`INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [k, v]);
  }
  const { rows } = await query(`SELECT key, value FROM settings`);
  res.json({ success: true, data: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
}));

router.get('/users', admin, wrap(async (_req, res) => {
  const { rows } = await query(`SELECT id, username, name, role, is_active, last_login, created_at FROM users WHERE role IN ('admin','accountant') ORDER BY id`);
  res.json({ success: true, data: rows });
}));

router.post('/users', admin, wrap(async (req, res) => {
  const b = req.body || {};
  const username = String(b.username || '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const name = clean(b.name, 150);
  if (username.length < 3) throw new AppError('Username must be at least 3 characters.');
  if (!name) throw new AppError('Name is required.');
  if (!['admin', 'accountant'].includes(b.role)) throw new AppError('Role must be admin or accountant.');
  const temp = genPassword();
  const { rows: [u] } = await query(
    `INSERT INTO users (username,password,name,role,must_change_password) VALUES ($1,$2,$3,$4,TRUE) RETURNING id, username, name, role`,
    [username, await bcrypt.hash(temp, 10), name, b.role]);
  res.status(201).json({ success: true, data: u, login: { username: u.username, temp_password: temp } });
}));

router.patch('/users/:id', admin, wrap(async (req, res) => {
  const id = int(req.params.id);
  if (id === req.user.id) throw new AppError('You cannot change your own account here.', 409);
  const { rows: [u] } = await query(`UPDATE users SET is_active = $1 WHERE id = $2 AND role IN ('admin','accountant') RETURNING id, is_active`, [req.body?.is_active !== false, id]);
  if (!u) throw new AppError('User not found.', 404);
  res.json({ success: true, data: u });
}));

router.post('/users/:id/reset-password', admin, wrap(async (req, res) => {
  const id = int(req.params.id);
  if (id === req.user.id) throw new AppError('Use “Change password” for your own account.', 409);
  const temp = genPassword();
  const { rows: [u] } = await query(`UPDATE users SET password = $1, must_change_password = TRUE WHERE id = $2 AND role IN ('admin','accountant') RETURNING username`, [await bcrypt.hash(temp, 10), id]);
  if (!u) throw new AppError('User not found.', 404);
  res.json({ success: true, login: { username: u.username, temp_password: temp } });
}));

module.exports = router;
