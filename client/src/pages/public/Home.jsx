import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowRight, CheckCircle2, Minus, Plus, Star } from 'lucide-react';
import { post, errMsg } from '../../api.js';
import { ApiError, Field, Loading, Spinner } from '../../components/ui.jsx';
import { SectionTitle, shortDate } from '../../components/public.jsx';

const FAQ = [
  ['Do I need any experience?', 'Most of our courses start from the basics. The prerequisites for each course are listed on its page — usually just basic computer skills.'],
  ['How do I apply?', 'Fill in the online admission form, pay the registration fee (EasyPaisa, JazzCash, bank transfer or at campus) and our team will confirm your seat.'],
  ['Can I pay the fee in instalments?', 'Yes. After the registration fee, the balance is split into easy monthly instalments. You can see every invoice and receipt in your student portal.'],
  ['Will I get a certificate?', 'Yes. Every certificate carries a unique number that anyone can verify on our website.'],
  ['Is the class online or at the campus?', 'Each batch shows its mode (on-site, online or hybrid) and timings when you apply.'],
];

function Inquiry({ courses }) {
  const [f, setF] = useState({ full_name: '', phone: '', email: '', course_id: '', message: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await post('/public/inquiries', f); setDone(true); } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  if (done) return <div className="rounded-xl bg-white p-10 text-center text-slate-800"><CheckCircle2 className="mx-auto mb-2 text-brand-600" size={40} /><b className="text-lg">Thank you!</b><p className="text-sm text-slate-600">Our team will contact you shortly.</p></div>;
  return (
    <form onSubmit={submit} className="space-y-3 rounded-xl bg-white p-6 text-slate-800">
      <input className="hidden" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your name"><input className="input" required value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Phone / WhatsApp"><input className="input" required inputMode="tel" placeholder="03xx xxxxxxx" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email (optional)"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Interested in"><select className="input" value={f.course_id} onChange={set('course_id')}><option value="">Not sure yet</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </div>
      <Field label="Your question"><textarea className="input" rows={2} value={f.message} onChange={set('message')} /></Field>
      <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />} Request a call back</button>
      <p className="text-center text-xs text-slate-500">See how we use your details in our <a className="underline" href="https://pakskillshub.com/privacy/index-en.html" target="_blank" rel="noreferrer">privacy page</a>.</p>
    </form>
  );
}

const STEPS = [
  ['Apply online', 'Choose your course and fill in the short admission form.'],
  ['Pay registration', 'EasyPaisa, JazzCash, bank transfer, or at the campus.'],
  ['Get confirmed', 'We check your payment and send your student login.'],
  ['Start learning', 'Attend classes and see your fees and attendance in the portal.'],
];

const PORTAL = [
  ['Your fees', 'Every invoice and receipt, with what is paid and what is due.'],
  ['Your attendance', 'Check which classes you were marked present in.'],
  ['Your certificate', 'Each one has its own number that an employer can check online.'],
];

function DeskRow({ to, title, note }) {
  return (
    <Link to={to} className="group flex items-center justify-between gap-4 px-6 py-4 transition hover:bg-brand-50">
      <span><span className="display block text-lg font-bold text-[var(--deep)]">{title}</span><span className="block text-sm text-slate-500">{note}</span></span>
      <ArrowRight size={18} className="shrink-0 text-brand-600 transition group-hover:translate-x-1" />
    </Link>
  );
}

