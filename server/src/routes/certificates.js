/** Certificates: issue, revoke, list, print data. Public verification lives in public.js. */
const crypto = require('crypto');
const express = require('express');
const { query, tx } = require('../db');
const { auth } = require('../auth');
const { audit } = require('../audit');
const { AppError, wrap, clean, int, isDate, pad, today } = require('../util');

const router = express.Router();
// Random ending so that nobody can walk through certificate numbers on the public check and read student names.
const CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const certSuffix = () => [...crypto.randomBytes(6)].map((b) => CHARS[b % CHARS.length]).join('');
const admin = auth('admin');

router.get('/certificates', auth('admin', 'accountant'), wrap(async (req, res) => {
  const params = [];
  let where = '';
  if (req.query.search) { params.push(`%${req.query.search}%`); where = `WHERE s.full_name ILIKE $1 OR c.cert_no ILIKE $1 OR s.student_no ILIKE $1`; }
  const { rows } = await query(
    `SELECT ct.*, s.full_name AS student_name, s.student_no, co.name AS course_name, co.code AS course_code
       FROM certificates ct JOIN students s ON s.id = ct.student_id JOIN courses co ON co.id = ct.course_id ${where.replace(/\bc\./g, 'ct.')}
      ORDER BY ct.created_at DESC LIMIT 300`, params);
  res.json({ success: true, data: rows });
}));

router.post('/certificates', admin, wrap(async (req, res) => {
  const b = req.body || {};
  const issued_on = b.issued_on || today();
  if (!isDate(issued_on)) throw new AppError('Invalid date.');
  const grade = clean(b.grade, 20);
  const row = await tx(async (c) => {
    const { rows: [e] } = await c.query(`SELECT * FROM enrollments WHERE id = $1 FOR UPDATE`, [int(b.enrollment_id) || 0]);
    if (!e) throw new AppError('Enrolment not found.', 404);
    if (e.status === 'dropped') throw new AppError('A dropped student cannot receive a certificate.');
    const { rows: [dup] } = await c.query(`SELECT cert_no, revoked FROM certificates WHERE student_id = $1 AND course_id = $2`, [e.student_id, e.course_id]);
    if (dup) throw new AppError(`A certificate (${dup.cert_no}) already exists for this course${dup.revoked ? ' (revoked)' : ''}.`, 409);
    const { rows: [cert] } = await c.query(
      `INSERT INTO certificates (cert_no, student_id, enrollment_id, course_id, grade, issued_on) VALUES ('T' || substr(gen_random_uuid()::text,1,20),$1,$2,$3,$4,$5) RETURNING id`,
      [e.student_id, e.id, e.course_id, grade, issued_on]);
    const { rows: [out] } = await c.query(`UPDATE certificates SET cert_no = $1 WHERE id = $2 RETURNING *`,
      [`PSH-C-${new Date().getFullYear()}-${pad(cert.id, 4)}-${certSuffix()}`, cert.id]);
    await c.query(`UPDATE enrollments SET status = 'completed' WHERE id = $1`, [e.id]);
    return out;
  });
  audit(req, 'certificate.issue', 'certificate', row.id, row.cert_no);
  res.status(201).json({ success: true, data: row });
}));

router.post('/certificates/:id/revoke', admin, wrap(async (req, res) => {
  const { rowCount } = await query(`UPDATE certificates SET revoked = $1 WHERE id = $2`, [req.body?.revoked !== false, int(req.params.id)]);
  if (!rowCount) throw new AppError('Certificate not found.', 404);
  audit(req, req.body?.revoked === false ? 'certificate.restore' : 'certificate.revoke', 'certificate', int(req.params.id));
  res.json({ success: true });
}));

router.get('/certificates/:id/print', auth('admin', 'accountant', 'student'), wrap(async (req, res) => {
  const { rows: [r] } = await query(
    `SELECT ct.*, s.full_name AS student_name, s.father_name, s.student_no, co.name AS course_name, co.duration_weeks, co.total_hours
       FROM certificates ct JOIN students s ON s.id = ct.student_id JOIN courses co ON co.id = ct.course_id WHERE ct.id = $1`, [int(req.params.id)]);
  if (!r || (req.user.role === 'student' && r.student_id !== req.user.entity_id)) throw new AppError('Certificate not found.', 404);
  const { rows: s } = await query(`SELECT key, value FROM settings WHERE key IN ('institute_name','institute_city')`);
  res.json({ success: true, data: { ...r, institute: Object.fromEntries(s.map((x) => [x.key, x.value])) } });
}));

module.exports = router;
