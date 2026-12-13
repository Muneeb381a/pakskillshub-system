import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  GraduationCap, Clock, Layers, CalendarDays, Phone, Mail, MapPin, CheckCircle2, ArrowRight, X,
  Loader2, Search, Copy, ShieldCheck, Users, BadgeCheck, LogIn, MessageCircle, XCircle, Hourglass,
} from 'lucide-react';
import ApplicationForm from '../components/institute/ApplicationForm';
import {
  pubGetInstitute, pubInquiry, pubApply, pubTrack, pubUploadProof, errMsg, pkr,
} from '../api/institute';

// The public site is always light; it deliberately ignores the app's dark-mode toggle.
const FIELD = 'w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 placeholder-slate-400 ' +
              'focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 transition';

function useInstitute(code) {
  // Result is tagged with the code it belongs to, so a code change reads as "loading"
  // without having to reset state inside the effect.
  const [res, setRes] = useState({ code: null, error: '', data: null });
  useEffect(() => {
    let live = true;
    pubGetInstitute(code)
      .then(data => live && setRes({ code, error: '', data }))
      .catch(e => live && setRes({ code, error: errMsg(e, 'We could not load this page. Please try again.'), data: null }));
    return () => { live = false; };
  }, [code]);
  return res.code === code ? { loading: false, error: res.error, data: res.data } : { loading: true, error: '', data: null };
}

function Shell({ code, institute, children }) {
  const base = `/institute/${code}`;
  return (
    <div className="min-h-screen bg-white text-slate-900 antialiased">
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center gap-4">
          <Link to={base} className="flex items-center gap-3 min-w-0">
            {institute?.logo_url
              ? <img src={institute.logo_url} alt="" className="w-9 h-9 rounded-xl object-contain" />
              : <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-sky-600 text-white flex items-center justify-center"><GraduationCap size={18} /></span>}
            <span className="font-bold text-slate-900 truncate">{institute?.name || 'Institute'}</span>
          </Link>
          <nav className="ml-auto hidden md:flex items-center gap-1 text-sm font-medium text-slate-600">
            <a href={`${base}#courses`} className="px-3 py-2 rounded-lg hover:bg-slate-50">Courses</a>
            <a href={`${base}#contact`} className="px-3 py-2 rounded-lg hover:bg-slate-50">Contact</a>
            <Link to={`${base}/track`} className="px-3 py-2 rounded-lg hover:bg-slate-50">Track application</Link>
            <a href={`/login?school=${encodeURIComponent(code)}`} className="px-3 py-2 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1.5"><LogIn size={14} />Student login</a>
          </nav>
          <Link to={`${base}/apply`} className="ml-auto md:ml-3 shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold px-4 py-2.5 transition">
            Apply now <ArrowRight size={14} />
          </Link>
        </div>
      </header>
      {children}
      <footer id="contact" className="bg-slate-950 text-slate-300 mt-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid md:grid-cols-3 gap-8 text-sm">
          <div>
            <p className="text-white font-bold text-lg">{institute?.name}</p>
            <p className="mt-2 text-slate-400 leading-relaxed">{institute?.tagline}</p>
          </div>
          <div className="space-y-2.5">
            <p className="text-white font-semibold mb-3">Contact</p>
            {institute?.phone && <p className="flex items-center gap-2"><Phone size={14} className="text-emerald-400" />{institute.phone}</p>}
            {institute?.email && <p className="flex items-center gap-2"><Mail size={14} className="text-emerald-400" />{institute.email}</p>}
            {institute?.city && <p className="flex items-center gap-2"><MapPin size={14} className="text-emerald-400" />{institute.city}</p>}
          </div>
          <div className="space-y-2.5">
            <p className="text-white font-semibold mb-3">Quick links</p>
            <Link className="block hover:text-white" to={`${base}/apply`}>Apply online</Link>
            <Link className="block hover:text-white" to={`${base}/track`}>Track your application</Link>
            <a className="block hover:text-white" href={`/login?school=${encodeURIComponent(code)}`}>Student / staff login</a>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-slate-500">© {new Date().getFullYear()} {institute?.name}. All rights reserved.</div>
      </footer>
    </div>
  );
}

function Message({ icon: Icon, title, text }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
      <div className="max-w-md text-center">
        <span className="mx-auto w-14 h-14 rounded-2xl bg-white shadow flex items-center justify-center text-slate-400"><Icon size={26} /></span>
        <h1 className="mt-5 text-xl font-bold text-slate-900">{title}</h1>
        <p className="mt-2 text-slate-500">{text}</p>
      </div>
    </div>
  );
}

