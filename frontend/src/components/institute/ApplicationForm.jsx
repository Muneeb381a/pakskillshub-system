import { useMemo, useRef, useState } from 'react';
import { Upload, FileCheck2, Loader2, Wallet, Building2, Smartphone, HandCoins, X } from 'lucide-react';
import { errMsg, pkr } from '../../api/institute';

// Intentionally light-only styling: this form is used on the public site (always light)
// and inside admin modals, where white fields stay readable in dark mode too.
const FIELD = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder-slate-400 ' +
              'focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition';
const LABEL = 'block text-xs font-semibold text-slate-600 mb-1.5';

function Field({ label, required, children, hint, className = '' }) {
  return (
    <div className={className}>
      <label className={LABEL}>{label}{required && <span className="text-rose-500"> *</span>}</label>
      {children}
      {hint && <p className="text-[11px] text-slate-400 mt-1">{hint}</p>}
    </div>
  );
}

const PAY_METHODS = [
  { id: 'bank',          label: 'Bank transfer', icon: Building2 },
  { id: 'easypaisa',     label: 'EasyPaisa',     icon: Smartphone },
  { id: 'jazzcash',      label: 'JazzCash',      icon: Wallet },
  { id: 'pay_at_campus', label: 'Pay at campus', icon: HandCoins },
];

const HOW_HEARD = ['Facebook', 'Instagram', 'YouTube', 'WhatsApp', 'Google', 'Friend / family', 'Banner / flyer', 'Other'];

/**
 * @param {object}   props
 * @param {Array}    props.courses
 * @param {Array}    props.batches        open batches (with seats_left or enrolled/capacity)
 * @param {object}   [props.initial]
 * @param {Function} props.onSubmit       async (payload) => void  (throw to show an error)
 * @param {Function} [props.onUploadProof] async (file) => url    (public form only)
 * @param {string}   [props.paymentNote]
 * @param {string}   [props.paymentAccounts]
 * @param {string}   [props.submitLabel]
 */
