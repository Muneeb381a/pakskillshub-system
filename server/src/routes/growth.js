/** Promo codes, testimonials, sidebar counters. */
const express = require('express');
const { query } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int, num, isDate } = require('../util');
const { audit } = require('../audit');

const router = express.Router();
const admin = auth('admin');
const staff = auth('admin', 'accountant');

router.get('/promos', staff, wrap(async (_req, res) => {
  const { rows } = await query(`SELECT *, value::float AS value FROM promo_codes ORDER BY is_active DESC, created_at DESC`);
  res.json({ success: true, data: rows });
}));

router.post('/promos', admin, wrap(async (req, res) => {
  const b = req.body || {};
  const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 30);
  const value = num(b.value);
  if (code.length < 3) throw new AppError('Code must be at least 3 letters or numbers.');
  if (!['percent', 'fixed'].includes(b.kind)) throw new AppError('Choose percent or fixed amount.');
  if (!(value > 0) || (b.kind === 'percent' && value > 100)) throw new AppError('Enter a valid discount value.');
  if (b.valid_until && !isDate(b.valid_until)) throw new AppError('Invalid expiry date.');
  const { rows: [row] } = await query(
    `INSERT INTO promo_codes (code, description, kind, value, valid_until, max_uses) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [code, clean(b.description, 200), b.kind, value, b.valid_until || null, int(b.max_uses) || null]);
  audit(req, 'promo.create', 'promo', row.id, code);
  res.status(201).json({ success: true, data: row });
}));

router.patch('/promos/:id', admin, wrap(async (req, res) => {
  const { rows: [row] } = await query(`UPDATE promo_codes SET is_active = $1 WHERE id = $2 RETURNING *`, [req.body?.is_active !== false, int(req.params.id)]);
  if (!row) throw new AppError('Promo code not found.', 404);
  res.json({ success: true, data: row });
}));

router.delete('/promos/:id', admin, wrap(async (req, res) => {
  const { rows: [row] } = await query(`DELETE FROM promo_codes WHERE id = $1 AND used = 0 RETURNING code`, [int(req.params.id)]);
  if (!row) throw new AppError('Only codes that have never been used can be deleted. Deactivate it instead.', 409);
  audit(req, 'promo.delete', 'promo', int(req.params.id), row.code);
  res.json({ success: true });
}));

router.get('/testimonials', admin, wrap(async (_req, res) => {
  const { rows } = await query(`SELECT * FROM testimonials ORDER BY sort_order, id DESC`);
  res.json({ success: true, data: rows });
}));

router.post('/testimonials', admin, wrap(async (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 100), text = clean(b.text, 600);
  if (!name || !text) throw new AppError('Name and review text are required.');
  const { rows: [row] } = await query(
    `INSERT INTO testimonials (name, course, text, rating, is_published) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [name, clean(b.course, 150), text, Math.min(5, Math.max(1, int(b.rating) || 5)), b.is_published !== false]);
  res.status(201).json({ success: true, data: row });
}));

router.patch('/testimonials/:id', admin, wrap(async (req, res) => {
  const { rows: [row] } = await query(`UPDATE testimonials SET is_published = $1 WHERE id = $2 RETURNING *`, [!!req.body?.is_published, int(req.params.id)]);
  if (!row) throw new AppError('Review not found.', 404);
  res.json({ success: true, data: row });
}));

router.delete('/testimonials/:id', admin, wrap(async (req, res) => {
  await query(`DELETE FROM testimonials WHERE id = $1`, [int(req.params.id)]);
  res.json({ success: true });
}));

// Small counters for the sidebar badges (works for the admission-desk roles too).
router.get('/counts', auth('admin', 'accountant', 'receptionist'), wrap(async (_req, res) => {
  const { rows: [r] } = await query(
    `SELECT (SELECT COUNT(*)::int FROM applications WHERE status = 'pending') AS applications,
            (SELECT COUNT(*)::int FROM inquiries WHERE status = 'new') AS inquiries`);
  res.json({ success: true, data: r });
}));

module.exports = router;
