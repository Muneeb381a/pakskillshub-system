import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { get, patch, post, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import StudentForm from '../../components/StudentForm.jsx';
import { Badge, CredentialsModal, Field, Loading, Modal, PageHeader, Spinner, Table, dt, money, useLoad } from '../../components/ui.jsx';
import { DueDateModal, PayModal, PaymentReceiptModal, VoucherModal } from './Fees.jsx';
import { Logo, QR, WhatsAppLink, useInfo } from '../../components/tools.jsx';
import { Print } from '../../components/ui.jsx';

function IdCard({ student, enrollments, onClose }) {
  const info = useInfo();
  const i = info?.institute || {};
  const cur = enrollments.find((e) => e.status === 'active') || enrollments[0];
  const year = new Date().getFullYear();
  return (
    <Modal title="Student ID card" onClose={onClose}>
      <Print>
        <div className="mx-auto flex w-[330px] flex-col overflow-hidden rounded-2xl border border-slate-300 bg-white shadow">
          <div className="flex items-center gap-2 bg-gradient-to-r from-emerald-700 to-sky-700 px-4 py-3 text-white"><Logo className="h-8 w-auto rounded bg-white/90 p-0.5" /><div className="text-sm font-extrabold leading-tight">{i.institute_name}<div className="text-[10px] font-normal opacity-80">STUDENT IDENTITY CARD</div></div></div>
          <div className="flex gap-3 p-4">
            <div className="flex h-24 w-20 shrink-0 items-center justify-center rounded border border-dashed border-slate-300 text-[10px] text-slate-400">Photo</div>
            <div className="min-w-0 text-xs leading-5"><div className="truncate text-base font-extrabold text-slate-900">{student.full_name}</div>
              <div>ID: <b>{student.student_no}</b></div>{student.father_name && <div className="truncate">S/D of {student.father_name}</div>}
              {cur && <div className="truncate">{cur.course_name}</div>}{cur && <div className="truncate text-slate-500">{cur.batch_name}</div>}</div>
          </div>
          <div className="flex items-end justify-between border-t border-slate-200 px-4 py-3 text-[10px] text-slate-500"><div>Valid: {year}<br />{i.institute_phone}<br />{i.institute_city}</div><QR text={`${student.student_no}`} size={56} /></div>
        </div>
      </Print>
    </Modal>
  );
}

function EnrollModal({ studentId, onClose, onDone }) {
  const { user } = useAuth();
  const [b] = useLoad(() => get('/batches'));
  const [f, setF] = useState({ batch_id: '', discount: 0, installments: '' });
  const [busy, setBusy] = useState(false);
  const [full, setFull] = useState(false);
  const go = async (override) => {
    setBusy(true);
    try { await post(`/students/${studentId}/enroll`, { batch_id: Number(f.batch_id), discount: Number(f.discount) || 0, installments: f.installments, override_capacity: override }); toast.success('Enrolled'); onDone(); }
    catch (e) { if (e.response?.data?.code === 'BATCH_FULL') setFull(true); toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Enrol in another course" onClose={onClose} footer={<button className="btn-primary" disabled={busy || !f.batch_id} onClick={() => go(full)}>{busy && <Spinner />} {full ? 'Enrol anyway' : 'Enrol'}</button>}>
      <div className="space-y-3">
        <Field label="Batch"><select className="input" value={f.batch_id} onChange={(e) => setF({ ...f, batch_id: e.target.value })}><option value="">Select</option>{(b?.data || []).filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.name} ({x.enrolled}/{x.capacity})</option>)}</select></Field>
        <Field label="Instalments" hint="Leave empty for the course default."><input className="input" type="number" min="1" max="12" placeholder="Course default" value={f.installments} onChange={(e) => setF({ ...f, installments: e.target.value })} /></Field>
        {user.role === 'admin' && <Field label="Discount (Rs)"><input className="input" type="number" min="0" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>}
        {full && <p className="rounded bg-amber-50 p-2 text-sm text-amber-800">This batch is full. Press “Enrol anyway” to override.</p>}
      </div>
    </Modal>
  );
}

