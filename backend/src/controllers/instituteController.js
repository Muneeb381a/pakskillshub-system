/**
 * Institute admin module: overview, courses, batches, inquiries, applications.
 * Everything runs inside the caller's tenant schema (set by verifyToken).
 */
const bcrypt   = require('bcryptjs');
const pool     = require('../db');
const AppError = require('../utils/AppError');
const { serverErr } = require('../utils/serverErr');
const { genTempPassword } = require('../utils/genTempPassword');
const { invalidateDashboard } = require('../utils/cache');
const { logAction } = require('../middleware/auditLog');
const { submitApplication } = require('./institutePublicController');

// ── small helpers ────────────────────────────────────────────────────────────
const num   = (v, d = 0) => (v === '' || v === undefined || v === null || Number.isNaN(Number(v)) ? d : Number(v));
const text  = (v, max) => (v === undefined || v === null || String(v).trim() === '' ? null : String(v).trim().slice(0, max));
const money = (n) => Math.round(Number(n) * 100) / 100;
const actor = (req) => req.user?.name || req.user?.username || 'admin';

function academicYearFor(dateStr) {
  const d = dateStr ? new Date(dateStr) : new Date();
  const y = d.getFullYear();
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}
const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const invoiceNo = (month, id) => `INV-${(month || ym(new Date())).replace('-', '')}-${String(id).padStart(5, '0')}`;
const receiptNo = (id) => `REC-${ym(new Date()).replace('-', '')}-${String(id).padStart(5, '0')}`;

function calcStatus(total, discount, fine, paid, dueDate) {
  const net = Number(total) + Number(fine) - Number(discount);
  if (Number(paid) >= net - 0.01) return 'paid';
  if (Number(paid) > 0) return 'partial';
  if (dueDate && new Date(dueDate) < new Date()) return 'overdue';
  return 'unpaid';
}

