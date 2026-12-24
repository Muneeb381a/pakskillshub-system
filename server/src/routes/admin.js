/** Institute settings and staff accounts. Admin only. */
const express = require('express');
const bcrypt = require('bcryptjs');
const { query } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int } = require('../util');
const { genPassword } = require('../services/people');
const { audit } = require('../audit');

const notify = require('../services/notify');

const router = express.Router();
const admin = auth('admin');
const KEYS = ['institute_name', 'institute_tagline', 'institute_phone', 'institute_email', 'institute_city', 'payment_note', 'payment_accounts', 'student_prefix', 'whatsapp_number'];
const LOGO_MAX = 400_000;

router.get('/settings', admin, wrap(async (_req, res) => {
  const { rows } = await query(`SELECT key, value FROM settings WHERE key <> 'institute_logo'`);
  res.json({ success: true, data: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
}));

router.put('/settings', admin, wrap(async (req, res) => {
  const b = req.body || {};
  if (b.institute_logo !== undefined) {
    const v = String(b.institute_logo || '');
    if (v && (v.length > LOGO_MAX || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v))) throw new AppError('Logo must be a PNG, JPG or WEBP image under 300 KB.');
    await query(`INSERT INTO settings (key, value) VALUES ('institute_logo',$1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [v]);
    audit(req, 'settings.logo', 'settings', null, v ? 'updated' : 'removed');
  }
  audit(req, 'settings.update', 'settings', null, Object.keys(b).filter((k) => KEYS.includes(k)).join(','));
  for (const k of KEYS) {
    if (b[k] === undefined) continue;
    const v = typeof b[k] === 'string' ? b[k].trim().slice(0, 2000) : JSON.stringify(b[k]).slice(0, 4000);
    await query(`INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`, [k, v]);
  }
  const { rows } = await query(`SELECT key, value FROM settings WHERE key <> 'institute_logo'`);
  res.json({ success: true, data: Object.fromEntries(rows.map((r) => [r.key, r.value])) });
}));

// Lets the admin check the email settings without waiting for a real inquiry.
router.post('/settings/test-email', admin, wrap(async (_req, res) => {
  if (!notify.isConfigured()) throw new AppError('Email is not set up yet. Add SMTP_USER and SMTP_PASS in the hosting settings, then restart the app.');
  try { await notify.send('Test: email alerts are working', ['New inquiries and applications will arrive like this.']); }
  catch (e) { throw new AppError(`The email could not be sent: ${e.message}`, 502); }
  res.json({ success: true });
}));

router.get('/users', admin, wrap(async (_req, res) => {
  const { rows } = await query(`SELECT id, username, name, role, is_active, last_login, created_at FROM users WHERE role IN ('admin','accountant','receptionist') ORDER BY id`);
  res.json({ success: true, data: rows });
}));

router.post('/users', admin, wrap(async (req, res) => {
  const b = req.body || {};
  const username = String(b.username || '').toLowerCase().replace(/[^a-z0-9._-]/g, '');
  const name = clean(b.name, 150);
  if (username.length < 3) throw new AppError('Username must be at least 3 characters.');
  if (!name) throw new AppError('Name is required.');
  if (!['admin', 'accountant', 'receptionist'].includes(b.role)) throw new AppError('Role must be admin, accountant or receptionist.');
  const temp = genPassword();
  const { rows: [u] } = await query(
    `INSERT INTO users (username,password,name,role,must_change_password) VALUES ($1,$2,$3,$4,TRUE) RETURNING id, username, name, role`,
    [username, await bcrypt.hash(temp, 10), name, b.role]);
  audit(req, 'user.create', 'user', u.id, `${u.username} (${u.role})`);
  res.status(201).json({ success: true, data: u, login: { username: u.username, temp_password: temp } });
}));

router.patch('/users/:id', admin, wrap(async (req, res) => {
  const id = int(req.params.id);
  if (id === req.user.id) throw new AppError('You cannot change your own account here.', 409);
  const { rows: [u] } = await query(`UPDATE users SET is_active = $1 WHERE id = $2 AND role IN ('admin','accountant','receptionist') RETURNING id, is_active`, [req.body?.is_active !== false, id]);
  if (!u) throw new AppError('User not found.', 404);
  audit(req, u.is_active ? 'user.enable' : 'user.disable', 'user', u.id);
  res.json({ success: true, data: u });
}));

router.post('/users/:id/reset-password', admin, wrap(async (req, res) => {
  const id = int(req.params.id);
  if (id === req.user.id) throw new AppError('Use “Change password” for your own account.', 409);
  const temp = genPassword();
  const { rows: [u] } = await query(`UPDATE users SET password = $1, must_change_password = TRUE WHERE id = $2 AND role IN ('admin','accountant','receptionist') RETURNING username`, [await bcrypt.hash(temp, 10), id]);
  if (!u) throw new AppError('User not found.', 404);
  audit(req, 'user.reset_password', 'user', id, u.username);
  res.json({ success: true, login: { username: u.username, temp_password: temp } });
}));

module.exports = router;
