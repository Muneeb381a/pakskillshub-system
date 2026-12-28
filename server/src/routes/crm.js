/** Inquiries (leads) and admission applications. */
const express = require('express');
const { query, tx } = require('../db');
const { auth } = require('../auth');
const { AppError, wrap, clean, int, num, money, digits, validPhone, validEmail, pickPage, isDate } = require('../util');
const { createStudent, enrollStudent, recordPayment, guardReference } = require('../services/people');
const { submitApplication } = require('./public');
const { audit } = require('../audit');

const router = express.Router();
const staff = auth('admin', 'accountant');
const admin = auth('admin');
const desk = auth('admin', 'accountant', 'receptionist');

const INQ_STATUS = ['new', 'contacted', 'interested', 'converted', 'lost'];
const SOURCES = ['website', 'walk_in', 'phone', 'whatsapp', 'facebook', 'instagram', 'referral', 'google', 'youtube', 'tiktok', 'flyer', 'banner', 'other'];
const DEMO_RESULTS = ['attended', 'missed'];
const PK_TODAY = `(NOW() AT TIME ZONE 'Asia/Karachi')::date`;
// dates go out as plain text so no time zone can move them to another day
const DEMO_DATE = `to_char(i.demo_date, 'YYYY-MM-DD') AS demo_date`;

// ── Inquiries ────────────────────────────────────────────────────────────────
router.get('/inquiries', desk, wrap(async (req, res) => {
  const { status, search } = req.query;
  const params = [];
  let where = 'WHERE 1=1';
  if (INQ_STATUS.includes(status)) { params.push(status); where += ` AND i.status = $${params.length}`; }
  if (status === 'due') where += ` AND i.follow_up_date <= CURRENT_DATE AND i.status NOT IN ('converted','lost')`;
  if (search) { params.push(`%${search}%`); where += ` AND (i.full_name ILIKE $${params.length} OR i.phone ILIKE $${params.length} OR i.email ILIKE $${params.length})`; }
  const { limit, offset } = pickPage(req.query);
  const { rows } = await query(
    `SELECT i.*, ${DEMO_DATE}, c.name AS course_name FROM inquiries i LEFT JOIN courses c ON c.id = i.course_id
      ${where} ORDER BY (i.status = 'new') DESC, i.created_at DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const { rows: [t] } = await query(`SELECT COUNT(*)::int AS c FROM inquiries i ${where}`, params);
  res.json({ success: true, data: rows, total: t.c });
}));

router.get('/demos', desk, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT i.id, i.full_name, i.phone, i.status, i.demo_time, i.demo_result, ${DEMO_DATE}, c.name AS course_name
       FROM inquiries i LEFT JOIN courses c ON c.id = i.course_id
      WHERE i.demo_date >= ${PK_TODAY} - 14 ORDER BY i.demo_date, i.demo_time, i.id LIMIT 500`);
  const { rows: [d] } = await query(`SELECT to_char(${PK_TODAY}, 'YYYY-MM-DD') AS today, to_char(${PK_TODAY} + 1, 'YYYY-MM-DD') AS tomorrow`);
  res.json({ success: true, data: rows, ...d });
}));

router.get('/inquiry-sources', desk, wrap(async (_req, res) => {
  const { rows } = await query(
    `SELECT source, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE status = 'converted')::int AS converted
       FROM inquiries WHERE created_at > NOW() - INTERVAL '30 days' GROUP BY source ORDER BY total DESC, source`);
  res.json({ success: true, data: rows });
}));

