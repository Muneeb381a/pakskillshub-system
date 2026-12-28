/** Fees (invoices, payments, receipts), expenses, other income, dashboard and reports. */
const express = require('express');
const { query, tx } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int, num, money, pickPage, isDate, ym, invoiceNo, invoiceStatus } = require('../util');
const { recordPayment, guardReference } = require('../services/people');
const { audit } = require('../audit');

const router = express.Router();
const staff = auth('admin', 'accountant');
const admin = auth('admin');
const METHODS = ['cash', 'bank', 'easypaisa', 'jazzcash', 'cheque', 'other'];

// ── Invoices ─────────────────────────────────────────────────────────────────
router.get('/invoices', staff, wrap(async (req, res) => {
  const { status, student_id, search, overdue } = req.query;
  const params = [];
  let where = 'WHERE 1=1';
  if (['unpaid', 'partial', 'paid', 'cancelled'].includes(status)) { params.push(status); where += ` AND i.status = $${params.length}`; }
  if (status === 'open') where += ` AND i.status IN ('unpaid','partial')`;
  if (overdue === 'true') where += ` AND i.status IN ('unpaid','partial') AND i.due_date < CURRENT_DATE`;
  if (student_id) { params.push(int(student_id) || 0); where += ` AND i.student_id = $${params.length}`; }
  if (search) { params.push(`%${search}%`); where += ` AND (s.full_name ILIKE $${params.length} OR s.student_no ILIKE $${params.length} OR i.invoice_no ILIKE $${params.length})`; }
  const { limit, offset } = pickPage(req.query);
  const { rows } = await query(
    `SELECT i.*, s.full_name AS student_name, s.student_no, s.phone,
            (i.amount - i.discount - i.paid)::float AS balance, (i.status IN ('unpaid','partial') AND i.due_date < CURRENT_DATE) AS is_overdue
       FROM invoices i JOIN students s ON s.id = i.student_id ${where}
      ORDER BY i.due_date NULLS LAST, i.id LIMIT ${limit} OFFSET ${offset}`, params);
  const { rows: [t] } = await query(`SELECT COUNT(*)::int AS c, COALESCE(SUM(i.amount - i.discount - i.paid) FILTER (WHERE i.status IN ('unpaid','partial')),0)::float AS due
                                       FROM invoices i JOIN students s ON s.id = i.student_id ${where}`, params);
  res.json({ success: true, data: rows, total: t.c, total_due: t.due });
}));

router.post('/invoices', staff, wrap(async (req, res) => {
  const b = req.body || {};
  const title = clean(b.title, 200);
  const amount = money(num(b.amount));
  if (!title) throw new AppError('Title is required.');
  if (!(amount > 0)) throw new AppError('Amount must be greater than zero.');
  if (b.due_date && !isDate(b.due_date)) throw new AppError('Invalid due date.');
  const row = await tx(async (c) => {
    const { rows: [s] } = await c.query(`SELECT id FROM students WHERE id = $1`, [int(b.student_id) || 0]);
    if (!s) throw new AppError('Student not found.', 404);
    const { rows: [inv] } = await c.query(
      `INSERT INTO invoices (invoice_no, student_id, title, kind, due_date, amount) VALUES ('T' || substr(gen_random_uuid()::text,1,20),$1,$2,'other',$3,$4) RETURNING id`,
      [s.id, title, b.due_date || null, amount]);
    const { rows: [out] } = await c.query(`UPDATE invoices SET invoice_no = $1 WHERE id = $2 RETURNING *`, [invoiceNo(inv.id), inv.id]);
    return out;
  });
  audit(req, 'invoice.create', 'invoice', row.id, `${row.invoice_no} amount=${row.amount}`);
  res.status(201).json({ success: true, data: row });
}));

// Change the discount on an invoice (never below what has been paid).
router.patch('/invoices/:id', admin, wrap(async (req, res) => {
  audit(req, 'invoice.discount', 'invoice', int(req.params.id), `discount=${req.body?.discount}`);
  const row = await tx(async (c) => {
    const { rows: [inv] } = await c.query(`SELECT * FROM invoices WHERE id = $1 FOR UPDATE`, [int(req.params.id)]);
    if (!inv) throw new AppError('Invoice not found.', 404);
    if (inv.status === 'cancelled') throw new AppError('This invoice is cancelled.');
    const discount = money(num(req.body?.discount, inv.discount));
    if (discount < 0 || Number(inv.amount) - discount < Number(inv.paid) - 0.005) throw new AppError('Discount is too large — the student has already paid more than the new total.');
    const status = invoiceStatus({ amount: inv.amount, discount, paid: inv.paid, status: inv.status });
    const { rows: [out] } = await c.query(`UPDATE invoices SET discount = $1, status = $2 WHERE id = $3 RETURNING *`, [discount, status, inv.id]);
    return out;
  });
  res.json({ success: true, data: row });
}));

