const express = require('express');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const { query } = require('../db');
const { sign, auth } = require('../auth');
const { AppError, wrap, clean } = require('../util');

const router = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 20, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many login attempts. Try again in 15 minutes.' } });

// Per account as well as per network: 8 wrong passwords locks that username for 15 minutes.
const accountLimiter = rateLimit({
  windowMs: 15 * 60_000, limit: 8, skipSuccessfulRequests: true, standardHeaders: false, legacyHeaders: false,
  keyGenerator: (req) => String(req.body?.username || '').trim().toLowerCase().slice(0, 60),
  message: { success: false, message: 'Too many wrong passwords for this account. Try again in 15 minutes.' },
});

// Constant-time-ish: always run bcrypt, even for unknown usernames.
const DUMMY = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.1Zx1P4FQ0q3H8h1Z6T9r0kQ0pN3e';

router.post('/login', loginLimiter, accountLimiter, wrap(async (req, res) => {
  const username = clean(req.body?.username, 60)?.toLowerCase();
  const password = String(req.body?.password || '');
  if (!username || !password) throw new AppError('Enter your username and password.');
  const { rows: [u] } = await query(`SELECT * FROM users WHERE lower(username) = $1`, [username]);
  const ok = await bcrypt.compare(password, u?.password || DUMMY);
  if (!u || !ok || !u.is_active) throw new AppError('Wrong username or password.', 401);
  await query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [u.id]);
  res.json({ success: true, data: { token: sign(u), user: { id: u.id, username: u.username, name: u.name, role: u.role, must_change_password: u.must_change_password } } });
}));

router.get('/me', auth(), (req, res) => {
  const { id, username, name, role, must_change_password } = req.user;
  res.json({ success: true, data: { id, username, name, role, must_change_password } });
});

router.post('/change-password', auth(), wrap(async (req, res) => {
  const { current_password, new_password } = req.body || {};
  if (!new_password || String(new_password).length < 8) throw new AppError('New password must be at least 8 characters.');
  const { rows: [u] } = await query(`SELECT password FROM users WHERE id = $1`, [req.user.id]);
  if (!(await bcrypt.compare(String(current_password || ''), u.password))) throw new AppError('Current password is wrong.', 401);
  const hash = await bcrypt.hash(String(new_password), 11);
  await query(`UPDATE users SET password = $1, must_change_password = FALSE WHERE id = $2`, [hash, req.user.id]);
  // Every older token stops working now; this device gets a fresh one.
  res.json({ success: true, data: { token: sign({ ...req.user, password: hash }) } });
}));

module.exports = router;
