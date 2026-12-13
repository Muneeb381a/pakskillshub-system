/**
 * Public (no-login) institute endpoints used by the online admission site.
 * Mounted at /api/public/institute/:code — :code is the school code of the
 * institute tenant (e.g. PLDI). Tenant routing is done by `withTenant`.
 */
const crypto   = require('crypto');
const db       = require('../db');
const AppError = require('../utils/AppError');
const { uploadToCloudinary } = require('../middleware/upload');

// ── Tenant resolution (public — there is no JWT to carry the schema) ─────────
async function withTenant(req, _res, next) {
  try {
    const code = String(req.params.code || '').toUpperCase().trim();
    if (!/^[A-Z0-9]{2,20}$/.test(code)) throw new AppError('Institute not found.', 404);

    const { rows: [school] } = await db.query(
      `SELECT id, name, slug, school_code, logo_url, city, phone, email, status, expires_at
         FROM public.schools WHERE school_code = $1`, [code]
    );
    if (!school) throw new AppError('Institute not found.', 404);
    if (school.status !== 'active' || (school.expires_at && new Date(school.expires_at) < new Date())) {
      throw new AppError('Online admissions are currently closed.', 403);
    }
    req.institute = school;
    db.schemaStore.run(`school_${school.slug}`, next);
  } catch (err) { next(err); }
}

// ── helpers ──────────────────────────────────────────────────────────────────
const clean = (v, max) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};
const digits = (v) => String(v || '').replace(/[^\d+]/g, '');
const validPhone = (p) => /^\+?\d{10,15}$/.test(p);
const validEmail = (e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);

const TRACK_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function trackingCode(prefix) {
  const bytes = crypto.randomBytes(6);
  let s = '';
  for (const b of bytes) s += TRACK_ALPHABET[b % TRACK_ALPHABET.length];
  return `${prefix}-${s}`;
}

async function getSettings(keys) {
  const { rows } = await db.query(`SELECT key, value FROM settings WHERE key = ANY($1)`, [keys]);
  return Object.fromEntries(rows.map(r => [r.key, r.value]));
}

// GET /api/public/institute/:code
async function getInstitute(req, res) {
  const s = req.institute;
  const settings = await getSettings(['institute_tagline', 'institute_payment_note', 'institute_payment_accounts']);

  const { rows: courses } = await db.query(
    `SELECT id, code, name, tagline, description, category, level, duration_weeks, total_hours,
            fee, registration_fee, installments, modules, outcomes, prerequisites
       FROM institute_courses WHERE is_active = TRUE ORDER BY sort_order, name`
  );
  const { rows: batches } = await db.query(
    `SELECT c.id, c.course_id, c.name, c.start_date, c.schedule, c.mode,
            GREATEST(COALESCE(c.capacity, 0) - (
              SELECT COUNT(*) FROM students st
               WHERE st.class_id = c.id AND st.deleted_at IS NULL AND st.status = 'active'
            ), 0)::int AS seats_left
       FROM classes c
      WHERE c.admissions_open = TRUE AND c.status = 'active' AND c.course_id IS NOT NULL
      ORDER BY c.start_date NULLS LAST, c.id`
  );

  res.json({
    success: true,
    data: {
      institute: {
        name: s.name, code: s.school_code, city: s.city, phone: s.phone,
        email: s.email, logo_url: s.logo_url,
        tagline: settings.institute_tagline || '',
        payment_note: settings.institute_payment_note || '',
        payment_accounts: settings.institute_payment_accounts || '',
      },
      courses,
      batches,
    },
  });
}

