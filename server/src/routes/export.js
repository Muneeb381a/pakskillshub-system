/** CSV downloads (open directly in Excel). */
const express = require('express');
const { query } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, isDate } = require('../util');
const { audit } = require('../audit');

const router = express.Router();

const DATASETS = {
  students: { roles: ['admin', 'accountant', 'receptionist'],
    sql: `SELECT s.student_no, s.full_name, s.father_name, s.phone, s.email, s.cnic, s.status, s.joined_on,
            (SELECT string_agg(c.name, ' | ') FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = s.id AND e.status = 'active') AS courses,
            (SELECT COALESCE(SUM(i.amount - i.discount - i.paid),0) FROM invoices i WHERE i.student_id = s.id AND i.status IN ('unpaid','partial')) AS balance
          FROM students s ORDER BY s.student_no` },
  invoices: { roles: ['admin', 'accountant'],
    sql: `SELECT i.invoice_no, s.student_no, s.full_name, i.title, i.due_date, i.amount, i.discount, i.paid, (i.amount - i.discount - i.paid) AS balance, i.status
          FROM invoices i JOIN students s ON s.id = i.student_id ORDER BY i.id` },
  payments: { roles: ['admin', 'accountant'], dated: 'p.paid_on',
    sql: `SELECT p.receipt_no, s.student_no, s.full_name, i.invoice_no, p.amount, p.method, p.reference, p.paid_on, p.received_by, p.is_void
          FROM payments p JOIN students s ON s.id = p.student_id JOIN invoices i ON i.id = p.invoice_id WHERE 1=1 {RANGE} ORDER BY p.id` },
  expenses: { roles: ['admin', 'accountant'], dated: 'expense_date', sql: `SELECT expense_date, category, title, amount, method, note FROM expenses WHERE 1=1 {RANGE} ORDER BY expense_date, id` },
  income: { roles: ['admin', 'accountant'], dated: 'income_date', sql: `SELECT income_date, source, title, amount, method, note FROM other_income WHERE 1=1 {RANGE} ORDER BY income_date, id` },
  applications: { roles: ['admin', 'accountant', 'receptionist'],
    sql: `SELECT a.tracking_code, a.created_at, a.full_name, a.phone, a.email, c.name AS course, a.status, a.how_heard, a.promo_code, a.referred_by
          FROM applications a JOIN courses c ON c.id = a.course_id ORDER BY a.id` },
  inquiries: { roles: ['admin', 'accountant', 'receptionist'], sql: `SELECT * FROM inquiries ORDER BY id` },
};

const cell = (v) => {
  if (v === null || v === undefined) return '';
  let s = v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/* Everything in the database as one file, for safe keeping. src/restore.js loads it back.
   It holds personal details and password hashes, so only an administrator can take it. */
router.get('/backup', auth('admin'), wrap(async (req, res) => {
  const { rows: tables } = await query(
    `SELECT table_name AS t FROM information_schema.tables WHERE table_schema = 'public' AND table_type = 'BASE TABLE' ORDER BY 1`);
  const parts = [];
  for (const { t } of tables) {
    // Postgres writes the JSON itself, so dates and money keep their exact values
    const { rows: [r] } = await query(`SELECT COALESCE(json_agg(x), '[]')::text AS j FROM "${t}" x`);
    parts.push(`${JSON.stringify(t)}:${r.j}`);
  }
  audit(req, 'backup', 'database', null, `${tables.length} tables`);
  const day = new Date().toISOString().slice(0, 10);
  res.set('Content-Type', 'application/json; charset=utf-8').set('Cache-Control', 'no-store')
    .set('Content-Disposition', `attachment; filename="pakskillshub-backup-${day}.json"`)
    .send(`{"made_at":${JSON.stringify(new Date().toISOString())},"tables":{${parts.join(',')}}}`);
}));

router.get('/export/:type', auth('admin', 'accountant', 'receptionist'), wrap(async (req, res) => {
  const d = DATASETS[req.params.type];
  if (!d) throw new AppError('Unknown export.', 404);
  if (!d.roles.includes(req.user.role)) throw new AppError('You do not have permission to do this.', 403, 'FORBIDDEN');
  const params = [];
  let range = '';
  if (d.dated) {
    if (isDate(req.query.from)) { params.push(req.query.from); range += ` AND ${d.dated} >= $${params.length}`; }
    if (isDate(req.query.to)) { params.push(req.query.to); range += ` AND ${d.dated} <= $${params.length}`; }
  }
  const { rows, fields } = await query(d.sql.replace('{RANGE}', range), params);
  const cols = fields.map((f) => f.name);
  const csv = '﻿' + [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');
  audit(req, 'export', req.params.type, null, `${rows.length} rows`);
  res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', `attachment; filename="${req.params.type}-${new Date().toISOString().slice(0, 10)}.csv"`).send(csv);
}));

module.exports = router;
