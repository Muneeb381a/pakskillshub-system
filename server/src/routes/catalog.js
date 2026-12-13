/** Courses and batches (admin). */
const express = require('express');
const { query } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, num, int, isDate } = require('../util');
const { audit } = require('../audit');

const router = express.Router();
const admin = auth('admin');

const arr = (v) => (Array.isArray(v) ? v : []);

function courseFields(b) {
  const code = clean(b.code, 20);
  const name = clean(b.name, 150);
  if (!code || !name) throw new AppError('Course code and name are required.');
  if (!/^[A-Za-z0-9-]+$/.test(code)) throw new AppError('Course code may contain letters, numbers and dashes only.');
  return {
    code: code.toUpperCase(), name, tagline: clean(b.tagline, 250), description: clean(b.description, 5000),
    category: clean(b.category, 60), level: clean(b.level, 60) || 'Beginner',
    duration_weeks: b.duration_weeks === '' || b.duration_weeks == null ? null : Math.round(num(b.duration_weeks)),
    total_hours: b.total_hours === '' || b.total_hours == null ? null : Math.round(num(b.total_hours)),
    fee: Math.max(0, num(b.fee)), registration_fee: Math.max(0, num(b.registration_fee)),
    installments: Math.min(12, Math.max(1, Math.round(num(b.installments, 1)))),
    modules: JSON.stringify(arr(b.modules)), outcomes: JSON.stringify(arr(b.outcomes)),
    prerequisites: clean(b.prerequisites, 1000), is_active: b.is_active === undefined ? true : !!b.is_active, sort_order: Math.round(num(b.sort_order)),
  };
}

