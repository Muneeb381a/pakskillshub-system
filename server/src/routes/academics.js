/** Assessments & marks, class materials, teacher attendance, weekly timetable. */
const express = require('express');
const { query, tx } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int, num, isDate, today } = require('../util');
const { audit } = require('../audit');

const router = express.Router();
const staff = auth('admin', 'accountant');
const academic = auth('admin', 'accountant', 'teacher');
const KINDS = ['quiz', 'assignment', 'midterm', 'final', 'project'];
const MKINDS = ['link', 'slides', 'video', 'assignment', 'note'];

async function guardBatch(req, batchId) {
  const { rows: [b] } = await query(`SELECT id, teacher_id, name FROM batches WHERE id = $1`, [batchId]);
  if (!b) throw new AppError('Batch not found.', 404);
  if (req.user.role === 'teacher' && b.teacher_id !== req.user.entity_id) throw new AppError('This is not your batch.', 403, 'FORBIDDEN');
  return b;
}
async function guardAssessment(req, id) {
  const { rows: [a] } = await query(`SELECT * FROM assessments WHERE id = $1`, [id]);
  if (!a) throw new AppError('Assessment not found.', 404);
  await guardBatch(req, a.batch_id);
  return a;
}

// ── Assessments ──────────────────────────────────────────────────────────────
router.get('/assessments', academic, wrap(async (req, res) => {
  const batchId = int(req.query.batch_id) || 0;
  await guardBatch(req, batchId);
  const { rows } = await query(
    `SELECT a.*, a.total_marks::float AS total, (SELECT COUNT(*)::int FROM assessment_marks m WHERE m.assessment_id = a.id AND m.marks IS NOT NULL) AS marked
       FROM assessments a WHERE a.batch_id = $1 ORDER BY a.held_on DESC NULLS LAST, a.id DESC`, [batchId]);
  res.json({ success: true, data: rows });
}));

