import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Landmark, Users, ClipboardList, PhoneCall, Banknote, Receipt, Wallet, TrendingUp, Copy, ExternalLink,
  Settings2, Layers, GraduationCap, CalendarCheck, DollarSign, TrendingDown, BookOpen, Megaphone, AlertCircle, Check,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import PageHeader from '../components/ui/PageHeader';
import StatCard from '../components/ui/StatCard';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import { PageLoader } from '../components/ui/Spinner';
import { INPUT_CLS } from '../components/ui/Input';
import { getOverview, getInstituteSettings, updateInstituteSettings, unwrap, errMsg } from '../api/institute';

const pkr = (n) => `PKR ${Math.round(Number(n || 0)).toLocaleString('en-PK')}`;
const monthLabel = (m) => new Date(`${m}-01`).toLocaleDateString('en-US', { month: 'short' });

const QUICK = [
  { to: '/students',                label: 'Students',     icon: Users },
  { to: '/teachers',                label: 'Teachers',     icon: GraduationCap },
  { to: '/fees',                    label: 'Fees',         icon: Banknote },
  { to: '/salary',                  label: 'Salaries',     icon: DollarSign },
  { to: '/expenses',                label: 'Expenses',     icon: TrendingDown },
  { to: '/income',                  label: 'Other income', icon: TrendingUp },
  { to: '/attendance',              label: 'Attendance',   icon: CalendarCheck },
  { to: '/timetable',               label: 'Timetable',    icon: BookOpen },
  { to: '/announcements',           label: 'Announcements',icon: Megaphone },
  { to: '/analytics/financial',     label: 'Financial report', icon: Landmark },
];

function SettingsModal({ open, onClose }) {
  const [f, setF] = useState({ institute_tagline: '', institute_payment_note: '', institute_payment_accounts: '' });
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!open) return;
    getInstituteSettings().then(r => setF(p => ({ ...p, ...unwrap(r) }))).catch(() => toast.error('Could not load settings'));
  }, [open]);
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));
  async function save() {
    setSaving(true);
    try { await updateInstituteSettings(f); toast.success('Saved'); onClose(); }
    catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  }
  return (
    <Modal isOpen={open} onClose={onClose} title="Public admission page" size="lg">
      <div className="p-6 space-y-4">
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">Tagline (shown under the headline)</label>
          <input className={`${INPUT_CLS} mt-1.5`} value={f.institute_tagline} onChange={set('institute_tagline')} maxLength={200} />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">Payment note</label>
          <textarea rows={3} className={`${INPUT_CLS} mt-1.5`} value={f.institute_payment_note} onChange={set('institute_payment_note')} />
        </div>
        <div>
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide">Account details shown to applicants</label>
          <textarea rows={5} className={`${INPUT_CLS} mt-1.5 font-mono`} value={f.institute_payment_accounts} onChange={set('institute_payment_accounts')}
            placeholder={'Bank: HBL\nTitle: Purelogics Digital Institute\nAccount: 0000-0000000000\nEasyPaisa / JazzCash: 03XX XXXXXXX'} />
          <p className="text-xs text-slate-400 mt-1.5">Enter the real account numbers here — applicants will pay to exactly what is written.</p>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={saving}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}

