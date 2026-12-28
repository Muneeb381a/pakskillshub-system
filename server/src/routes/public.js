/** Public endpoints (no login): website info, inquiry, admission application, status tracking, certificate check. */
const crypto = require('crypto');
const express = require('express');
const { rateLimit } = require('express-rate-limit');
const multer = require('multer');
const { query } = require('../db');
const { AppError, wrap, clean, int, digits, validPhone, validEmail, isDate } = require('../util');

const notify = require('../services/notify');

const router = express.Router();

const readLimiter  = rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many requests. Please slow down.' } });
const writeLimiter = rateLimit({ windowMs: 3_600_000, limit: 15, standardHeaders: true, legacyHeaders: false, message: { success: false, message: 'Too many submissions from this network. Please try again later.' } });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, f, cb) => cb(/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(f.mimetype) ? null : new AppError('Only JPG, PNG, WEBP or PDF files are allowed.', 400), true),
});
const MAGIC = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/webp': [0x52, 0x49, 0x46, 0x46], 'application/pdf': [0x25, 0x50, 0x44, 0x46] };

const TRACK = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const trackingCode = () => 'PSH-' + [...crypto.randomBytes(6)].map((b) => TRACK[b % TRACK.length]).join('');

router.get('/info', readLimiter, wrap(async (_req, res) => {
  const { rows: s } = await query(`SELECT key, value FROM settings WHERE key = ANY($1)`,
    [['institute_name', 'institute_tagline', 'institute_phone', 'institute_email', 'institute_city', 'payment_note', 'payment_accounts']]);
  const settings = Object.fromEntries(s.map((r) => [r.key, r.value]));
  const { rows: courses } = await query(
    `SELECT id, code, name, tagline, description, category, level, duration_weeks, total_hours, modules, outcomes, prerequisites
       FROM courses WHERE is_active ORDER BY sort_order, name`);
  const { rows: batches } = await query(
    `SELECT b.id, b.course_id, b.name, b.start_date, b.schedule, b.mode,
            GREATEST(b.capacity - (SELECT COUNT(*) FROM enrollments e WHERE e.batch_id = b.id AND e.status = 'active'), 0)::int AS seats_left
       FROM batches b WHERE b.admissions_open AND b.status = 'active'
      ORDER BY b.start_date NULLS LAST, b.id`);
  const { rows: [lg] } = await query(`SELECT 1 FROM settings WHERE key = 'institute_logo' AND value <> ''`);
  const { rows: testimonials } = await query(`SELECT id, name, course, text, rating FROM testimonials WHERE is_published ORDER BY sort_order, id DESC LIMIT 12`);
  res.json({ success: true, data: { institute: { ...settings, has_logo: !!lg }, courses, batches, testimonials } });
}));

router.get('/logo', readLimiter, wrap(async (_req, res) => {
  const { rows: [r] } = await query(`SELECT value FROM settings WHERE key = 'institute_logo'`);
  const m = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(r?.value || '');
  if (!m) throw new AppError('No logo.', 404);
  res.set('Content-Type', m[1]).set('Cache-Control', 'public, max-age=300').send(Buffer.from(m[2], 'base64'));
}));

// Check a promo code. Fees are not published, so no amounts are returned.
router.get('/promo/:code', readLimiter, wrap(async (req, res) => {
  const { rows: [p] } = await query(`SELECT * FROM promo_codes WHERE code = $1`, [String(req.params.code).toUpperCase().slice(0, 30)]);
  const ok = p && p.is_active && (!p.valid_until || new Date(p.valid_until) >= new Date(new Date().toDateString())) && (p.max_uses == null || p.used < p.max_uses);
  if (!ok) throw new AppError('This promo code is not valid.', 404);
  res.json({ success: true, data: { code: p.code, kind: p.kind, description: p.description } });
}));

const LINK_SOURCES = ['google', 'facebook', 'instagram', 'youtube', 'tiktok', 'whatsapp', 'flyer', 'banner'];

