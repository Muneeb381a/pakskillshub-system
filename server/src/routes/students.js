const express = require('express');
const bcrypt = require('bcryptjs');
const { query, tx } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int, num, digits, validPhone, validEmail, pickPage, isDate, today } = require('../util');
const { audit } = require('../audit');
const { createStudent, enrollStudent, createFeePlan, genPassword } = require('../services/people');

const router = express.Router();
const staff = auth('admin', 'accountant');
const admin = auth('admin');
const desk = auth('admin', 'accountant', 'receptionist');

router.get('/students', desk, wrap(async (req, res) => {
  const { search, status, batch_id, course_id } = req.query;
  const params = [];
  let where = 'WHERE 1=1';
  if (['active', 'inactive', 'graduated'].includes(status)) { params.push(status); where += ` AND s.status = $${params.length}`; }
  if (batch_id) { params.push(int(batch_id) || 0); where += ` AND EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.batch_id = $${params.length})`; }
  if (course_id) { params.push(int(course_id) || 0); where += ` AND EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = s.id AND e.course_id = $${params.length})`; }
  if (search) { params.push(`%${search}%`); where += ` AND (s.full_name ILIKE $${params.length} OR s.phone ILIKE $${params.length} OR s.student_no ILIKE $${params.length} OR s.cnic ILIKE $${params.length})`; }
  const { limit, offset } = pickPage(req.query);
  const { rows } = await query(
    `SELECT s.id, s.student_no, s.full_name, s.phone, s.email, s.status, s.joined_on,
       (SELECT string_agg(c.name, ', ' ORDER BY c.name) FROM enrollments e JOIN courses c ON c.id = e.course_id WHERE e.student_id = s.id AND e.status = 'active') AS courses,
       (SELECT COALESCE(SUM(i.amount - i.discount - i.paid),0)::float FROM invoices i WHERE i.student_id = s.id AND i.status IN ('unpaid','partial')) AS balance
       FROM students s ${where} ORDER BY s.created_at DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const { rows: [t] } = await query(`SELECT COUNT(*)::int AS c FROM students s ${where}`, params);
  res.json({ success: true, data: rows, total: t.c });
}));

/** Everything about one student — shared by staff view and the student's own portal. */
async function studentProfile(id) {
  const { rows: [student] } = await query(`SELECT * FROM students WHERE id = $1`, [id]);
  if (!student) return null;
  const [enrollments, invoices, payments, attendance, certificates] = await Promise.all([
    query(`SELECT e.*, b.name AS batch_name, b.schedule, b.start_date, c.name AS course_name, c.code AS course_code
             FROM enrollments e JOIN batches b ON b.id = e.batch_id JOIN courses c ON c.id = e.course_id WHERE e.student_id = $1 ORDER BY e.enrolled_on DESC, e.id DESC`, [id]),
    query(`SELECT * FROM invoices WHERE student_id = $1 ORDER BY due_date NULLS LAST, id`, [id]),
    query(`SELECT * FROM payments WHERE student_id = $1 ORDER BY paid_on DESC, id DESC`, [id]),
    query(`SELECT b.id AS batch_id, b.name AS batch_name,
             COUNT(*) FILTER (WHERE a.status = 'present')::int AS present, COUNT(*) FILTER (WHERE a.status = 'late')::int AS late,
             COUNT(*) FILTER (WHERE a.status = 'absent')::int AS absent, COUNT(*) FILTER (WHERE a.status = 'leave')::int AS leave, COUNT(*)::int AS total
             FROM attendance a JOIN batches b ON b.id = a.batch_id WHERE a.student_id = $1 GROUP BY b.id, b.name`, [id]),
    query(`SELECT ce.id, ce.cert_no, ce.grade, ce.issued_on, ce.revoked, co.name AS course_name FROM certificates ce JOIN courses co ON co.id = ce.course_id WHERE ce.student_id = $1 ORDER BY ce.issued_on DESC`, [id]),
  ]);
  const [materials, results] = await Promise.all([
    query(`SELECT m.id, m.title, m.kind, m.url, m.note, m.created_at, b.name AS batch_name FROM materials m JOIN batches b ON b.id = m.batch_id
            WHERE m.batch_id IN (SELECT batch_id FROM enrollments WHERE student_id = $1) ORDER BY m.created_at DESC LIMIT 60`, [id]),
    query(`SELECT a.id, a.title, a.kind, a.held_on, a.total_marks::float AS total, m.marks::float AS marks, b.name AS batch_name
             FROM assessment_marks m JOIN assessments a ON a.id = m.assessment_id JOIN batches b ON b.id = a.batch_id
            WHERE m.student_id = $1 AND m.marks IS NOT NULL ORDER BY a.held_on DESC NULLS LAST, a.id DESC`, [id]),
  ]);
  return { student, materials: materials.rows, results: results.rows, enrollments: enrollments.rows, invoices: invoices.rows, payments: payments.rows, attendance: attendance.rows, certificates: certificates.rows };
}

router.get('/students/:id', desk, wrap(async (req, res) => {
  const data = await studentProfile(int(req.params.id));
  if (!data) throw new AppError('Student not found.', 404);
  res.json({ success: true, data });
}));

/** Cleaned profile fields, shared by "add student" and "edit student". */
function studentFields(b) {
  const full_name = clean(b.full_name, 150);
  if (!full_name) throw new AppError('Name is required.');
  const phone = b.phone ? digits(b.phone) : null;
  if (phone && !validPhone(phone)) throw new AppError('Enter a valid phone number.');
  if (!validEmail(clean(b.email, 150))) throw new AppError('Enter a valid email address.');
  if (b.date_of_birth && !isDate(b.date_of_birth)) throw new AppError('Invalid date of birth.');
  return {
    full_name, phone, father_name: clean(b.father_name, 150), gender: clean(b.gender, 10), date_of_birth: b.date_of_birth || null,
    cnic: clean(b.cnic, 20), whatsapp: b.whatsapp ? digits(b.whatsapp) : null, email: clean(b.email, 150), city: clean(b.city, 100),
    address: clean(b.address, 400), education: clean(b.education, 150), occupation: clean(b.occupation, 150),
  };
}

// Add a student at the counter, without an online application. Choosing a batch also creates the fee plan.
router.post('/students', staff, wrap(async (req, res) => {
  const b = req.body || {};
  const f = studentFields(b);
  if (!f.phone) throw new AppError('Phone number is required.');
  const discount = Math.max(0, num(b.discount));
  if (discount > 0 && req.user.role !== 'admin') throw new AppError('Only the admin can give a discount.', 403, 'FORBIDDEN');
  const out = await tx(async (c) => {
    // brothers and sisters can share a phone, so this is a question rather than a refusal
    const { rows: [same] } = await c.query(`SELECT student_no, full_name FROM students WHERE phone = $1 LIMIT 1`, [f.phone]);
    if (same && !b.allow_duplicate) throw new AppError(`This phone is already on ${same.student_no} (${same.full_name}).`, 409, 'DUPLICATE_PHONE');
    let batch = null, course = null;
    if (int(b.batch_id)) {
      ({ rows: [batch] } = await c.query(`SELECT * FROM batches WHERE id = $1 AND status = 'active' FOR UPDATE`, [int(b.batch_id)]));
      if (!batch) throw new AppError('Choose an active batch.');
      ({ rows: [course] } = await c.query(`SELECT * FROM courses WHERE id = $1`, [batch.course_id]));
      const { rows: [cnt] } = await c.query(`SELECT COUNT(*)::int AS n FROM enrollments WHERE batch_id = $1 AND status = 'active'`, [batch.id]);
      if (cnt.n >= batch.capacity && !b.override_capacity) throw new AppError(`Batch is full (${cnt.n}/${batch.capacity}).`, 409, 'BATCH_FULL');
      if (discount > Number(course.fee)) throw new AppError('Discount cannot be more than the course fee.');
    }
    const { student, credentials } = await createStudent(c, f);
    if (batch) await enrollStudent(c, { studentId: student.id, batch, course, discount, installments: b.installments });
    await c.query(`UPDATE inquiries SET status = 'converted', updated_at = NOW() WHERE phone = $1 AND status NOT IN ('converted','lost')`, [f.phone]);
    return { student: { id: student.id, student_no: student.student_no, full_name: student.full_name }, credentials };
  });
  audit(req, 'student.create', 'student', out.student.id, `${out.student.student_no} batch=${int(b.batch_id) || '-'} discount=${discount}`);
  res.status(201).json({ success: true, data: out });
}));

router.put('/students/:id', admin, wrap(async (req, res) => {
  const b = req.body || {};
  const f = studentFields(b);
  const { rows: [row] } = await query(
    `UPDATE students SET full_name=$1,father_name=$2,gender=$3,date_of_birth=$4,cnic=$5,phone=$6,whatsapp=$7,email=$8,city=$9,address=$10,
       education=$11,occupation=$12,status=COALESCE($13,status) WHERE id=$14 RETURNING *`,
    [f.full_name, f.father_name, f.gender, f.date_of_birth, f.cnic, f.phone, f.whatsapp, f.email, f.city, f.address, f.education, f.occupation,
     ['active', 'inactive', 'graduated'].includes(b.status) ? b.status : null, int(req.params.id)]);
  if (!row) throw new AppError('Student not found.', 404);
  await query(`UPDATE users SET name = $1, is_active = $2 WHERE role = 'student' AND entity_id = $3`, [row.full_name, row.status !== 'inactive', row.id]);
  res.json({ success: true, data: row });
}));

router.post('/students/:id/enroll', staff, wrap(async (req, res) => {
  const b = req.body || {};
  const out = await tx(async (c) => {
    const { rows: [student] } = await c.query(`SELECT id FROM students WHERE id = $1`, [int(req.params.id)]);
    if (!student) throw new AppError('Student not found.', 404);
    const { rows: [batch] } = await c.query(`SELECT * FROM batches WHERE id = $1 AND status = 'active' FOR UPDATE`, [int(b.batch_id) || 0]);
    if (!batch) throw new AppError('Choose an active batch.');
    const { rows: [course] } = await c.query(`SELECT * FROM courses WHERE id = $1`, [batch.course_id]);
    const { rows: [cnt] } = await c.query(`SELECT COUNT(*)::int AS n FROM enrollments WHERE batch_id = $1 AND status = 'active'`, [batch.id]);
    if (cnt.n >= batch.capacity && !b.override_capacity) throw new AppError(`Batch is full (${cnt.n}/${batch.capacity}).`, 409, 'BATCH_FULL');
    const discount = Math.max(0, num(b.discount));
    if (discount > 0 && req.user.role !== 'admin') throw new AppError('Only the admin can give a discount.', 403, 'FORBIDDEN');
    if (discount > Number(course.fee)) throw new AppError('Discount cannot be more than the course fee.');
    return enrollStudent(c, { studentId: student.id, batch, course, discount, installments: b.installments });
  });
  audit(req, 'student.enroll', 'student', int(req.params.id), `batch=${int(b.batch_id)} discount=${Math.max(0, num(b.discount))}`);
  res.status(201).json({ success: true, data: out });
}));

// Dropping a student can also cancel the instalments nobody has paid anything towards.
router.patch('/enrollments/:id', admin, wrap(async (req, res) => {
  const status = req.body?.status;
  if (!['active', 'completed', 'dropped'].includes(status)) throw new AppError('Invalid status.');
  const out = await tx(async (c) => {
    const { rows: [row] } = await c.query(
      `UPDATE enrollments SET status = $1::varchar, completed_on = CASE WHEN $1::varchar = 'completed' THEN CURRENT_DATE ELSE NULL END WHERE id = $2 RETURNING *`, [status, int(req.params.id)]);
    if (!row) throw new AppError('Enrolment not found.', 404);
    let cancelled = 0, part_paid = 0;
    if (status === 'dropped' && req.body?.cancel_unpaid === true) {
      ({ rowCount: cancelled } = await c.query(`UPDATE invoices SET status = 'cancelled' WHERE enrollment_id = $1 AND status = 'unpaid' AND paid = 0`, [row.id]));
      ({ rows: [{ n: part_paid }] } = await c.query(`SELECT COUNT(*)::int AS n FROM invoices WHERE enrollment_id = $1 AND status = 'partial'`, [row.id]));
    }
    return { ...row, cancelled, part_paid };
  });
  audit(req, 'enrollment.status', 'enrollment', out.id, `${status} cancelled=${out.cancelled}`);
  res.json({ success: true, data: out });
}));

// Make the instalments for an enrolment that has none (for example the course fee was set afterwards).
router.post('/enrollments/:id/plan', staff, wrap(async (req, res) => {
  const b = req.body || {};
  const asked = b.discount === undefined || b.discount === '' || b.discount === null ? null : Math.max(0, num(b.discount));
  if (asked > 0 && req.user.role !== 'admin') throw new AppError('Only the admin can give a discount.', 403, 'FORBIDDEN');
  const invoices = await tx(async (c) => {
    const { rows: [enr] } = await c.query(`SELECT * FROM enrollments WHERE id = $1 FOR UPDATE`, [int(req.params.id)]);
    if (!enr) throw new AppError('Enrolment not found.', 404);
    if (enr.status !== 'active') throw new AppError('This enrolment is not active.');
    const { rows: [has] } = await c.query(`SELECT 1 FROM invoices WHERE enrollment_id = $1 AND status <> 'cancelled' LIMIT 1`, [enr.id]);
    if (has) throw new AppError('This enrolment already has instalments.', 409);
    const { rows: [course] } = await c.query(`SELECT * FROM courses WHERE id = $1`, [enr.course_id]);
    const { rows: [batch] } = await c.query(`SELECT * FROM batches WHERE id = $1`, [enr.batch_id]);
    if (!(Number(course.fee) + Number(course.registration_fee) > 0)) throw new AppError('Set the course fee first (Courses & Batches).');
    const discount = asked ?? Number(enr.discount);
    if (discount > Number(course.fee)) throw new AppError('Discount cannot be more than the course fee.');
    await c.query(`UPDATE enrollments SET discount = $1 WHERE id = $2`, [discount, enr.id]);
    return createFeePlan(c, { enrollment: enr, batch, course, discount, installments: b.installments });
  });
  audit(req, 'enrollment.plan', 'enrollment', int(req.params.id), `instalments=${invoices.length}`);
  res.status(201).json({ success: true, data: invoices });
}));

router.post('/students/:id/reset-password', admin, wrap(async (req, res) => {
  const password = genPassword();
  const { rowCount } = await query(`UPDATE users SET password = $1, must_change_password = TRUE WHERE role = 'student' AND entity_id = $2`,
    [await bcrypt.hash(password, 10), int(req.params.id)]);
  if (!rowCount) throw new AppError('This student has no login account.', 404);
  res.json({ success: true, data: { password } });
}));

// ── Student portal ───────────────────────────────────────────────────────────
router.get('/me/overview', auth('student'), wrap(async (req, res) => {
  const data = await studentProfile(req.user.entity_id);
  if (!data) throw new AppError('Student record not found.', 404);
  const { cnic, address, ...safe } = data.student;
  res.json({ success: true, data: { ...data, student: safe } });
}));

module.exports = router;
module.exports.studentProfile = studentProfile;
