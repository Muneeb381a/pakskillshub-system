/** Daily cash closing and the audit trail. */
const express = require('express');
const { query } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, num, money, isDate, today, pickPage } = require('../util');
const { audit } = require('../audit');

const router = express.Router();
const staff = auth('admin', 'accountant');
const admin = auth('admin');

async function cashFigures(day) {
  const { rows: [r] } = await query(
    `SELECT
       (SELECT COALESCE(SUM(amount),0) FROM payments WHERE NOT is_void AND method = 'cash' AND paid_on = $1)::float +
       (SELECT COALESCE(SUM(amount),0) FROM other_income WHERE method = 'cash' AND income_date = $1)::float AS cash_in,
       (SELECT COALESCE(SUM(amount),0) FROM expenses WHERE method = 'cash' AND expense_date = $1)::float +
       (SELECT COALESCE(SUM(net),0) FROM salary_payments WHERE status = 'paid' AND method = 'cash' AND paid_on = $1)::float AS cash_out`, [day]);
  const { rows: [prev] } = await query(`SELECT counted::float AS counted FROM day_closings WHERE day < $1 ORDER BY day DESC LIMIT 1`, [day]);
  return { cash_in: money(r.cash_in), cash_out: money(r.cash_out), opening: prev ? prev.counted : 0 };
}

router.get('/closings', staff, wrap(async (req, res) => {
  const day = isDate(req.query.day) ? req.query.day : today();
  const f = await cashFigures(day);
  const { rows: [saved] } = await query(`SELECT *, opening::float AS opening, cash_in::float AS cash_in, cash_out::float AS cash_out, counted::float AS counted, difference::float AS difference FROM day_closings WHERE day = $1`, [day]);
  const { rows: history } = await query(`SELECT day, opening::float AS opening, cash_in::float AS cash_in, cash_out::float AS cash_out, counted::float AS counted, difference::float AS difference, closed_by FROM day_closings ORDER BY day DESC LIMIT 30`);
  res.json({ success: true, data: { day, live: { ...f, expected: money(f.opening + f.cash_in - f.cash_out) }, saved: saved || null, history } });
}));

router.put('/closings', staff, wrap(async (req, res) => {
  const day = req.body?.day;
  if (!isDate(day)) throw new AppError('Invalid date.');
  if (day > today()) throw new AppError('You cannot close a future day.');
  const counted = money(num(req.body?.counted, NaN));
  if (!Number.isFinite(counted) || counted < 0) throw new AppError('Enter the cash you counted.');
  const f = await cashFigures(day);
  const expected = money(f.opening + f.cash_in - f.cash_out);
  const difference = money(counted - expected);
  const { rows: [row] } = await query(
    `INSERT INTO day_closings (day, opening, cash_in, cash_out, counted, difference, note, closed_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
     ON CONFLICT (day) DO UPDATE SET opening=EXCLUDED.opening, cash_in=EXCLUDED.cash_in, cash_out=EXCLUDED.cash_out, counted=EXCLUDED.counted,
       difference=EXCLUDED.difference, note=EXCLUDED.note, closed_by=EXCLUDED.closed_by RETURNING *`,
    [day, f.opening, f.cash_in, f.cash_out, counted, difference, clean(req.body?.note, 500), req.user.name]);
  audit(req, 'cash.close', 'closing', null, `${day} counted ${counted} diff ${difference}`);
  res.json({ success: true, data: row });
}));

router.get('/audit', admin, wrap(async (req, res) => {
  const { limit, offset } = pickPage(req.query);
  const params = [];
  let where = '';
  if (req.query.search) { params.push(`%${req.query.search}%`); where = `WHERE action ILIKE $1 OR user_name ILIKE $1 OR detail ILIKE $1 OR entity ILIKE $1`; }
  const { rows } = await query(`SELECT * FROM audit_log ${where} ORDER BY id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const { rows: [t] } = await query(`SELECT COUNT(*)::int AS c FROM audit_log ${where}`, params);
  res.json({ success: true, data: rows, total: t.c });
}));

module.exports = router;
