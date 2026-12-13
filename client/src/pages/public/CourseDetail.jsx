import { Link, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft, BookOpen, CalendarDays, CheckCircle2, Clock, GraduationCap, Layers } from 'lucide-react';
import { ApiError, Loading, dt, money } from '../../components/ui.jsx';
import { catStyle, feeText } from '../../components/public.jsx';

export default function CourseDetail() {
  const { id } = useParams();
  const { info, failed } = useOutletContext();
  if (!info) return failed ? <ApiError /> : <Loading />;
  const c = info.courses.find((x) => String(x.id) === id);
  if (!c) return <div className="py-24 text-center"><p className="text-slate-600">This course was not found.</p><Link to="/courses" className="btn-primary mt-4">All courses</Link></div>;
  const [Icon, grad] = catStyle(c.category);
  const batches = info.batches.filter((b) => b.course_id === c.id);
  const priced = Number(c.fee) > 0;
  return (
    <>
      <section className={`bg-gradient-to-br ${grad} text-white`}>
        <div className="mx-auto max-w-6xl px-4 py-12">
          <Link to="/courses" className="mb-4 inline-flex items-center gap-1 text-sm text-white/80 hover:text-white"><ArrowLeft size={15} /> All courses</Link>
          <div className="flex items-start gap-4">
            <span className="hidden h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/20 sm:flex"><Icon size={30} /></span>
            <div>
              <span className="rounded-full bg-white/20 px-3 py-0.5 text-xs font-semibold">{c.category}</span>
              <h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{c.name}</h1>
              <p className="mt-2 max-w-2xl text-white/90">{c.tagline}</p>
            </div>
          </div>
        </div>
      </section>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 lg:grid-cols-3">
        <div className="space-y-8 lg:col-span-2">
          {c.description && <p className="text-slate-700">{c.description}</p>}
          {c.outcomes?.length > 0 && (
            <section><h2 className="mb-3 text-xl font-bold text-slate-900">What you will learn</h2>
              <ul className="grid gap-2 sm:grid-cols-2">{c.outcomes.map((o, n) => <li key={n} className="flex gap-2 rounded-lg bg-emerald-50 p-3 text-sm text-slate-700"><CheckCircle2 size={17} className="mt-0.5 shrink-0 text-brand-600" />{o}</li>)}</ul></section>
          )}
          {c.modules?.length > 0 && (
            <section><h2 className="mb-3 text-xl font-bold text-slate-900">Course outline</h2>
              <div className="space-y-3">{c.modules.map((m, n) => (
                <div key={n} className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="flex items-center gap-3"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">{n + 1}</span><b className="text-slate-900">{m.title}</b></div>
                  {m.topics?.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-12 text-sm text-slate-600">{m.topics.map((t, k) => <li key={k}>{t}</li>)}</ul>}
                </div>))}</div></section>
          )}
        </div>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg">
            <div className="text-3xl font-extrabold text-slate-900">{feeText(c)}</div>
            {priced && <div className="mt-1 text-sm text-slate-500">Registration {money(c.registration_fee)} · {c.installments > 1 ? `balance in ${c.installments - 1} monthly instalments` : 'single payment'}</div>}
            <Link to={`/apply?course=${c.id}`} className="btn-primary mt-5 w-full !py-3">Apply for this course</Link>
            <ul className="mt-5 space-y-3 text-sm text-slate-700">
              {c.duration_weeks && <li className="flex items-center gap-3"><Clock size={17} className="text-brand-600" /> {c.duration_weeks} weeks</li>}
              {c.total_hours && <li className="flex items-center gap-3"><BookOpen size={17} className="text-brand-600" /> {c.total_hours} hours of training</li>}
              <li className="flex items-center gap-3"><Layers size={17} className="text-brand-600" /> {c.level}</li>
              <li className="flex items-center gap-3"><GraduationCap size={17} className="text-brand-600" /> Certificate on completion</li>
            </ul>
            {c.prerequisites && <p className="mt-4 rounded-lg bg-slate-50 p-3 text-xs text-slate-600"><b>Prerequisites:</b> {c.prerequisites}</p>}
            {batches.length > 0 && (
              <div className="mt-5 border-t border-slate-100 pt-4"><div className="mb-2 text-sm font-bold">Open batches</div>
                {batches.map((b) => <div key={b.id} className="mb-2 flex items-start gap-2 text-sm text-slate-600"><CalendarDays size={16} className="mt-0.5 shrink-0 text-sky-600" /><span><b>{b.name}</b><br />{b.schedule || 'Schedule to be announced'}{b.start_date ? ` · starts ${dt(b.start_date)}` : ''} · {b.seats_left} seats left</span></div>)}</div>
            )}
          </div>
        </aside>
      </div>
    </>
  );
}