router.patch('/invoices/:id/due-date', staff, wrap(async (req, res) => {
  const due = req.body?.due_date;
  if (!isDate(due)) throw new AppError('Choose a valid date.');
  const { rows: [old] } = await query(`SELECT status, due_date::text AS due FROM invoices WHERE id = $1`, [int(req.params.id)]);
  if (!old) throw new AppError('Invoice not found.', 404);
  if (!['unpaid', 'partial'].includes(old.status)) throw new AppError('Only an unpaid invoice can be given a new date.');
  await query(`UPDATE invoices SET due_date = $1 WHERE id = $2`, [due, int(req.params.id)]);
  audit(req, 'invoice.due_date', 'invoice', int(req.params.id), `${old.due || '-'} -> ${due}`);
  res.json({ success: true });
}));

router.post('/invoices/:id/cancel', admin, wrap(async (req, res) => {
  audit(req, 'invoice.cancel', 'invoice', int(req.params.id));
  const { rows: [inv] } = await query(`SELECT paid FROM invoices WHERE id = $1`, [int(req.params.id)]);
  if (!inv) throw new AppError('Invoice not found.', 404);
  if (Number(inv.paid) > 0) throw new AppError('This invoice already has payments. Void them first.', 409);
  await query(`UPDATE invoices SET status = 'cancelled' WHERE id = $1`, [int(req.params.id)]);
  res.json({ success: true });
}));