export default function ApplicationForm({
  courses, batches = [], initial = {}, onSubmit, onUploadProof, paymentNote, paymentAccounts,
  submitLabel = 'Submit application',
}) {
  const [f, setF] = useState({
    course_id: '', batch_id: '', full_name: '', father_name: '', gender: '', date_of_birth: '', cnic: '',
    phone: '', whatsapp: '', email: '', city: '', address: '', education: '', occupation: '', how_heard: '',
    message: '', payment_method: '', payment_amount: '', payment_ref: '', payment_proof_url: '', website: '',
    ...initial,
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [proofName, setProofName] = useState('');
  const fileRef = useRef(null);

  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));
  const course = useMemo(() => courses.find(c => String(c.id) === String(f.course_id)), [courses, f.course_id]);
  const courseBatches = useMemo(() => batches.filter(b => String(b.course_id) === String(f.course_id)), [batches, f.course_id]);

  const total = course ? Number(course.fee) + Number(course.registration_fee) : 0;
  const firstDue = course ? Number(course.registration_fee) + Number(course.fee) / (course.installments || 1) : 0;
  const needsProof = f.payment_method && f.payment_method !== 'pay_at_campus';

  const pickCourse = (e) => setF(p => ({ ...p, course_id: e.target.value, batch_id: '' }));
  const pickMethod = (m) => setF(p => ({
    ...p, payment_method: p.payment_method === m ? '' : m,
    payment_amount: p.payment_method === m || m === 'pay_at_campus' ? '' : (p.payment_amount || (course ? Math.round(firstDue) : '')),
  }));

  async function upload(e) {
    const file = e.target.files?.[0];
    if (!file || !onUploadProof) return;
    if (file.size > 5 * 1024 * 1024) { setErr('Receipt file must be smaller than 5 MB.'); return; }
    setErr(''); setUploading(true);
    try {
      const url = await onUploadProof(file);
      setF(p => ({ ...p, payment_proof_url: url }));
      setProofName(file.name);
    } catch (ex) { setErr(errMsg(ex, 'Could not upload the file. Try a smaller JPG/PNG/PDF.')); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  async function submit(e) {
    e.preventDefault();
    setErr('');
    if (!f.course_id) return setErr('Please choose a course.');
    if (needsProof && !f.payment_ref.trim() && !f.payment_proof_url) {
      return setErr('Add the transaction ID or upload the payment receipt, or choose "Pay at campus".');
    }
    setBusy(true);
    try {
      await onSubmit({
        ...f,
        payment_amount: f.payment_amount === '' ? null : Number(f.payment_amount),
      });
    } catch (ex) { setErr(errMsg(ex)); }
    finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit} className="space-y-7 text-left">
      {/* honeypot: real people never see or fill this */}
      <input type="text" name="website" value={f.website} onChange={set('website')} tabIndex={-1} autoComplete="off"
             className="hidden" aria-hidden="true" />

      {/* 1 — Course */}
      <section className="space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center">1</span>
          Choose your course
        </h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Course" required>
            <select required value={f.course_id} onChange={pickCourse} className={FIELD}>
              <option value="">Select a course…</option>
              {courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Preferred batch" hint={course && courseBatches.length === 0 ? 'No batch is open right now — we will place you in the next one.' : undefined}>
            <select value={f.batch_id} onChange={set('batch_id')} className={FIELD} disabled={!course || courseBatches.length === 0}>
              <option value="">{courseBatches.length ? 'Any open batch' : '—'}</option>
              {courseBatches.map(b => (
                <option key={b.id} value={b.id} disabled={b.seats_left === 0}>
                  {b.name}{b.start_date ? ` · starts ${String(b.start_date).slice(0, 10)}` : ''}{b.schedule ? ` · ${b.schedule}` : ''}
                  {b.seats_left !== undefined ? (b.seats_left === 0 ? ' · FULL' : ` · ${b.seats_left} seats left`) : ''}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {course && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-100 p-4 text-sm text-emerald-900 flex flex-wrap gap-x-8 gap-y-2">
            <span><b>Course fee:</b> {pkr(course.fee)}</span>
            <span><b>Registration:</b> {pkr(course.registration_fee)}</span>
            {course.installments > 1 && <span><b>Installments:</b> {course.installments} (first payment {pkr(Math.round(firstDue))})</span>}
            <span><b>Total:</b> {pkr(total)}</span>
          </div>
        )}
      </section>

      {/* 2 — Personal */}
      <section className="space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center">2</span>
          Your details
        </h3>
        <div className="grid sm:grid-cols-2 gap-4">
          <Field label="Full name" required><input required minLength={2} value={f.full_name} onChange={set('full_name')} className={FIELD} placeholder="As on your CNIC / B-Form" /></Field>
          <Field label="Father / guardian name"><input value={f.father_name} onChange={set('father_name')} className={FIELD} /></Field>
          <Field label="Phone" required hint="We will contact you on this number">
            <input required inputMode="tel" value={f.phone} onChange={set('phone')} className={FIELD} placeholder="03XX XXXXXXX" />
          </Field>
          <Field label="WhatsApp (if different)"><input inputMode="tel" value={f.whatsapp} onChange={set('whatsapp')} className={FIELD} /></Field>
          <Field label="Email"><input type="email" value={f.email} onChange={set('email')} className={FIELD} placeholder="you@example.com" /></Field>
          <Field label="CNIC / B-Form no."><input value={f.cnic} onChange={set('cnic')} className={FIELD} placeholder="35202-1234567-1" /></Field>
          <Field label="Gender">
            <select value={f.gender} onChange={set('gender')} className={FIELD}>
              <option value="">Select…</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option>
            </select>
          </Field>
          <Field label="Date of birth"><input type="date" max={new Date().toISOString().slice(0, 10)} value={f.date_of_birth} onChange={set('date_of_birth')} className={FIELD} /></Field>
          <Field label="City"><input value={f.city} onChange={set('city')} className={FIELD} placeholder="Faisalabad" /></Field>
          <Field label="Highest education"><input value={f.education} onChange={set('education')} className={FIELD} placeholder="e.g. Intermediate, BS Computer Science" /></Field>
          <Field label="Current occupation"><input value={f.occupation} onChange={set('occupation')} className={FIELD} placeholder="Student / Job / Freelancer…" /></Field>
          <Field label="How did you hear about us?">
            <select value={f.how_heard} onChange={set('how_heard')} className={FIELD}>
              <option value="">Select…</option>{HOW_HEARD.map(h => <option key={h}>{h}</option>)}
            </select>
          </Field>
          <Field label="Address" className="sm:col-span-2"><input value={f.address} onChange={set('address')} className={FIELD} /></Field>
          <Field label="Anything you want to tell us?" className="sm:col-span-2">
            <textarea rows={3} maxLength={1000} value={f.message} onChange={set('message')} className={FIELD} />
          </Field>
        </div>
      </section>

      {/* 3 — Payment */}
      <section className="space-y-4">
        <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center">3</span>
          Registration payment <span className="text-xs font-medium text-slate-400">(optional — you can also pay later)</span>
        </h3>
        {paymentNote && <p className="text-sm text-slate-600 leading-relaxed">{paymentNote}</p>}
        {paymentAccounts && (
          <pre className="whitespace-pre-wrap font-sans text-sm bg-slate-50 border border-slate-200 rounded-2xl p-4 text-slate-800">{paymentAccounts}</pre>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {PAY_METHODS.map(({ id, label, icon: Icon }) => {
            const on = f.payment_method === id;
            return (
              <button type="button" key={id} onClick={() => pickMethod(id)}
                className={`flex flex-col items-center gap-2 rounded-2xl border px-3 py-3.5 text-xs font-semibold transition
                  ${on ? 'border-emerald-600 bg-emerald-50 text-emerald-800 ring-2 ring-emerald-500/20' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'}`}>
                <Icon size={18} />{label}
              </button>
            );
          })}
        </div>
        {needsProof && (
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Amount paid (PKR)"><input type="number" min="0" value={f.payment_amount} onChange={set('payment_amount')} className={FIELD} /></Field>
            <Field label="Transaction ID / reference"><input value={f.payment_ref} onChange={set('payment_ref')} className={FIELD} /></Field>
            {onUploadProof && (
              <div className="sm:col-span-2">
                <label className={LABEL}>Payment receipt (screenshot or PDF, max 5 MB)</label>
                <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={upload} className="hidden" />
                {f.payment_proof_url ? (
                  <div className="flex items-center gap-2 text-sm text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-3 py-2.5">
                    <FileCheck2 size={16} /> <span className="truncate">{proofName || 'Receipt uploaded'}</span>
                    <button type="button" onClick={() => { setF(p => ({ ...p, payment_proof_url: '' })); setProofName(''); }} className="ml-auto text-slate-400 hover:text-slate-700"><X size={14} /></button>
                  </div>
                ) : (
                  <button type="button" onClick={() => fileRef.current?.click()} disabled={uploading}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate-300 py-4 text-sm font-medium text-slate-500 hover:border-emerald-400 hover:text-emerald-700 transition disabled:opacity-60">
                    {uploading ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                    {uploading ? 'Uploading…' : 'Upload receipt'}
                  </button>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      {err && <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm px-4 py-3">{err}</div>}

      <button type="submit" disabled={busy || uploading}
        className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-sky-600 text-white font-semibold px-8 py-3.5 text-sm shadow-lg shadow-emerald-600/20 hover:opacity-95 active:scale-[0.99] transition disabled:opacity-60">
        {busy && <Loader2 size={16} className="animate-spin" />}{submitLabel}
      </button>
    </form>
  );
}