// POST /api/public/institute/:code/inquiries
async function createInquiry(req, res) {
  const b = req.body || {};
  if (b.website) return res.status(201).json({ success: true });   // honeypot — silently drop bots

  const full_name = clean(b.full_name, 150);
  const phone     = digits(b.phone);
  const email     = clean(b.email, 150);
  if (!full_name || full_name.length < 2) throw new AppError('Please enter your name.', 400);
  if (!validPhone(phone))                 throw new AppError('Please enter a valid phone number.', 400);
  if (!validEmail(email))                 throw new AppError('Please enter a valid email address.', 400);

  let course_id = null;
  if (b.course_id) {
    const { rows } = await db.query(`SELECT id FROM institute_courses WHERE id = $1 AND is_active`, [parseInt(b.course_id, 10) || 0]);
    course_id = rows[0]?.id || null;
  }

  await db.query(
    `INSERT INTO institute_inquiries (full_name, phone, email, city, course_id, message, source)
     VALUES ($1,$2,$3,$4,$5,$6,'website')`,
    [full_name, phone, email, clean(b.city, 100), course_id, clean(b.message, 1000)]
  );
  res.status(201).json({ success: true, message: 'Thank you! Our team will contact you shortly.' });
}

// POST /api/public/institute/:code/upload-proof   (multipart, field "file")
async function uploadProof(req, res) {
  if (!req.file) throw new AppError('No file received.', 400);
  if (!/^(image\/(jpeg|png|webp)|application\/pdf)$/.test(req.file.mimetype)) {
    throw new AppError('Only JPG, PNG, WEBP or PDF files are allowed.', 400);
  }
  const result = await uploadToCloudinary(req.file.buffer, `institute/${req.institute.slug}/payment-proofs`);
  res.status(201).json({ success: true, data: { url: result.secure_url } });
}

/**
 * Validate + store an application in the current tenant schema.
 * Shared by the public form and the admin "walk-in admission" screen.
 * Throws AppError on validation problems.
 */