router.post('/inquiries', desk, wrap(async (req, res) => {
  const b = req.body || {};
  const full_name = clean(b.full_name, 150);
  const phone = digits(b.phone);
  if (!full_name) throw new AppError('Name is required.');
  if (!validPhone(phone)) throw new AppError('Enter a valid phone number.');
  if (!validEmail(clean(b.email, 150))) throw new AppError('Enter a valid email address.');
  if (b.follow_up_date && !isDate(b.follow_up_date)) throw new AppError('Invalid follow-up date.');
  const { rows: [row] } = await query(
    `INSERT INTO inquiries (full_name, phone, email, city, course_id, message, source, follow_up_date) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
    [full_name, phone, clean(b.email, 150), clean(b.city, 100), int(b.course_id), clean(b.message, 1000), SOURCES.includes(b.source) ? b.source : 'walk_in', b.follow_up_date || null]);
  res.status(201).json({ success: true, data: row });
}));

router.patch('/inquiries/:id', desk, wrap(async (req, res) => {
  const b = req.body || {};
  if (b.status !== undefined && !INQ_STATUS.includes(b.status)) throw new AppError('Invalid status.');
  if (b.follow_up_date && !isDate(b.follow_up_date)) throw new AppError('Invalid follow-up date.');
  if (b.source !== undefined && !SOURCES.includes(b.source)) throw new AppError('Invalid source.');
  if (b.demo_date && !isDate(b.demo_date)) throw new AppError('Invalid demo date.');
  if (b.demo_result && !DEMO_RESULTS.includes(b.demo_result)) throw new AppError('Invalid demo result.');
  const { rows: [row] } = await query(
    `UPDATE inquiries SET status = COALESCE($1, status),
       follow_up_date = CASE WHEN $2::boolean THEN $3::date ELSE follow_up_date END,
       source = COALESCE($4, source),
       demo_date = CASE WHEN $5::boolean THEN $6::date ELSE demo_date END,
       demo_time = CASE WHEN $5::boolean THEN $7 ELSE demo_time END,
       demo_result = CASE WHEN $8::boolean THEN $9 ELSE demo_result END, updated_at = NOW()
     WHERE id = $10 RETURNING *`,
    [b.status || null, 'follow_up_date' in b, b.follow_up_date || null, b.source || null,
      'demo_date' in b, b.demo_date || null, b.demo_date ? clean(b.demo_time, 20) : null,
      'demo_result' in b, b.demo_result || null, int(req.params.id)]);
  if (!row) throw new AppError('Inquiry not found.', 404);
  res.json({ success: true, data: row });
}));

router.delete('/inquiries/:id', admin, wrap(async (req, res) => {
  const { rowCount } = await query(`DELETE FROM inquiries WHERE id = $1`, [int(req.params.id)]);
  if (!rowCount) throw new AppError('Inquiry not found.', 404);
  res.json({ success: true });
}));

router.get('/inquiries/:id/notes', desk, wrap(async (req, res) => {
  const { rows } = await query(`SELECT id, note, created_by, created_at FROM inquiry_notes WHERE inquiry_id = $1 ORDER BY created_at DESC`, [int(req.params.id)]);
  res.json({ success: true, data: rows });
}));

router.post('/inquiries/:id/notes', desk, wrap(async (req, res) => {
  const note = clean(req.body?.note, 1000);
  if (!note) throw new AppError('Write a note first.');
  const id = int(req.params.id);
  const { rows: [ex] } = await query(`SELECT 1 FROM inquiries WHERE id = $1`, [id]);
  if (!ex) throw new AppError('Inquiry not found.', 404);
  const { rows: [row] } = await query(`INSERT INTO inquiry_notes (inquiry_id, note, created_by) VALUES ($1,$2,$3) RETURNING *`, [id, note, req.user.name]);
  await query(`UPDATE inquiries SET status = 'contacted', updated_at = NOW() WHERE id = $1 AND status = 'new'`, [id]);
  res.status(201).json({ success: true, data: row });
}));

// ── Applications ─────────────────────────────────────────────────────────────
router.get('/applications', desk, wrap(async (req, res) => {
  const { status, search, course_id } = req.query;
  const params = [];
  let where = 'WHERE 1=1';
  if (['pending', 'approved', 'rejected', 'waitlist'].includes(status)) { params.push(status); where += ` AND a.status = $${params.length}`; }
  if (course_id) { params.push(int(course_id) || 0); where += ` AND a.course_id = $${params.length}`; }
  if (search) { params.push(`%${search}%`); where += ` AND (a.full_name ILIKE $${params.length} OR a.phone ILIKE $${params.length} OR a.tracking_code ILIKE $${params.length} OR a.cnic ILIKE $${params.length})`; }
  const { limit, offset } = pickPage(req.query);
  const { rows } = await query(
    `SELECT a.*, c.name AS course_name, c.code AS course_code, c.fee, c.registration_fee, c.installments, b.name AS batch_name,
       (CASE WHEN p.id IS NULL OR NOT p.is_active OR p.valid_until < CURRENT_DATE OR (p.max_uses IS NOT NULL AND p.used >= p.max_uses) THEN 0
             WHEN p.kind = 'percent' THEN ROUND(c.fee * p.value / 100) ELSE LEAST(p.value, c.fee) END)::float AS promo_discount
       FROM applications a JOIN courses c ON c.id = a.course_id LEFT JOIN batches b ON b.id = a.batch_id LEFT JOIN promo_codes p ON p.code = a.promo_code
      ${where} ORDER BY (a.status IN ('pending','waitlist')) DESC, (a.status = 'pending') DESC, a.created_at DESC LIMIT ${limit} OFFSET ${offset}`, params);
  const { rows: [t] } = await query(`SELECT COUNT(*)::int AS c FROM applications a ${where}`, params);
  res.json({ success: true, data: rows, total: t.c });
}));

router.post('/applications', desk, wrap(async (req, res) => {
  const d = await submitApplication({ ...req.body, website: undefined });
  res.status(201).json({ success: true, data: d });
}));

router.post('/applications/:id/reject', desk, wrap(async (req, res) => {
  const note = clean(req.body?.note, 500);
  if (!note) throw new AppError('Please add a reason for rejection.');
  const { rows: [row] } = await query(
    `UPDATE applications SET status='rejected', review_note=$1, reviewed_by=$2, reviewed_at=NOW() WHERE id=$3 AND status IN ('pending','waitlist') RETURNING id`,
    [note, req.user.name, int(req.params.id)]);
  if (!row) throw new AppError('Only pending applications can be rejected.', 409);
  audit(req, 'application.reject', 'application', row.id, note);
  res.json({ success: true });
}));

router.post('/applications/:id/waitlist', desk, wrap(async (req, res) => {
  const { rows: [row] } = await query(`UPDATE applications SET status='waitlist', review_note=$1 WHERE id=$2 AND status='pending' RETURNING id`, [clean(req.body?.note, 300), int(req.params.id)]);
  if (!row) throw new AppError('Only pending applications can be put on the waiting list.', 409);
  audit(req, 'application.waitlist', 'application', row.id);
  res.json({ success: true });
}));

/** Approve = enrol: student + login + enrolment + fee plan + (optional) recorded payment, atomically. */
router.post('/applications/:id/approve', staff, wrap(async (req, res) => {
  const b = req.body || {};
  const result = await tx(async (c) => {
    const { rows: [app] } = await c.query(`SELECT * FROM applications WHERE id = $1 FOR UPDATE`, [int(req.params.id)]);
    if (!app) throw new AppError('Application not found.', 404);
    if (!['pending', 'waitlist'].includes(app.status)) throw new AppError('This application has already been reviewed.', 409);

    const { rows: [course] } = await c.query(`SELECT * FROM courses WHERE id = $1`, [app.course_id]);
    const batchId = int(b.batch_id) || app.batch_id;
    if (!batchId) throw new AppError('Choose a batch to enrol this student in.');
    const { rows: [batch] } = await c.query(`SELECT * FROM batches WHERE id = $1 AND course_id = $2 AND status = 'active' FOR UPDATE`, [batchId, course.id]);
    if (!batch) throw new AppError('The selected batch does not belong to this course or is inactive.');
    const { rows: [cnt] } = await c.query(`SELECT COUNT(*)::int AS n FROM enrollments WHERE batch_id = $1 AND status = 'active'`, [batch.id]);
    if (cnt.n >= batch.capacity && !b.override_capacity) throw new AppError(`Batch is full (${cnt.n}/${batch.capacity}). Increase capacity or confirm override.`, 409, 'BATCH_FULL');

    let discount = Math.max(0, num(b.discount));
    if (discount > 0 && req.user.role !== 'admin') throw new AppError('Only the admin can give a discount.', 403, 'FORBIDDEN');
    const manualDiscount = discount;
    let promoDiscount = 0;
    if (app.promo_code) {
      const { rows: [pc] } = await c.query(`SELECT * FROM promo_codes WHERE code = $1 FOR UPDATE`, [app.promo_code]);
      if (pc && pc.is_active && (!pc.valid_until || new Date(pc.valid_until) >= new Date(new Date().toDateString())) && (pc.max_uses == null || pc.used < pc.max_uses)) {
        promoDiscount = pc.kind === 'percent' ? Math.round((Number(course.fee) * Number(pc.value)) / 100) : Math.min(Number(pc.value), Number(course.fee));
        await c.query(`UPDATE promo_codes SET used = used + 1 WHERE id = $1`, [pc.id]);
      }
    }
    discount = Math.min(Number(course.fee), discount + promoDiscount);
    if (discount > Number(course.fee)) throw new AppError('Discount cannot be more than the course fee.');

    const { student, credentials } = await createStudent(c, app);
    const { enrollment, invoices } = await enrollStudent(c, { studentId: student.id, batch, course, discount, installments: b.installments });

    const receipts = [];
    let left = b.confirm_payment ? money(num(b.payment_amount, app.payment_amount || 0)) : 0;
    const method = { bank: 'bank', easypaisa: 'easypaisa', jazzcash: 'jazzcash', pay_at_campus: 'cash' }[app.payment_method] || 'cash';
    let dupNote = '';
    if (left > 0.009 && method !== 'cash') dupNote = await guardReference(c, app.payment_ref, req.user.role);
    for (const inv of invoices) {
      if (left <= 0.009) break;
      const due = money(inv.amount - inv.discount);
      const pay = money(Math.min(left, due));
      if (pay <= 0) continue;
      const r = await recordPayment(c, { invoiceId: inv.id, amount: pay, method, reference: app.payment_ref, received_by: req.user.name, note: `Online admission ${app.tracking_code}` });
      inv.paid = pay; inv.status = r.invoice_status;
      receipts.push({ receipt_no: r.receipt_no, amount: pay, payment_id: r.payment_id, invoice_no: inv.invoice_no });
      left = money(left - pay);
    }
    await c.query(`UPDATE applications SET status='approved', student_id=$1, batch_id=$2, review_note=$3, reviewed_by=$4, reviewed_at=NOW() WHERE id=$5`,
      [student.id, batch.id, clean(b.note, 500), req.user.name, app.id]);
    return { log: `discount=${manualDiscount} promo=${promoDiscount} received=${receipts.reduce((t, r) => t + r.amount, 0)}${dupNote}`, student: { id: student.id, name: student.full_name, student_no: student.student_no }, credentials, enrollment_id: enrollment.id, batch: { id: batch.id, name: batch.name }, invoices, receipts };
  });
  audit(req, 'application.approve', 'application', int(req.params.id), `${result.student.student_no} ${result.log}`);
  res.json({ success: true, data: { ...result, log: undefined } });
}));

module.exports = router;
