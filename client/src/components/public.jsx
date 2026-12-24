import { Link } from 'react-router-dom';
import { ArrowRight, Briefcase, Code2, Megaphone, Palette, ShoppingBag, Sparkles, TrendingUp } from 'lucide-react';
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

export function SectionTitle({ title, sub, center }) {
  return (
    <div className={`mb-8 ${center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}`}>
      <h2 className="text-3xl font-extrabold text-[var(--deep,#0f172a)] sm:text-4xl">{title}</h2>
      {sub && <p className="mt-3 text-slate-600">{sub}</p>}
    </div>
  );
}

export const shortDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function CourseCard({ c, batches = [] }) {
  const next = batches.find((b) => b.course_id === c.id);
  const meta = [c.level, c.duration_weeks && `${c.duration_weeks} weeks`, c.total_hours && `${c.total_hours} hours`].filter(Boolean);
  return (
    <Link to={`/courses/${c.id}`} className="group flex flex-col rounded-xl border border-[var(--line)] bg-white p-6 transition hover:border-brand-600">
      <div className="text-xs font-semibold text-brand-600">{c.category}</div>
      <h3 className="mt-2 text-xl font-bold leading-snug text-[var(--deep)]">{c.name}</h3>
      <p className="mt-2 flex-1 text-sm text-slate-600">{c.tagline}</p>
      <div className="mt-4 text-xs text-slate-500">{meta.join('  ·  ')}</div>
      {next && <div className="mt-1 text-xs font-semibold text-brand-600">Next batch {next.start_date ? shortDate(next.start_date) : 'open'} · {next.seats_left} seats</div>}
      <div className="mt-4 flex items-center justify-between border-t border-[var(--line)] pt-4">
        <span className="text-sm text-slate-500">Instalments available</span>
        <span className="flex items-center gap-1 text-sm font-semibold text-brand-600">Details <ArrowRight size={15} className="transition group-hover:translate-x-1" /></span>
      </div>
    </Link>
  );
}