function ChargeModal({ studentId, onClose, onDone }) {
  const [f, setF] = useState({ title: '', amount: '', due_date: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await post('/invoices', { student_id: Number(studentId), title: f.title, amount: Number(f.amount), due_date: f.due_date || null }); toast.success('Invoice added'); onDone(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Add a charge" onClose={onClose} footer={<button className="btn-primary" disabled={busy || !f.title.trim() || !(Number(f.amount) > 0)} onClick={save}>{busy && <Spinner />} Add invoice</button>}>
      <div className="space-y-3">
        <Field label="What is it for?"><input className="input" placeholder="Exam fee, ID card, books…" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></Field>
        <Field label="Amount (Rs)"><input className="input" type="number" min="1" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} /></Field>
        <Field label="Due date (optional)"><input className="input" type="date" value={f.due_date} onChange={(e) => setF({ ...f, due_date: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function PlanModal({ enrollment, onClose, onDone }) {
  const { user } = useAuth();
  const [f, setF] = useState({ installments: '', discount: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await post(`/enrollments/${enrollment.id}/plan`, f); toast.success('Instalments created'); onDone(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Create instalments — ${enrollment.course_name}`} onClose={onClose} footer={<button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Create</button>}>
      <div className="space-y-3">
        <Field label="Instalments" hint="Leave empty for the course default."><input className="input" type="number" min="1" max="12" placeholder="Course default" value={f.installments} onChange={(e) => setF({ ...f, installments: e.target.value })} /></Field>
        {user.role === 'admin' && <Field label="Discount (Rs)"><input className="input" type="number" min="0" placeholder={String(Number(enrollment.discount) || 0)} value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>}
      </div>
    </Modal>
  );
}

function DropModal({ enrollment, onClose, onDrop }) {
  const [cancelUnpaid, setCancelUnpaid] = useState(true);
  return (
    <Modal title={`Drop from ${enrollment.course_name}`} onClose={onClose} footer={<button className="btn-danger" onClick={() => onDrop(cancelUnpaid)}>Drop student</button>}>
      <label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={cancelUnpaid} onChange={(e) => setCancelUnpaid(e.target.checked)} /> Also cancel the unpaid instalments of this course. Part-paid ones stay as they are.</label>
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
  const [idc, setIdc] = useState(false);
  const [vch, setVch] = useState(null);
  const [edit, setEdit] = useState(false);
  const [charge, setCharge] = useState(false);
  const [plan, setPlan] = useState(null);
  const [drop, setDrop] = useState(null);
  const [dueFor, setDueFor] = useState(null);
  if (loading) return <Loading />;
  if (!r?.data) return <p>Student not found.</p>;
  const { student: s, enrollments, invoices, payments, attendance, certificates } = r.data;
  const setEnr = async (e, status, cancel_unpaid) => {
    try {
      const x = await patch(`/enrollments/${e.id}`, { status, cancel_unpaid });
      if (x.data?.part_paid) toast(`${x.data.part_paid} part-paid invoice(s) still show a balance.`);
      setDrop(null); reload();
    } catch (x) { toast.error(errMsg(x)); }
  };
  const hasPlan = (e) => invoices.some((i) => i.enrollment_id === e.id && i.status !== 'cancelled');
  const reset = async () => {
    if (!confirm('Generate a new temporary password for this student?')) return;
    try { const x = await post(`/students/${id}/reset-password`); setCreds({ username: s.student_no.toLowerCase(), password: x.data.password }); } catch (e) { toast.error(errMsg(e)); }
  };
  const cancel = async (i) => {
    if (!confirm(`Cancel invoice ${i.invoice_no}? This cannot be undone.`)) return;
    try { await post(`/invoices/${i.id}/cancel`); toast.success('Invoice cancelled'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const due = invoices.filter((i) => ['unpaid', 'partial'].includes(i.status)).reduce((t, i) => t + Number(i.amount) - Number(i.discount) - Number(i.paid), 0);
  return (
    <>
      {idc && <IdCard student={s} enrollments={enrollments} onClose={() => setIdc(false)} />}
      {vch && <VoucherModal id={vch} onClose={() => setVch(null)} />}
      <PageHeader title={s.full_name} subtitle={`${s.student_no} · ${s.phone || ''} ${s.email ? '· ' + s.email : ''}`}
        actions={<><Link to="/app/students" className="btn-ghost">← Students</Link><button className="btn-ghost" onClick={() => setIdc(true)}>ID card</button><WhatsAppLink phone={s.phone} text={`Assalam o Alaikum ${s.full_name}, `} className="btn-ghost" />{user.role !== 'receptionist' && <button className="btn-ghost" onClick={() => setEnroll(true)}>Enrol in course</button>}{user.role !== 'receptionist' && <button className="btn-ghost" onClick={() => setCharge(true)}>Add charge</button>}{user.role === 'admin' && <button className="btn-ghost" onClick={() => setEdit(true)}>Edit</button>}{user.role === 'admin' && <button className="btn-ghost" onClick={reset}>Reset password</button>}</>} />
      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <div className="card p-4 text-sm"><div className="text-xs font-semibold uppercase text-slate-500">Profile</div>Father: {s.father_name || '—'}<br />CNIC: {s.cnic || '—'}<br />City: {s.city || '—'}<br />Joined: {dt(s.joined_on)} · <Badge>{s.status}</Badge></div>
        <div className="card p-4"><div className="text-xs font-semibold uppercase text-slate-500">Balance due</div><div className={`text-2xl font-bold ${due > 0 ? 'text-red-600' : 'text-emerald-700'}`}>{money(due)}</div></div>
        <div className="card p-4 text-sm"><div className="text-xs font-semibold uppercase text-slate-500">Certificates</div>{certificates.length ? certificates.map((c) => <div key={c.id}>{c.course_name} — {c.cert_no}{c.revoked ? ' (revoked)' : ''}</div>) : 'None yet'}</div>
      </div>

      <h3 className="mb-2 font-bold">Enrolments</h3>
      <Table head={['Course', 'Batch', 'Enrolled', 'Status', '']} empty={enrollments.length ? null : 'Not enrolled.'}>
        {enrollments.map((e) => (
          <tr key={e.id}><td className="td font-medium">{e.course_name}</td><td className="td">{e.batch_name}{e.schedule ? ` · ${e.schedule}` : ''}</td><td className="td">{dt(e.enrolled_on)}</td><td className="td"><Badge>{e.status}</Badge></td>
            <td className="td whitespace-nowrap text-right">{user.role !== 'receptionist' && e.status === 'active' && !hasPlan(e) && <button className="btn-primary mr-2 !py-1" onClick={() => setPlan(e)}>Create instalments</button>}{user.role === 'admin' && <select className="input !w-32 !py-1" value={e.status} onChange={(x) => (x.target.value === 'dropped' ? setDrop(e) : setEnr(e, x.target.value))}><option>active</option><option>completed</option><option>dropped</option></select>}</td></tr>
        ))}
      </Table>

      <h3 className="mb-2 mt-5 font-bold">Fee invoices</h3>
      <Table head={['Invoice', 'Title', 'Due', 'Amount', 'Paid', 'Status', '']} empty={invoices.length ? null : 'No invoices.'}>
        {invoices.map((i) => (
          <tr key={i.id}><td className="td text-slate-500">{i.invoice_no}</td><td className="td">{i.title}</td><td className="td">{dt(i.due_date)}</td><td className="td">{money(Number(i.amount) - Number(i.discount))}</td><td className="td">{money(i.paid)}</td><td className="td"><Badge>{i.status}</Badge></td>
            <td className="td text-right">{['unpaid', 'partial'].includes(i.status) && <button className="btn-primary !py-1" onClick={() => setPay({ ...i, student_name: s.full_name, student_no: s.student_no, balance: Number(i.amount) - Number(i.discount) - Number(i.paid) })}>Collect</button>}{user.role !== 'receptionist' && ['unpaid', 'partial'].includes(i.status) && <button className="ml-2 text-xs text-slate-500 underline" onClick={() => setDueFor(i)}>Date</button>}{user.role === 'admin' && i.status === 'unpaid' && Number(i.paid) === 0 && <button className="ml-2 text-xs text-red-600" onClick={() => cancel(i)}>Cancel</button>}</td></tr>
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

      {plan && <PlanModal enrollment={plan} onClose={() => setPlan(null)} onDone={() => { setPlan(null); reload(); }} />}
      {drop && <DropModal enrollment={drop} onClose={() => setDrop(null)} onDrop={(cancel) => setEnr(drop, 'dropped', cancel)} />}
      {dueFor && <DueDateModal invoice={dueFor} onClose={() => setDueFor(null)} onDone={() => { setDueFor(null); reload(); }} />}
      {edit && <StudentForm student={s} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload(); }} />}
      {charge && <ChargeModal studentId={id} onClose={() => setCharge(false)} onDone={() => { setCharge(false); reload(); }} />}
      {enroll && <EnrollModal studentId={id} onClose={() => setEnroll(false)} onDone={() => { setEnroll(false); reload(); }} />}
      {pay && <PayModal invoice={pay} onClose={() => setPay(null)} onDone={(pid) => { setPay(null); reload(); setRec(pid); }} />}
      {rec && <PaymentReceiptModal id={rec} onClose={() => setRec(null)} />}
      <CredentialsModal creds={creds} onClose={() => setCreds(null)} title="New temporary password" />
    </>
  );
}
