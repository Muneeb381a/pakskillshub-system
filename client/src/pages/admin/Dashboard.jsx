import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Copy } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { get } from '../../api.js';
import { Badge, Loading, PageHeader, Stat, Table, dt, money, useLoad } from '../../components/ui.jsx';

export default function Dashboard() {
  const [r, loading] = useLoad(() => get('/dashboard'));
  if (loading) return <Loading />;
  const d = r?.data;
  if (!d) return <p className="text-slate-500">Could not load the dashboard.</p>;
  const f = d.finance;
  const link = `${window.location.origin}/`;
  return (
    <>
      <PageHeader title="Dashboard" subtitle={`Overview for ${d.month}`} actions={
        <button className="btn-ghost" onClick={() => { navigator.clipboard?.writeText(link); toast.success('Public link copied'); }}><Copy size={15} /> Copy public link</button>} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Fees collected" value={money(f.fees_collected)} sub="this month" />
        <Stat label="Outstanding fees" value={money(f.outstanding)} sub={`${f.outstanding_invoices} open invoices · ${d.overdue_invoices} overdue`} tone="red" />
        <Stat label="Expenses + salaries" value={money(f.expenses + f.salaries_paid)} sub={`salaries pending ${money(f.salaries_pending)}`} tone="amber" />
        <Stat label="Net this month" value={money(f.net)} sub={`incl. other income ${money(f.other_income)}`} tone={f.net >= 0 ? 'green' : 'red'} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Link to="/app/applications"><Stat label="Pending applications" value={d.applications.pending} tone="sky" /></Link>
        <Link to="/app/inquiries"><Stat label="New inquiries" value={d.inquiries.new_inquiries} sub={`${d.inquiries.follow_ups_due} follow-ups due`} tone="sky" /></Link>
        <Link to="/app/students"><Stat label="Active students" value={d.students} tone="sky" /></Link>
        <Stat label="Approved (all time)" value={d.applications.approved} tone="sky" />
      </div>
      <div className="card mt-5 p-4">
        <h3 className="mb-3 font-bold">Last 6 months</h3>
        <div className="h-64">
          <ResponsiveContainer>
            <BarChart data={d.trend}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="month" fontSize={12} /><YAxis fontSize={12} width={60} />
              <Tooltip formatter={(v) => money(v)} /><Legend />
              <Bar dataKey="fees" name="Fees" fill="#059669" radius={[3, 3, 0, 0]} />
              <Bar dataKey="other_income" name="Other income" fill="#0ea5e9" radius={[3, 3, 0, 0]} />
              <Bar dataKey="expenses" name="Expenses" fill="#f59e0b" radius={[3, 3, 0, 0]} />
              <Bar dataKey="salaries" name="Salaries" fill="#94a3b8" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <div><h3 className="mb-2 font-bold">Recent applications</h3>
          <Table head={['Name', 'Course', 'Date', 'Status']} empty={d.recent_applications.length ? null : 'No applications yet.'}>
            {d.recent_applications.map((a) => <tr key={a.id}><td className="td font-medium">{a.full_name}</td><td className="td">{a.course_name}</td><td className="td">{dt(a.created_at)}</td><td className="td"><Badge>{a.status}</Badge></td></tr>)}
          </Table></div>
        <div><h3 className="mb-2 font-bold">Courses</h3>
          <Table head={['Course', 'Students', 'Pending apps']} empty={d.courses.length ? null : 'No active courses. Open Courses & Batches to set fees and activate.'}>
            {d.courses.map((c) => <tr key={c.id}><td className="td font-medium">{c.name}</td><td className="td">{c.students}</td><td className="td">{c.pending_applications}</td></tr>)}
          </Table></div>
      </div>
    </>
  );
}