// ── Payments ─────────────────────────────────────────────────────────────────
router.get('/payments', staff, wrap(async (req, res) => {
  const { from, to, student_id, search } = req.query;
  const params = [];
  let where = 'WHERE 1=1';
  if (isDate(from)) { params.push(from); where += ` AND p.paid_on >= $${params.length}`; }
  if (isDate(to)) { params.push(to); where += ` AND p.paid_on <= $${params.length}`; }
  if (student_id) { params.push(int(student_id) || 0); where += ` AND p.student_id = $${params.length}`; }
  if (search) { params.push(`%${search}%`); where += ` AND (s.full_name ILIKE $${params.length} OR p.receipt_no ILIKE $${params.length} OR p.reference ILIKE $${params.length})`; }
  const { limit, offset } = pickPage(req.query);
  const { rows } = await query(
    `SELECT p.*, s.full_name AS student_name, s.student_no, i.invoice_no FROM payments p JOIN students s ON s.id = p.student_id JOIN invoices i ON i.id = p.invoice_id
      ${where} ORDER BY p.paid_on DESC, p.id DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const { rows: [t] } = await query(`SELECT COUNT(*)::int AS c, COALESCE(SUM(p.amount) FILTER (WHERE NOT p.is_void),0)::float AS total
                                       FROM payments p JOIN students s ON s.id = p.student_id ${where}`, params);
  res.json({ success: true, data: rows, total: t.c, total_amount: t.total });
}));

router.post('/payments', staff, wrap(async (req, res) => {
  const b = req.body || {};
  if (!METHODS.includes(b.method || 'cash')) throw new AppError('Invalid payment method.');
  if (b.paid_on && !isDate(b.paid_on)) throw new AppError('Invalid date.');
  let dupNote = '';
  const out = await tx(async (c) => {
    if (b.method && b.method !== 'cash') dupNote = await guardReference(c, clean(b.reference, 100), req.user.role);
    return recordPayment(c, {
      invoiceId: int(b.invoice_id) || 0, amount: num(b.amount), method: b.method || 'cash', reference: clean(b.reference, 100),
      paid_on: b.paid_on || null, received_by: req.user.name, note: clean(b.note, 300),
    });
  });
  if (dupNote) audit(req, 'payment.repeat_reference', 'payment', out.payment_id, dupNote.trim());
  res.status(201).json({ success: true, data: out });
}));

router.get('/payments/:id', auth('admin', 'accountant', 'student'), wrap(async (req, res) => {
  const { rows: [p] } = await query(
    `SELECT p.*, s.full_name AS student_name, s.student_no, s.father_name, s.phone, i.invoice_no, i.title AS invoice_title, i.amount AS invoice_amount,
            i.discount AS invoice_discount, i.paid AS invoice_paid
       FROM payments p JOIN students s ON s.id = p.student_id JOIN invoices i ON i.id = p.invoice_id WHERE p.id = $1`, [int(req.params.id)]);
  if (!p || (req.user.role === 'student' && p.student_id !== req.user.entity_id)) throw new AppError('Receipt not found.', 404);
  const { rows: s } = await query(`SELECT key, value FROM settings WHERE key IN ('institute_name','institute_phone','institute_email','institute_city')`);
  res.json({ success: true, data: { ...p, institute: Object.fromEntries(s.map((r) => [r.key, r.value])) } });
}));

router.post('/payments/:id/void', admin, wrap(async (req, res) => {
  const reason = clean(req.body?.reason, 300);
  if (!reason) throw new AppError('Please give a reason for voiding this payment.');
  await tx(async (c) => {
    const { rows: [p] } = await c.query(`SELECT * FROM payments WHERE id = $1 FOR UPDATE`, [int(req.params.id)]);
    if (!p) throw new AppError('Payment not found.', 404);
    if (p.is_void) throw new AppError('This payment is already void.', 409);
    const { rows: [inv] } = await c.query(`SELECT * FROM invoices WHERE id = $1 FOR UPDATE`, [p.invoice_id]);
    const paid = Math.max(0, money(Number(inv.paid) - Number(p.amount)));
    await c.query(`UPDATE payments SET is_void = TRUE, void_reason = $1 WHERE id = $2`, [reason, p.id]);
    await c.query(`UPDATE invoices SET paid = $1, status = $2 WHERE id = $3`, [paid, invoiceStatus({ amount: inv.amount, discount: inv.discount, paid, status: inv.status }), inv.id]);
  });
  audit(req, 'payment.void', 'payment', int(req.params.id), reason);
  res.json({ success: true });
}));

// ── Expenses & other income (same shape, two tables) ─────────────────────────
function ledger(path, table, dateCol, labelCol) {
  router.get(`/${path}`, staff, wrap(async (req, res) => {
    const { from, to, category } = req.query;
    const params = [];
    let where = 'WHERE 1=1';
    if (isDate(from)) { params.push(from); where += ` AND ${dateCol} >= $${params.length}`; }
    if (isDate(to)) { params.push(to); where += ` AND ${dateCol} <= $${params.length}`; }
    if (category) { params.push(String(category)); where += ` AND ${labelCol} = $${params.length}`; }
    const { limit, offset } = pickPage(req.query);
    const { rows } = await query(`SELECT * FROM ${table} ${where} ORDER BY ${dateCol} DESC, id DESC LIMIT ${limit} OFFSET ${offset}`, params);
    const { rows: [t] } = await query(`SELECT COUNT(*)::int AS c, COALESCE(SUM(amount),0)::float AS total FROM ${table} ${where}`, params);
    const { rows: cats } = await query(`SELECT DISTINCT ${labelCol} AS name FROM ${table} ORDER BY 1`);
    res.json({ success: true, data: rows, total: t.c, total_amount: t.total, categories: cats.map((r) => r.name) });
  }));
  const fields = (b) => {
    const label = clean(b[labelCol], 60);
    const title = clean(b.title, 200);
    const amount = money(num(b.amount));
    const date = b[dateCol] || new Date().toISOString().slice(0, 10);
    if (!label) throw new AppError('Category is required.');
    if (!title) throw new AppError('Title is required.');
    if (!(amount > 0)) throw new AppError('Amount must be greater than zero.');
    if (!isDate(date)) throw new AppError('Invalid date.');
    return { label, title, amount, date, method: METHODS.includes(b.method) ? b.method : 'cash', note: clean(b.note, 300), reference: clean(b.reference, 100) };
  };
  router.post(`/${path}`, staff, wrap(async (req, res) => {
    const f = fields(req.body || {});
    const { rows: [row] } = table === 'expenses'
      ? await query(`INSERT INTO expenses (category,title,amount,expense_date,method,reference,note,created_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
          [f.label, f.title, f.amount, f.date, f.method, f.reference, f.note, req.user.name])
      : await query(`INSERT INTO other_income (source,title,amount,income_date,method,note) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
          [f.label, f.title, f.amount, f.date, f.method, f.note]);
    audit(req, `${path}.create`, path, row.id, `${f.title} amount=${f.amount} date=${f.date}`);
    res.status(201).json({ success: true, data: row });
  }));
  router.put(`/${path}/:id`, staff, wrap(async (req, res) => {
    const f = fields(req.body || {});
    const { rows: [old] } = await query(`SELECT title, amount, ${dateCol}::text AS on_date FROM ${table} WHERE id = $1`, [int(req.params.id)]);
    const { rows: [row] } = table === 'expenses'
      ? await query(`UPDATE expenses SET category=$1,title=$2,amount=$3,expense_date=$4,method=$5,reference=$6,note=$7 WHERE id=$8 RETURNING *`,
          [f.label, f.title, f.amount, f.date, f.method, f.reference, f.note, int(req.params.id)])
      : await query(`UPDATE other_income SET source=$1,title=$2,amount=$3,income_date=$4,method=$5,note=$6 WHERE id=$7 RETURNING *`,
          [f.label, f.title, f.amount, f.date, f.method, f.note, int(req.params.id)]);
    if (!row) throw new AppError('Record not found.', 404);
    audit(req, `${path}.update`, path, row.id, `was: ${old.title} amount=${old.amount} date=${old.on_date} | now: ${f.title} amount=${f.amount} date=${f.date}`);
    res.json({ success: true, data: row });
  }));
  router.delete(`/${path}/:id`, admin, wrap(async (req, res) => {
    const { rows: [old] } = await query(`DELETE FROM ${table} WHERE id = $1 RETURNING title, amount`, [int(req.params.id)]);
    if (!old) throw new AppError('Record not found.', 404);
    audit(req, `${path}.delete`, path, int(req.params.id), `${old.title} amount=${old.amount}`);
    res.json({ success: true });
  }));
}
ledger('expenses', 'expenses', 'expense_date', 'category');
ledger('income', 'other_income', 'income_date', 'source');

// ── Dashboard & reports ──────────────────────────────────────────────────────
async function lowAttendance() {
  const { rows } = await query(
    `SELECT s.id, s.student_no, s.full_name, s.phone, b.name AS batch_name, COUNT(*)::int AS sessions,
            ROUND(100.0 * COUNT(*) FILTER (WHERE a.status IN ('present','late')) / COUNT(*))::int AS pct
       FROM attendance a JOIN students s ON s.id = a.student_id JOIN batches b ON b.id = a.batch_id
       JOIN enrollments e ON e.student_id = a.student_id AND e.batch_id = a.batch_id AND e.status = 'active'
      GROUP BY s.id, b.id HAVING COUNT(*) >= 4 AND 100.0 * COUNT(*) FILTER (WHERE a.status IN ('present','late')) / COUNT(*) < 75
      ORDER BY pct, s.full_name LIMIT 10`);
  return rows;
}

router.get('/dashboard', staff, wrap(async (_req, res) => {
  const month = ym();
  const q = (sql, p) => query(sql, p).then((r) => r.rows);
  const low_attendance = await lowAttendance();
  const [[leads], [apps], [students], [fees], [outstanding], [expenses], [salaries], [otherIncome], trend, courses, recent, overdue] = await Promise.all([
    q(`SELECT COUNT(*) FILTER (WHERE status='new')::int AS new_inquiries,
              COUNT(*) FILTER (WHERE follow_up_date <= CURRENT_DATE AND status NOT IN ('converted','lost'))::int AS follow_ups_due, COUNT(*)::int AS total FROM inquiries`),
    q(`SELECT COUNT(*) FILTER (WHERE status='pending')::int AS pending, COUNT(*) FILTER (WHERE status='waitlist')::int AS waitlist, COUNT(*) FILTER (WHERE status='approved')::int AS approved FROM applications`),
    q(`SELECT COUNT(*)::int AS active FROM students WHERE status = 'active'`),
    q(`SELECT COALESCE(SUM(amount),0)::float AS v FROM payments WHERE NOT is_void AND to_char(paid_on,'YYYY-MM') = $1`, [month]),
    q(`SELECT COALESCE(SUM(amount - discount - paid),0)::float AS v, COUNT(*)::int AS n FROM invoices WHERE status IN ('unpaid','partial')`),
    q(`SELECT COALESCE(SUM(amount),0)::float AS v FROM expenses WHERE to_char(expense_date,'YYYY-MM') = $1`, [month]),
    q(`SELECT COALESCE(SUM(net) FILTER (WHERE status='paid'),0)::float AS paid, COALESCE(SUM(net) FILTER (WHERE status<>'paid'),0)::float AS pending FROM salary_payments WHERE month = $1`, [month]),
    q(`SELECT COALESCE(SUM(amount),0)::float AS v FROM other_income WHERE to_char(income_date,'YYYY-MM') = $1`, [month]),
    q(`WITH m AS (SELECT to_char(date_trunc('month', CURRENT_DATE) - (g || ' month')::interval, 'YYYY-MM') AS month FROM generate_series(0,5) g)
       SELECT m.month,
         COALESCE((SELECT SUM(amount) FROM payments WHERE NOT is_void AND to_char(paid_on,'YYYY-MM') = m.month),0)::float AS fees,
         COALESCE((SELECT SUM(amount) FROM other_income WHERE to_char(income_date,'YYYY-MM') = m.month),0)::float AS other_income,
         COALESCE((SELECT SUM(amount) FROM expenses WHERE to_char(expense_date,'YYYY-MM') = m.month),0)::float AS expenses,
         COALESCE((SELECT SUM(net) FROM salary_payments WHERE status='paid' AND month = m.month),0)::float AS salaries
       FROM m ORDER BY m.month`),
    q(`SELECT c.id, c.name, (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id AND e.status='active') AS students,
              (SELECT COUNT(*)::int FROM applications a WHERE a.course_id = c.id AND a.status='pending') AS pending_applications
         FROM courses c WHERE c.is_active OR EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id) ORDER BY students DESC, c.name LIMIT 12`),
    q(`SELECT a.id, a.full_name, a.status, a.created_at, c.name AS course_name FROM applications a JOIN courses c ON c.id = a.course_id ORDER BY a.created_at DESC LIMIT 6`),
    q(`SELECT COUNT(*)::int AS n FROM invoices WHERE status IN ('unpaid','partial') AND due_date < CURRENT_DATE`),
  ]);
  res.json({ success: true, data: {
    month, inquiries: leads, applications: apps, students: students.active, overdue_invoices: overdue[0].n,
    finance: {
      fees_collected: fees.v, other_income: otherIncome.v, expenses: expenses.v, salaries_paid: salaries.paid, salaries_pending: salaries.pending,
      net: money(fees.v + otherIncome.v - expenses.v - salaries.paid), outstanding: outstanding.v, outstanding_invoices: outstanding.n,
    },
    trend, courses, recent_applications: recent, low_attendance,
  } });
}));

router.get('/reports/finance', staff, wrap(async (req, res) => {
  const from = isDate(req.query.from) ? req.query.from : `${new Date().getFullYear()}-01-01`;
  const to = isDate(req.query.to) ? req.query.to : new Date().toISOString().slice(0, 10);
  const p = [from, to];
  const [monthly, byCategory, totals] = await Promise.all([
    query(`WITH months AS (SELECT to_char(d,'YYYY-MM') AS month FROM generate_series(date_trunc('month',$1::date), date_trunc('month',$2::date), interval '1 month') d)
           SELECT m.month,
             COALESCE((SELECT SUM(amount) FROM payments WHERE NOT is_void AND to_char(paid_on,'YYYY-MM')=m.month AND paid_on BETWEEN $1 AND $2),0)::float AS fees,
             COALESCE((SELECT SUM(amount) FROM other_income WHERE to_char(income_date,'YYYY-MM')=m.month AND income_date BETWEEN $1 AND $2),0)::float AS other_income,
             COALESCE((SELECT SUM(amount) FROM expenses WHERE to_char(expense_date,'YYYY-MM')=m.month AND expense_date BETWEEN $1 AND $2),0)::float AS expenses,
             COALESCE((SELECT SUM(net) FROM salary_payments WHERE status='paid' AND month=m.month AND paid_on BETWEEN $1 AND $2),0)::float AS salaries
           FROM months m ORDER BY m.month`, p),
    query(`SELECT category, SUM(amount)::float AS total FROM expenses WHERE expense_date BETWEEN $1 AND $2 GROUP BY category ORDER BY total DESC`, p),
    query(`SELECT
      (SELECT COALESCE(SUM(amount),0) FROM payments WHERE NOT is_void AND paid_on BETWEEN $1 AND $2)::float AS fees,
      (SELECT COALESCE(SUM(amount),0) FROM other_income WHERE income_date BETWEEN $1 AND $2)::float AS other_income,
      (SELECT COALESCE(SUM(amount),0) FROM expenses WHERE expense_date BETWEEN $1 AND $2)::float AS expenses,
      (SELECT COALESCE(SUM(net),0) FROM salary_payments WHERE status='paid' AND paid_on BETWEEN $1 AND $2)::float AS salaries`, p),
  ]);
  const t = totals.rows[0];
  res.json({ success: true, data: { from, to, monthly: monthly.rows, expense_by_category: byCategory.rows, totals: { ...t, net: money(t.fees + t.other_income - t.expenses - t.salaries) } } });
}));

router.get('/reports/defaulters', staff, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT s.id, s.student_no, s.full_name, s.phone, COUNT(*)::int AS invoices, SUM(i.amount - i.discount - i.paid)::float AS due,
            MIN(i.due_date) AS oldest_due, (CURRENT_DATE - MIN(i.due_date))::int AS days_overdue
       FROM invoices i JOIN students s ON s.id = i.student_id
      WHERE i.status IN ('unpaid','partial') AND i.due_date < CURRENT_DATE GROUP BY s.id ORDER BY MIN(i.due_date)`);
  res.json({ success: true, data: rows });
}));

