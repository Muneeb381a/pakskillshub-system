import { useEffect, useState } from 'react';
import { Link, useOutletContext, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { CheckCircle2 } from 'lucide-react';
import { get, post, errMsg } from '../../api.js';
import { ApiError, Field, Loading, Spinner, money } from '../../components/ui.jsx';

const METHODS = [['easypaisa', 'EasyPaisa'], ['jazzcash', 'JazzCash'], ['bank', 'Bank transfer'], ['pay_at_campus', 'Pay at campus']];

export default function Apply() {
  const { info, failed } = useOutletContext();
  const [sp] = useSearchParams();
  const [f, setF] = useState({
    course_id: sp.get('course') || '', batch_id: '', full_name: '', father_name: '', gender: '', date_of_birth: '', cnic: '', phone: '', whatsapp: '', email: '',
    city: '', address: '', education: '', occupation: '', how_heard: '', message: '', payment_method: 'easypaisa', payment_amount: '', payment_ref: '', website: '', promo_code: '', referred_by: '',
  });
  const [promo, setPromo] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(null);
  // Arriving from a course link (?course=ID): pre-fill the registration amount once courses are loaded.
  useEffect(() => {
    if (!info || !f.course_id || f.payment_amount !== '') return;
    const c = info.courses.find((x) => String(x.id) === String(f.course_id));
    if (c) setF((p) => ({ ...p, payment_amount: c.registration_fee }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [info]);
  const checkPromo = async () => {
    const code = f.promo_code.trim();
    if (!code) return setPromo(null);
    try { const r = await get(`/public/promo/${encodeURIComponent(code)}`, { course_id: f.course_id || undefined }); setPromo({ ok: true, ...r.data }); }
    catch { setPromo({ ok: false }); }
  };
  if (!info) return failed ? <ApiError /> : <Loading />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const course = info.courses.find((c) => String(c.id) === String(f.course_id));
  const batches = info.batches.filter((b) => String(b.course_id) === String(f.course_id));
  const pickCourse = (e) => {
    const c = info.courses.find((x) => String(x.id) === e.target.value);
    setF({ ...f, course_id: e.target.value, batch_id: '', payment_amount: c ? c.registration_fee : '' });
  };

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const r = await post('/public/applications', { ...f, payment_amount: f.payment_method === 'pay_at_campus' ? '' : f.payment_amount });
      setDone(r.data);
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };

  if (done) return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center">
      <CheckCircle2 className="mx-auto text-brand-600" size={52} />
      <h1 className="mt-3 text-2xl font-bold">Application received!</h1>
      <p className="mt-2 text-slate-600">Your tracking code is</p>
      <div className="my-3 rounded-xl border-2 border-dashed border-brand-500 bg-brand-50 py-4 text-3xl font-extrabold tracking-widest text-brand-700">{done.tracking_code}</div>
      <p className="text-sm text-slate-500">Save this code. Use it with your phone number to check your admission status. We will contact you after reviewing your application.</p>
      <Link to="/track" className="btn-primary mt-5">Track my application</Link>
    </div>
  );

  return (
    <form onSubmit={submit} className="mx-auto max-w-3xl space-y-6 px-4 py-10">
      <div><h1 className="text-2xl font-bold">Online admission form</h1><p className="text-sm text-slate-500">Takes about 3 minutes. Fields marked * are required.</p></div>
      <input className="hidden" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />

      <section className="card space-y-3 p-5">
        <h2 className="font-bold">1. Course</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Course *"><select className="input" required value={f.course_id} onChange={pickCourse}><option value="">Select a course</option>{info.courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <Field label="Batch"><select className="input" value={f.batch_id} onChange={set('batch_id')} disabled={!batches.length}><option value="">{batches.length ? 'Any upcoming batch' : 'No open batch yet'}</option>{batches.map((b) => <option key={b.id} value={b.id}>{b.name}{b.schedule ? ` — ${b.schedule}` : ''} ({b.seats_left} seats)</option>)}</select></Field>
        </div>
        {course && Number(course.fee) <= 0 && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900">Fee details will be shared by our team when they contact you.</p>}
        {course && Number(course.fee) > 0 && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-900">Fee <b>{money(course.fee)}</b> · Registration <b>{money(course.registration_fee)}</b> · {course.installments > 1 ? `Balance in ${course.installments - 1} monthly instalments` : 'Single payment'}</p>}
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-bold">2. Your details</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Full name *"><input className="input" required value={f.full_name} onChange={set('full_name')} /></Field>
          <Field label="Father's name"><input className="input" value={f.father_name} onChange={set('father_name')} /></Field>
          <Field label="Phone *"><input className="input" required inputMode="tel" placeholder="03xx xxxxxxx" value={f.phone} onChange={set('phone')} /></Field>
          <Field label="WhatsApp"><input className="input" inputMode="tel" value={f.whatsapp} onChange={set('whatsapp')} /></Field>
          <Field label="Email"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
          <Field label="CNIC / B-Form"><input className="input" placeholder="35202-1234567-1" value={f.cnic} onChange={set('cnic')} /></Field>
          <Field label="Gender"><select className="input" value={f.gender} onChange={set('gender')}><option value="">—</option><option value="male">Male</option><option value="female">Female</option><option value="other">Other</option></select></Field>
          <Field label="Date of birth"><input className="input" type="date" value={f.date_of_birth} onChange={set('date_of_birth')} /></Field>
          <Field label="City"><input className="input" value={f.city} onChange={set('city')} /></Field>
          <Field label="Education"><input className="input" placeholder="e.g. Intermediate" value={f.education} onChange={set('education')} /></Field>
          <Field label="Occupation"><input className="input" value={f.occupation} onChange={set('occupation')} /></Field>
          <Field label="How did you hear about us?"><input className="input" value={f.how_heard} onChange={set('how_heard')} /></Field>
          <Field label="Referred by (name of student / friend)"><input className="input" value={f.referred_by} onChange={set('referred_by')} /></Field>
          <Field label="Promo code (if you have one)" hint={promo ? (promo.ok ? `Code applied${promo.saving ? ` — you save ${money(promo.saving)}` : ''}` : 'This code is not valid.') : ''}>
            <input className="input uppercase" value={f.promo_code} onChange={(e) => { setPromo(null); setF({ ...f, promo_code: e.target.value.toUpperCase() }); }} onBlur={checkPromo} /></Field>
        </div>
        <Field label="Address"><input className="input" value={f.address} onChange={set('address')} /></Field>
        <Field label="Anything else we should know?"><textarea className="input" rows={2} value={f.message} onChange={set('message')} /></Field>
      </section>

      <section className="card space-y-3 p-5">
        <h2 className="font-bold">3. Registration payment</h2>
        {info.institute.payment_note && <p className="text-sm text-slate-600">{info.institute.payment_note}</p>}
        {info.institute.payment_accounts && <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{info.institute.payment_accounts}</pre>}
        <div className="flex flex-wrap gap-2">
          {METHODS.map(([v, l]) => <button type="button" key={v} onClick={() => setF({ ...f, payment_method: v })} className={`rounded-lg border px-3 py-1.5 text-sm font-medium ${f.payment_method === v ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-300'}`}>{l}</button>)}
        </div>
        {f.payment_method !== 'pay_at_campus' && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Amount paid (Rs)"><input className="input" type="number" min="0" value={f.payment_amount} onChange={set('payment_amount')} /></Field>
            <Field label="Transaction ID" hint="From your payment receipt / SMS"><input className="input" required={Number(f.payment_amount) > 0} value={f.payment_ref} onChange={set('payment_ref')} /></Field>
          </div>
        )}
      </section>
      <button className="btn-primary w-full !py-3" disabled={busy}>{busy && <Spinner />} Submit application</button>
    </form>
  );
}
