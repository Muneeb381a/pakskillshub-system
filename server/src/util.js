class AppError extends Error {
  constructor(message, status = 400, code) { super(message); this.status = status; this.code = code; }
}

/** Wrap an async route handler so thrown errors reach the error middleware. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

const clean = (v, max = 255) => {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  return s ? s.slice(0, max) : null;
};
const num = (v, d = 0) => (v === '' || v === undefined || v === null || Number.isNaN(Number(v)) ? d : Number(v));
const int = (v) => { const n = parseInt(v, 10); return Number.isFinite(n) ? n : null; };
const money = (n) => Math.round(Number(n) * 100) / 100;
const digits = (v) => String(v || '').replace(/[^\d+]/g, '');
const validPhone = (p) => /^\+?\d{10,15}$/.test(p);
const validEmail = (e) => !e || /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !Number.isNaN(new Date(s).getTime());
const ym = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
const addMonths = (d, n) => new Date(d.getFullYear(), d.getMonth() + n, 1);
const today = () => new Date().toISOString().slice(0, 10);
const pad = (n, w = 5) => String(n).padStart(w, '0');

const invoiceNo = (id) => `INV-${ym().replace('-', '')}-${pad(id)}`;
const receiptNo = (id) => `REC-${ym().replace('-', '')}-${pad(id)}`;

/** Status of an invoice from its numbers. */
function invoiceStatus({ amount, discount, paid, status }) {
  if (status === 'cancelled') return 'cancelled';
  const net = Number(amount) - Number(discount);
  if (Number(paid) >= net - 0.005) return 'paid';
  return Number(paid) > 0 ? 'partial' : 'unpaid';
}

const pickPage = (q, max = 200) => ({
  limit: Math.min(max, Math.max(1, int(q.limit) || 100)),
  offset: Math.max(0, int(q.offset) || 0),
});

module.exports = {
  AppError, wrap, clean, num, int, money, digits, validPhone, validEmail, isDate,
  ym, addMonths, today, pad, invoiceNo, receiptNo, invoiceStatus, pickPage,
};
