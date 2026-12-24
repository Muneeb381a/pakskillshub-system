/** Teachers (with optional login) and monthly payroll. */
const express = require('express');
const bcrypt = require('bcryptjs');
const { audit } = require('../audit');
const { query, tx } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int, num, money, isDate, validEmail, validPhone, digits, ym, today } = require('../util');
const { genPassword } = require('../services/people');

const router = express.Router();
const staff = auth('admin', 'accountant');
const admin = auth('admin');
const METHODS = ['cash', 'bank', 'easypaisa', 'jazzcash', 'cheque', 'other'];

router.get('/teachers', staff, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT t.*, t.base_salary::float AS base_salary,
            (SELECT COUNT(*)::int FROM batches b WHERE b.teacher_id = t.id AND b.status = 'active') AS active_batches,
            (SELECT username FROM users u WHERE u.role = 'teacher' AND u.entity_id = t.id LIMIT 1) AS username
       FROM teachers t ORDER BY (t.status = 'active') DESC, t.full_name`);
  res.json({ success: true, data: rows });
}));

function fields(b) {
  const full_name = clean(b.full_name, 150);
  if (!full_name) throw new AppError('Name is required.');
  const phone = b.phone ? digits(b.phone) : null;
  if (phone && !validPhone(phone)) throw new AppError('Enter a valid phone number.');
  const email = clean(b.email, 150);
  if (!validEmail(email)) throw new AppError('Enter a valid email.');
  const base_salary = money(num(b.base_salary));
  if (base_salary < 0) throw new AppError('Salary cannot be negative.');
  if (b.join_date && !isDate(b.join_date)) throw new AppError('Invalid join date.');
  return {
    full_name, phone, email, cnic: clean(b.cnic, 20), qualification: clean(b.qualification, 150), specialization: clean(b.specialization, 150),
    join_date: b.join_date || null, base_salary, bank_details: clean(b.bank_details, 500), status: b.status === 'inactive' ? 'inactive' : 'active',
  };
}

router.post('/teachers', admin, wrap(async (req, res) => {
  const f = fields(req.body || {});
  const wantLogin = req.body.create_login === true || req.body.create_login === 'true';
  let username = clean(req.body.username, 60);
  let temp = null;
  const out = await tx(async (c) => {
    const { rows: [t] } = await c.query(
      `INSERT INTO teachers (full_name,phone,email,cnic,qualification,specialization,join_date,base_salary,bank_details,status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [f.full_name, f.phone, f.email, f.cnic, f.qualification, f.specialization, f.join_date, f.base_salary, f.bank_details, f.status]);
    if (wantLogin) {
      username = (username || (f.email ? f.email.split('@')[0] : `teacher${t.id}`)).toLowerCase().replace(/[^a-z0-9._-]/g, '');
      if (username.length < 3) throw new AppError('Username must be at least 3 characters.');
      temp = genPassword();
      await c.query(`INSERT INTO users (username,password,name,role,entity_id,must_change_password) VALUES ($1,$2,$3,'teacher',$4,TRUE)`,
        [username, await bcrypt.hash(temp, 10), t.full_name, t.id]);
    }
    return t;
  });
  res.status(201).json({ success: true, data: out, login: temp ? { username, temp_password: temp } : null });
}));

router.put('/teachers/:id', admin, wrap(async (req, res) => {
  const f = fields(req.body || {});
  const { rows: [t] } = await query(
    `UPDATE teachers SET full_name=$1,phone=$2,email=$3,cnic=$4,qualification=$5,specialization=$6,join_date=$7,base_salary=$8,bank_details=$9,status=$10 WHERE id=$11 RETURNING *`,
    [f.full_name, f.phone, f.email, f.cnic, f.qualification, f.specialization, f.join_date, f.base_salary, f.bank_details, f.status, int(req.params.id)]);
  if (!t) throw new AppError('Teacher not found.', 404);
  await query(`UPDATE users SET name = $1, is_active = $2 WHERE role='teacher' AND entity_id = $3`, [t.full_name, t.status === 'active', t.id]);
  res.json({ success: true, data: t });
}));

router.delete('/teachers/:id', admin, wrap(async (req, res) => {
  const id = int(req.params.id);
  const { rows: [u] } = await query(`SELECT (SELECT COUNT(*)::int FROM batches WHERE teacher_id=$1) AS b, (SELECT COUNT(*)::int FROM salary_payments WHERE teacher_id=$1) AS s`, [id]);
  if (u.b || u.s) throw new AppError('This teacher has batches or salary records. Mark them inactive instead.', 409);
  await tx(async (c) => {
    await c.query(`DELETE FROM users WHERE role='teacher' AND entity_id=$1`, [id]);
    await c.query(`DELETE FROM teachers WHERE id=$1`, [id]);
  });
  res.json({ success: true });
}));

// ── Payroll ──────────────────────────────────────────────────────────────────
const monthOf = (q) => (/^\d{4}-\d{2}$/.test(q) ? q : ym());