const Loading = () => (
  <div className="min-h-screen flex items-center justify-center bg-white"><Loader2 className="animate-spin text-emerald-600" size={28} /></div>
);

// ── Course card + detail modal ───────────────────────────────────────────────
function CourseCard({ course, onOpen }) {
  return (
    <button onClick={() => onOpen(course)} className="group text-left bg-white rounded-3xl border border-slate-200 p-6 hover:border-emerald-300 hover:shadow-xl hover:shadow-emerald-900/5 transition flex flex-col">
      <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide">
        {course.category && <span className="text-emerald-700 bg-emerald-50 rounded-full px-2.5 py-1">{course.category}</span>}
        <span className="text-slate-500 bg-slate-100 rounded-full px-2.5 py-1">{course.level}</span>
      </div>
      <h3 className="mt-4 text-lg font-bold text-slate-900 group-hover:text-emerald-700 transition">{course.name}</h3>
      {course.tagline && <p className="mt-1.5 text-sm text-slate-500 line-clamp-2">{course.tagline}</p>}
      <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-slate-500">
        {course.duration_weeks && <span className="inline-flex items-center gap-1.5"><CalendarDays size={13} />{course.duration_weeks} weeks</span>}
        {course.total_hours && <span className="inline-flex items-center gap-1.5"><Clock size={13} />{course.total_hours} hours</span>}
        <span className="inline-flex items-center gap-1.5"><Layers size={13} />{(course.modules || []).length} modules</span>
      </div>
      <div className="mt-auto pt-6 flex items-end justify-between">
        <div>
          <p className="text-[11px] text-slate-400 uppercase tracking-wide">Course fee</p>
          <p className="text-xl font-extrabold text-slate-900">{Number(course.fee) > 0 ? pkr(course.fee) : 'Contact us'}</p>
        </div>
        <span className="text-sm font-semibold text-emerald-700 inline-flex items-center gap-1 group-hover:gap-2 transition-all">Details <ArrowRight size={14} /></span>
      </div>
    </button>
  );
}