// Printable fee voucher for one invoice (with where to pay).
router.get('/invoices/:id/voucher', auth('admin', 'accountant', 'student'), wrap(async (req, res) => {
  const { rows: [i] } = await query(
    `SELECT i.*, (i.amount - i.discount - i.paid)::float AS balance, s.full_name, s.student_no, s.father_name, s.phone
       FROM invoices i JOIN students s ON s.id = i.student_id WHERE i.id = $1`, [int(req.params.id)]);
  if (!i || (req.user.role === 'student' && i.student_id !== req.user.entity_id)) throw new AppError('Invoice not found.', 404);
  const { rows: s } = await query(`SELECT key, value FROM settings WHERE key IN ('institute_name','institute_phone','institute_email','institute_city','payment_note','payment_accounts')`);
  const { rows: enr } = await query(`SELECT c.name AS course_name, b.name AS batch_name FROM enrollments e JOIN courses c ON c.id = e.course_id JOIN batches b ON b.id = e.batch_id WHERE e.student_id = $1 AND e.status = 'active' ORDER BY e.id DESC LIMIT 1`, [i.student_id]);
  res.json({ success: true, data: { invoice: i, enrollment: enr[0] || null, institute: Object.fromEntries(s.map((r) => [r.key, r.value])) } });
}));