router.post('/assessments', academic, wrap(async (req, res) => {
  const b = req.body || {};
  await guardBatch(req, int(b.batch_id) || 0);
  const title = clean(b.title, 150);
  const total = num(b.total_marks);
  if (!title) throw new AppError('Title is required.');
  if (!(total > 0) || total > 10000) throw new AppError('Total marks must be greater than zero.');
  if (b.held_on && !isDate(b.held_on)) throw new AppError('Invalid date.');
  const { rows: [row] } = await query(
    `INSERT INTO assessments (batch_id, title, kind, total_marks, held_on) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [int(b.batch_id), title, KINDS.includes(b.kind) ? b.kind : 'quiz', total, b.held_on || today()]);
  res.status(201).json({ success: true, data: row });
}));

router.delete('/assessments/:id', academic, wrap(async (req, res) => {
  const a = await guardAssessment(req, int(req.params.id));
  await query(`DELETE FROM assessments WHERE id = $1`, [a.id]);
  audit(req, 'assessment.delete', 'assessment', a.id, a.title);
  res.json({ success: true });
}));

router.get('/assessments/:id/marks', academic, wrap(async (req, res) => {
  const a = await guardAssessment(req, int(req.params.id));
  const { rows } = await query(
    `SELECT s.id AS student_id, s.student_no, s.full_name, m.marks::float AS marks, m.remark
       FROM enrollments e JOIN students s ON s.id = e.student_id
       LEFT JOIN assessment_marks m ON m.student_id = s.id AND m.assessment_id = $2
      WHERE e.batch_id = $1 AND e.status IN ('active','completed') ORDER BY s.full_name`, [a.batch_id, a.id]);
  res.json({ success: true, data: { assessment: { ...a, total_marks: Number(a.total_marks) }, students: rows } });
}));

router.put('/assessments/:id/marks', academic, wrap(async (req, res) => {
  const a = await guardAssessment(req, int(req.params.id));
  const list = Array.isArray(req.body?.marks) ? req.body.marks : [];
  if (list.length > 500) throw new AppError('Too many rows.');
  await tx(async (c) => {
    for (const m of list) {
      const sid = int(m.student_id);
      if (!sid) continue;
      const blank = m.marks === null || m.marks === '' || m.marks === undefined;
      const v = blank ? null : Number(m.marks);
      if (!blank && (!Number.isFinite(v) || v < 0 || v > Number(a.total_marks))) throw new AppError(`Marks must be between 0 and ${a.total_marks}.`);
      const { rows: [en] } = await c.query(`SELECT 1 FROM enrollments WHERE student_id = $1 AND batch_id = $2`, [sid, a.batch_id]);
      if (!en) continue;
      await c.query(
        `INSERT INTO assessment_marks (assessment_id, student_id, marks, remark) VALUES ($1,$2,$3,$4)
         ON CONFLICT (assessment_id, student_id) DO UPDATE SET marks = EXCLUDED.marks, remark = EXCLUDED.remark`,
        [a.id, sid, v, clean(m.remark, 200)]);
    }
  });
  res.json({ success: true });
}));

const gradeOf = (pct) => (pct >= 85 ? 'A' : pct >= 75 ? 'B' : pct >= 65 ? 'C' : pct >= 50 ? 'D' : 'F');
router.get('/batches/:id/results', academic, wrap(async (req, res) => {
  const batch = await guardBatch(req, int(req.params.id));
  const { rows: assessments } = await query(`SELECT id, title, kind, total_marks::float AS total, held_on FROM assessments WHERE batch_id = $1 ORDER BY held_on NULLS LAST, id`, [batch.id]);
  const { rows: students } = await query(
    `SELECT s.id, s.student_no, s.full_name FROM enrollments e JOIN students s ON s.id = e.student_id WHERE e.batch_id = $1 AND e.status IN ('active','completed') ORDER BY s.full_name`, [batch.id]);
  const { rows: marks } = await query(`SELECT m.assessment_id, m.student_id, m.marks::float AS marks FROM assessment_marks m JOIN assessments a ON a.id = m.assessment_id WHERE a.batch_id = $1`, [batch.id]);
  const byKey = new Map(marks.map((m) => [`${m.assessment_id}:${m.student_id}`, m.marks]));
  const data = students.map((s) => {
    let got = 0, out = 0;
    const scores = assessments.map((a) => {
      const v = byKey.get(`${a.id}:${s.id}`);
      if (v !== undefined && v !== null) { got += v; out += a.total; }
      return v ?? null;
    });
    const pct = out ? Math.round((got / out) * 100) : null;
    return { ...s, scores, obtained: got, out_of: out, percentage: pct, grade: pct == null ? null : gradeOf(pct) };
  });
  res.json({ success: true, data: { batch: { id: batch.id, name: batch.name }, assessments, students: data } });
}));

// ── Class materials ──────────────────────────────────────────────────────────
router.get('/materials', academic, wrap(async (req, res) => {
  const batchId = int(req.query.batch_id) || 0;
  await guardBatch(req, batchId);
  const { rows } = await query(`SELECT * FROM materials WHERE batch_id = $1 ORDER BY created_at DESC`, [batchId]);
  res.json({ success: true, data: rows });
}));

router.post('/materials', academic, wrap(async (req, res) => {
  const b = req.body || {};
  await guardBatch(req, int(b.batch_id) || 0);
  const title = clean(b.title, 200);
  const url = clean(b.url, 1000);
  if (!title) throw new AppError('Title is required.');
  if (url && !/^https?:\/\//i.test(url)) throw new AppError('The link must start with http:// or https://');
  if (!url && !clean(b.note, 2000)) throw new AppError('Add a link or a note.');
  const { rows: [row] } = await query(
    `INSERT INTO materials (batch_id, title, kind, url, note, created_by) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
    [int(b.batch_id), title, MKINDS.includes(b.kind) ? b.kind : 'link', url, clean(b.note, 2000), req.user.name]);
  res.status(201).json({ success: true, data: row });
}));

