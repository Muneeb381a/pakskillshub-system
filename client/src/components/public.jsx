import { Link } from 'react-router-dom';
import { ArrowRight, BookOpen, Briefcase, Clock, Code2, Megaphone, Palette, ShoppingBag, Sparkles, TrendingUp } from 'lucide-react';
import { money } from './ui.jsx';

/** Icon + colour per course category (emerald / sky family only). */
const CATS = {
  Programming: [Code2, 'from-emerald-500 to-teal-600'],
  'Design & Creative': [Palette, 'from-sky-500 to-cyan-600'],
  'Future Skills': [Sparkles, 'from-teal-500 to-emerald-600'],
  'Online Income': [TrendingUp, 'from-emerald-600 to-green-500'],
  'Marketing & Business': [Megaphone, 'from-cyan-500 to-sky-600'],
  'E-Commerce': [ShoppingBag, 'from-green-500 to-emerald-600'],
};
export const catStyle = (c) => CATS[c] || [Briefcase, 'from-emerald-500 to-sky-600'];

export const feeText = (c) => (Number(c.fee) > 0 ? money(c.fee) : 'Fee on request');

export function SectionTitle({ eyebrow, title, sub, center }) {
  return (
    <div className={`mb-8 ${center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}`}>
      {eyebrow && <div className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-brand-600">{eyebrow}</div>}
      <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">{title}</h2>
      {sub && <p className="mt-2 text-slate-600">{sub}</p>}
    </div>
  );
}

export function CourseCard({ c, batches = [] }) {
  const [Icon, grad] = catStyle(c.category);
  const next = batches.find((b) => b.course_id === c.id);
  return (
    <Link to={`/courses/${c.id}`} className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-1 hover:shadow-xl">
      <div className={`relative bg-gradient-to-br ${grad} p-5 text-white`}>
        <Icon className="absolute -right-3 -top-3 opacity-20" size={96} />
        <span className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11px] font-semibold backdrop-blur">{c.category}</span>
        <h3 className="mt-3 text-lg font-bold leading-snug">{c.name}</h3>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <p className="flex-1 text-sm text-slate-600">{c.tagline}</p>
        <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
          {c.duration_weeks && <span className="flex items-center gap-1"><Clock size={13} />{c.duration_weeks} weeks</span>}
          {c.total_hours && <span className="flex items-center gap-1"><BookOpen size={13} />{c.total_hours} hrs</span>}
          <span className="font-medium text-slate-700">{c.level}</span>
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
          <div>
            <div className="text-lg font-extrabold text-slate-900">{feeText(c)}</div>
            {next && <div className="text-xs text-sky-700">Next batch {next.start_date ? new Date(next.start_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'open'} · {next.seats_left} seats</div>}
          </div>
          <span className="flex items-center gap-1 text-sm font-semibold text-brand-700 group-hover:gap-2">View <ArrowRight size={15} /></span>
        </div>
      </div>
    </Link>
  );
}