// Revenue per course.
router.get('/reports/courses', staff, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT c.id, c.name,
       (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id AND e.status = 'active') AS students,
       COALESCE((SELECT SUM(i.amount - i.discount) FROM invoices i WHERE i.status <> 'cancelled' AND i.student_id IN (SELECT student_id FROM enrollments WHERE course_id = c.id)),0)::float AS billed,
       COALESCE((SELECT SUM(p.amount) FROM payments p WHERE NOT p.is_void AND p.student_id IN (SELECT student_id FROM enrollments WHERE course_id = c.id)),0)::float AS collected
       FROM courses c WHERE c.is_active OR EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id = c.id) ORDER BY collected DESC, c.name`);
  res.json({ success: true, data: rows.map((r) => ({ ...r, outstanding: money(r.billed - r.collected) })) });
}));

// Referral & promo performance.
router.get('/reports/referrals', staff, wrap(async (_req, res) => {
  const [promos, referrers, sources] = await Promise.all([
    query(`SELECT p.code, p.kind, p.value::float AS value, p.used, p.max_uses, p.is_active,
             (SELECT COUNT(*)::int FROM applications a WHERE a.promo_code = p.code) AS applications FROM promo_codes p ORDER BY p.used DESC, p.code`),
    query(`SELECT referred_by AS name, COUNT(*)::int AS applications, COUNT(*) FILTER (WHERE status = 'approved')::int AS admitted
             FROM applications WHERE referred_by IS NOT NULL AND referred_by <> '' GROUP BY referred_by ORDER BY admitted DESC, applications DESC LIMIT 50`),
    query(`SELECT COALESCE(NULLIF(how_heard,''),'Not given') AS source, COUNT(*)::int AS applications, COUNT(*) FILTER (WHERE status = 'approved')::int AS admitted
             FROM applications GROUP BY 1 ORDER BY applications DESC`),
  ]);
  res.json({ success: true, data: { promos: promos.rows, referrers: referrers.rows, sources: sources.rows } });
}));

module.exports = router;