async function submitApplication(b, schoolCode) {
  const full_name = clean(b.full_name, 150);
  const phone     = digits(b.phone);
  const whatsapp  = b.whatsapp ? digits(b.whatsapp) : null;
  const email     = clean(b.email, 150);
  const cnic      = clean(b.cnic, 20);
  const course_id = parseInt(b.course_id, 10);

  if (!full_name || full_name.length < 2) throw new AppError('Please enter your full name.', 400);
  if (!validPhone(phone))                 throw new AppError('Please enter a valid phone number.', 400);
  if (whatsapp && !validPhone(whatsapp))  throw new AppError('Please enter a valid WhatsApp number.', 400);
  if (!validEmail(email))                 throw new AppError('Please enter a valid email address.', 400);
  if (cnic && !/^[\d-]{13,15}$/.test(cnic)) throw new AppError('CNIC should have 13 digits.', 400);
  if (!course_id)                         throw new AppError('Please choose a course.', 400);

  const dob = b.date_of_birth ? new Date(b.date_of_birth) : null;
  if (b.date_of_birth && (Number.isNaN(dob.getTime()) || dob > new Date())) {
    throw new AppError('Please enter a valid date of birth.', 400);
  }

  const { rows: [course] } = await db.query(
    `SELECT id, code, name, registration_fee FROM institute_courses WHERE id = $1 AND is_active`, [course_id]
  );
  if (!course) throw new AppError('This course is not open for admission.', 400);

  let batch_id = null;
  if (b.batch_id) {
    const { rows: [batch] } = await db.query(
      `SELECT id FROM classes WHERE id = $1 AND course_id = $2 AND admissions_open AND status = 'active'`,
      [parseInt(b.batch_id, 10) || 0, course.id]
    );
    if (!batch) throw new AppError('The selected batch is not open for admission.', 400);
    batch_id = batch.id;
  }

  const PAY = ['bank', 'easypaisa', 'jazzcash', 'pay_at_campus'];
  const payment_method = PAY.includes(b.payment_method) ? b.payment_method : null;
  let payment_amount = null;
  if (b.payment_amount !== undefined && b.payment_amount !== null && b.payment_amount !== '') {
    payment_amount = Number(b.payment_amount);
    if (!Number.isFinite(payment_amount) || payment_amount < 0 || payment_amount > 10_000_000) {
      throw new AppError('Please enter a valid payment amount.', 400);
    }
  }
  const payment_ref = clean(b.payment_ref, 100);
  if (payment_method && payment_method !== 'pay_at_campus' && payment_amount > 0 && !payment_ref && !b.payment_proof_url) {
    throw new AppError('Please add the transaction ID or upload the payment receipt.', 400);
  }
  // Only accept proof URLs that came from our own upload endpoint (Cloudinary)
  let payment_proof_url = clean(b.payment_proof_url, 500);
  if (payment_proof_url && !/^https:\/\/res\.cloudinary\.com\//.test(payment_proof_url)) payment_proof_url = null;

  // Block duplicate pending applications for the same person + course
  const { rows: dup } = await db.query(
    `SELECT 1 FROM institute_applications WHERE phone = $1 AND course_id = $2 AND status = 'pending' LIMIT 1`,
    [phone, course.id]
  );
  if (dup.length) {
    throw new AppError('You already have a pending application for this course. Our team will contact you soon.', 409);
  }

  let app;
  for (let attempt = 0; attempt < 4 && !app; attempt++) {
    try {
      const { rows: [row] } = await db.query(
        `INSERT INTO institute_applications
           (tracking_code, course_id, batch_id, full_name, father_name, gender, date_of_birth, cnic,
            phone, whatsapp, email, city, address, education, occupation, how_heard, message,
            payment_method, payment_amount, payment_ref, payment_proof_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
         RETURNING id, tracking_code, created_at`,
        [trackingCode(schoolCode), course.id, batch_id, full_name,
         clean(b.father_name, 150), ['male', 'female', 'other'].includes(b.gender) ? b.gender : null,
         b.date_of_birth || null, cnic, phone, whatsapp, email, clean(b.city, 100),
         clean(b.address, 400), clean(b.education, 150), clean(b.occupation, 150),
         clean(b.how_heard, 100), clean(b.message, 1000),
         payment_method, payment_amount, payment_ref, payment_proof_url]
      );
      app = row;
    } catch (err) {
      if (err.code !== '23505' || !/tracking_code/.test(err.detail || '')) throw err;   // retry only on code collision
    }
  }
  if (!app) throw new AppError('Could not create your application. Please try again.', 500);

  // Link/close any open inquiry from the same phone number
  await db.query(
    `UPDATE institute_inquiries SET status = 'converted', application_id = $1, updated_at = NOW()
      WHERE phone = $2 AND status NOT IN ('converted','lost')`,
    [app.id, phone]
  );

  return { id: app.id, tracking_code: app.tracking_code, course: course.name, created_at: app.created_at };
}

// POST /api/public/institute/:code/applications
async function createApplication(req, res) {
  const b = req.body || {};
  if (b.website) return res.status(201).json({ success: true, data: { tracking_code: 'PENDING' } });   // honeypot
  const data = await submitApplication(b, req.institute.school_code);
  res.status(201).json({
    success: true,
    data: { tracking_code: data.tracking_code, course: data.course, created_at: data.created_at },
    message: 'Application received. Keep your tracking code to check the status.',
  });
}

// GET /api/public/institute/:code/applications/:tracking?phone=...
// Requires the phone number used on the form, so a guessed code reveals nothing.
async function trackApplication(req, res) {
  const phone = digits(req.query.phone);
  if (!validPhone(phone)) throw new AppError('Enter the phone number you applied with.', 400);

  const { rows: [a] } = await db.query(
    `SELECT a.tracking_code, a.full_name, a.status, a.review_note, a.created_at, a.reviewed_at,
            c.name AS course_name, b.name AS batch_name, b.start_date, b.schedule
       FROM institute_applications a
       JOIN institute_courses c ON c.id = a.course_id
       LEFT JOIN classes b ON b.id = a.batch_id
      WHERE a.tracking_code = $1 AND a.phone = $2`,
    [String(req.params.tracking || '').toUpperCase().slice(0, 20), phone]
  );
  if (!a) throw new AppError('No application found for this code and phone number.', 404);
  res.json({ success: true, data: a });
}

module.exports = { withTenant, getInstitute, createInquiry, uploadProof, createApplication, submitApplication, trackApplication };