export default function InstituteDashboardPage() {
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    getOverview().then(r => setD(unwrap(r))).catch(e => setError(errMsg(e, 'Could not load the overview.')));
  }, []);
  useEffect(load, [load]);

  if (error) return <Layout><div className="p-8 text-center text-red-500 flex items-center justify-center gap-2"><AlertCircle size={18} />{error}</div></Layout>;
  if (!d) return <Layout><PageLoader /></Layout>;

  const code = d.institute?.school_code;
  const link = code ? `${window.location.origin}/institute/${code}` : '';
  const copy = async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1500); toast.success('Link copied'); } catch { toast.error('Copy failed'); } };
  const f = d.finance;
  const chart = d.trend.map(t => ({ month: monthLabel(t.month), Income: t.fees + t.other_income, Expenses: t.expenses + t.salaries }));

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        <PageHeader icon={Landmark} title={d.institute?.name || 'Institute'} subtitle="Admissions, fees, salaries and expenses at a glance"
          actions={<>
            <Button variant="secondary" size="sm" icon={Settings2} onClick={() => setShowSettings(true)}>Public page</Button>
            <Link to="/institute/applications"><Button size="sm" icon={ClipboardList}>Applications{d.applications.pending ? ` (${d.applications.pending})` : ''}</Button></Link>
          </>} />

        {/* The one link to put on the company website */}
        {link && (
          <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50 dark:bg-emerald-950/30 p-4 flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">Link for your company website</p>
              <p className="text-sm font-mono text-slate-800 dark:text-slate-200 truncate">{link}</p>
            </div>
            <Button variant="secondary" size="sm" icon={copied ? Check : Copy} onClick={copy}>{copied ? 'Copied' : 'Copy'}</Button>
            <a href={link} target="_blank" rel="noreferrer"><Button variant="secondary" size="sm" icon={ExternalLink}>Open</Button></a>
          </div>
        )}

        {(d.applications.pending > 0 || d.inquiries.new_inquiries > 0 || d.inquiries.follow_ups_due > 0) && (
          <div className="flex flex-wrap gap-2">
            {d.applications.pending > 0 && <Link to="/institute/applications" className="text-sm rounded-full px-3.5 py-1.5 bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 font-medium">{d.applications.pending} application{d.applications.pending > 1 ? 's' : ''} waiting for review</Link>}
            {d.inquiries.new_inquiries > 0 && <Link to="/institute/inquiries" className="text-sm rounded-full px-3.5 py-1.5 bg-sky-100 text-sky-800 dark:bg-sky-900/30 dark:text-sky-300 font-medium">{d.inquiries.new_inquiries} new inquir{d.inquiries.new_inquiries > 1 ? 'ies' : 'y'}</Link>}
            {d.inquiries.follow_ups_due > 0 && <Link to="/institute/inquiries?status=due" className="text-sm rounded-full px-3.5 py-1.5 bg-rose-100 text-rose-800 dark:bg-rose-900/30 dark:text-rose-300 font-medium">{d.inquiries.follow_ups_due} follow-up{d.inquiries.follow_ups_due > 1 ? 's' : ''} due</Link>}
          </div>
        )}

        <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <StatCard icon={Users} color="bg-sky-100 text-sky-600 dark:bg-sky-900/30 dark:text-sky-400" label="Active students" value={d.students} sub={`${d.applications.approved} admitted online`} />
          <StatCard icon={PhoneCall} color="bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400" label="Inquiries" value={d.inquiries.total} sub={`${d.inquiries.new_inquiries} new`} />
          <StatCard icon={Banknote} color="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" label="Fees collected (this month)" value={pkr(f.fees_collected)} />
          <StatCard icon={Receipt} color="bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400" label="Fees outstanding" value={pkr(f.outstanding)} sub={`${f.outstanding_invoices} open invoices`} />
          <StatCard icon={TrendingDown} color="bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400" label="Expenses (this month)" value={pkr(f.expenses)} />
          <StatCard icon={Wallet} color="bg-violet-100 text-violet-600 dark:bg-violet-900/30 dark:text-violet-400" label="Salaries paid" value={pkr(f.salaries_paid)} sub={f.salaries_pending > 0 ? `${pkr(f.salaries_pending)} still pending` : 'All paid'} />
          <StatCard icon={TrendingUp} color="bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400" label="Other income" value={pkr(f.other_income)} />
          <StatCard icon={Landmark} color={f.net >= 0 ? 'bg-emerald-100 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400'} label="Net this month" value={pkr(f.net)} sub="Income − expenses − salaries" />
        </div>

        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
            <h2 className="font-bold text-slate-800 dark:text-white mb-4">Income vs. spending — last 6 months</h2>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chart} margin={{ left: -10 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b822" />
                  <XAxis dataKey="month" tickLine={false} axisLine={false} fontSize={12} />
                  <YAxis tickLine={false} axisLine={false} fontSize={12} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                  <Tooltip formatter={(v) => pkr(v)} />
                  <Legend />
                  <Bar dataKey="Income" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Expenses" name="Expenses + salaries" fill="#f97316" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-bold text-slate-800 dark:text-white">Latest applications</h2>
              <Link to="/institute/applications" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400">View all</Link>
            </div>
            {d.recent_applications.length === 0
              ? <p className="text-sm text-slate-400 py-6 text-center">No applications yet. Share your public link to start receiving admissions.</p>
              : <ul className="divide-y divide-slate-100 dark:divide-slate-700">
                {d.recent_applications.map(a => (
                  <li key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0"><p className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{a.full_name}</p><p className="text-xs text-slate-500 truncate">{a.course_name}</p></div>
                    <span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${a.status === 'pending' ? 'bg-amber-100 text-amber-700' : a.status === 'approved' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{a.status}</span>
                  </li>))}
              </ul>}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-bold text-slate-800 dark:text-white">Courses</h2>
            <Link to="/institute/courses" className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 inline-flex items-center gap-1"><Layers size={13} />Manage courses & batches</Link>
          </div>
          {d.courses.length === 0
            ? <p className="text-sm text-slate-400 py-4 text-center">No courses yet — add your first course to open admissions.</p>
            : <div className="overflow-x-auto"><table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-400"><th className="py-2 pr-4">Course</th><th className="py-2 pr-4">Students</th><th className="py-2">Pending applications</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {d.courses.map(c => (
                  <tr key={c.id}><td className="py-2.5 pr-4 font-medium text-slate-800 dark:text-slate-200">{c.name}</td><td className="py-2.5 pr-4">{c.students}</td><td className="py-2.5">{c.pending_applications || '—'}</td></tr>))}
              </tbody></table></div>}
        </div>

        <div>
          <h2 className="font-bold text-slate-800 dark:text-white mb-3">Manage everything else</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {QUICK.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} className="flex items-center gap-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-4 py-3.5 hover:border-indigo-300 dark:hover:border-indigo-700 transition">
                <Icon size={18} className="text-indigo-500" /><span className="text-sm font-semibold text-slate-700 dark:text-slate-200">{label}</span>
              </Link>))}
          </div>
        </div>
      </div>
      <SettingsModal open={showSettings} onClose={() => setShowSettings(false)} />
    </Layout>
  );
}
