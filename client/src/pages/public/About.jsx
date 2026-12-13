import { Link, useOutletContext } from 'react-router-dom';
import { ArrowRight, BadgeCheck, Compass, HeartHandshake, Hammer, Mail, MapPin, Phone, Target, Users } from 'lucide-react';
import { ApiError, Loading } from '../../components/ui.jsx';
import { SectionTitle, catStyle } from '../../components/public.jsx';

export default function About() {
  const { info, failed } = useOutletContext();
  if (!info) return failed ? <ApiError /> : <Loading />;
  const i = info.institute;
  const cats = [...new Set(info.courses.map((c) => c.category).filter(Boolean))];
  return (
    <>
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-950 via-emerald-900 to-sky-900 py-20 text-center text-white">
        <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative mx-auto max-w-3xl px-4">
          <div className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-300">About us</div>
          <h1 className="mt-3 text-4xl font-extrabold sm:text-5xl">Skills that turn into careers</h1>
          <p className="mt-4 text-lg text-emerald-50/90">{i.institute_name} is a training institute that helps students and professionals learn practical digital skills and use them to get hired, freelance or grow a business.</p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-14 lg:grid-cols-2">
        <div>
          <SectionTitle eyebrow="Our mission" title="Make quality digital education practical and affordable" />
          <p className="text-slate-600">We believe the fastest way to learn a skill is to use it. That is why our courses are built around real projects: you design, code, market and sell — and finish with work you can show to clients and employers.</p>
          <p className="mt-3 text-slate-600">We keep admission simple, fees transparent and instalments easy, so that the only thing between you and a new skill is your effort.</p>
          <div className="mt-6 flex flex-wrap gap-3"><Link to="/courses" className="btn-primary">Explore courses <ArrowRight size={15} /></Link><Link to="/apply" className="btn-ghost">Apply online</Link></div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          {[[info.courses.length, 'Courses'], [cats.length, 'Skill tracks'], ['20/60/20', 'Concept / practice / review'], ['Online', 'Certificate verification']].map(([n, l]) => (
            <div key={l} className="rounded-2xl bg-gradient-to-br from-emerald-50 to-sky-50 p-6 text-center"><div className="text-3xl font-extrabold text-brand-700">{n}</div><div className="mt-1 text-sm text-slate-600">{l}</div></div>
          ))}
        </div>
      </section>

      <section className="bg-slate-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle center eyebrow="How we teach" title="A simple, proven class structure" sub="Every two-hour class follows the same rhythm, so you always know what to expect." />
          <div className="mx-auto max-w-3xl overflow-hidden rounded-full bg-white shadow">
            <div className="flex text-center text-xs font-bold text-white">
              <div className="bg-sky-500 py-3" style={{ width: '20%' }}>20% Concept</div>
              <div className="bg-emerald-600 py-3" style={{ width: '60%' }}>60% Hands-on practice</div>
              <div className="bg-teal-500 py-3" style={{ width: '20%' }}>20% Review</div>
            </div>
          </div>
          <div className="mt-10 grid gap-5 sm:grid-cols-3">
            {[[Compass, 'Learn the idea', 'A short, clear explanation of the concept — no lecture marathons.'], [Hammer, 'Build it', 'Most of the class is spent practising on real tasks with a mentor beside you.'], [BadgeCheck, 'Prove it', 'Review, Q&A and a portfolio project at the end of every module.']].map(([Icon, t, d]) => (
              <div key={t} className="rounded-2xl bg-white p-6 shadow-sm"><span className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-700"><Icon size={22} /></span><b className="text-slate-900">{t}</b><p className="mt-1 text-sm text-slate-600">{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-14">
        <SectionTitle center eyebrow="What we teach" title={`${cats.length} skill tracks, one goal: employability`} />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cats.map((cat) => {
            const [Icon, grad] = catStyle(cat);
            const list = info.courses.filter((c) => c.category === cat);
            return (
              <div key={cat} className="rounded-2xl border border-slate-200 bg-white p-5">
                <div className="flex items-center gap-3"><span className={`flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br ${grad} text-white`}><Icon size={20} /></span><b>{cat}</b></div>
                <ul className="mt-3 space-y-1 text-sm text-slate-600">{list.map((c) => <li key={c.id}><Link className="hover:text-brand-700 hover:underline" to={`/courses/${c.id}`}>{c.name}</Link></li>)}</ul>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-gradient-to-br from-emerald-50 to-sky-50 py-14">
        <div className="mx-auto max-w-6xl px-4">
          <SectionTitle center eyebrow="Our values" title="What we stand for" />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {[[Target, 'Outcome first', 'We measure ourselves by what you can do after the course, not by hours sat.'], [HeartHandshake, 'Honest promises', 'No guaranteed income claims. We teach the skill and the work habits; results follow effort.'], [Users, 'Small, supportive batches', 'Limited seats per batch so every student gets attention.'], [BadgeCheck, 'Transparency', 'Clear fees, proper receipts and verifiable certificates.']].map(([Icon, t, d]) => (
              <div key={t} className="rounded-2xl bg-white p-6 shadow-sm"><Icon className="mb-3 text-brand-600" size={26} /><b className="text-slate-900">{t}</b><p className="mt-1 text-sm text-slate-600">{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-4xl px-4 py-14">
        <div className="rounded-3xl bg-gradient-to-br from-emerald-900 to-sky-900 p-8 text-white sm:p-10">
          <h2 className="text-2xl font-extrabold">Visit or contact us</h2>
          <div className="mt-5 grid gap-4 text-sm sm:grid-cols-3">
            {i.institute_city && <div className="flex gap-3"><MapPin className="shrink-0 text-emerald-300" size={20} />{i.institute_city}</div>}
            {i.institute_phone && <div className="flex gap-3"><Phone className="shrink-0 text-emerald-300" size={20} />{i.institute_phone}</div>}
            {i.institute_email && <div className="flex gap-3"><Mail className="shrink-0 text-emerald-300" size={20} />{i.institute_email}</div>}
          </div>
          <Link to="/apply" className="btn-primary mt-6 !bg-white !text-emerald-800 hover:!bg-emerald-50">Apply now <ArrowRight size={15} /></Link>
        </div>
      </section>
    </>
  );
}