router.get('/payroll', staff, wrap(async (req, res) => {
  const month = monthOf(req.query.month);
  const { rows } = await query(
    `SELECT sp.*, sp.base::float AS base, sp.bonus::float AS bonus, sp.deductions::float AS deductions, sp.net::float AS net, t.full_name, t.bank_details
       FROM salary_payments sp JOIN teachers t ON t.id = sp.teacher_id WHERE sp.month = $1 ORDER BY t.full_name`, [month]);
  res.json({ success: true, month, data: rows, totals: {
    net: money(rows.reduce((s, r) => s + r.net, 0)),
    paid: money(rows.filter((r) => r.status === 'paid').reduce((s, r) => s + r.net, 0)),
    pending: money(rows.filter((r) => r.status !== 'paid').reduce((s, r) => s + r.net, 0)),
  } });
}));

// Create pending salary rows for every active teacher (idempotent).
router.post('/payroll/generate', staff, wrap(async (req, res) => {
  const month = monthOf(req.body?.month);
  // Each recorded absence costs one day of pay (salary / 26 working days).
  const { rowCount } = await query(
    `INSERT INTO salary_payments (teacher_id, month, base, deductions, net, note)
     SELECT t.id, $1, t.base_salary, LEAST(t.base_salary, ROUND(t.base_salary / 26.0 * ab.n)), t.base_salary - LEAST(t.base_salary, ROUND(t.base_salary / 26.0 * ab.n)),
            CASE WHEN ab.n > 0 THEN ab.n || ' absent day(s) deducted' END
       FROM teachers t
       CROSS JOIN LATERAL (SELECT COUNT(*)::int AS n FROM teacher_attendance a WHERE a.teacher_id = t.id AND a.status = 'absent' AND to_char(a.date,'YYYY-MM') = $1) ab
      WHERE t.status = 'active' AND t.base_salary > 0
     ON CONFLICT (teacher_id, month) DO NOTHING`, [month]);
  res.json({ success: true, created: rowCount, month });
}));

router.patch('/payroll/:id', staff, wrap(async (req, res) => {
  const row = await tx(async (c) => {
    const { rows: [sp] } = await c.query(`SELECT * FROM salary_payments WHERE id = $1 FOR UPDATE`, [int(req.params.id)]);
    if (!sp) throw new AppError('Salary record not found.', 404);
    if (sp.status === 'paid') throw new AppError('This salary is already paid.', 409);
    const b = req.body || {};
    const base = money(num(b.base, sp.base)), bonus = money(num(b.bonus, sp.bonus)), deductions = money(num(b.deductions, sp.deductions));
    if (base < 0 || bonus < 0 || deductions < 0) throw new AppError('Amounts cannot be negative.');
    const net = money(base + bonus - deductions);
    if (net < 0) throw new AppError('Deductions are more than the salary.');
    const { rows: [out] } = await c.query(`UPDATE salary_payments SET base=$1,bonus=$2,deductions=$3,net=$4,note=$5 WHERE id=$6 RETURNING *`,
      [base, bonus, deductions, net, b.note !== undefined ? clean(b.note, 300) : sp.note, sp.id]);
    audit(req, 'payroll.update', 'salary', sp.id, `${sp.month} was: base=${sp.base} bonus=${sp.bonus} deductions=${sp.deductions} | now: base=${base} bonus=${bonus} deductions=${deductions}`);
    return out;
  });
  res.json({ success: true, data: row });
}));

router.post('/payroll/:id/pay', staff, wrap(async (req, res) => {
  const method = METHODS.includes(req.body?.method) ? req.body.method : 'bank';
  const paid_on = req.body?.paid_on || today();
  if (!isDate(paid_on)) throw new AppError('Invalid date.');
  const { rows: [row] } = await query(
    `UPDATE salary_payments SET status='paid', paid_on=$1, method=$2 WHERE id=$3 AND status <> 'paid' RETURNING *`, [paid_on, method, int(req.params.id)]);
  if (!row) throw new AppError('Salary record not found or already paid.', 409);
  audit(req, 'payroll.pay', 'salary', row.id, `${row.month} net ${row.net}`);
  res.json({ success: true, data: row });
}));

router.post('/payroll/:id/unpay', admin, wrap(async (req, res) => {
  const { rows: [row] } = await query(`UPDATE salary_payments SET status='pending', paid_on=NULL, method=NULL WHERE id=$1 AND status='paid' RETURNING *`, [int(req.params.id)]);
  if (!row) throw new AppError('Salary record not found or not paid.', 409);
  audit(req, 'payroll.unpay', 'salary', row.id, row.month);
  res.json({ success: true, data: row });
}));

router.get('/payroll/:id/slip', staff, wrap(async (req, res) => {
  const { rows: [r] } = await query(
    `SELECT sp.*, sp.base::float AS base, sp.bonus::float AS bonus, sp.deductions::float AS deductions, sp.net::float AS net, t.full_name, t.specialization, t.cnic
       FROM salary_payments sp JOIN teachers t ON t.id = sp.teacher_id WHERE sp.id = $1`, [int(req.params.id)]);
  if (!r) throw new AppError('Salary record not found.', 404);
  const { rows: s } = await query(`SELECT key, value FROM settings WHERE key IN ('institute_name','institute_city')`);
  res.json({ success: true, data: { ...r, institute: Object.fromEntries(s.map((x) => [x.key, x.value])) } });
}));

module.exports = router;
