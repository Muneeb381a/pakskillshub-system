/** Shared business logic used by several routes (inside a caller-supplied transaction client). */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const {
  AppError, money, today, pad, invoiceNo, receiptNo, invoiceStatus,
} = require('../util');

const PW_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
function genPassword(len = 10) {
  const bytes = crypto.randomBytes(len);
  let s = '';
  for (const b of bytes) s += PW_ALPHABET[b % PW_ALPHABET.length];
  return `${s}#${crypto.randomInt(10, 99)}`;
}

async function getSetting(c, key, fallback = '') {
  const { rows: [r] } = await c.query(`SELECT value FROM settings WHERE key = $1`, [key]);
  return r?.value ?? fallback;
}

/** Create a student record and a portal login. Returns { student, credentials }. */
async function createStudent(c, d) {
  const prefix = (await getSetting(c, 'student_no_prefix', 'PSH')) || 'PSH';
  const { rows: [seq] } = await c.query(`SELECT nextval('student_no_seq') AS n`);
  const studentNo = `${prefix}-${new Date().getFullYear()}-${pad(seq.n, 4)}`;

  const { rows: [student] } = await c.query(
    `INSERT INTO students (student_no, full_name, father_name, gender, date_of_birth, cnic, phone, whatsapp, email, city, address, education, occupation)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
    [studentNo, d.full_name, d.father_name, d.gender, d.date_of_birth, d.cnic, d.phone, d.whatsapp, d.email,
     d.city, d.address, d.education, d.occupation]);

  const username = studentNo.toLowerCase();               // e.g. psh-2026-0001
  const password = genPassword();
  await c.query(
    `INSERT INTO users (username, password, name, role, entity_id, must_change_password) VALUES ($1,$2,$3,'student',$4,TRUE)`,
    [username, await bcrypt.hash(password, 10), student.full_name, student.id]);
  return { student, credentials: { username, password } };
}

/** Number of instalments chosen at admission; empty means the course default. */
function instalmentCount(v, course) {
  if (v === undefined || v === null || v === '') return course.installments || 1;
  const n = Number(v);
  if (!Number.isInteger(n) || n < 1 || n > 12) throw new AppError('Instalments must be a number from 1 to 12.');
  return n;
}

const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/**
 * Due dates: the first fee in 7 days, then the 10th of each month. The second is never closer than 25 days
 * to the first (or to the batch start, when the batch has not begun yet).
 */
function dueDates(count, batchStart, now = Date.now()) {
  const first = now + 7 * 864e5;
  const from = new Date(Math.max(first, batchStart ? new Date(batchStart).getTime() : 0) + 25 * 864e5);
  const y = from.getUTCFullYear();
  const m = from.getUTCMonth() + (from.getUTCDate() > 10 ? 1 : 0);
  return Array.from({ length: count }, (_, k) => (k === 0 ? iso(first) : iso(Date.UTC(y, m + k - 1, 10))));
}

/**
 * The fee plan of one enrolment:
 *   invoice 1 = registration fee + 1st instalment
 *   invoices 2..N = one per month
 * Instalments are whole rupees (the last takes the remainder) and the discount follows the same split.
 */
async function createFeePlan(c, { enrollment, batch, course, discount = 0, installments }) {
  const N = instalmentCount(installments, course);
  const fee = Number(course.fee);
  const reg = Number(course.registration_fee);
  const per = Math.floor(fee / N);
  const due = dueDates(N, batch.start_date);
  const invoices = [];
  let covered = 0;
  let given = 0;
  for (let k = 1; k <= N; k++) {
    const amt = k === N ? money(fee - per * (N - 1)) : per;
    covered += amt;
    const upTo = k === N ? Number(discount) : Math.floor((Number(discount) * covered) / fee) || 0;
    const share = money(upTo - given);
    given = upTo;
    const first = k === 1;
    const gross = money(amt + (first ? reg : 0));
    if (gross <= 0) continue;
    const disc = Math.max(0, Math.min(gross, share));
    const title = first && reg > 0
      ? `Registration + installment 1/${N} — ${course.name}`
      : `Installment ${k}/${N} — ${course.name}`;
    const { rows: [inv] } = await c.query(
      `INSERT INTO invoices (invoice_no, student_id, enrollment_id, title, kind, due_date, amount, discount, status)
       VALUES ('T' || substr(gen_random_uuid()::text,1,20), $1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
      [enrollment.student_id, enrollment.id, title, first && reg > 0 ? 'registration' : 'installment', due[k - 1], gross, disc,
       disc >= gross ? 'paid' : 'unpaid']);
    const no = invoiceNo(inv.id);
    await c.query(`UPDATE invoices SET invoice_no = $1 WHERE id = $2`, [no, inv.id]);
    invoices.push({ id: inv.id, invoice_no: no, title, amount: gross, discount: disc, due_date: due[k - 1], paid: 0, status: disc >= gross ? 'paid' : 'unpaid' });
  }
  return invoices;
}