// ═════════════════════════════════════════════════════════════════════════════
//  OVERVIEW  — one screen for the whole institute
// ═════════════════════════════════════════════════════════════════════════════
const getOverview = async (req, res) => {
  try {
    const month = ym(new Date());
    const { rows: [school] } = await pool.query(
      `SELECT school_code, name FROM public.schools WHERE 'school_' || slug = $1`, [req.user?.schema || '']);
    const [leads, apps, students, fees, outstanding, expenses, salaries, otherIncome, trend, byCourse, recent] = await Promise.all([
      pool.query(`SELECT COUNT(*) FILTER (WHERE status = 'new')::int AS new_inquiries,
                         COUNT(*) FILTER (WHERE follow_up_date <= CURRENT_DATE AND status NOT IN ('converted','lost'))::int AS follow_ups_due,
                         COUNT(*)::int AS total
                    FROM institute_inquiries`),
      pool.query(`SELECT COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
                         COUNT(*) FILTER (WHERE status = 'approved')::int AS approved,
                         COUNT(*) FILTER (WHERE status = 'rejected')::int AS rejected
                    FROM institute_applications`),
      pool.query(`SELECT COUNT(*)::int AS active FROM students WHERE status = 'active' AND deleted_at IS NULL`),
      pool.query(`SELECT COALESCE(SUM(amount),0)::float AS collected
                    FROM fee_payments WHERE is_void = FALSE AND to_char(payment_date,'YYYY-MM') = $1`, [month]),
      pool.query(`SELECT COALESCE(SUM(total_amount + fine_amount - discount_amount - paid_amount),0)::float AS outstanding,
                         COUNT(*)::int AS invoices
                    FROM fee_invoices WHERE status IN ('unpaid','partial','overdue')`),
      pool.query(`SELECT COALESCE(SUM(amount),0)::float AS total
                    FROM expenses WHERE is_deleted = FALSE AND status = 'approved' AND to_char(expense_date,'YYYY-MM') = $1`, [month]),
      pool.query(`SELECT COALESCE(SUM(net_salary) FILTER (WHERE status = 'paid'),0)::float AS paid,
                         COALESCE(SUM(net_salary) FILTER (WHERE status <> 'paid'),0)::float AS pending
                    FROM salary_payments WHERE month = $1`, [month]),
      pool.query(`SELECT COALESCE(SUM(amount),0)::float AS total
                    FROM income_entries WHERE to_char(income_date,'YYYY-MM') = $1`, [month]),
      pool.query(`WITH m AS (SELECT to_char(date_trunc('month', CURRENT_DATE) - (g || ' month')::interval, 'YYYY-MM') AS month
                               FROM generate_series(0,5) g)
                  SELECT m.month,
                    COALESCE((SELECT SUM(amount) FROM fee_payments WHERE is_void = FALSE AND to_char(payment_date,'YYYY-MM') = m.month),0)::float AS fees,
                    COALESCE((SELECT SUM(amount) FROM income_entries WHERE to_char(income_date,'YYYY-MM') = m.month),0)::float AS other_income,
                    COALESCE((SELECT SUM(amount) FROM expenses WHERE is_deleted = FALSE AND status = 'approved' AND to_char(expense_date,'YYYY-MM') = m.month),0)::float AS expenses,
                    COALESCE((SELECT SUM(net_salary) FROM salary_payments WHERE status = 'paid' AND month = m.month),0)::float AS salaries
                    FROM m ORDER BY m.month`),
      pool.query(`SELECT c.id, c.name, c.code,
                    (SELECT COUNT(*)::int FROM students s JOIN classes b ON b.id = s.class_id
                      WHERE b.course_id = c.id AND s.status = 'active' AND s.deleted_at IS NULL) AS students,
                    (SELECT COUNT(*)::int FROM institute_applications a WHERE a.course_id = c.id AND a.status = 'pending') AS pending_applications
                    FROM institute_courses c WHERE c.is_active ORDER BY students DESC, c.name LIMIT 12`),
      pool.query(`SELECT a.id, a.full_name, a.phone, a.created_at, a.status, c.name AS course_name
                    FROM institute_applications a JOIN institute_courses c ON c.id = a.course_id
                   ORDER BY a.created_at DESC LIMIT 6`),
    ]);

    const collected = fees.rows[0].collected;
    const other     = otherIncome.rows[0].total;
    const exp       = expenses.rows[0].total;
    const salPaid   = salaries.rows[0].paid;

    res.json({
      success: true,
      data: {
        month,
        institute: school || null,
        inquiries: leads.rows[0],
        applications: apps.rows[0],
        students: students.rows[0].active,
        finance: {
          fees_collected: collected,
          other_income: other,
          expenses: exp,
          salaries_paid: salPaid,
          salaries_pending: salaries.rows[0].pending,
          net: money(collected + other - exp - salPaid),
          outstanding: outstanding.rows[0].outstanding,
          outstanding_invoices: outstanding.rows[0].invoices,
        },
        trend: trend.rows,
        courses: byCourse.rows,
        recent_applications: recent.rows,
      },
    });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

// ═════════════════════════════════════════════════════════════════════════════
//  COURSES
// ═════════════════════════════════════════════════════════════════════════════
const jsonArr = (v) => (Array.isArray(v) ? v : []);

function courseFields(b) {
  const code = text(b.code, 20);
  const name = text(b.name, 150);
  if (!code || !name) throw new AppError('Course code and name are required.', 400);
  if (!/^[A-Za-z0-9-]+$/.test(code)) throw new AppError('Course code may contain letters, numbers and dashes only.', 400);
  const installments = Math.min(12, Math.max(1, Math.round(num(b.installments, 1))));
  return {
    code: code.toUpperCase(), name, tagline: text(b.tagline, 250), description: text(b.description, 5000),
    category: text(b.category, 60), level: text(b.level, 30) || 'Beginner',
    duration_weeks: b.duration_weeks === '' || b.duration_weeks == null ? null : Math.round(num(b.duration_weeks)),
    total_hours: b.total_hours === '' || b.total_hours == null ? null : Math.round(num(b.total_hours)),
    fee: Math.max(0, num(b.fee)), registration_fee: Math.max(0, num(b.registration_fee)), installments,
    modules: JSON.stringify(jsonArr(b.modules)), outcomes: JSON.stringify(jsonArr(b.outcomes)),
    prerequisites: text(b.prerequisites, 1000),
    is_active: b.is_active === undefined ? true : !!b.is_active,
    sort_order: Math.round(num(b.sort_order)),
  };
}

const getCourses = async (_req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.*,
              (SELECT COUNT(*)::int FROM classes b WHERE b.course_id = c.id) AS batches,
              (SELECT COUNT(*)::int FROM students s JOIN classes b ON b.id = s.class_id
                WHERE b.course_id = c.id AND s.status = 'active' AND s.deleted_at IS NULL) AS students,
              (SELECT COUNT(*)::int FROM institute_applications a WHERE a.course_id = c.id AND a.status = 'pending') AS pending_applications
         FROM institute_courses c ORDER BY c.sort_order, c.name`
    );
    res.json({ success: true, data: rows });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

const createCourse = async (req, res) => {
  try {
    const f = courseFields(req.body || {});
    const { rows: [row] } = await pool.query(
      `INSERT INTO institute_courses (code,name,tagline,description,category,level,duration_weeks,total_hours,fee,registration_fee,
                                      installments,modules,outcomes,prerequisites,is_active,sort_order)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$16) RETURNING *`,
      [f.code, f.name, f.tagline, f.description, f.category, f.level, f.duration_weeks, f.total_hours, f.fee,
       f.registration_fee, f.installments, f.modules, f.outcomes, f.prerequisites, f.is_active, f.sort_order]
    );
    res.status(201).json({ success: true, data: row });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

const updateCourse = async (req, res) => {
  try {
    const f = courseFields(req.body || {});
    const { rows: [row] } = await pool.query(
      `UPDATE institute_courses SET code=$1,name=$2,tagline=$3,description=$4,category=$5,level=$6,duration_weeks=$7,
              total_hours=$8,fee=$9,registration_fee=$10,installments=$11,modules=$12::jsonb,outcomes=$13::jsonb,
              prerequisites=$14,is_active=$15,sort_order=$16,updated_at=NOW()
        WHERE id=$17 RETURNING *`,
      [f.code, f.name, f.tagline, f.description, f.category, f.level, f.duration_weeks, f.total_hours, f.fee,
       f.registration_fee, f.installments, f.modules, f.outcomes, f.prerequisites, f.is_active, f.sort_order, req.params.id]
    );
    if (!row) return res.status(404).json({ success: false, message: 'Course not found.' });
    // keep batch "grade" (= course code) in sync if the code changed
    await pool.query(`UPDATE classes SET grade = $1 WHERE course_id = $2`, [row.code, row.id]);
    res.json({ success: true, data: row });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

const deleteCourse = async (req, res) => {
  try {
    const { rows: [used] } = await pool.query(
      `SELECT (SELECT COUNT(*) FROM classes WHERE course_id = $1)::int AS batches,
              (SELECT COUNT(*) FROM institute_applications WHERE course_id = $1)::int AS apps`, [req.params.id]
    );
    if (used.batches || used.apps) {
      return res.status(409).json({ success: false, message: 'This course has batches or applications. Deactivate it instead of deleting.' });
    }
    const { rowCount } = await pool.query(`DELETE FROM institute_courses WHERE id = $1`, [req.params.id]);
    if (!rowCount) return res.status(404).json({ success: false, message: 'Course not found.' });
    res.json({ success: true });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

// ═════════════════════════════════════════════════════════════════════════════
//  BATCHES  (rows in `classes` that carry a course_id)
// ═════════════════════════════════════════════════════════════════════════════
const getBatches = async (req, res) => {
  try {
    const params = [];
    let where = 'WHERE b.course_id IS NOT NULL';
    if (req.query.course_id) { params.push(req.query.course_id); where += ` AND b.course_id = $${params.length}`; }
    const { rows } = await pool.query(
      `SELECT b.id, b.course_id, b.name, b.section, b.academic_year, b.start_date, b.end_date, b.schedule, b.mode,
              b.capacity, b.room_number, b.status, b.admissions_open, b.teacher_id,
              c.name AS course_name, c.code AS course_code, t.full_name AS teacher_name,
              (SELECT COUNT(*)::int FROM students s WHERE s.class_id = b.id AND s.status = 'active' AND s.deleted_at IS NULL) AS enrolled
         FROM classes b
         JOIN institute_courses c ON c.id = b.course_id
         LEFT JOIN teachers t ON t.id = b.teacher_id
         ${where}
        ORDER BY b.start_date DESC NULLS LAST, b.id DESC`, params
    );
    res.json({ success: true, data: rows });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

const saveBatch = (isNew) => async (req, res) => {
  try {
    const b = req.body || {};
    const { rows: [course] } = await pool.query(`SELECT id, code, name FROM institute_courses WHERE id = $1`, [parseInt(b.course_id, 10) || 0]);
    if (!course) throw new AppError('Choose a valid course.', 400);
    const section = text(b.section, 10);
    if (!section) throw new AppError('Batch label is required (for example B1).', 400);
    const name = `${course.name} – ${section}`.slice(0, 100);
    const start = b.start_date || null;
    const end   = b.end_date || null;
    if (start && end && new Date(end) < new Date(start)) throw new AppError('End date cannot be before the start date.', 400);
    const vals = [
      course.id, name, course.code.slice(0, 20), section, text(b.academic_year, 10) || academicYearFor(start),
      text(b.room_number, 20), Math.max(1, Math.round(num(b.capacity, 25))), b.teacher_id ? parseInt(b.teacher_id, 10) : null,
      start, end, text(b.schedule, 150), ['onsite', 'online', 'hybrid'].includes(b.mode) ? b.mode : 'onsite',
      !!b.admissions_open, b.status === 'inactive' ? 'inactive' : 'active',
    ];
    let row;
    if (isNew) {
      ({ rows: [row] } = await pool.query(
        `INSERT INTO classes (course_id,name,grade,section,academic_year,room_number,capacity,teacher_id,start_date,end_date,schedule,mode,admissions_open,status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *`, vals));
    } else {
      ({ rows: [row] } = await pool.query(
        `UPDATE classes SET course_id=$1,name=$2,grade=$3,section=$4,academic_year=$5,room_number=$6,capacity=$7,teacher_id=$8,
                start_date=$9,end_date=$10,schedule=$11,mode=$12,admissions_open=$13,status=$14
          WHERE id=$15 AND course_id IS NOT NULL RETURNING *`, [...vals, req.params.id]));
      if (!row) return res.status(404).json({ success: false, message: 'Batch not found.' });
    }
    res.status(isNew ? 201 : 200).json({ success: true, data: row });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

const deleteBatch = async (req, res) => {
  try {
    const { rows: [n] } = await pool.query(
      `SELECT COUNT(*)::int AS c FROM students WHERE class_id = $1 AND deleted_at IS NULL`, [req.params.id]);
    if (n.c) return res.status(409).json({ success: false, message: 'This batch has students. Mark it inactive instead of deleting.' });
    const { rowCount } = await pool.query(`DELETE FROM classes WHERE id = $1 AND course_id IS NOT NULL`, [req.params.id]);
    if (!rowCount) return res.status(404).json({ success: false, message: 'Batch not found.' });
    res.json({ success: true });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

// ═════════════════════════════════════════════════════════════════════════════
//  INQUIRIES (leads)
// ═════════════════════════════════════════════════════════════════════════════
const INQ_STATUS = ['new', 'contacted', 'interested', 'converted', 'lost'];
const INQ_SOURCE = ['website', 'walk_in', 'phone', 'whatsapp', 'facebook', 'instagram', 'referral', 'other'];

const getInquiries = async (req, res) => {
  try {
    const { status, search, limit = 100, offset = 0 } = req.query;
    const params = [];
    let where = 'WHERE 1=1';
    if (INQ_STATUS.includes(status)) { params.push(status); where += ` AND i.status = $${params.length}`; }
    if (status === 'due') where += ` AND i.follow_up_date <= CURRENT_DATE AND i.status NOT IN ('converted','lost')`;
    if (search) { params.push(`%${search}%`); where += ` AND (i.full_name ILIKE $${params.length} OR i.phone ILIKE $${params.length} OR i.email ILIKE $${params.length})`; }
    const lim = Math.min(200, parseInt(limit, 10) || 100);
    const off = parseInt(offset, 10) || 0;
    const { rows } = await pool.query(
      `SELECT i.*, c.name AS course_name,
              (SELECT COUNT(*)::int FROM institute_inquiry_notes n WHERE n.inquiry_id = i.id) AS notes_count
         FROM institute_inquiries i LEFT JOIN institute_courses c ON c.id = i.course_id
         ${where} ORDER BY (i.status = 'new') DESC, i.created_at DESC
        LIMIT ${lim} OFFSET ${off}`, params
    );
    const { rows: [t] } = await pool.query(`SELECT COUNT(*)::int AS c FROM institute_inquiries i ${where}`, params);
    res.json({ success: true, data: rows, total: t.c });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

const createInquiry = async (req, res) => {
  try {
    const b = req.body || {};
    const full_name = text(b.full_name, 150);
    const phone = String(b.phone || '').replace(/[^\d+]/g, '');
    if (!full_name) throw new AppError('Name is required.', 400);
    if (!/^\+?\d{10,15}$/.test(phone)) throw new AppError('Enter a valid phone number.', 400);
    const { rows: [row] } = await pool.query(
      `INSERT INTO institute_inquiries (full_name, phone, email, city, course_id, message, source, status, follow_up_date)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'new',$8) RETURNING *`,
      [full_name, phone, text(b.email, 150), text(b.city, 100), b.course_id ? parseInt(b.course_id, 10) : null,
       text(b.message, 1000), INQ_SOURCE.includes(b.source) ? b.source : 'walk_in', b.follow_up_date || null]
    );
    res.status(201).json({ success: true, data: row });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

const updateInquiry = async (req, res) => {
  try {
    const b = req.body || {};
    if (b.status !== undefined && !INQ_STATUS.includes(b.status)) throw new AppError('Invalid status.', 400);
    const { rows: [row] } = await pool.query(
      `UPDATE institute_inquiries SET
         status         = COALESCE($1, status),
         follow_up_date = CASE WHEN $2::boolean THEN $3::date ELSE follow_up_date END,
         course_id      = CASE WHEN $4::boolean THEN $5::int ELSE course_id END,
         updated_at     = NOW()
       WHERE id = $6 RETURNING *`,
      [b.status || null, 'follow_up_date' in b, b.follow_up_date || null,
       'course_id' in b, b.course_id ? parseInt(b.course_id, 10) : null, req.params.id]
    );
    if (!row) return res.status(404).json({ success: false, message: 'Inquiry not found.' });
    res.json({ success: true, data: row });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

const deleteInquiry = async (req, res) => {
  try {
    const { rowCount } = await pool.query(`DELETE FROM institute_inquiries WHERE id = $1`, [req.params.id]);
    if (!rowCount) return res.status(404).json({ success: false, message: 'Inquiry not found.' });
    res.json({ success: true });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

const getInquiryNotes = async (req, res) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, note, created_by, created_at FROM institute_inquiry_notes WHERE inquiry_id = $1 ORDER BY created_at DESC`, [req.params.id]);
    res.json({ success: true, data: rows });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

const addInquiryNote = async (req, res) => {
  try {
    const note = text(req.body?.note, 1000);
    if (!note) throw new AppError('Write a note first.', 400);
    const { rows: [exists] } = await pool.query(`SELECT 1 FROM institute_inquiries WHERE id = $1`, [req.params.id]);
    if (!exists) return res.status(404).json({ success: false, message: 'Inquiry not found.' });
    const { rows: [row] } = await pool.query(
      `INSERT INTO institute_inquiry_notes (inquiry_id, note, created_by) VALUES ($1,$2,$3) RETURNING *`,
      [req.params.id, note, actor(req)]);
    // first contact moves a "new" lead to "contacted"
    await pool.query(`UPDATE institute_inquiries SET status = 'contacted', updated_at = NOW() WHERE id = $1 AND status = 'new'`, [req.params.id]);
    res.status(201).json({ success: true, data: row });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

// ═════════════════════════════════════════════════════════════════════════════
//  APPLICATIONS
// ═════════════════════════════════════════════════════════════════════════════
const getApplications = async (req, res) => {
  try {
    const { status, search, course_id, limit = 100, offset = 0 } = req.query;
    const params = [];
    let where = 'WHERE 1=1';
    if (['pending', 'approved', 'rejected', 'withdrawn'].includes(status)) { params.push(status); where += ` AND a.status = $${params.length}`; }
    if (course_id) { params.push(parseInt(course_id, 10) || 0); where += ` AND a.course_id = $${params.length}`; }
    if (search) {
      params.push(`%${search}%`);
      where += ` AND (a.full_name ILIKE $${params.length} OR a.phone ILIKE $${params.length} OR a.tracking_code ILIKE $${params.length} OR a.cnic ILIKE $${params.length})`;
    }
    const lim = Math.min(200, parseInt(limit, 10) || 100);
    const off = parseInt(offset, 10) || 0;
    const { rows } = await pool.query(
      `SELECT a.*, c.name AS course_name, c.code AS course_code, c.fee, c.registration_fee, c.installments,
              b.name AS batch_name
         FROM institute_applications a
         JOIN institute_courses c ON c.id = a.course_id
         LEFT JOIN classes b ON b.id = a.batch_id
         ${where}
        ORDER BY (a.status = 'pending') DESC, a.created_at DESC
        LIMIT ${lim} OFFSET ${off}`, params
    );
    const { rows: [t] } = await pool.query(`SELECT COUNT(*)::int AS c FROM institute_applications a ${where}`, params);
    res.json({ success: true, data: rows, total: t.c });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

// Walk-in / phone admission entered by staff. Same validation as the public form.
const createApplication = async (req, res) => {
  try {
    const { rows: [school] } = await pool.query(
      `SELECT school_code FROM public.schools WHERE 'school_' || slug = $1`, [req.user?.schema || '']);
    const data = await submitApplication({ ...req.body, website: undefined }, school?.school_code || 'APP');
    res.status(201).json({ success: true, data });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

const rejectApplication = async (req, res) => {
  try {
    const note = text(req.body?.note, 500);
    if (!note) throw new AppError('Please add a reason for rejection.', 400);
    const { rows: [row] } = await pool.query(
      `UPDATE institute_applications SET status='rejected', review_note=$1, reviewed_by=$2, reviewed_at=NOW(), updated_at=NOW()
        WHERE id=$3 AND status='pending' RETURNING id`, [note, actor(req), req.params.id]);
    if (!row) return res.status(409).json({ success: false, message: 'Only pending applications can be rejected.' });
    logAction({ userId: req.user?.id, username: req.user?.username, action: 'INSTITUTE_APPLICATION_REJECT', resource: 'institute', resourceId: row.id, details: { note }, req }).catch(() => {});
    res.json({ success: true });
  } catch (err) { err instanceof AppError ? res.status(err.statusCode).json({ success: false, message: err.message }) : serverErr(res, err, 'INSTITUTE'); }
};

/**
 * Approve = enrol. In ONE transaction:
 *   student record → login account → fee invoices (registration + installments)
 *   → optional payment record for money the applicant already sent.
 */
const approveApplication = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const b = req.body || {};

    const { rows: [app] } = await client.query(`SELECT * FROM institute_applications WHERE id = $1 FOR UPDATE`, [req.params.id]);
    if (!app) throw new AppError('Application not found.', 404);
    if (app.status !== 'pending') throw new AppError('This application has already been reviewed.', 409);

    const { rows: [course] } = await client.query(`SELECT * FROM institute_courses WHERE id = $1`, [app.course_id]);
    const batchId = parseInt(b.batch_id, 10) || app.batch_id;
    if (!batchId) throw new AppError('Choose a batch to enrol this student in.', 400);
    const { rows: [batch] } = await client.query(
      `SELECT * FROM classes WHERE id = $1 AND course_id = $2 AND status = 'active' FOR UPDATE`, [batchId, course.id]);
    if (!batch) throw new AppError('The selected batch does not belong to this course or is inactive.', 400);

    const { rows: [cnt] } = await client.query(
      `SELECT COUNT(*)::int AS c FROM students WHERE class_id = $1 AND status = 'active' AND deleted_at IS NULL`, [batch.id]);
    if (batch.capacity && cnt.c >= batch.capacity && !b.override_capacity) {
      throw new AppError(`Batch is full (${cnt.c}/${batch.capacity}). Increase capacity or confirm override.`, 409, 'BATCH_FULL');
    }

    // ── student ──
    const { rows: [seq] } = await client.query(`SELECT nextval('admission_number_seq') AS n`);
    const admissionNo = `ADM-${new Date().getFullYear()}-${String(seq.n).padStart(4, '0')}`;
    await client.query(`SELECT pg_advisory_xact_lock($1)`, [batch.id]);
    const { rows: [rc] } = await client.query(`SELECT COUNT(*)::int AS c FROM students WHERE class_id = $1 AND deleted_at IS NULL`, [batch.id]);
    const roll = String(rc.c + 1).padStart(3, '0');

    let email = app.email;
    if (email) {
      const { rows: taken } = await client.query(`SELECT 1 FROM students WHERE lower(email) = lower($1)`, [email]);
      if (taken.length) email = null;      // students.email is UNIQUE — keep the contact in the application instead
    }

    const { rows: [student] } = await client.query(
      `INSERT INTO students (class_id, full_name, date_of_birth, gender, email, phone, emergency_contact, address, city,
                             grade, section, roll_number, admission_date, father_name, father_cnic, status, admission_number, previous_school)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,CURRENT_DATE,$13,NULL,'active',$14,$15) RETURNING id, full_name`,
      [batch.id, app.full_name, app.date_of_birth, app.gender, email, app.phone, app.whatsapp || app.phone,
       app.address, app.city, course.code.slice(0, 20), batch.section, roll, app.father_name, admissionNo,
       app.education]
    );

    // ── login ──
    const clean4  = app.full_name.toLowerCase().replace(/[^a-z]/g, '').slice(0, 4).padEnd(3, 'x');
    const username = `stu_${clean4}${student.id}`;
    const rawPw    = genTempPassword();
    await client.query(
      `INSERT INTO users (username, password, role, name, entity_id, must_change_password)
       VALUES ($1,$2,'student',$3,$4,TRUE) ON CONFLICT (username) DO NOTHING`,
      [username, await bcrypt.hash(rawPw, 10), student.full_name, student.id]
    );

    // ── fee plan: registration + N installments ──
    const N      = course.installments || 1;
    const total  = Number(course.fee);
    const reg    = Number(course.registration_fee);
    const per    = money(total / N);
    const first  = batch.start_date ? new Date(batch.start_date) : new Date();
    const invoices = [];
    for (let k = 1; k <= N; k++) {
      const amt = k === N ? money(total - per * (N - 1)) : per;      // last installment absorbs rounding
      const isFirst = k === 1;
      const lineTotal = money(amt + (isFirst ? reg : 0));
      if (lineTotal <= 0) continue;
      const billingMonth = isFirst ? null : ym(addMonths(first, k - 1));
      const due = isFirst
        ? new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10)
        : `${billingMonth}-10`;
      const { rows: [inv] } = await client.query(
        `INSERT INTO fee_invoices (student_id, class_id, invoice_type, billing_month, due_date, total_amount, academic_year, notes)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
        [student.id, batch.id, isFirst ? 'admission' : 'monthly', billingMonth, due, lineTotal, batch.academic_year,
         `${course.name} – installment ${k} of ${N}`]
      );
      const no = invoiceNo(billingMonth, inv.id);
      await client.query(`UPDATE fee_invoices SET invoice_no = $1 WHERE id = $2`, [no, inv.id]);
      if (isFirst && reg > 0) {
        await client.query(`INSERT INTO fee_invoice_items (invoice_id, description, amount) VALUES ($1,'Registration fee',$2)`, [inv.id, reg]);
      }
      if (amt > 0) {
        await client.query(`INSERT INTO fee_invoice_items (invoice_id, description, amount) VALUES ($1,$2,$3)`,
          [inv.id, `Course fee – installment ${k} of ${N}`, amt]);
      }
      invoices.push({ id: inv.id, invoice_no: no, total_amount: lineTotal, billing_month: billingMonth, due_date: due, paid: 0, status: 'unpaid' });
    }

    // ── payment the applicant already made (admin confirms it) ──
    const receipts = [];
    const confirmAmount = b.confirm_payment ? money(num(b.payment_amount, app.payment_amount || 0)) : 0;
    if (confirmAmount > 0) {
      const method = app.payment_method === 'bank' ? 'bank' : app.payment_method === 'pay_at_campus' ? 'cash' : app.payment_method ? 'online' : 'cash';
      let left = confirmAmount;
      for (const inv of invoices) {
        if (left <= 0.009) break;
        const pay = money(Math.min(left, inv.total_amount));
        const { rows: [p] } = await client.query(
          `INSERT INTO fee_payments (invoice_id, student_id, amount, payment_date, payment_method, bank_name, transaction_ref, remarks)
           VALUES ($1,$2,$3,CURRENT_DATE,$4,$5,$6,$7) RETURNING id`,
          [inv.id, student.id, pay, method, app.payment_method === 'bank' ? 'Bank transfer' : null,
           app.payment_ref, `Online admission ${app.tracking_code}`]
        );
        const rno = receiptNo(p.id);
        await client.query(`UPDATE fee_payments SET receipt_no = $1 WHERE id = $2`, [rno, p.id]);
        const status = calcStatus(inv.total_amount, 0, 0, pay, inv.due_date);
        await client.query(`UPDATE fee_invoices SET paid_amount = $1, status = $2, updated_at = NOW() WHERE id = $3`, [pay, status, inv.id]);
        inv.paid = pay; inv.status = status;
        receipts.push({ receipt_no: rno, amount: pay, invoice_no: inv.invoice_no });
        left = money(left - pay);
      }
    }

    await client.query(
      `UPDATE institute_applications SET status='approved', student_id=$1, batch_id=$2, review_note=$3,
              reviewed_by=$4, reviewed_at=NOW(), updated_at=NOW() WHERE id=$5`,
      [student.id, batch.id, text(b.note, 500), actor(req), app.id]
    );
    await client.query('COMMIT');
    invalidateDashboard().catch(() => {});
    logAction({ userId: req.user?.id, username: req.user?.username, action: 'INSTITUTE_APPLICATION_APPROVE', resource: 'institute', resourceId: app.id,
                details: { student_id: student.id, batch_id: batch.id, paid: confirmAmount }, req }).catch(() => {});

    // Credentials email is best-effort and never blocks enrolment
    let emailed = false;
    const mailConfigured = !!(process.env.EMAIL_HOST && process.env.EMAIL_USER && process.env.EMAIL_PASS);
    if (app.email && mailConfigured) {
      try {
        const { sendMail } = require('../utils/mailer');
        await sendMail({
          to: app.email,
          subject: `Admission confirmed – ${course.name}`,
          html: `<p>Dear ${student.full_name},</p><p>Your admission to <b>${course.name}</b> (${batch.name}) is confirmed.</p>
                 <p><b>Admission No:</b> ${admissionNo}<br><b>Username:</b> ${username}<br><b>Temporary password:</b> ${rawPw}</p>
                 <p>Please log in and change your password.</p>`,
        });
        emailed = true;
      } catch { /* ignore */ }
    }

    res.json({
      success: true,
      data: {
        student: { id: student.id, name: student.full_name, admission_number: admissionNo, roll_number: roll },
        credentials: { username, temp_password: rawPw, emailed },
        batch: { id: batch.id, name: batch.name },
        invoices, receipts,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    if (err instanceof AppError) return res.status(err.statusCode).json({ success: false, message: err.message, code: err.code || undefined });
    serverErr(res, err, 'INSTITUTE');
  } finally { client.release(); }
};

// ═════════════════════════════════════════════════════════════════════════════
//  SETTINGS (what the public apply page shows)
// ═════════════════════════════════════════════════════════════════════════════
const SETTING_KEYS = ['institute_tagline', 'institute_payment_note', 'institute_payment_accounts'];

const getSettings = async (_req, res) => {
  try {
    const { rows } = await pool.query(`SELECT key, value FROM settings WHERE key = ANY($1)`, [SETTING_KEYS]);
    const out = Object.fromEntries(SETTING_KEYS.map(k => [k, '']));
    rows.forEach(r => { out[r.key] = r.value; });
    res.json({ success: true, data: out });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

const updateSettings = async (req, res) => {
  try {
    for (const k of SETTING_KEYS) {
      if (req.body?.[k] === undefined) continue;
      await pool.query(
        `INSERT INTO settings (key, value) VALUES ($1,$2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
        [k, String(req.body[k]).slice(0, 2000)]);
    }
    res.json({ success: true });
  } catch (err) { serverErr(res, err, 'INSTITUTE'); }
};

module.exports = {
  getOverview,
  getCourses, createCourse, updateCourse, deleteCourse,
  getBatches, createBatch: saveBatch(true), updateBatch: saveBatch(false), deleteBatch,
  getInquiries, createInquiry, updateInquiry, deleteInquiry, getInquiryNotes, addInquiryNote,
  getApplications, createApplication, approveApplication, rejectApplication,
  getSettings, updateSettings,
};
