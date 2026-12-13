import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Printer } from 'lucide-react';
import { get } from '../../api.js';
import { Badge, Loading, PageHeader, Stat, Table, dt, money, todayStr, useLoad } from '../../components/ui.jsx';
import { ExportButton, WhatsAppLink, useInfo } from '../../components/tools.jsx';
import { Banknote, Receipt, TrendingDown, TrendingUp, Wallet } from 'lucide-react';

const TABS = [['finance', 'Profit & loss'], ['courses', 'Course revenue'], ['defaulters', 'Defaulters'], ['referrals', 'Referrals & promos']];

function Finance() {
  const [from, setFrom] = useState(`${new Date().getFullYear()}-01-01`);
  const [to, setTo] = useState(todayStr());
  const [r, loading] = useLoad(() => get('/reports/finance', { from, to }), [from, to]);
  const d = r?.data;
  const info = useInfo();
  return (
    <>
      <div className="no-print mb-3 flex flex-wrap items-end gap-2">
        <label className="text-xs font-semibold text-slate-600">From<input type="date" className="input mt-1 !w-44" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs font-semibold text-slate-600">To<input type="date" className="input mt-1 !w-44" value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <button className="btn-primary" onClick={() => window.print()}><Printer size={15} /> Print report</button>
        <ExportButton type="payments" params={{ from, to }} label="Payments (Excel)" />
        <ExportButton type="expenses" params={{ from, to }} label="Expenses (Excel)" />
      </div>
      {loading || !d ? <Loading /> : (
        <div className="print-area space-y-4">
          <div className="hidden print:block">
            <div className="text-lg font-extrabold">{info?.institute?.institute_name} — Profit &amp; loss</div>
            <div className="text-sm text-slate-500">{dt(d.from)} to {dt(d.to)}</div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <Stat label="Fees collected" value={money(d.totals.fees)} icon={Wallet} />
            <Stat label="Other income" value={money(d.totals.other_income)} icon={TrendingUp} tone="sky" />
            <Stat label="Expenses" value={money(d.totals.expenses)} icon={Receipt} tone="amber" />
            <Stat label="Salaries paid" value={money(d.totals.salaries)} icon={Banknote} tone="amber" />
            <Stat label={d.totals.net >= 0 ? 'Net profit' : 'Net loss'} value={money(d.totals.net)} icon={d.totals.net >= 0 ? TrendingUp : TrendingDown} tone={d.totals.net >= 0 ? 'green' : 'red'} />
          </div>
          <Table head={['Month', 'Fees', 'Other income', 'Expenses', 'Salaries', 'Net']} empty={d.monthly.length ? null : 'No data in this range.'}>
            {d.monthly.map((m) => { const net = m.fees + m.other_income - m.expenses - m.salaries; return (
              <tr key={m.month}><td className="td font-medium">{m.month}</td><td className="td">{money(m.fees)}</td><td className="td">{money(m.other_income)}</td><td className="td">{money(m.expenses)}</td><td className="td">{money(m.salaries)}</td><td className={`td font-semibold ${net < 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(net)}</td></tr>
            ); })}
          </Table>
          {d.expense_by_category.length > 0 && (
            <div><h3 className="mb-2 font-bold">Expenses by category</h3>
              <Table head={['Category', 'Total']}>{d.expense_by_category.map((c) => <tr key={c.category}><td className="td">{c.category}</td><td className="td">{money(c.total)}</td></tr>)}</Table></div>
          )}
        </div>
      )}
    </>
  );
}

function Courses() {
  const [r, loading] = useLoad(() => get('/reports/courses'));
  const rows = r?.data || [];
  const tot = rows.reduce((t, x) => ({ billed: t.billed + x.billed, collected: t.collected + x.collected }), { billed: 0, collected: 0 });
  return loading ? <Loading /> : (
    <>
      <div className="mb-3 grid gap-3 sm:grid-cols-3"><Stat label="Total billed" value={money(tot.billed)} tone="sky" /><Stat label="Collected" value={money(tot.collected)} /><Stat label="Outstanding" value={money(tot.billed - tot.collected)} tone="red" /></div>
      <Table head={['Course', 'Students', 'Billed', 'Collected', 'Outstanding', 'Collection']} empty={rows.length ? null : 'No data.'}>
        {rows.map((c) => { const pct = c.billed ? Math.round((c.collected / c.billed) * 100) : 0; return (
          <tr key={c.id}><td className="td font-medium"><Link className="text-brand-700 hover:underline" to={`/app/courses/${c.id}`}>{c.name}</Link></td><td className="td">{c.students}</td><td className="td">{money(c.billed)}</td><td className="td">{money(c.collected)}</td><td className="td">{money(c.outstanding)}</td>
            <td className="td w-40"><div className="h-2 overflow-hidden rounded-full bg-slate-200"><div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500" style={{ width: `${Math.min(100, pct)}%` }} /></div><span className="text-xs text-slate-500">{pct}%</span></td></tr>
        ); })}
      </Table>
    </>
  );
}

function Defaulters() {
  const [r, loading] = useLoad(() => get('/reports/defaulters'));
  const rows = r?.data || [];
  const inst = useInfo()?.institute?.institute_name || 'the institute';
  const total = rows.reduce((t, x) => t + x.due, 0);
  return loading ? <Loading /> : (
    <>
      <div className="no-print mb-3 flex flex-wrap items-center gap-2"><div className="max-w-xs flex-1"><Stat label="Overdue in total" value={money(total)} sub={`${rows.length} students`} tone="red" /></div><ExportButton type="invoices" label="All invoices (Excel)" /></div>
      <p className="no-print mb-2 text-xs text-slate-500">“WhatsApp” opens a ready-to-send reminder in your own WhatsApp — nothing is sent automatically.</p>
      <Table head={['Student', 'Phone', 'Invoices', 'Overdue', 'Oldest due', 'Days late', '']} empty={rows.length ? null : 'No overdue fees. 🎉'}>
        {rows.map((s) => (
          <tr key={s.id}><td className="td font-medium"><Link className="text-brand-700 hover:underline" to={`/app/students/${s.id}`}>{s.full_name}</Link><div className="text-xs text-slate-400">{s.student_no}</div></td><td className="td">{s.phone}</td><td className="td">{s.invoices}</td>
            <td className="td font-semibold text-red-600">{money(s.due)}</td><td className="td">{dt(s.oldest_due)}</td><td className="td">{s.days_overdue}</td>
            <td className="td text-right"><WhatsAppLink phone={s.phone} text={`Assalam o Alaikum ${s.full_name}, this is a gentle reminder from ${inst}: your fee of ${money(s.due)} is overdue. Please pay at your earliest convenience. JazakAllah.`} /></td></tr>
        ))}
      </Table>
    </>
  );
}

function Referrals() {
  const [r, loading] = useLoad(() => get('/reports/referrals'));
  const d = r?.data;
  if (loading || !d) return <Loading />;
  return (
    <div className="space-y-5">
      <div><h3 className="mb-2 font-bold">Promo codes</h3>
        <Table head={['Code', 'Discount', 'Used', 'Applications', 'Status']} empty={d.promos.length ? null : 'No promo codes yet — create them in Promo codes.'}>
          {d.promos.map((p) => <tr key={p.code}><td className="td font-mono font-semibold">{p.code}</td><td className="td">{p.kind === 'percent' ? `${p.value}%` : money(p.value)}</td><td className="td">{p.used}{p.max_uses ? ` / ${p.max_uses}` : ''}</td><td className="td">{p.applications}</td><td className="td"><Badge>{p.is_active ? 'active' : 'inactive'}</Badge></td></tr>)}
        </Table></div>
      <div><h3 className="mb-2 font-bold">Referred by (name given on the form)</h3>
        <Table head={['Referrer', 'Applications', 'Admitted']} empty={d.referrers.length ? null : 'No referrals recorded.'}>
          {d.referrers.map((x) => <tr key={x.name}><td className="td font-medium">{x.name}</td><td className="td">{x.applications}</td><td className="td">{x.admitted}</td></tr>)}
        </Table></div>
      <div><h3 className="mb-2 font-bold">Where applicants heard about us</h3>
        <Table head={['Source', 'Applications', 'Admitted']} empty={d.sources.length ? null : 'No data.'}>
          {d.sources.map((x) => <tr key={x.source}><td className="td font-medium">{x.source}</td><td className="td">{x.applications}</td><td className="td">{x.admitted}</td></tr>)}
        </Table></div>
    </div>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('finance');
  return (
    <>
      <PageHeader title="Reports" subtitle="Profit & loss, revenue per course, defaulters and referrals." />
      <div className="no-print mb-4 flex flex-wrap gap-2">{TABS.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={tab === k ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{l}</button>)}</div>
      {tab === 'finance' ? <Finance /> : tab === 'courses' ? <Courses /> : tab === 'defaulters' ? <Defaulters /> : <Referrals />}
    </>
  );
}
