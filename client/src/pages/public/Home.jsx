import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Clock, BookOpen, ChevronDown, CheckCircle2 } from 'lucide-react';
import { post, errMsg } from '../../api.js';
import { ApiError, Field, Loading, Spinner, money } from '../../components/ui.jsx';

function CourseCard({ c, batches }) {
  const [open, setOpen] = useState(false);
  const next = batches.find((b) => b.course_id === c.id);
  return (
    <div className="card flex flex-col p-5">
      <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand-700">{c.category} · {c.level}</div>
      <h3 className="text-lg font-bold text-slate-900">{c.name}</h3>
      <p className="mt-1 flex-1 text-sm text-slate-600">{c.tagline}</p>
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-500">
        {c.duration_weeks && <span className="flex items-center gap-1"><Clock size={13} />{c.duration_weeks} weeks</span>}
        {c.total_hours && <span className="flex items-center gap-1"><BookOpen size={13} />{c.total_hours} hours</span>}
      </div>
      <div className="mt-3 flex items-end justify-between">
        <div><div className="text-xl font-bold text-slate-900">{money(c.fee)}</div><div className="text-xs text-slate-400">Registration {money(c.registration_fee)}</div></div>
        {next && <div className="text-right text-xs text-sky-700">Next batch<br /><b>{next.start_date ? new Date(next.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'Open'}</b> · {next.seats_left} seats</div>}
      </div>
      {open && (
        <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 text-sm">
          {(c.modules || []).map((m, i) => <div key={i}><b>{i + 1}. {m.title}</b>{m.topics?.length ? <div className="text-xs text-slate-500">{m.topics.join(' · ')}</div> : null}</div>)}
          {c.outcomes?.length ? <ul className="mt-2 space-y-1">{c.outcomes.map((o, i) => <li key={i} className="flex gap-2 text-xs text-slate-600"><CheckCircle2 size={14} className="mt-0.5 shrink-0 text-brand-600" />{o}</li>)}</ul> : null}
          {c.prerequisites && <div className="text-xs text-slate-500">Prerequisites: {c.prerequisites}</div>}
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <button className="btn-ghost flex-1" onClick={() => setOpen(!open)}>{open ? 'Hide' : 'Details'} <ChevronDown size={14} className={open ? 'rotate-180' : ''} /></button>
        <Link to={`/apply?course=${c.id}`} className="btn-primary flex-1">Apply</Link>
      </div>
    </div>
  );
}

function InquiryForm({ courses }) {
  const [f, setF] = useState({ full_name: '', phone: '', email: '', course_id: '', message: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await post('/public/inquiries', f); setDone(true); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  if (done) return <div className="card p-8 text-center"><CheckCircle2 className="mx-auto mb-2 text-brand-600" size={36} /><b>Thank you!</b><p className="text-sm text-slate-600">Our team will contact you shortly.</p></div>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <form onSubmit={submit} className="card space-y-3 p-6">
      <input className="hidden" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your name"><input className="input" required value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Phone / WhatsApp"><input className="input" required inputMode="tel" placeholder="03xx xxxxxxx" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email (optional)"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Interested in"><select className="input" value={f.course_id} onChange={set('course_id')}><option value="">Not sure yet</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </div>
      <Field label="Your question"><textarea className="input" rows={3} value={f.message} onChange={set('message')} /></Field>
      <button className="btn-primary" disabled={busy}>{busy && <Spinner />} Send inquiry</button>
    </form>
  );
}

export default function Home() {
  const { info, failed } = useOutletContext();
  if (!info) return failed ? <ApiError /> : <Loading />;
  const i = info.institute;
  return (
    <>
      <section className="bg-gradient-to-br from-emerald-50 via-white to-sky-50">
        <div className="mx-auto max-w-6xl px-4 py-16 text-center">
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">{i.institute_name}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-slate-600">{i.institute_tagline}</p>
          <div className="mt-7 flex justify-center gap-3">
            <Link to="/apply" className="btn-primary !px-6 !py-3">Apply online</Link>
            <a href="#courses" className="btn-ghost !px-6 !py-3">Browse courses</a>
          </div>
        </div>
      </section>
      <section id="courses" className="mx-auto max-w-6xl px-4 py-14">
        <h2 className="mb-6 text-2xl font-bold text-slate-900">Our courses</h2>
        {info.courses.length === 0 ? <p className="text-slate-500">Courses will be announced soon. Send us an inquiry below.</p> : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">{info.courses.map((c) => <CourseCard key={c.id} c={c} batches={info.batches} />)}</div>
        )}
      </section>
      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-2xl px-4">
          <h2 className="mb-1 text-2xl font-bold text-slate-900">Have a question?</h2>
          <p className="mb-5 text-sm text-slate-500">Leave your details and we will call you back.</p>
          <InquiryForm courses={info.courses} />
        </div>
      </section>
    </>
  );
}
