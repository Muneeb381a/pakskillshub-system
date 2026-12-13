/** Daily attendance per batch. Teachers may only touch their own batches. */
const express = require('express');
const { query, tx } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, int, isDate, today } = require('../util');

const router = express.Router();
const STATUSES = ['present', 'absent', 'late', 'leave'];

async function guardBatch(req, batchId) {
  const { rows: [b] } = await query(`SELECT id, teacher_id, name FROM batches WHERE id = $1`, [batchId]);
  if (!b) throw new AppError('Batch not found.', 404);
  if (req.user.role === 'teacher' && b.teacher_id !== req.user.entity_id) throw new AppError('This is not your batch.', 403, 'FORBIDDEN');
  return b;
}

router.get('/attendance', auth('admin', 'accountant', 'teacher'), wrap(async (req, res) => {
  const batchId = int(req.query.batch_id) || 0;
  const date = isDate(req.query.date) ? req.query.date : today();
  const batch = await guardBatch(req, batchId);
  const { rows } = await query(
    `SELECT s.id AS student_id, s.student_no, s.full_name, a.status
       FROM enrollments e JOIN students s ON s.id = e.student_id
       LEFT JOIN attendance a ON a.student_id = s.id AND a.batch_id = e.batch_id AND a.date = $2
      WHERE e.batch_id = $1 AND e.status = 'active' ORDER BY s.full_name`, [batchId, date]);
  res.json({ success: true, batch, date, data: rows });
}));

router.put('/attendance', auth('admin', 'teacher'), wrap(async (req, res) => {
  const b = req.body || {};
  const batchId = int(b.batch_id) || 0;
  const date = b.date || today();
  if (!isDate(date)) throw new AppError('Invalid date.');
  if (date > today()) throw new AppError('You cannot mark attendance for a future date.');
  await guardBatch(req, batchId);
  const records = Array.isArray(b.records) ? b.records.slice(0, 500) : [];
  if (!records.length) throw new AppError('No attendance records sent.');
  for (const r of records) if (!STATUSES.includes(r.status) || !int(r.student_id)) throw new AppError('Invalid attendance record.');
  await tx(async (c) => {
    const { rows: ok } = await c.query(`SELECT student_id FROM enrollments WHERE batch_id = $1 AND status = 'active'`, [batchId]);
    const allowed = new Set(ok.map((x) => x.student_id));
    for (const r of records) {
      if (!allowed.has(int(r.student_id))) throw new AppError('A student in the list is not enrolled in this batch.');
      await c.query(
        `INSERT INTO attendance (batch_id, student_id, date, status) VALUES ($1,$2,$3,$4)
         ON CONFLICT (batch_id, student_id, date) DO UPDATE SET status = EXCLUDED.status`, [batchId, int(r.student_id), date, r.status]);
    }
  });
  res.json({ success: true, saved: records.length });
}));

// Per-student totals for a batch.
router.get('/attendance/summary', auth('admin', 'accountant', 'teacher'), wrap(async (req, res) => {
  const batchId = int(req.query.batch_id) || 0;
  await guardBatch(req, batchId);
  const { rows } = await query(
    `SELECT s.id AS student_id, s.student_no, s.full_name,
            COUNT(*) FILTER (WHERE a.status='present')::int AS present, COUNT(*) FILTER (WHERE a.status='late')::int AS late,
            COUNT(*) FILTER (WHERE a.status='absent')::int AS absent, COUNT(*) FILTER (WHERE a.status='leave')::int AS leave,
            COUNT(a.id)::int AS total
       FROM enrollments e JOIN students s ON s.id = e.student_id
       LEFT JOIN attendance a ON a.student_id = s.id AND a.batch_id = e.batch_id
      WHERE e.batch_id = $1 AND e.status = 'active' GROUP BY s.id ORDER BY s.full_name`, [batchId]);
  res.json({ success: true, data: rows.map((r) => ({ ...r, percent: r.total ? Math.round(((r.present + r.late) / r.total) * 100) : null })) });
}));

module.exports = router;
