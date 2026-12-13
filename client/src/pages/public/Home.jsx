import { useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Star, ArrowRight, BadgeCheck, CalendarCheck, CheckCircle2, ChevronDown, ClipboardList, CreditCard, Hammer, Laptop, Rocket, UserCheck } from 'lucide-react';
import { post, errMsg } from '../../api.js';
import { ApiError, Field, Loading, Spinner } from '../../components/ui.jsx';
import { CourseCard, SectionTitle, catStyle } from '../../components/public.jsx';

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
  if (done) return <div className="rounded-2xl bg-white p-10 text-center shadow-xl"><CheckCircle2 className="mx-auto mb-2 text-brand-600" size={40} /><b className="text-lg">Thank you!</b><p className="text-sm text-slate-600">Our team will contact you shortly.</p></div>;
  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-white p-6 text-slate-800 shadow-xl">
      <input className="hidden" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Your name"><input className="input" required value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Phone / WhatsApp"><input className="input" required inputMode="tel" placeholder="03xx xxxxxxx" value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email (optional)"><input className="input" type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Interested in"><select className="input" value={f.course_id} onChange={set('course_id')}><option value="">Not sure yet</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
      </div>
      <Field label="Your question"><textarea className="input" rows={2} value={f.message} onChange={set('message')} /></Field>
      <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />} Request a call back</button>
    </form>
  );
}

