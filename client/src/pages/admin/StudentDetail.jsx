import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { get, patch, post, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, CredentialsModal, Field, Loading, Modal, PageHeader, Spinner, Table, dt, money, useLoad } from '../../components/ui.jsx';
import { PayModal, PaymentReceiptModal } from './Fees.jsx';

function EnrollModal({ studentId, onClose, onDone }) {
  const [b] = useLoad(() => get('/batches'));
  const [f, setF] = useState({ batch_id: '', discount: 0 });
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const go = async (override) => {
    setBusy(true);
    try { await post(`/students/${studentId}/enroll`, { batch_id: Number(f.batch_id), discount: Number(f.discount) || 0, override_capacity: override }); toast.success('Enrolled'); onDone(); }
    catch (e) { if (e.response?.data?.code === 'BATCH_FULL') setFull(true); toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Enrol in another course" onClose={onClose} footer={<button className="btn-primary" disabled={busy || !f.batch_id} onClick={() => go(full)}>{busy && <Spinner />} {full ? 'Enrol anyway' : 'Enrol'}</button>}>
      <div className="space-y-3">
        <Field label="Batch"><select className="input" value={f.batch_id} onChange={(e) => setF({ ...f, batch_id: e.target.value })}><option value="">Select</option>{(b?.data || []).filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.name} ({x.enrolled}/{x.capacity})</option>)}</select></Field>
        <Field label="Discount (Rs)"><input className="input" type="number" min="0" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
        {full && <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">This batch is full. Press “Enrol anyway” to override.</p>}
      </div>
    </Modal>
  );
}

export default function StudentDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const [r, loading, reload] = useLoad(() => get(`/students/${id}`), [id]);
  const [enroll, setEnroll] = useState(false);
  const [pay, setPay] = useState(null);
  const [rec, setRec] = useState(null);
  const [creds, setCreds] = useState(null);
  if (loading) return <Loading />;
  if (!r?.data) return <p>Student not found.</p>;
  const { student: s, enrollments, invoices, payments, attendance, certificates } = r.data;
  const setEnr = async (e, status) => { try { await patch(`/enrollments/${e.id}`, { status }); reload(); } catch (x) { toast.error(errMsg(x)); } };
  const reset = async () => {
    if (!confirm('Generate a new temporary password for this student?')) return;
    try { const x = await post(`/students/${id}/reset-password`); setCreds({ username: s.student_no.toLowerCase(), password: x.data.password }); } catch (e) { toast.error(errMsg(e)); }
  };
  const due = invoices.filter((i) => ['unpaid', 'partial'].includes(i.status)).reduce((t, i) => t + Number(i.amount) - Number(i.discount) - Number(i.paid), 0);
  return (
    <>
      <PageHeader title={s.full_name} subtitle={`${s.student_no} · ${s.phone || ''} ${s.email ? '· ' + s.email : ''}`}
        actions={<><Link to="/app/students" className="btn-ghost">← Students</Link><button className="btn-ghost" onClick={() => setEnroll(true)}>Enrol in course</button>{user.role === 'admin' && <button className="btn-ghost" onClick={reset}>Reset password</button>}</>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="card p-4 text-sm"><div className="text-xs font-semibold uppercase text-slate-500">Profile</div>Father: {s.father_name || '—'}<br />CNIC: {s.cnic || '—'}<br />City: {s.city || '—'}<br />Joined: {dt(s.joined_on)} · <Badge>{s.status}</Badge></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase text-slate-500">Balance due</div><div className={`text-2xl font-bold ${due > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(due)}</div></div>
        <div className="card p-4 text-sm"><div className="text-xs font-semibold uppercase text-slate-500">Certificates</div>{certificates.length ? certificates.map((c) => <div key={c.id}>{c.course_name} — {c.cert_no}{c.revoked ? ' (revoked)' : ''}</div>) : 'None yet'}</div>
      </div>

      <h3 className="mb-2 font-bold">Enrolments</h3>
      <Table head={['Course', 'Batch', 'Enrolled', 'Status', '']} empty={enrollments.length ? null : 'Not enrolled.'}>
        {enrollments.map((e) => (
          <tr key={e.id}><td className="td font-medium">{e.course_name}</td><td className="td">{e.batch_name}{e.schedule ? ` · ${e.schedule}` : ''}</td><td className="td">{dt(e.enrolled_on)}</td><td className="td"><Badge>{e.status}</Badge></td>
            <td className="td text-right">{user.role === 'admin' && <select className="input !w-32 !py-1" value={e.status} onChange={(x) => setEnr(e, x.target.value)}><option>active</option><option>completed</option><option>dropped</option></select>}</td></tr>
        ))}
      </Table>

      <h3 className="mb-2 mt-5 font-bold">Fee invoices</h3>
      <Table head={['Invoice', 'Title', 'Due', 'Amount', 'Paid', 'Status', '']} empty={invoices.length ? null : 'No invoices.'}>
        {invoices.map((i) => (
          <tr key={i.id}><td className="td text-slate-500">{i.invoice_no}</td><td className="td">{i.title}</td><td className="td">{dt(i.due_date)}</td><td className="td">{money(Number(i.amount) - Number(i.discount))}</td><td className="td">{money(i.paid)}</td><td className="td"><Badge>{i.status}</Badge></td>
            <td className="td text-right">{['unpaid', 'partial'].includes(i.status) && <button className="btn-primary !py-1" onClick={() => setPay({ ...i, student_name: s.full_name, student_no: s.student_no, balance: Number(i.amount) - Number(i.discount) - Number(i.paid) })}>Collect</button>}</td></tr>
        ))}
      </Table>

      <h3 className="mb-2 mt-5 font-bold">Payments</h3>
      <Table head={['Receipt', 'Date', 'Amount', 'Method', 'Status', '']} empty={payments.length ? null : 'No payments yet.'}>
        {payments.map((p) => (
          <tr key={p.id} className={p.is_void ? 'text-slate-400 line-through' : ''}><td className="td">{p.receipt_no}</td><td className="td">{dt(p.paid_on)}</td><td className="td">{money(p.amount)}</td><td className="td capitalize">{p.method}</td><td className="td">{p.is_void ? 'Void' : 'OK'}</td>
            <td className="td text-right"><button className="btn-ghost !py-1" onClick={() => setRec(p.id)}>Receipt</button></td></tr>
        ))}
      </Table>

      {attendance.length > 0 && <>
        <h3 className="mb-2 mt-5 font-bold">Attendance</h3>
        <Table head={['Batch', 'Present', 'Late', 'Absent', 'Leave', 'Total']}>
          {attendance.map((a) => <tr key={a.batch_id}><td className="td font-medium">{a.batch_name}</td><td className="td">{a.present}</td><td className="td">{a.late}</td><td className="td">{a.absent}</td><td className="td">{a.leave}</td><td className="td">{a.total}</td></tr>)}
        </Table></>}

      {enroll && <EnrollModal studentId={id} onClose={() => setEnroll(false)} onDone={() => { setEnroll(false); reload(); }} />}
      {pay && <PayModal invoice={pay} onClose={() => setPay(null)} onDone={(pid) => { setPay(null); reload(); setRec(pid); }} />}
      {rec && <PaymentReceiptModal id={rec} onClose={() => setRec(null)} />}
      <CredentialsModal creds={creds} onClose={() => setCreds(null)} title="New temporary password" />
    </>
  );
}