router.get('/courses', auth('admin', 'accountant', 'receptionist', 'teacher'), wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT c.*,
       (SELECT COUNT(*)::int FROM batches b WHERE b.course_id = c.id) AS batches,
       (SELECT COUNT(*)::int FROM enrollments e WHERE e.course_id = c.id AND e.status = 'active') AS students,
       (SELECT COUNT(*)::int FROM applications a WHERE a.course_id = c.id AND a.status = 'pending') AS pending_applications
     FROM courses c ORDER BY c.sort_order, c.name`);
  res.json({ success: true, data: rows });
}));

const COURSE_COLS = 'code,name,tagline,description,category,level,duration_weeks,total_hours,fee,registration_fee,installments,modules,outcomes,prerequisites,is_active,sort_order';
router.post('/courses', admin, wrap(async (req, res) => {
  const f = courseFields(req.body || {});
  const { rows: [row] } = await query(
    `INSERT INTO courses (${COURSE_COLS}) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$16) RETURNING *`,
    [f.code, f.name, f.tagline, f.description, f.category, f.level, f.duration_weeks, f.total_hours, f.fee, f.registration_fee,
     f.installments, f.modules, f.outcomes, f.prerequisites, f.is_active, f.sort_order]);
  res.status(201).json({ success: true, data: row });
}));

router.put('/courses/:id', admin, wrap(async (req, res) => {
  const f = courseFields(req.body || {});
  const { rows: [row] } = await query(
    `UPDATE courses SET code=$1,name=$2,tagline=$3,description=$4,category=$5,level=$6,duration_weeks=$7,total_hours=$8,fee=$9,
       registration_fee=$10,installments=$11,modules=$12::jsonb,outcomes=$13::jsonb,prerequisites=$14,is_active=$15,sort_order=$16,updated_at=NOW()
     WHERE id=$17 RETURNING *`,
    [f.code, f.name, f.tagline, f.description, f.category, f.level, f.duration_weeks, f.total_hours, f.fee, f.registration_fee,
     f.installments, f.modules, f.outcomes, f.prerequisites, f.is_active, f.sort_order, int(req.params.id)]);
  if (!row) throw new AppError('Course not found.', 404);
  res.json({ success: true, data: row });
}));

router.delete('/courses/:id', admin, wrap(async (req, res) => {
  const id = int(req.params.id);
  const { rows: [u] } = await query(
    `SELECT (SELECT COUNT(*) FROM batches WHERE course_id=$1)::int AS b, (SELECT COUNT(*) FROM applications WHERE course_id=$1)::int AS a,
            (SELECT COUNT(*) FROM enrollments WHERE course_id=$1)::int AS e`, [id]);
  if (u.b || u.a || u.e) throw new AppError('This course has batches, applications or students. Hide it instead of deleting.', 409);
  const { rowCount } = await query(`DELETE FROM courses WHERE id = $1`, [id]);
  if (!rowCount) throw new AppError('Course not found.', 404);
  res.json({ success: true });
}));

// ── Batches ──────────────────────────────────────────────────────────────────
router.get('/batches', auth('admin', 'accountant', 'receptionist', 'teacher'), wrap(async (req, res) => {
  const params = [];
  let where = 'WHERE 1=1';
  if (req.query.course_id) { params.push(int(req.query.course_id) || 0); where += ` AND b.course_id = $${params.length}`; }
  if (req.user.role === 'teacher') { params.push(req.user.entity_id || 0); where += ` AND b.teacher_id = $${params.length}`; }
  const { rows } = await query(
    `SELECT b.*, c.name AS course_name, c.code AS course_code, t.full_name AS teacher_name,
            (SELECT COUNT(*)::int FROM enrollments e WHERE e.batch_id = b.id AND e.status = 'active') AS enrolled
       FROM batches b JOIN courses c ON c.id = b.course_id LEFT JOIN teachers t ON t.id = b.teacher_id
       ${where} ORDER BY b.start_date DESC NULLS LAST, b.id DESC`, params);
  res.json({ success: true, data: rows });
}));

async function saveBatch(req, res, id) {
  const b = req.body || {};
  const { rows: [course] } = await query(`SELECT id, name FROM courses WHERE id = $1`, [int(b.course_id) || 0]);
  if (!course) throw new AppError('Choose a valid course.');
  const label = clean(b.label, 30);
  if (!label) throw new AppError('Batch label is required (for example B1).');
  if (b.start_date && !isDate(b.start_date)) throw new AppError('Invalid start date.');
  if (b.end_date && !isDate(b.end_date)) throw new AppError('Invalid end date.');
  if (b.start_date && b.end_date && b.end_date < b.start_date) throw new AppError('End date cannot be before the start date.');
  const days = clean(b.class_days, 30);
  const t1 = /^\d{2}:\d{2}$/.test(b.start_time || '') ? b.start_time : null;
  const t2 = /^\d{2}:\d{2}$/.test(b.end_time || '') ? b.end_time : null;
  if (t1 && t2 && t2 <= t1) throw new AppError('Class end time must be after the start time.');
  if (days && t1 && t2 && !b.force && String(b.status || 'active') === 'active') {
    const mine = days.split(',').map((d) => d.trim()).filter(Boolean);
    const { rows: others } = await query(
      `SELECT b2.name, b2.class_days, b2.room, b2.teacher_id FROM batches b2
        WHERE b2.status = 'active' AND b2.id <> COALESCE($1, -1) AND b2.class_days IS NOT NULL AND b2.start_time IS NOT NULL AND b2.end_time IS NOT NULL
          AND b2.start_time < $3::time AND b2.end_time > $2::time`, [id, t1, t2]);
    const hit = others.find((o) => o.class_days.split(',').some((d) => mine.includes(d.trim()))
      && ((int(b.teacher_id) && o.teacher_id === int(b.teacher_id)) || (clean(b.room, 30) && o.room && o.room.toLowerCase() === clean(b.room, 30).toLowerCase())));
    if (hit) throw new AppError(`Time clash with "${hit.name}" (same teacher or room at an overlapping time). Change the time or tick "save anyway".`, 409, 'CLASH');
  }
  const vals = [course.id, label, `${course.name} – ${label}`.slice(0, 200), b.start_date || null, b.end_date || null, clean(b.schedule, 150),
    ['onsite', 'online', 'hybrid'].includes(b.mode) ? b.mode : 'onsite', Math.max(1, Math.round(num(b.capacity, 25))), clean(b.room, 30),
    int(b.teacher_id), !!b.admissions_open, ['active', 'completed', 'inactive'].includes(b.status) ? b.status : 'active', days, t1, t2];
  let row;
  if (id) {
    ({ rows: [row] } = await query(
      `UPDATE batches SET course_id=$1,label=$2,name=$3,start_date=$4,end_date=$5,schedule=$6,mode=$7,capacity=$8,room=$9,teacher_id=$10,admissions_open=$11,status=$12,class_days=$13,start_time=$14,end_time=$15
        WHERE id=$16 RETURNING *`, [...vals, id]));
    if (!row) throw new AppError('Batch not found.', 404);
  } else {
    ({ rows: [row] } = await query(
      `INSERT INTO batches (course_id,label,name,start_date,end_date,schedule,mode,capacity,room,teacher_id,admissions_open,status,class_days,start_time,end_time)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`, vals));
  }
  res.status(id ? 200 : 201).json({ success: true, data: row });
}
router.post('/batches', admin, wrap((req, res) => saveBatch(req, res, null)));
router.put('/batches/:id', admin, wrap((req, res) => saveBatch(req, res, int(req.params.id))));

router.delete('/batches/:id', admin, wrap(async (req, res) => {
  const id = int(req.params.id);
  const { rows: [n] } = await query(`SELECT COUNT(*)::int AS c FROM enrollments WHERE batch_id = $1`, [id]);
  if (n.c) throw new AppError('This batch has students. Mark it inactive instead of deleting.', 409);
  const { rowCount } = await query(`DELETE FROM batches WHERE id = $1`, [id]);
  if (!rowCount) throw new AppError('Batch not found.', 404);
  res.json({ success: true });
}));

module.exports = router;
