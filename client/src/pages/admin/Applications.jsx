import { useState } from 'react';
import toast from 'react-hot-toast';
import { get, post, errMsg } from '../../api.js';
import { Badge, CredentialsModal, Field, Loading, Modal, PageHeader, Spinner, Table, dt, money, useLoad } from '../../components/ui.jsx';
import { PaymentReceiptModal } from './Fees.jsx';
import { ExportButton } from '../../components/tools.jsx';
import { useAuth } from '../../auth.jsx';

function ReviewModal({ app, onClose, onDone }) {
  const { user } = useAuth();
  const canApprove = user.role !== 'receptionist';
  const [batches] = useLoad(() => get('/batches', { course_id: app.course_id }));
  const list = (batches?.data || []).filter((b) => b.status === 'active');
  const [f, setF] = useState({ batch_id: app.batch_id || '', discount: 0, installments: '', confirm_payment: false, payment_amount: app.payment_amount || '', note: '', override_capacity: false });
  const [reject, setReject] = useState('');
  const [mode, setMode] = useState(canApprove ? 'approve' : 'reject');
  const [busy, setBusy] = useState(false);
  const [needOverride, setNeedOverride] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const approve = async () => {
    setBusy(true);
    try {
      const r = await post(`/applications/${app.id}/approve`, { ...f, batch_id: Number(f.batch_id), discount: Number(f.discount) || 0, payment_amount: Number(f.payment_amount) || 0 });
      onDone(r.data);
    } catch (e) {
      if (e.response?.data?.code === 'BATCH_FULL') setNeedOverride(true);
      toast.error(errMsg(e));
    } finally { setBusy(false); }
  };
  const doWait = async () => {
    setBusy(true);
    try { await post(`/applications/${app.id}/waitlist`, { note: reject }); toast.success('Moved to waiting list'); onDone(null); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const doReject = async () => {
    setBusy(true);
    try { await post(`/applications/${app.id}/reject`, { note: reject }); toast.success('Application rejected'); onDone(null); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };

  return (
    <Modal title={`${app.full_name} — ${app.course_name}`} onClose={onClose} wide>
      <div className="mb-4 grid gap-1 rounded-lg bg-slate-50 p-3 text-sm sm:grid-cols-2">
        <div>Phone: <b>{app.phone}</b></div><div>Email: <b>{app.email || '—'}</b></div>
        <div>Father: <b>{app.father_name || '—'}</b></div><div>CNIC: <b>{app.cnic || '—'}</b></div>
        <div>City: <b>{app.city || '—'}</b></div><div>Education: <b>{app.education || '—'}</b></div>
        <div>Course fee: <b>{money(app.fee)}</b> (reg. {money(app.registration_fee)}, {app.installments} instalments)</div>
        <div>Payment: <b>{app.payment_method?.replace(/_/g, ' ') || 'none'}</b>{app.payment_amount ? ` · ${money(app.payment_amount)}` : ''}{app.payment_ref ? ` · ref ${app.payment_ref}` : ''}</div>
        {app.promo_code && <div className="sm:col-span-2">Promo code: <b>{app.promo_code}</b>{app.promo_discount > 0 ? ` — saves ${money(app.promo_discount)} (applied automatically on approval)` : ' — not valid / expired'}</div>}
        {app.referred_by && <div>Referred by: <b>{app.referred_by}</b></div>}
        {app.message && <div className="sm:col-span-2">Message: {app.message}</div>}
      </div>
      <div className="mb-3 flex gap-2">
        {canApprove && <button className={mode === 'approve' ? 'btn-primary' : 'btn-ghost'} onClick={() => setMode('approve')}>Approve &amp; enrol</button>}
        <button className={mode === 'reject' ? 'btn-danger' : 'btn-ghost'} onClick={() => setMode('reject')}>Reject / waiting list</button>
      </div>
      {mode === 'approve' ? (
        <div className="space-y-3">
          {!batches ? <Loading /> : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Batch *"><select className="input" value={f.batch_id} onChange={set('batch_id')}><option value="">Select batch</option>{list.map((b) => <option key={b.id} value={b.id}>{b.label} — {b.schedule || 'no schedule'} ({b.enrolled}/{b.capacity})</option>)}</select></Field>
              <Field label="Instalments" hint="Leave empty for the course default."><input className="input" type="number" min="1" max="12" placeholder={String(app.installments)} value={f.installments} onChange={set('installments')} /></Field>
              {user.role === 'admin' && <Field label="Discount (Rs)"><input className="input" type="number" min="0" value={f.discount} onChange={set('discount')} /></Field>}
            </div>
          )}
          {!list.length && batches && <p className="text-sm text-amber-700">No active batch for this course yet. Create one in Courses &amp; Batches first.</p>}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.confirm_payment} onChange={set('confirm_payment')} /> I have verified the payment the applicant made</label>
          {f.confirm_payment && <Field label="Verified amount (Rs)"><input className="input" type="number" min="0" value={f.payment_amount} onChange={set('payment_amount')} /></Field>}
          {needOverride && <label className="flex items-center gap-2 rounded bg-amber-50 p-2 text-sm text-amber-800"><input type="checkbox" checked={f.override_capacity} onChange={set('override_capacity')} /> Batch is full — enrol anyway</label>}
          <Field label="Note (optional)"><input className="input" value={f.note} onChange={set('note')} /></Field>
          <div className="flex justify-end"><button className="btn-primary" disabled={busy || !f.batch_id} onClick={approve}>{busy && <Spinner />} Approve &amp; create student</button></div>
        </div>
      ) : (
        <div className="space-y-3">
          <Field label="Reason (shown to the applicant)"><textarea className="input" rows={3} value={reject} onChange={(e) => setReject(e.target.value)} /></Field>
          <div className="flex justify-end gap-2">{app.status === 'pending' && <button className="btn-ghost" disabled={busy} onClick={doWait}>Put on waiting list</button>}<button className="btn-danger" disabled={busy || !reject.trim()} onClick={doReject}>{busy && <Spinner />} Reject application</button></div>
        </div>
      )}
    </Modal>
  );
}

export default function Applications() {
  const [status, setStatus] = useState('pending');
  const [search, setSearch] = useState('');
  const [r, loading, reload] = useLoad(() => get('/applications', { status, search: search || undefined }), [status, search]);
  const [sel, setSel] = useState(null);
  const [result, setResult] = useState(null);
  const [receipt, setReceipt] = useState(null);

  return (
    <>
      <PageHeader title="Admission applications" subtitle="Review online applications, approve to create the student and fee plan."
        actions={<a className="btn-primary" href="/apply" target="_blank" rel="noreferrer">+ New admission form</a>} />
      <div className="mb-3 flex flex-wrap gap-2">
        {['pending', 'waitlist', 'approved', 'rejected', ''].map((s) => <button key={s} onClick={() => setStatus(s)} className={status === s ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{s === 'waitlist' ? 'waiting list' : s || 'All'}</button>)}
        <input className="input !w-56" placeholder="Search name, phone, code" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ExportButton type="applications" />
      </div>
      {loading ? <Loading /> : (
        <Table head={['Applicant', 'Course', 'Phone', 'Payment', 'Applied', 'Status', '']} empty={r?.data?.length ? null : 'No applications.'}>
          {(r?.data || []).map((a) => (
            <tr key={a.id}>
              <td className="td font-medium">{a.full_name}<div className="text-xs text-slate-400">{a.tracking_code}</div></td>
              <td className="td">{a.course_name}</td><td className="td">{a.phone}</td>
              <td className="td">{a.payment_amount ? `${money(a.payment_amount)} · ${a.payment_method?.replace(/_/g, ' ')}` : a.payment_method === 'pay_at_campus' ? 'At campus' : '—'}</td>
              <td className="td">{dt(a.created_at)}</td><td className="td"><Badge>{a.status}</Badge></td>
              <td className="td text-right">{['pending', 'waitlist'].includes(a.status) ? <button className="btn-primary !py-1" onClick={() => setSel(a)}>Review</button> : a.student_id ? <a className="text-sm text-brand-700 underline" href={`/app/students/${a.student_id}`}>Student</a> : null}</td>
            </tr>
          ))}
        </Table>
      )}
      {sel && <ReviewModal app={sel} onClose={() => setSel(null)} onDone={(res) => { setSel(null); reload(); if (res) setResult(res); }} />}
      {result && !receipt && (
        <>
          <CredentialsModal title={`Student created — ${result.student.student_no}`} creds={result.credentials} onClose={() => { if (result.receipts?.length) setReceipt(result.receipts[0].payment_id); setResult(null); }} />
        </>
      )}
      {receipt && <PaymentReceiptModal id={receipt} onClose={() => setReceipt(null)} />}
    </>
  );
}