router.delete('/materials/:id', academic, wrap(async (req, res) => {
  const { rows: [m] } = await query(`SELECT * FROM materials WHERE id = $1`, [int(req.params.id)]);
  if (!m) throw new AppError('Material not found.', 404);
  await guardBatch(req, m.batch_id);
  await query(`DELETE FROM materials WHERE id = $1`, [m.id]);
  res.json({ success: true });
}));

// ── Teacher attendance ───────────────────────────────────────────────────────
router.get('/teacher-attendance', staff, wrap(async (req, res) => {
  const date = isDate(req.query.date) ? req.query.date : today();
  const { rows } = await query(
    `SELECT t.id AS teacher_id, t.full_name AS name, a.status, a.note FROM teachers t
       LEFT JOIN teacher_attendance a ON a.teacher_id = t.id AND a.date = $1 WHERE t.status = 'active' ORDER BY t.full_name`, [date]);
  res.json({ success: true, data: { date, teachers: rows } });
}));

router.put('/teacher-attendance', staff, wrap(async (req, res) => {
  const date = req.body?.date;
  if (!isDate(date)) throw new AppError('Invalid date.');
  if (new Date(date) > new Date(Date.now() + 86_400_000)) throw new AppError('You cannot mark a future date.');
  const list = Array.isArray(req.body?.records) ? req.body.records : [];
  await tx(async (c) => {
    for (const r of list) {
      const tid = int(r.teacher_id);
      if (!tid) continue;
      if (!['present', 'absent', 'late', 'leave'].includes(r.status)) {
        await c.query(`DELETE FROM teacher_attendance WHERE teacher_id = $1 AND date = $2`, [tid, date]);
        continue;
      }
      await c.query(
        `INSERT INTO teacher_attendance (teacher_id, date, status, note) VALUES ($1,$2,$3,$4)
         ON CONFLICT (teacher_id, date) DO UPDATE SET status = EXCLUDED.status, note = EXCLUDED.note`, [tid, date, r.status, clean(r.note, 200)]);
    }
  });
  res.json({ success: true });
}));

router.get('/teacher-attendance/summary', staff, wrap(async (req, res) => {
  const month = /^\d{4}-\d{2}$/.test(req.query.month || '') ? req.query.month : today().slice(0, 7);
  const { rows } = await query(
    `SELECT t.id AS teacher_id, t.full_name AS name,
       COUNT(*) FILTER (WHERE a.status = 'present')::int AS present, COUNT(*) FILTER (WHERE a.status = 'late')::int AS late,
       COUNT(*) FILTER (WHERE a.status = 'absent')::int AS absent, COUNT(*) FILTER (WHERE a.status = 'leave')::int AS leave
       FROM teachers t LEFT JOIN teacher_attendance a ON a.teacher_id = t.id AND to_char(a.date,'YYYY-MM') = $1
      WHERE t.status = 'active' GROUP BY t.id ORDER BY t.full_name`, [month]);
  res.json({ success: true, data: { month, rows } });
}));

// ── Timetable ────────────────────────────────────────────────────────────────
router.get('/timetable', auth('admin', 'accountant', 'receptionist', 'teacher'), wrap(async (req, res) => {
  const params = [];
  let where = `WHERE b.status = 'active' AND b.class_days IS NOT NULL AND b.start_time IS NOT NULL`;
  if (req.user.role === 'teacher') { params.push(req.user.entity_id); where += ` AND b.teacher_id = $1`; }
  const { rows } = await query(
    `SELECT b.id, b.name, b.class_days, to_char(b.start_time,'HH24:MI') AS start_time, to_char(b.end_time,'HH24:MI') AS end_time, b.room,
            c.name AS course_name, t.full_name AS teacher_name
       FROM batches b JOIN courses c ON c.id = b.course_id LEFT JOIN teachers t ON t.id = b.teacher_id ${where} ORDER BY b.start_time, b.name`, params);
  res.json({ success: true, data: rows });
}));

module.exports = router;