function CourseModal({ course, batches, code, onClose }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  const open = batches.filter(b => b.course_id === course.id);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-6" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl" onClick={e => e.stopPropagation()}>
        <div className="sticky top-0 bg-white/95 backdrop-blur flex items-start justify-between gap-4 p-6 border-b border-slate-100">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">{course.category || 'Course'} · {course.level}</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">{course.name}</h2>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"><X size={18} /></button>
        </div>
        <div className="p-6 space-y-7">
          {course.description && <p className="text-slate-600 leading-relaxed whitespace-pre-line">{course.description}</p>}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            {[
              ['Duration', course.duration_weeks ? `${course.duration_weeks} wks` : '—'],
              ['Hours', course.total_hours || '—'],
              ['Course fee', Number(course.fee) > 0 ? pkr(course.fee) : '—'],
              ['Registration', Number(course.registration_fee) > 0 ? pkr(course.registration_fee) : 'Free'],
            ].map(([k, v]) => (
              <div key={k} className="rounded-2xl bg-slate-50 p-3"><p className="text-[11px] text-slate-400 uppercase tracking-wide">{k}</p><p className="mt-1 font-bold text-slate-900 text-sm">{v}</p></div>
            ))}
          </div>
          {course.installments > 1 && <p className="text-sm text-slate-600 -mt-3">Pay in <b>{course.installments} installments</b> — only {pkr(Math.round(Number(course.registration_fee) + Number(course.fee) / course.installments))} to start.</p>}
          {(course.modules || []).length > 0 && (
            <div>
              <h3 className="font-bold text-slate-900 mb-3">What you will learn</h3>
              <ol className="space-y-2.5">
                {course.modules.map((m, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="mt-0.5 w-6 h-6 shrink-0 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center justify-center">{i + 1}</span>
                    <div><p className="font-semibold text-slate-900 text-sm">{m.title}</p>{(m.topics || []).length > 0 && <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{m.topics.join(' · ')}</p>}</div>
                  </li>
                ))}
              </ol>
            </div>
          )}
          {(course.outcomes || []).length > 0 && (
            <div>
              <h3 className="font-bold text-slate-900 mb-3">After this course you can</h3>
              <ul className="space-y-2">{course.outcomes.map((o, i) => <li key={i} className="flex gap-2.5 text-sm text-slate-600"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-600" />{o}</li>)}</ul>
            </div>
          )}
          {course.prerequisites && <p className="text-sm text-slate-500"><b className="text-slate-700">Requirements:</b> {course.prerequisites}</p>}
          {open.length > 0 && (
            <div>
              <h3 className="font-bold text-slate-900 mb-3">Open batches</h3>
              <div className="space-y-2">{open.map(b => (
                <div key={b.id} className="flex items-center justify-between rounded-2xl border border-slate-200 px-4 py-3 text-sm">
                  <div><p className="font-semibold text-slate-900">{b.name}</p><p className="text-xs text-slate-500">{[b.start_date && `Starts ${String(b.start_date).slice(0, 10)}`, b.schedule, b.mode].filter(Boolean).join(' · ')}</p></div>
                  <span className={`text-xs font-semibold rounded-full px-2.5 py-1 ${b.seats_left > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>{b.seats_left > 0 ? `${b.seats_left} seats left` : 'Full'}</span>
                </div>))}</div>
            </div>
          )}
        </div>
        <div className="sticky bottom-0 bg-white/95 backdrop-blur p-4 border-t border-slate-100">
          <Link to={`/institute/${code}/apply?course=${course.id}`} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-sky-600 text-white font-semibold py-3.5 text-sm">
            Apply for this course <ArrowRight size={15} />
          </Link>
        </div>
      </div>
    </div>
  );
}

function InquiryBox({ code, courses }) {
  const [f, setF] = useState({ full_name: '', phone: '', email: '', course_id: '', message: '', website: '' });
  const [state, setState] = useState({ busy: false, done: false, err: '' });
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));
  async function submit(e) {
    e.preventDefault();
    setState({ busy: true, done: false, err: '' });
    try { await pubInquiry(code, f); setState({ busy: false, done: true, err: '' }); }
    catch (ex) { setState({ busy: false, done: false, err: errMsg(ex) }); }
  }
  if (state.done) {
    return (
      <div className="rounded-3xl bg-emerald-50 border border-emerald-100 p-8 text-center">
        <CheckCircle2 className="mx-auto text-emerald-600" size={36} />
        <p className="mt-3 font-bold text-emerald-900">Thank you! We received your message.</p>
        <p className="text-sm text-emerald-800/80 mt-1">Our admissions team will call you shortly.</p>
      </div>
    );
  }
  return (
    <form onSubmit={submit} className="space-y-3.5">
      <input name="website" value={f.website} onChange={set('website')} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <div className="grid sm:grid-cols-2 gap-3.5">
        <input required minLength={2} placeholder="Your name" value={f.full_name} onChange={set('full_name')} className={FIELD} />
        <input required inputMode="tel" placeholder="Phone (03XX XXXXXXX)" value={f.phone} onChange={set('phone')} className={FIELD} />
        <input type="email" placeholder="Email (optional)" value={f.email} onChange={set('email')} className={FIELD} />
        <select value={f.course_id} onChange={set('course_id')} className={FIELD}>
          <option value="">Interested in… (optional)</option>{courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>
      <textarea rows={3} maxLength={1000} placeholder="Your question" value={f.message} onChange={set('message')} className={FIELD} />
      {state.err && <p role="alert" className="text-sm text-rose-600">{state.err}</p>}
      <button disabled={state.busy} className="inline-flex items-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold px-6 py-3 text-sm disabled:opacity-60 transition">
        {state.busy && <Loader2 size={15} className="animate-spin" />}Request a call back
      </button>
    </form>
  );
}

// ── Pages ────────────────────────────────────────────────────────────────────
function Home({ code, data }) {
  const [open, setOpen] = useState(null);
  const { institute, courses, batches } = data;
  const seats = batches.reduce((n, b) => n + b.seats_left, 0);
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/70 via-white to-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-16 pb-20 sm:pt-24 sm:pb-28 text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-white border border-emerald-100 shadow-sm px-4 py-1.5 text-xs font-semibold text-emerald-700">
            <span className="relative flex h-2 w-2"><span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" /><span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" /></span>
            Admissions open{batches.length ? ` · ${batches.length} ${batches.length === 1 ? 'batch' : 'batches'} enrolling` : ''}
          </span>
          <h1 className="mt-6 text-4xl sm:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.05]">
            Learn skills that <span className="bg-gradient-to-r from-emerald-600 to-sky-600 bg-clip-text text-transparent">pay</span>.
          </h1>
          <p className="mt-6 max-w-2xl mx-auto text-lg text-slate-600 leading-relaxed">{institute.tagline || 'Practical, mentor-led courses that take you from beginner to job-ready.'}</p>
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Link to={`/institute/${code}/apply`} className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-sky-600 text-white font-semibold px-7 py-3.5 shadow-lg shadow-emerald-600/20 hover:opacity-95 transition">Apply online <ArrowRight size={16} /></Link>
            <a href="#courses" className="inline-flex items-center gap-2 rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold px-7 py-3.5 hover:bg-slate-50 transition">Browse courses</a>
          </div>
          <div className="mt-14 grid grid-cols-2 sm:grid-cols-4 gap-4 max-w-3xl mx-auto">
            {[
              [Layers, courses.length, 'Courses'],
              [Users, seats || '—', 'Seats open'],
              [BadgeCheck, 'Certificate', 'On completion'],
              [ShieldCheck, 'Online', 'Admission & fee tracking'],
            ].map(([Icon, v, l]) => (
              <div key={l} className="rounded-2xl bg-white border border-slate-100 shadow-sm p-4">
                <Icon size={18} className="mx-auto text-emerald-600" /><p className="mt-2 font-extrabold text-slate-900">{v}</p><p className="text-[11px] text-slate-500">{l}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="courses" className="max-w-6xl mx-auto px-4 sm:px-6 scroll-mt-20">
        <h2 className="text-3xl font-extrabold text-slate-900 text-center">Our courses</h2>
        <p className="text-center text-slate-500 mt-2">Pick a course to see the full outline, fees and open batches.</p>
        {courses.length === 0
          ? <p className="text-center text-slate-400 mt-12">Courses will be announced soon.</p>
          : <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-5">{courses.map(c => <CourseCard key={c.id} course={c} onOpen={setOpen} />)}</div>}
      </section>

      <section className="max-w-3xl mx-auto px-4 sm:px-6 mt-24">
        <div className="rounded-3xl border border-slate-200 p-6 sm:p-9 bg-white shadow-sm">
          <div className="flex items-center gap-3"><span className="w-10 h-10 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center"><MessageCircle size={18} /></span>
            <div><h2 className="text-xl font-bold text-slate-900">Have a question?</h2><p className="text-sm text-slate-500">Leave your number and we will call you back.</p></div></div>
          <div className="mt-6"><InquiryBox code={code} courses={courses} /></div>
        </div>
      </section>

      {open && <CourseModal course={open} batches={batches} code={code} onClose={() => setOpen(null)} />}
    </>
  );
}

function Apply({ code, data }) {
  const { institute, courses, batches } = data;
  const pre = new URLSearchParams(window.location.search).get('course') || '';
  const [done, setDone] = useState(null);
  const [copied, setCopied] = useState(false);

  async function submit(payload) {
    const res = await pubApply(code, payload);
    setDone(res.data);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  const copy = async () => { try { await navigator.clipboard.writeText(done.tracking_code); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ } };

  if (done) {
    return (
      <section className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center">
        <span className="mx-auto w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><CheckCircle2 size={34} /></span>
        <h1 className="mt-6 text-3xl font-extrabold text-slate-900">Application received!</h1>
        <p className="mt-2 text-slate-600">Thank you for applying to <b>{done.course}</b>. Our team will review it and contact you soon.</p>
        <div className="mt-8 rounded-3xl bg-slate-50 border border-slate-200 p-6">
          <p className="text-xs uppercase tracking-wide text-slate-400 font-semibold">Your tracking code</p>
          <p className="mt-2 text-3xl font-black tracking-wider text-slate-900 select-all">{done.tracking_code}</p>
          <button onClick={copy} className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 hover:text-emerald-800"><Copy size={14} />{copied ? 'Copied!' : 'Copy code'}</button>
          <p className="mt-4 text-xs text-slate-500">Save this code. You will need it with your phone number to check your admission status.</p>
        </div>
        <div className="mt-8 flex justify-center gap-3 flex-wrap">
          <Link to={`/institute/${code}/track`} className="rounded-xl bg-emerald-600 text-white font-semibold px-6 py-3 text-sm hover:bg-emerald-700 transition">Track application</Link>
          <Link to={`/institute/${code}`} className="rounded-xl bg-white border border-slate-200 text-slate-700 font-semibold px-6 py-3 text-sm hover:bg-slate-50 transition">Back to home</Link>
        </div>
      </section>
    );
  }
  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="text-3xl font-extrabold text-slate-900">Online admission form</h1>
      <p className="mt-2 text-slate-500">Takes about 3 minutes. Fields marked <span className="text-rose-500">*</span> are required.</p>
      <div className="mt-8 rounded-3xl border border-slate-200 bg-white p-5 sm:p-8 shadow-sm">
        <ApplicationForm
          courses={courses} batches={batches} initial={{ course_id: pre }}
          onSubmit={submit} onUploadProof={(file) => pubUploadProof(code, file)}
          paymentNote={institute.payment_note} paymentAccounts={institute.payment_accounts}
        />
      </div>
    </section>
  );
}

const STATUS_UI = {
  pending:   { icon: Hourglass,    color: 'text-amber-600 bg-amber-50 border-amber-100',     title: 'Under review',  text: 'Your application has been received and is being reviewed by our admissions team.' },
  approved:  { icon: CheckCircle2, color: 'text-emerald-700 bg-emerald-50 border-emerald-100', title: 'Admission confirmed', text: 'Congratulations! Your admission is confirmed. Our team will share your login details and class schedule.' },
  rejected:  { icon: XCircle,      color: 'text-rose-700 bg-rose-50 border-rose-100',         title: 'Not approved',  text: 'We could not approve this application.' },
  withdrawn: { icon: XCircle,      color: 'text-slate-600 bg-slate-50 border-slate-200',      title: 'Withdrawn',     text: 'This application was withdrawn.' },
};

function Track({ code }) {
  const [tracking, setTracking] = useState('');
  const [phone, setPhone] = useState('');
  const [state, setState] = useState({ busy: false, err: '', res: null });
  async function submit(e) {
    e.preventDefault();
    setState({ busy: true, err: '', res: null });
    try { setState({ busy: false, err: '', res: await pubTrack(code, tracking.trim().toUpperCase(), phone) }); }
    catch (ex) { setState({ busy: false, err: errMsg(ex, 'Application not found.'), res: null }); }
  }
  const r = state.res;
  const ui = r && STATUS_UI[r.status];
  return (
    <section className="max-w-lg mx-auto px-4 sm:px-6 py-16">
      <h1 className="text-3xl font-extrabold text-slate-900">Track your application</h1>
      <p className="mt-2 text-slate-500">Enter the tracking code you received and the phone number you applied with.</p>
      <form onSubmit={submit} className="mt-8 space-y-3.5">
        <input required placeholder={`Tracking code (e.g. ${code}-AB12CD)`} value={tracking} onChange={e => setTracking(e.target.value)} className={`${FIELD} uppercase tracking-wider`} />
        <input required inputMode="tel" placeholder="Phone number" value={phone} onChange={e => setPhone(e.target.value)} className={FIELD} />
        <button disabled={state.busy} className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold py-3.5 text-sm disabled:opacity-60 transition">
          {state.busy ? <Loader2 size={16} className="animate-spin" /> : <Search size={16} />}Check status
        </button>
      </form>
      {state.err && <p role="alert" className="mt-4 text-sm text-rose-600">{state.err}</p>}
      {r && ui && (
        <div className={`mt-8 rounded-3xl border p-6 ${ui.color}`}>
          <div className="flex items-center gap-3"><ui.icon size={26} /><div><p className="font-bold text-lg">{ui.title}</p><p className="text-xs opacity-80">{r.course_name}</p></div></div>
          <p className="mt-3 text-sm opacity-90">{ui.text}</p>
          {r.review_note && <p className="mt-3 text-sm"><b>Note from the institute:</b> {r.review_note}</p>}
          {r.status === 'approved' && r.batch_name && <p className="mt-3 text-sm"><b>Batch:</b> {r.batch_name}{r.schedule ? ` · ${r.schedule}` : ''}{r.start_date ? ` · starts ${String(r.start_date).slice(0, 10)}` : ''}</p>}
          <p className="mt-4 text-xs opacity-70">Applied on {new Date(r.created_at).toLocaleDateString('en-PK', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
        </div>
      )}
    </section>
  );
}

export default function InstituteSite({ view = 'home' }) {
  const { code = '' } = useParams();
  const upper = code.toUpperCase();
  const { loading, error, data } = useInstitute(upper);

  useEffect(() => {
    if (data?.institute?.name) document.title = `${data.institute.name} – Admissions`;
  }, [data]);

  const page = useMemo(() => {
    if (!data) return null;
    if (view === 'apply') return <Apply code={upper} data={data} />;
    if (view === 'track') return <Track code={upper} />;
    return <Home code={upper} data={data} />;
  }, [data, view, upper]);

  if (loading) return <Loading />;
  if (error) return <Message icon={XCircle} title="Page unavailable" text={error} />;
  return <Shell code={upper} institute={data.institute}>{page}</Shell>;
}