router.post('/inquiries', writeLimiter, wrap(async (req, res) => {
  const b = req.body || {};
  if (b.website) return res.status(201).json({ success: true });            // honeypot
  const full_name = clean(b.full_name, 150);
  const phone = digits(b.phone);
  const email = clean(b.email, 150);
  if (!full_name || full_name.length < 2) throw new AppError('Please enter your name.');
  if (!validPhone(phone)) throw new AppError('Please enter a valid phone number.');
  if (!validEmail(email)) throw new AppError('Please enter a valid email address.');
  let course_id = null;
  if (b.course_id) {
    const { rows } = await query(`SELECT id FROM courses WHERE id = $1 AND is_active`, [int(b.course_id) || 0]);
    course_id = rows[0]?.id || null;
  } else if (b.course_code) {
    // The marketing website only knows catalogue codes; a lead is kept even if the course is not open yet.
    const { rows } = await query(`SELECT id FROM courses WHERE code = $1`, [String(b.course_code).slice(0, 20)]);
    course_id = rows[0]?.id || null;
  }
  // where the visitor came from (the utm_source of the link they opened); anything else counts as the website
  const source = LINK_SOURCES.includes(b.source) ? b.source : 'website';
  const demo_date = isDate(b.demo_date) ? b.demo_date : null;
  await query(`INSERT INTO inquiries (full_name, phone, email, city, course_id, message, source, demo_date, demo_time) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [full_name, phone, email, clean(b.city, 100), course_id, clean(b.message, 1000), source, demo_date, demo_date ? clean(b.demo_time, 20) : null]);
  const { rows: [course] } = await query(`SELECT name FROM courses WHERE id = $1`, [course_id]);
  notify.alert('inquiry', { name: full_name, phone, course: course?.name, message: clean(b.message, 1000) });
  res.status(201).json({ success: true, message: 'Thank you! Our team will contact you shortly.' });
}));

router.post('/upload-proof', writeLimiter, upload.single('file'), wrap(async (req, res) => {
  if (!req.file) throw new AppError('No file received.');
  if (!process.env.CLOUDINARY_CLOUD_NAME) throw new AppError('Receipt upload is not enabled. Please enter the transaction ID instead.', 503);
  const sig = MAGIC[req.file.mimetype];
  if (sig && !sig.every((byte, i) => req.file.buffer[i] === byte)) throw new AppError('The file content does not match its type.');
  const cloudinary = require('cloudinary').v2;
  cloudinary.config({ cloud_name: process.env.CLOUDINARY_CLOUD_NAME, api_key: process.env.CLOUDINARY_API_KEY, api_secret: process.env.CLOUDINARY_API_SECRET });
  const result = await new Promise((resolve, reject) =>
    cloudinary.uploader.upload_stream({ folder: 'institute/payment-proofs', resource_type: 'auto' }, (e, r) => (e ? reject(e) : resolve(r))).end(req.file.buffer));
  res.status(201).json({ success: true, data: { url: result.secure_url } });
}));

/** Validate + store an application. Exported so staff can enter walk-in admissions with the same rules. */
async function submitApplication(b) {
  const full_name = clean(b.full_name, 150);
  const phone = digits(b.phone);
  const whatsapp = b.whatsapp ? digits(b.whatsapp) : null;
  const email = clean(b.email, 150);
  const cnic = clean(b.cnic, 20);
  const course_id = int(b.course_id);
  if (!full_name || full_name.length < 2) throw new AppError('Please enter your full name.');
  if (!validPhone(phone)) throw new AppError('Please enter a valid phone number.');
  if (whatsapp && !validPhone(whatsapp)) throw new AppError('Please enter a valid WhatsApp number.');
  if (!validEmail(email)) throw new AppError('Please enter a valid email address.');
  if (cnic && !/^[\d-]{13,15}$/.test(cnic)) throw new AppError('CNIC should have 13 digits.');
  if (!course_id) throw new AppError('Please choose a course.');
  if (b.date_of_birth && (!isDate(b.date_of_birth) || new Date(b.date_of_birth) > new Date())) throw new AppError('Please enter a valid date of birth.');

  const { rows: [course] } = await query(`SELECT id, name FROM courses WHERE id = $1 AND is_active`, [course_id]);
  if (!course) throw new AppError('This course is not open for admission.');
  let batch_id = null;
  if (b.batch_id) {
    const { rows: [batch] } = await query(`SELECT id FROM batches WHERE id = $1 AND course_id = $2 AND admissions_open AND status = 'active'`, [int(b.batch_id) || 0, course.id]);
    if (!batch) throw new AppError('The selected batch is not open for admission.');
    batch_id = batch.id;
  }
  const PAY = ['bank', 'easypaisa', 'jazzcash', 'pay_at_campus'];
  const payment_method = PAY.includes(b.payment_method) ? b.payment_method : null;
  let payment_amount = null;
  if (b.payment_amount !== undefined && b.payment_amount !== null && b.payment_amount !== '') {
    payment_amount = Number(b.payment_amount);
    if (!Number.isFinite(payment_amount) || payment_amount < 0 || payment_amount > 10_000_000) throw new AppError('Please enter a valid payment amount.');
  }
  const payment_ref = clean(b.payment_ref, 100);
  let proof = clean(b.payment_proof_url, 500);
  if (proof && !/^https:\/\/res\.cloudinary\.com\//.test(proof)) proof = null;
  if (payment_method && payment_method !== 'pay_at_campus' && payment_amount > 0 && !payment_ref && !proof) {
    throw new AppError('Please add the transaction ID or upload the payment receipt.');
  }
  const { rows: dup } = await query(`SELECT 1 FROM applications WHERE phone = $1 AND course_id = $2 AND status IN ('pending','waitlist') LIMIT 1`, [phone, course.id]);
  if (dup.length) throw new AppError('You already have a pending application for this course. Our team will contact you soon.', 409);

  let app;
  for (let i = 0; i < 4 && !app; i++) {
    try {
      const { rows: [row] } = await query(
        `INSERT INTO applications (tracking_code, course_id, batch_id, full_name, father_name, gender, date_of_birth, cnic, phone, whatsapp,
           email, city, address, education, occupation, how_heard, message, payment_method, payment_amount, payment_ref, payment_proof_url, promo_code, referred_by)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23) RETURNING id, tracking_code, created_at`,
        [trackingCode(), course.id, batch_id, full_name, clean(b.father_name, 150), ['male', 'female', 'other'].includes(b.gender) ? b.gender : null,
         b.date_of_birth || null, cnic, phone, whatsapp, email, clean(b.city, 100), clean(b.address, 400), clean(b.education, 150),
         clean(b.occupation, 150), clean(b.how_heard, 100), clean(b.message, 1000), payment_method, payment_amount, payment_ref, proof,
         clean(b.promo_code, 30)?.toUpperCase() || null, clean(b.referred_by, 150)]);
      app = row;
    } catch (e) { if (!(e.code === '23505' && /tracking_code/.test(e.detail || ''))) throw e; }
  }
  if (!app) throw new AppError('Could not create your application. Please try again.', 500);
  await query(`UPDATE inquiries SET status = 'converted', updated_at = NOW() WHERE phone = $1 AND status NOT IN ('converted','lost')`, [phone]);
  return { id: app.id, tracking_code: app.tracking_code, course: course.name, created_at: app.created_at };
}

router.post('/applications', writeLimiter, wrap(async (req, res) => {
  if (req.body?.website) return res.status(201).json({ success: true, data: { tracking_code: 'PENDING' } });
  const d = await submitApplication(req.body || {});
  notify.alert('application', { name: clean(req.body.full_name, 150), phone: digits(req.body.phone), course: d.course, code: d.tracking_code });
  res.status(201).json({ success: true, data: { tracking_code: d.tracking_code, course: d.course, created_at: d.created_at } });
}));

// A guessed tracking code reveals nothing without the matching phone number.
router.get('/applications/:code', readLimiter, wrap(async (req, res) => {
  const phone = digits(req.query.phone);
  if (!validPhone(phone)) throw new AppError('Enter the phone number you applied with.');
  const { rows: [a] } = await query(
    `SELECT a.tracking_code, a.full_name, a.status, a.review_note, a.created_at, a.reviewed_at, c.name AS course_name, b.name AS batch_name, b.start_date, b.schedule
       FROM applications a JOIN courses c ON c.id = a.course_id LEFT JOIN batches b ON b.id = a.batch_id
      WHERE a.tracking_code = $1 AND a.phone = $2`, [String(req.params.code).toUpperCase().slice(0, 24), phone]);
  if (!a) throw new AppError('No application found for this code and phone number.', 404);
  res.json({ success: true, data: a });
}));

router.get('/certificates/:no', readLimiter, wrap(async (req, res) => {
  const { rows: [c] } = await query(
    `SELECT ce.cert_no, ce.grade, ce.issued_on, ce.revoked, s.full_name, s.student_no, co.name AS course_name, co.total_hours, co.duration_weeks
       FROM certificates ce JOIN students s ON s.id = ce.student_id JOIN courses co ON co.id = ce.course_id WHERE ce.cert_no = $1`,
    [String(req.params.no).toUpperCase().slice(0, 30)]);
  if (!c) throw new AppError('No certificate found with this number.', 404);
  res.json({ success: true, data: c });
}));

module.exports = router;
module.exports.submitApplication = submitApplication;
