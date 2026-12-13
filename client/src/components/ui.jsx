import { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { X, Loader2 } from 'lucide-react';
import { navFor } from '../nav.js';

export const money = (n) => `Rs ${Math.round(Number(n || 0)).toLocaleString('en-PK')}`;
export const dt = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');
export const day = (d) => (d ? String(d).slice(0, 10) : '');
export const todayStr = () => new Date().toISOString().slice(0, 10);

const TONES = {
  green: 'bg-emerald-100 text-emerald-800', amber: 'bg-amber-100 text-amber-800', red: 'bg-red-100 text-red-700',
  sky: 'bg-sky-100 text-sky-800', slate: 'bg-slate-100 text-slate-700',
};
const STATUS_TONE = {
  paid: 'green', approved: 'green', active: 'green', completed: 'sky', converted: 'green', present: 'green',
  partial: 'amber', pending: 'amber', new: 'sky', contacted: 'amber', interested: 'sky', late: 'amber', upcoming: 'sky',
  unpaid: 'red', rejected: 'red', cancelled: 'slate', dropped: 'red', lost: 'red', absent: 'red', inactive: 'slate', leave: 'slate', graduated: 'sky',
};
export function Badge({ children, tone }) {
  const t = tone || STATUS_TONE[String(children).toLowerCase()] || 'slate';
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${TONES[t]}`}>{children}</span>;
}

export function Spinner({ className = '' }) { return <Loader2 className={`animate-spin ${className}`} size={18} />; }
export const Loading = () => <div className="flex justify-center py-16 text-brand-600"><Spinner className="!h-7 !w-7" /></div>;
export const Empty = ({ children = 'Nothing here yet.' }) => <div className="py-12 text-center text-sm text-slate-500">{children}</div>;

export function Field({ label, children, hint, className = '' }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}

export function Modal({ title, onClose, children, wide, footer }) {
  useEffect(() => {
    const h = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h);
  }, [onClose]);
  return (
    <div className="no-print fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`card modal-card my-8 w-full ${wide ? 'max-w-3xl' : 'max-w-lg'}`}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <h3 className="font-bold text-slate-900">{title}</h3>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100"><X size={18} /></button>
        </div>
        <div className="p-5">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions, icon, className = '' }) {
  const { pathname } = useLocation();
  const Icon = icon || navFor(pathname)[2];
  return (
    <div className={`mb-5 flex flex-wrap items-center justify-between gap-3 ${className}`}>
      <div className="flex items-center gap-3">
        {Icon && <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 to-sky-600 text-white shadow-lg shadow-emerald-600/25"><Icon size={21} /></span>}
        <div><h1 className="text-xl font-extrabold tracking-tight text-slate-900">{title}</h1>{subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}</div>
      </div>
      <div className="flex flex-wrap gap-2">{actions}</div>
    </div>
  );
}

const STAT_TONES = {
  green: ['from-emerald-500 to-teal-600', 'text-emerald-700'], red: ['from-rose-500 to-red-600', 'text-red-600'],
  sky: ['from-sky-500 to-cyan-600', 'text-sky-700'], amber: ['from-amber-400 to-orange-500', 'text-amber-600'],
};
export function Stat({ label, value, sub, tone = 'green', icon: Icon }) {
  const [grad, text] = STAT_TONES[tone] || STAT_TONES.green;
  return (
    <div className="card group relative overflow-hidden p-4 transition hover:-translate-y-0.5 hover:shadow-xl">
      <div className={`pointer-events-none absolute -right-6 -top-6 h-24 w-24 rounded-full bg-gradient-to-br ${grad} opacity-15 blur-xl transition group-hover:opacity-30`} />
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{label}</div>
          <div className={`mt-1 truncate text-2xl font-extrabold ${text}`}>{value}</div>
          {sub && <div className="mt-0.5 text-xs text-slate-500">{sub}</div>}
        </div>
        {Icon && <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${grad} text-white shadow-md`}><Icon size={19} /></span>}
      </div>
    </div>
  );
}

export function Table({ head, children, empty }) {
  return (
    <div className="card overflow-x-auto">
      <table className="w-full min-w-[640px]">
        <thead className="border-b border-slate-200 bg-slate-50"><tr>{head.map((h, i) => <th key={i} className="th">{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
      {empty && <Empty>{empty}</Empty>}
    </div>
  );
}

/** Load data from an async fn; returns [data, loading, reload]. */
export function useLoad(fn, deps = []) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true; setLoading(true);
    Promise.resolve(fn()).then((d) => live && setData(d)).catch(() => live && setData(null)).finally(() => live && setLoading(false));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return [data, loading, () => setTick((t) => t + 1)];
}

/** Show the one-time login details after creating an account. */
export function CredentialsModal({ creds, onClose, title = 'Login created' }) {
  if (!creds) return null;
  const text = `Username: ${creds.username}\nPassword: ${creds.password || creds.temp_password}`;
  return (
    <Modal title={title} onClose={onClose} footer={<>
      <button className="btn-ghost" onClick={() => navigator.clipboard?.writeText(text)}>Copy</button>
      <button className="btn-primary" onClick={onClose}>Done</button></>}>
      <p className="mb-3 text-sm text-slate-600">Share these details with the person. The password is temporary and is shown <b>only once</b> — they must change it at first login.</p>
      <pre className="rounded-lg bg-slate-900 p-4 text-sm text-emerald-300">{text}</pre>
    </Modal>
  );
}

export const Print = ({ children }) => (
  <div>
    <div className="no-print mb-3 flex justify-end"><button className="btn-primary" onClick={() => window.print()}>Print</button></div>
    <div className="print-area">{children}</div>
  </div>
);

export function ApiError({ onRetry }) {
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h2 className="text-lg font-bold text-slate-900">Could not reach the server</h2>
      <p className="mt-2 text-sm text-slate-500">The website could not load its data. Please check your internet and try again. If this keeps happening, contact the institute.</p>
      <button className="btn-primary mt-4" onClick={onRetry || (() => window.location.reload())}>Try again</button>
    </div>
  );
}
