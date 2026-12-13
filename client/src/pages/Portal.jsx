import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogOut, GraduationCap } from 'lucide-react';
import { get } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Badge, Loading, Table, dt, money, useLoad } from '../components/ui.jsx';
import { PaymentReceiptModal } from './admin/Fees.jsx';
import { CertificatePrint } from './admin/Certificates.jsx';

export default function Portal() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [r, loading] = useLoad(() => get('/me/overview'));
  const [rec, setRec] = useState(null);
  const [cert, setCert] = useState(null);
  const d = r?.data;
  const due = d ? d.invoices.filter((i) => ['unpaid', 'partial'].includes(i.status)).reduce((t, i) => t + Number(i.amount) - Number(i.discount) - Number(i.paid), 0) : 0;
  return (
    <div className="admin-shell">
      <header className="glass-bar sticky top-0 z-30">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2 font-bold"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white"><GraduationCap size={18} /></span>Student portal</div>
          <div className="flex items-center gap-3 text-sm"><span className="text-slate-500">{user.name}</span><button className="flex items-center gap-1 text-slate-600" onClick={() => { logout(); nav('/login'); }}><LogOut size={15} /> Log out</button></div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-6 p-4">
        {loading || !d ? <Loading /> : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="card p-4"><div className="text-xs font-semibold uppercase text-slate-500">Student</div><div className="text-lg font-bold">{d.student.full_name}</div><div className="text-sm text-slate-500">{d.student.student_no}</div></div>
              <div className="card p-4"><div className="text-xs font-semibold uppercase text-slate-500">Fee balance due</div><div className={`text-2xl font-bold ${due > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(due)}</div></div>
            </div>
            <section><h2 className="mb-2 font-bold">My courses</h2>
              <Table head={['Course', 'Batch', 'Schedule', 'Status']} empty={d.enrollments.length ? null : 'Not enrolled yet.'}>
                {d.enrollments.map((e) => <tr key={e.id}><td className="td font-medium">{e.course_name}</td><td className="td">{e.batch_name}</td><td className="td">{e.schedule || '—'}</td><td className="td"><Badge>{e.status}</Badge></td></tr>)}
              </Table></section>
            <section><h2 className="mb-2 font-bold">Fees</h2>
              <Table head={['Invoice', 'For', 'Due date', 'Amount', 'Paid', 'Status']} empty={d.invoices.length ? null : 'No invoices.'}>
                {d.invoices.map((i) => <tr key={i.id}><td className="td text-slate-500">{i.invoice_no}</td><td className="td">{i.title}</td><td className="td">{dt(i.due_date)}</td><td className="td">{money(Number(i.amount) - Number(i.discount))}</td><td className="td">{money(i.paid)}</td><td className="td"><Badge>{i.status}</Badge></td></tr>)}
              </Table></section>
            <section><h2 className="mb-2 font-bold">Payment receipts</h2>
              <Table head={['Receipt', 'Date', 'Amount', '']} empty={d.payments.filter((p) => !p.is_void).length ? null : 'No payments yet.'}>
                {d.payments.filter((p) => !p.is_void).map((p) => <tr key={p.id}><td className="td">{p.receipt_no}</td><td className="td">{dt(p.paid_on)}</td><td className="td">{money(p.amount)}</td><td className="td text-right"><button className="btn-ghost !py-1" onClick={() => setRec(p.id)}>View</button></td></tr>)}
              </Table></section>
            {d.materials?.length > 0 && <section><h2 className="mb-2 font-bold">Class materials</h2>
              <Table head={['Title', 'Type', 'Batch', 'Shared', '']}>
                {d.materials.map((m) => <tr key={m.id}><td className="td font-medium">{m.title}{m.note && <div className="text-xs font-normal text-slate-500">{m.note}</div>}</td><td className="td capitalize">{m.kind}</td><td className="td">{m.batch_name}</td><td className="td">{dt(m.created_at)}</td><td className="td text-right">{m.url && <a className="btn-ghost !py-1" href={m.url} target="_blank" rel="noreferrer">Open</a>}</td></tr>)}
              </Table></section>}
            {d.results?.length > 0 && <section><h2 className="mb-2 font-bold">My results</h2>
              <Table head={['Assessment', 'Type', 'Date', 'Marks', '%']}>
                {d.results.map((x) => <tr key={x.id}><td className="td font-medium">{x.title}<div className="text-xs font-normal text-slate-400">{x.batch_name}</div></td><td className="td capitalize">{x.kind}</td><td className="td">{dt(x.held_on)}</td><td className="td">{x.marks} / {x.total}</td><td className="td font-semibold">{Math.round((x.marks / x.total) * 100)}%</td></tr>)}
              </Table></section>}
            {d.attendance.length > 0 && <section><h2 className="mb-2 font-bold">Attendance</h2>
              <Table head={['Batch', 'Present', 'Late', 'Absent', 'Leave', '%']}>
                {d.attendance.map((a) => <tr key={a.batch_id}><td className="td font-medium">{a.batch_name}</td><td className="td">{a.present}</td><td className="td">{a.late}</td><td className="td">{a.absent}</td><td className="td">{a.leave}</td><td className="td">{a.total ? Math.round(((a.present + a.late) / a.total) * 100) : 0}%</td></tr>)}
              </Table></section>}
            {d.certificates.filter((c) => !c.revoked).length > 0 && <section><h2 className="mb-2 font-bold">Certificates</h2>
              <Table head={['Course', 'Number', 'Issued', '']}>
                {d.certificates.filter((c) => !c.revoked).map((c) => <tr key={c.id}><td className="td font-medium">{c.course_name}</td><td className="td">{c.cert_no}</td><td className="td">{dt(c.issued_on)}</td><td className="td text-right"><button className="btn-ghost !py-1" onClick={() => setCert(c.id)}>View / print</button></td></tr>)}
              </Table></section>}
          </>
        )}
      </main>
      {rec && <PaymentReceiptModal id={rec} onClose={() => setRec(null)} />}
      {cert && <CertificatePrint id={cert} onClose={() => setCert(null)} />}
    </div>
  );
}
