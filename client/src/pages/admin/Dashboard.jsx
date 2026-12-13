import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Area, AreaChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowRight, Banknote, CalendarCheck, Copy, FileText, GraduationCap, HandCoins, Receipt, TrendingDown, TrendingUp, Users, Wallet, MessageCircle, CheckCircle2 } from 'lucide-react';
import { get } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { WhatsAppLink } from '../../components/tools.jsx';
import { Badge, Loading, Stat, dt, money, useLoad } from '../../components/ui.jsx';

const greet = () => { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; };
const mLabel = (m) => new Date(`${m}-01`).toLocaleDateString('en-GB', { month: 'short' });
const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const GlassTip = ({ active, payload, label }) => !active || !payload?.length ? null : (
  <div className="rounded-xl border border-white/70 bg-white/85 px-3 py-2 text-xs shadow-xl backdrop-blur">
    <div className="mb-1 font-bold text-slate-800">{label}</div>
    {payload.map((p) => <div key={p.dataKey} className="flex items-center gap-2"><span className="h-2 w-2 rounded-full" style={{ background: p.color }} />{p.name}: <b>{money(p.value)}</b></div>)}
  </div>
);

export default function Dashboard() {
  const { user } = useAuth();
  const [r, loading] = useLoad(() => get('/dashboard'));
  if (loading) return <Loading />;
  const d = r?.data;
  if (!d) return <p className="text-slate-500">Could not load the dashboard.</p>;
  const f = d.finance;
  const income = f.fees_collected + f.other_income;
  const outflow = f.expenses + f.salaries_paid;
  const trend = d.trend.map((t) => ({ ...t, label: mLabel(t.month), income: t.fees + t.other_income, outflow: t.expenses + t.salaries }));
  const split = [['Fees', f.fees_collected, '#059669'], ['Other income', f.other_income, '#0ea5e9'], ['Expenses', f.expenses, '#f59e0b'], ['Salaries', f.salaries_paid, '#64748b']].filter((x) => x[1] > 0);
  const maxStudents = Math.max(1, ...d.courses.map((c) => c.students));
  const quick = [
    [FileText, 'Applications', `${d.applications.pending} pending review`, '/app/applications', 'from-emerald-500 to-teal-600'],
    [HandCoins, 'Collect fees', `${d.overdue_invoices} overdue`, '/app/fees', 'from-sky-500 to-cyan-600'],
    [Receipt, 'Add an expense', 'Record spending', '/app/ledger', 'from-amber-400 to-orange-500'],
    [CalendarCheck, 'Mark attendance', 'Today’s classes', '/app/attendance', 'from-teal-500 to-emerald-600'],
  ];

  return (
    <div className="space-y-5">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl border border-white/30 bg-gradient-to-br from-emerald-600 via-teal-600 to-sky-700 p-6 text-white shadow-2xl shadow-emerald-900/20 sm:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-64 w-64 rounded-full bg-white/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-1/3 h-56 w-56 rounded-full bg-sky-300/25 blur-3xl" />
        <GraduationCap className="pointer-events-none absolute -right-4 bottom-0 text-white/10" size={190} />
        <div className="relative flex flex-wrap items-center justify-between gap-5">
          <div>
            <div className="text-sm font-medium text-emerald-100">{greet()},</div>
            <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{user.name.split(' ')[0]} 👋</h1>
            <p className="mt-1 max-w-lg text-sm text-emerald-50/90">Here is how the institute is doing in {new Date(`${d.month}-01`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}/`); toast.success('Public link copied'); }} className="flex items-center gap-2 rounded-xl border border-white/30 bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur transition hover:bg-white/25"><Copy size={15} /> Copy public link</button>
              <Link to="/app/applications" className="flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-emerald-800 shadow-lg transition hover:bg-emerald-50">Review applications <ArrowRight size={15} /></Link>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center">
            {[[d.students, 'Students'], [d.applications.pending, 'Pending'], [d.inquiries.new_inquiries, 'New leads']].map(([n, l]) => (
              <div key={l} className="min-w-[5.5rem] rounded-2xl border border-white/25 bg-white/15 px-4 py-3 backdrop-blur"><div className="text-3xl font-extrabold">{n}</div><div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100">{l}</div></div>
            ))}
          </div>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <Stat icon={Wallet} label="Fees collected" value={money(f.fees_collected)} sub="this month" />
        <Stat icon={TrendingDown} label="Outstanding fees" value={money(f.outstanding)} sub={`${f.outstanding_invoices} open · ${d.overdue_invoices} overdue`} tone="red" />
        <Stat icon={Banknote} label="Expenses + salaries" value={money(outflow)} sub={`salaries pending ${money(f.salaries_pending)}`} tone="amber" />
        <Stat icon={TrendingUp} label="Net this month" value={money(f.net)} sub={`income ${money(income)}`} tone={f.net >= 0 ? 'green' : 'red'} />
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        {quick.map(([Icon, t, s, to, grad]) => (
          <Link key={t} to={to} className="card group flex items-center gap-3 p-4 transition hover:-translate-y-0.5 hover:shadow-xl">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${grad} text-white shadow-md`}><Icon size={20} /></span>
            <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold text-slate-900">{t}</div><div className="text-xs text-slate-500">{s}</div></div>
            <ArrowRight size={16} className="text-slate-400 transition group-hover:translate-x-1 group-hover:text-emerald-600" />
          </Link>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-5 xl:grid-cols-3">
        <section className="card p-5 xl:col-span-2">
          <div className="mb-1 flex items-center justify-between"><h3 className="font-extrabold text-slate-900">Income vs spending</h3><span className="text-xs text-slate-500">Last 6 months</span></div>
          <div className="mb-2 flex gap-4 text-xs text-slate-600"><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Income</span><span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-full bg-amber-500" />Expenses + salaries</span></div>
          <div className="h-64">
            <ResponsiveContainer>
              <AreaChart data={trend} margin={{ left: -10, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="gi" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#10b981" stopOpacity=".5" /><stop offset="100%" stopColor="#10b981" stopOpacity="0" /></linearGradient>
                  <linearGradient id="go" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#f59e0b" stopOpacity=".45" /><stop offset="100%" stopColor="#f59e0b" stopOpacity="0" /></linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 4" vertical={false} stroke="rgba(100,116,139,.2)" />
                <XAxis dataKey="label" fontSize={12} tickLine={false} axisLine={false} />
                <YAxis fontSize={11} tickLine={false} axisLine={false} width={56} tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v)} />
                <Tooltip content={<GlassTip />} />
                <Area type="monotone" dataKey="income" name="Income" stroke="#059669" strokeWidth={2.5} fill="url(#gi)" />
                <Area type="monotone" dataKey="outflow" name="Expenses + salaries" stroke="#d97706" strokeWidth={2.5} fill="url(#go)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>
        <section className="card flex flex-col p-5">
          <h3 className="font-extrabold text-slate-900">This month’s money</h3>
          {split.length === 0 ? <div className="flex flex-1 items-center justify-center py-10 text-sm text-slate-400">No transactions yet this month.</div> : (
            <>
              <div className="relative h-44">
                <ResponsiveContainer>
                  <PieChart><Pie data={split.map(([name, value, color]) => ({ name, value, color }))} dataKey="value" innerRadius={50} outerRadius={72} paddingAngle={3} stroke="none">{split.map(([n, , c]) => <Cell key={n} fill={c} />)}</Pie><Tooltip content={<GlassTip />} /></PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Net</div><div className={`text-lg font-extrabold ${f.net >= 0 ? 'text-emerald-700' : 'text-red-600'}`}>{money(f.net)}</div></div>
              </div>
              <ul className="mt-2 space-y-1.5 text-sm">{split.map(([n, v, c]) => <li key={n} className="flex items-center justify-between"><span className="flex items-center gap-2 text-slate-600"><i className="h-2.5 w-2.5 rounded-full" style={{ background: c }} />{n}</span><b>{money(v)}</b></li>)}</ul>
            </>
          )}
        </section>
      </div>

      {/* Lists */}
      <div className="grid gap-5 xl:grid-cols-2">
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-extrabold text-slate-900">Recent applications</h3><Link to="/app/applications" className="text-xs font-semibold text-emerald-700">View all →</Link></div>
          {d.recent_applications.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">No applications yet.</p> : (
            <ul className="space-y-2">{d.recent_applications.map((a) => (
              <li key={a.id} className="flex items-center gap-3 rounded-xl bg-white/50 p-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-sky-500 text-sm font-bold text-white">{initials(a.full_name)}</span>
                <div className="min-w-0 flex-1"><div className="truncate text-sm font-semibold text-slate-900">{a.full_name}</div><div className="truncate text-xs text-slate-500">{a.course_name} · {dt(a.created_at)}</div></div>
                <Badge>{a.status}</Badge>
              </li>))}</ul>
          )}
        </section>
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-extrabold text-slate-900">Course enrolment</h3><Link to="/app/courses" className="text-xs font-semibold text-emerald-700">Manage →</Link></div>
          {d.courses.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">No courses yet.</p> : (
            <ul className="space-y-3">{d.courses.slice(0, 7).map((c) => (
              <li key={c.id}>
                <div className="mb-1 flex items-center justify-between text-sm"><span className="truncate font-medium text-slate-800">{c.name}</span><span className="shrink-0 text-xs text-slate-500">{c.students} students{c.pending_applications ? ` · ${c.pending_applications} pending` : ''}</span></div>
                <div className="h-2 overflow-hidden rounded-full bg-slate-200/70"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500 transition-all" style={{ width: `${Math.max(c.students ? 8 : 0, (c.students / maxStudents) * 100)}%` }} /></div>
              </li>))}</ul>
          )}
        </section>
      </div>

      {d.low_attendance?.length > 0 && (
        <section className="card p-5">
          <div className="mb-3 flex items-center justify-between"><h3 className="font-extrabold text-slate-900">Low attendance alert <span className="text-xs font-semibold text-slate-400">(below 75%)</span></h3></div>
          <ul className="divide-y divide-slate-100">{d.low_attendance.map((s) => (
            <li key={`${s.id}-${s.batch_name}`} className="flex flex-wrap items-center gap-2 py-2 text-sm">
              <Link to={`/app/students/${s.id}`} className="font-semibold text-slate-900 hover:underline">{s.full_name}</Link>
              <span className="text-xs text-slate-400">{s.batch_name}</span>
              <span className="ml-auto rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">{s.pct}% of {s.sessions} classes</span>
              <WhatsAppLink phone={s.phone} text={`Assalam o Alaikum ${s.full_name}, we noticed your attendance in ${s.batch_name} is ${s.pct}%. Please try to attend regularly.`} label="Message" />
            </li>
          ))}</ul>
        </section>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {[[Users, 'Active students', d.students, '/app/students'], [MessageCircle, 'Follow-ups due', d.inquiries.follow_ups_due, '/app/inquiries'], [CheckCircle2, 'Approved admissions', d.applications.approved, '/app/applications']].map(([Icon, l, n, to]) => (
          <Link key={l} to={to} className="card flex items-center gap-4 p-4 transition hover:shadow-xl"><span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700"><Icon size={22} /></span><div><div className="text-2xl font-extrabold text-slate-900">{n}</div><div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{l}</div></div></Link>
        ))}
      </div>
    </div>
  );
}
