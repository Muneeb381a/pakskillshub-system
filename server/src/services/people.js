/** Shared business logic used by several routes (inside a caller-supplied transaction client). */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const {
  AppError, money, ym, addMonths, today, pad, invoiceNo, receiptNo, invoiceStatus,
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

/**
 * Enrol a student in a batch and generate the fee plan:
 *   invoice 1 = registration fee + 1st installment (due in 7 days)
 *   invoices 2..N = one per month (due on the 10th)
 * The enrolment discount is spread evenly across the invoices.
 */
async function enrollStudent(c, { studentId, batch, course, discount = 0 }) {
  const { rows: [enr] } = await c.query(
    `INSERT INTO enrollments (student_id, batch_id, course_id, discount) VALUES ($1,$2,$3,$4) RETURNING *`,
    [studentId, batch.id, course.id, discount]);

  const N = course.installments || 1;
  const fee = Number(course.fee);
  const reg = Number(course.registration_fee);
  const per = money(fee / N);
  const perDiscount = money(Number(discount) / N);
  const now = new Date();
  const startBase = batch.start_date && new Date(batch.start_date) > now ? new Date(batch.start_date) : now;

  const invoices = [];
  for (let k = 1; k <= N; k++) {
    const amt = k === N ? money(fee - per * (N - 1)) : per;
    const first = k === 1;
    const gross = money(amt + (first ? reg : 0));
    if (gross <= 0) continue;
    const disc = Math.min(gross, k === N ? money(Number(discount) - perDiscount * (N - 1)) : perDiscount);
    const month = first ? null : ym(addMonths(startBase, k - 1));
    const due = first ? new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10) : `${month}-10`;
    const title = first && reg > 0
      ? `Registration + installment 1/${N} — ${course.name}`
      : `Installment ${k}/${N} — ${course.name}`;
    const { rows: [inv] } = await c.query(
      `INSERT INTO invoices (invoice_no, student_id, enrollment_id, title, kind, due_date, amount, discount)
       VALUES ('T' || substr(gen_random_uuid()::text,1,20), $1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [studentId, enr.id, title, first && reg > 0 ? 'registration' : 'installment', due, gross, Math.max(0, disc)]);
    const no = invoiceNo(inv.id);
    await c.query(`UPDATE invoices SET invoice_no = $1 WHERE id = $2`, [no, inv.id]);
    invoices.push({ id: inv.id, invoice_no: no, title, amount: gross, discount: Math.max(0, disc), due_date: due, paid: 0, status: 'unpaid' });
  }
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

module.exports = { guardReference, genPassword, createStudent, enrollStudent, recordPayment, getSetting };