export default function Home() {
  const { info, failed } = useOutletContext();
  const [faq, setFaq] = useState(0);
  if (!info) return failed ? <ApiError /> : <Loading />;
  const i = info.institute;
  const cats = [...new Set(info.courses.map((c) => c.category).filter(Boolean))];
  const featured = info.courses.slice(0, 6);
  const nextBatch = info.batches[0];
  const stats = [
    [info.courses.length, 'Job-ready courses'],
    [cats.length, 'Skill tracks'],
    ['60%', 'Hands-on class time'],
    ['100%', 'Verifiable certificates'],
  ];

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-sky-900 text-white">
        <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 right-0 h-[28rem] w-[28rem] rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-10 px-4 py-16 lg:grid-cols-2 lg:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-semibold backdrop-blur"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" /> Admissions open</span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Learn real digital skills.<br /><span className="bg-gradient-to-r from-emerald-300 to-sky-300 bg-clip-text text-transparent">Get hired or start freelancing.</span></h1>
            <p className="mt-5 max-w-xl text-lg text-emerald-50/90">{i.institute_name} teaches practical, project-based courses — from web development and design to AI tools, e-commerce and freelancing.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/apply" className="btn-primary !bg-white !px-6 !py-3 !text-emerald-800 hover:!bg-emerald-50">Apply online <ArrowRight size={16} /></Link>
              <Link to="/courses" className="btn-ghost !border-white/30 !bg-white/10 !px-6 !py-3 !text-white hover:!bg-white/20">Explore courses</Link>
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-md">
            <div className="rounded-3xl border border-white/15 bg-white/10 p-6 shadow-2xl backdrop-blur">
              <div className="text-xs font-semibold uppercase tracking-widest text-emerald-200">{nextBatch ? 'Next batch' : 'Join the next batch'}</div>
              <div className="mt-1 text-2xl font-bold">{nextBatch ? nextBatch.name : 'Seats are filling up'}</div>
              {nextBatch && <div className="mt-1 text-sm text-emerald-50/80">{nextBatch.schedule}{nextBatch.start_date ? ` · starts ${new Date(nextBatch.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}` : ''}</div>}
              <div className="mt-5 grid grid-cols-2 gap-3">
                {stats.map(([n, l]) => <div key={l} className="rounded-2xl bg-white/10 p-4"><div className="text-3xl font-extrabold">{n}</div><div className="text-xs text-emerald-50/80">{l}</div></div>)}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Tracks */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <SectionTitle center eyebrow="Skill tracks" title="Pick a path that fits your goal" sub="Every track ends with a portfolio of real projects you can show to clients and employers." />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cats.map((cat) => {
            const [Icon, grad] = catStyle(cat);
            const list = info.courses.filter((c) => c.category === cat);
            return (
              <Link key={cat} to={`/courses?category=${encodeURIComponent(cat)}`} className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-500 hover:shadow-lg">
                <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${grad} text-white`}><Icon size={22} /></span>
                <div><div className="font-bold text-slate-900">{cat}</div><div className="mt-0.5 text-sm text-slate-500">{list.length} course{list.length > 1 ? 's' : ''}: {list.slice(0, 2).map((c) => c.name.split(' (')[0]).join(', ')}{list.length > 2 ? '…' : ''}</div></div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Featured courses */}
      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <SectionTitle eyebrow="Courses" title="Popular courses" sub="Practical curriculum, experienced mentors, real projects." />
            <Link to="/courses" className="mb-8 flex items-center gap-1 text-sm font-semibold text-brand-700">View all {info.courses.length} courses <ArrowRight size={15} /></Link>
          </div>
          {featured.length === 0 ? <p className="text-slate-500">Courses will be announced soon.</p> : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{featured.map((c) => <CourseCard key={c.id} c={c} batches={info.batches} />)}</div>
          )}
        </div>
      </section>

      {/* Why us */}
      <section className="mx-auto max-w-6xl px-4 py-14">
        <SectionTitle center eyebrow="Why us" title="Learn by building, not by watching" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [Hammer, 'Project-based', 'Every module ends with a practical task. Classes are 20% concepts, 60% hands-on practice and 20% review.'],
            [Laptop, 'Beginner friendly', 'Start from zero. Each course lists exactly what you need before you begin.'],
            [CreditCard, 'Easy instalments', 'Pay a small registration fee, then the rest in monthly instalments with proper receipts.'],
            [BadgeCheck, 'Verified certificates', 'Every certificate has a unique number that employers can verify online.'],
          ].map(([Icon, t, d]) => (
            <div key={t} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon size={22} /></span>
              <div className="font-bold text-slate-900">{t}</div><p className="mt-1 text-sm text-slate-600">{d}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How admission works */}
      <section className="bg-gradient-to-br from-emerald-50 to-sky-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle center eyebrow="Admission" title="Join in four simple steps" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[
              [ClipboardList, 'Apply online', 'Choose your course and fill the short admission form.'],
              [CreditCard, 'Pay registration', 'EasyPaisa, JazzCash, bank transfer, or at campus.'],
              [UserCheck, 'Get confirmed', 'We verify your payment and send your student login.'],
              [Rocket, 'Start learning', 'Attend classes, track fees and attendance in your portal.'],
            ].map(([Icon, t, d], n) => (
              <div key={t} className="relative rounded-2xl bg-white p-6 shadow-sm">
                <span className="absolute right-4 top-3 text-5xl font-black text-slate-100">{n + 1}</span>
                <span className="relative mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white"><Icon size={21} /></span>
                <div className="relative font-bold text-slate-900">{t}</div><p className="relative mt-1 text-sm text-slate-600">{d}</p>
              </div>
            ))}
          </div>
          <div className="mt-8 flex flex-wrap justify-center gap-3"><Link to="/apply" className="btn-primary !px-6 !py-3">Start your application</Link><Link to="/track" className="btn-ghost !px-6 !py-3"><CalendarCheck size={16} /> Track an application</Link></div>
        </div>
      </section>

      {/* Student reviews */}
      {info?.testimonials?.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 py-14">
          <SectionTitle center eyebrow="Reviews" title="What our students say" />
          <div className="grid gap-5 md:grid-cols-3">
            {info.testimonials.slice(0, 6).map((t) => (
              <figure key={t.id} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                <div className="mb-2 flex gap-0.5 text-amber-400">{Array.from({ length: t.rating }).map((_, n) => <Star key={n} size={16} fill="currentColor" />)}</div>
                <blockquote className="text-sm text-slate-700">“{t.text}”</blockquote>
                <figcaption className="mt-3 text-sm font-semibold text-slate-900">{t.name}{t.course && <span className="block text-xs font-normal text-slate-500">{t.course}</span>}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-4 py-14">
        <SectionTitle center eyebrow="FAQ" title="Questions we hear often" />
        <div className="space-y-3">
          {FAQ.map(([q, a], n) => (
            <div key={q} className="rounded-xl border border-slate-200 bg-white">
              <button className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left font-semibold text-slate-900" onClick={() => setFaq(faq === n ? -1 : n)}>{q}<ChevronDown size={18} className={`shrink-0 transition ${faq === n ? 'rotate-180' : ''}`} /></button>
              {faq === n && <p className="px-5 pb-4 text-sm text-slate-600">{a}</p>}
            </div>
          ))}
        </div>
      </section>

      {/* Contact CTA */}
      <section className="bg-gradient-to-br from-emerald-900 to-sky-900 py-16 text-white">
        <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 lg:grid-cols-2">
          <div>
            <h2 className="text-3xl font-extrabold">Not sure which course to pick?</h2>
            <p className="mt-3 text-emerald-50/90">Leave your number and a counsellor will call you, answer your questions and suggest the right course for your goals.</p>
            {i.institute_phone && <p className="mt-4 text-sm text-emerald-100">Or call us: <b>{i.institute_phone}</b></p>}
          </div>
          <Inquiry courses={info.courses} />
        </div>
      </section>
    </>
  );
}