export default function Home() {
  const { info, failed } = useOutletContext();
  const [faq, setFaq] = useState(0);
  const [cat, setCat] = useState('');
  if (!info) return failed ? <ApiError /> : <Loading />;
  const i = info.institute;
  const cats = [...new Set(info.courses.map((c) => c.category).filter(Boolean))];
  const list = cat ? info.courses.filter((c) => c.category === cat) : info.courses;
  const nextBatch = info.batches[0];
  const tab = (on) => `shrink-0 border-b-2 px-1 pb-3 text-sm font-semibold transition ${on ? 'border-[var(--amber)] text-[var(--deep)]' : 'border-transparent text-slate-500 hover:text-[var(--deep)]'}`;

  return (
    <>
      <section className="bg-[var(--night)] text-white">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-14 lg:grid-cols-[1.15fr_1fr] lg:py-20">
          <div>
            <h1 className="text-5xl font-extrabold leading-[1.02] sm:text-6xl lg:text-7xl">Learn a skill,<br /><span className="text-[var(--amber)]">build your future.</span></h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-emerald-50/80">{info.courses.length} practical courses in web development, design, e-commerce, AI tools and freelancing, taught at {i.institute_name}.</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-4">
              <Link to="/apply" className="btn-amber">Apply for admission</Link>
              <a href="#courses" onClick={(e) => { e.preventDefault(); document.getElementById('courses').scrollIntoView({ behavior: 'smooth' }); }} className="text-sm font-semibold text-white underline decoration-white/30 underline-offset-8 hover:decoration-[var(--amber)]">See all courses</a>
            </div>
            {i.institute_city && <p className="mt-10 border-t border-white/15 pt-5 text-sm text-emerald-50/70">{i.institute_city} · Monday to Saturday, 9:00 AM – 6:00 PM</p>}
          </div>
          <div className="overflow-hidden rounded-xl bg-white text-slate-800">
            <div className="border-b-4 border-[var(--amber)] px-6 py-4 text-sm font-semibold text-slate-600">What would you like to do?</div>
            <div className="divide-y divide-[var(--line)]">
              <DeskRow to="/apply" title="Apply for a course" note="Fill in the admission form online" />
              <DeskRow to="/track" title="Track my application" note="See where your admission stands" />
              <DeskRow to="/login" title="Sign in to the portal" note="Fees, receipts and attendance" />
              <DeskRow to="/verify" title="Verify a certificate" note="Check a certificate number" />
            </div>
            {nextBatch && (
              <div className="border-t border-[var(--line)] bg-brand-50 px-6 py-4 text-sm">
                <b className="text-[var(--deep)]">Next batch: {nextBatch.name}</b>
                <span className="block text-slate-600">{[nextBatch.schedule, nextBatch.start_date && `starts ${shortDate(nextBatch.start_date)}`].filter(Boolean).join(' · ')}</span>
              </div>
            )}
          </div>
        </div>
      </section>

      <section id="courses" className="mx-auto max-w-6xl scroll-mt-20 px-4 py-16">
        <SectionTitle title="Courses" sub="Open a course to see its modules, what you need before joining and upcoming batches. Fees can be paid in instalments; ask us for the details." />
        {info.courses.length === 0 ? <p className="text-slate-500">Courses will be announced soon.</p> : (
          <>
            <div className="flex gap-6 overflow-x-auto border-b border-[var(--line)]">
              <button className={tab(!cat)} onClick={() => setCat('')}>All ({info.courses.length})</button>
              {cats.map((c) => <button key={c} className={tab(cat === c)} onClick={() => setCat(c)}>{c}</button>)}
            </div>
            <div className="mt-6 overflow-hidden rounded-xl border border-[var(--line)] bg-white">
              <div className="hidden grid-cols-[1fr_11rem_7rem_9rem_1.5rem] gap-4 border-b border-[var(--line)] px-6 py-3 text-xs font-semibold text-slate-500 md:grid">
                <span>Course</span><span>Level</span><span>Duration</span><span />
              </div>
              <ul className="divide-y divide-[var(--line)]">
                {list.map((c) => (
                  <li key={c.id}>
                    <Link to={`/courses/${c.id}`} className="group grid grid-cols-[1fr_1.5rem] items-center gap-x-4 gap-y-1 px-5 py-4 transition hover:bg-brand-50 md:grid-cols-[1fr_12rem_8rem_1.5rem] md:px-6">
                      <span><span className="display block text-lg font-bold leading-snug text-[var(--deep)]">{c.name}</span><span className="block text-sm text-slate-500">{c.tagline}</span></span>
                      <span className="hidden text-sm text-slate-600 md:block">{c.level}</span>
                      <span className="hidden text-sm text-slate-600 md:block">{c.duration_weeks ? `${c.duration_weeks} weeks` : '—'}</span>
                      <ArrowRight size={18} className="text-brand-600 transition group-hover:translate-x-1" />
                      <span className="col-span-2 text-xs text-slate-600 md:hidden">{[c.level, c.duration_weeks && `${c.duration_weeks} weeks`].filter(Boolean).join(' · ')}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </section>

      <section className="border-y border-[var(--line)] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-16">
          <SectionTitle title="How admission works" />
          <ol className="grid gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([t, d], n) => (
              <li key={t} className="border-t-2 border-[var(--deep)] pt-4">
                <span className="display text-4xl font-extrabold text-[var(--amber)]">{n + 1}</span>
                <h3 className="mt-2 text-lg font-bold text-[var(--deep)]">{t}</h3>
                <p className="mt-1 text-sm text-slate-600">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-10 flex flex-wrap items-center gap-5"><Link to="/apply" className="btn-primary !px-6 !py-3">Start your application</Link><Link to="/track" className="text-sm font-semibold text-brand-600 underline underline-offset-4">Already applied? Track it</Link></div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-10 px-4 py-16 lg:grid-cols-2">
        <div>
          <SectionTitle title="Your student portal" sub="Once your seat is confirmed you get a login, so you never have to guess where things stand." />
          <Link to="/login" className="btn-ghost">Sign in</Link>
        </div>
        <dl className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
          {PORTAL.map(([t, d]) => <div key={t} className="grid gap-1 py-5 sm:grid-cols-[11rem_1fr] sm:gap-6"><dt className="display text-lg font-bold text-[var(--deep)]">{t}</dt><dd className="text-slate-600">{d}</dd></div>)}
        </dl>
      </section>

      {info.testimonials?.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 pb-16">
          <SectionTitle title="What our students say" />
          <div className="grid gap-5 md:grid-cols-3">
            {info.testimonials.slice(0, 6).map((t) => (
              <figure key={t.id} className="rounded-xl border border-[var(--line)] bg-white p-6">
                <div className="mb-2 flex gap-0.5 text-[var(--amber)]">{Array.from({ length: t.rating }).map((_, n) => <Star key={n} size={16} fill="currentColor" />)}</div>
                <blockquote className="text-slate-700">“{t.text}”</blockquote>
                <figcaption className="mt-3 text-sm font-semibold text-slate-900">{t.name}{t.course && <span className="block font-normal text-slate-500">{t.course}</span>}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      <section className="border-t border-[var(--line)] bg-white">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-16 lg:grid-cols-[1fr_1.6fr]">
          <SectionTitle title="Common questions" />
          <div className="divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {FAQ.map(([q, a], n) => (
              <div key={q}>
                <button aria-expanded={faq === n} className="flex w-full items-center justify-between gap-4 py-5 text-left font-semibold text-[var(--deep)]" onClick={() => setFaq(faq === n ? -1 : n)}>{q}{faq === n ? <Minus size={18} className="shrink-0" /> : <Plus size={18} className="shrink-0" />}</button>
                {faq === n && <p className="-mt-1 max-w-xl pb-5 text-slate-600">{a}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-[var(--deep)] text-white">
        <div className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-16 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-extrabold sm:text-4xl">Not sure which course to pick?</h2>
            <p className="mt-4 max-w-md text-emerald-50/80">Leave your number. We will call you, answer your questions and help you choose a course that fits your goal.</p>
            {i.institute_phone && <p className="mt-8 text-sm text-emerald-50/70">Or call us<a href={`tel:${i.institute_phone.replace(/\s/g, '')}`} className="display mt-1 block text-3xl font-bold text-[var(--amber)]">{i.institute_phone}</a></p>}
          </div>
          <Inquiry courses={info.courses} />
        </div>
      </section>
    </>
  );
}