/** Enrol a student in a batch and generate the fee plan. */
async function enrollStudent(c, { studentId, batch, course, discount = 0, installments }) {
  const { rows: [enr] } = await c.query(
    `INSERT INTO enrollments (student_id, batch_id, course_id, discount) VALUES ($1,$2,$3,$4) RETURNING *`,
    [studentId, batch.id, course.id, discount]);
  const invoices = await createFeePlan(c, { enrollment: enr, batch, course, discount, installments });
  return { enrollment: enr, invoices };
}

/**
 * A bank / EasyPaisa / JazzCash transaction ID should be used once. Staff are stopped on a repeat;
 * the admin may go ahead (one transfer paying two fees) and the returned note goes to the audit log.
 */
async function guardReference(c, reference, role) {
  const ref = String(reference || '').replace(/\s+/g, '').toUpperCase();
  if (ref.length < 4) return '';
  const { rows: [p] } = await c.query(
    `SELECT receipt_no FROM payments WHERE NOT is_void AND method <> 'cash' AND upper(regexp_replace(reference, '\\s', '', 'g')) = $1 LIMIT 1`, [ref]);
  if (!p) return '';
  if (role !== 'admin') throw new AppError(`This transaction ID is already on receipt ${p.receipt_no}. Ask the admin to check it.`, 409, 'DUPLICATE_REF');
  return ` repeat-of=${p.receipt_no}`;
}

/** Record a payment against an invoice (locks the row, validates the balance). */
async function recordPayment(c, { invoiceId, amount, method = 'cash', reference = null, paid_on = null, received_by = null, note = null }) {
  const { rows: [inv] } = await c.query(`SELECT * FROM invoices WHERE id = $1 FOR UPDATE`, [invoiceId]);
  if (!inv) throw new AppError('Invoice not found.', 404);
  if (inv.status === 'cancelled') throw new AppError('This invoice is cancelled.', 400);
  const pay = money(amount);
  if (!(pay > 0)) throw new AppError('Amount must be greater than zero.', 400);
  const remaining = money(Number(inv.amount) - Number(inv.discount) - Number(inv.paid));
  if (pay > remaining + 0.005) throw new AppError(`Amount is more than the balance (PKR ${remaining.toLocaleString('en-PK')}).`, 400);

  const { rows: [p] } = await c.query(
    `INSERT INTO payments (receipt_no, invoice_id, student_id, amount, method, reference, paid_on, received_by, note)
     VALUES ('T' || substr(gen_random_uuid()::text,1,20), $1,$2,$3,$4,$5,$6,$7,$8) RETURNING id`,
    [inv.id, inv.student_id, pay, method, reference, paid_on || today(), received_by, note]);
  const rno = receiptNo(p.id);
  await c.query(`UPDATE payments SET receipt_no = $1 WHERE id = $2`, [rno, p.id]);

  const paid = money(Number(inv.paid) + pay);
  const status = invoiceStatus({ amount: inv.amount, discount: inv.discount, paid, status: inv.status });
  await c.query(`UPDATE invoices SET paid = $1, status = $2 WHERE id = $3`, [paid, status, inv.id]);
  return { payment_id: p.id, receipt_no: rno, amount: pay, invoice_id: inv.id, invoice_no: inv.invoice_no, invoice_status: status };
}

module.exports = { createFeePlan, dueDates, guardReference, genPassword, createStudent, enrollStudent, recordPayment, getSetting };
