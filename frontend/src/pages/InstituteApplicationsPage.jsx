import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardList, Search, Plus, CheckCircle2, XCircle, Phone, Mail, FileText, Copy, Receipt, UserCheck, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import ApplicationForm from '../components/institute/ApplicationForm';
import { PageLoader } from '../components/ui/Spinner';
import { INPUT_CLS, SELECT_CLS } from '../components/ui/Input';
import {
  getApplications, createApplication, approveApplication, rejectApplication,
  getCourses, getBatches, unwrap, errMsg,
} from '../api/institute';

const pkr = (n) => `PKR ${Math.round(Number(n || 0)).toLocaleString('en-PK')}`;
const fmt = (d) => (d ? new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const BADGE = {
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  rejected: 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
  withdrawn: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
};
const METHOD = { bank: 'Bank transfer', easypaisa: 'EasyPaisa', jazzcash: 'JazzCash', pay_at_campus: 'Pay at campus' };
const lbl = 'block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5';

function Info({ label, value }) {
  return (
    <div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-sm text-slate-800 dark:text-slate-200 break-words">{value || '—'}</p></div>
  );
}

// ── Approve (enrol) ──────────────────────────────────────────────────────────
function ApproveModal({ app, onClose, onDone }) {
  const [batches, setBatches] = useState(null);
  const [batchId, setBatchId] = useState(app.batch_id || '');
  const hasPayment = Number(app.payment_amount) > 0;
  const [confirmPay, setConfirmPay] = useState(false);
  const [amount, setAmount] = useState(hasPayment ? app.payment_amount : '');
  const [override, setOverride] = useState(false);
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getBatches({ course_id: app.course_id }).then(r => setBatches((unwrap(r) || []).filter(b => b.status === 'active'))).catch(() => setBatches([]));
  }, [app.course_id]);

  async function submit(e) {
    e.preventDefault();
    if (!batchId) return toast.error('Choose a batch');
    setBusy(true);
    try {
      const r = await approveApplication(app.id, { batch_id: batchId, confirm_payment: confirmPay, payment_amount: confirmPay ? Number(amount) : undefined, override_capacity: override });
      onDone(unwrap(r));
    } catch (ex) {
      if (ex?.response?.data?.code === 'BATCH_FULL') setFull(true);
      toast.error(errMsg(ex));
    } finally { setBusy(false); }
  }

  const first = Number(app.registration_fee) + Number(app.fee) / (app.installments || 1);
  return (
    <Modal isOpen onClose={onClose} title={`Admit ${app.full_name}`} size="md">
      <form onSubmit={submit} className="p-6 space-y-5">
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 p-4 text-sm space-y-1">
          <p className="font-semibold text-slate-800 dark:text-slate-100">{app.course_name}</p>
          <p className="text-slate-500">Fee {pkr(app.fee)} + registration {pkr(app.registration_fee)} · {app.installments} installment{app.installments > 1 ? 's' : ''}</p>
          <p className="text-slate-500">Invoices created on approval; first one is {pkr(first)}.</p>
        </div>
        <div>
          <label className={lbl}>Enrol in batch *</label>
          {!batches ? <p className="text-sm text-slate-400">Loading…</p> : batches.length === 0
            ? <p className="text-sm text-rose-600">No active batch for this course. <Link to="/institute/courses" className="underline">Create a batch first.</Link></p>
            : <select required className={SELECT_CLS} value={batchId} onChange={e => { setBatchId(e.target.value); setFull(false); setOverride(false); }}>
              <option value="">Select a batch…</option>
              {batches.map(b => <option key={b.id} value={b.id}>{b.name} — {b.enrolled}/{b.capacity} seats{b.start_date ? ` · starts ${String(b.start_date).slice(0, 10)}` : ''}</option>)}
            </select>}
          {full && <label className="mt-2 flex items-center gap-2 text-sm text-rose-600"><input type="checkbox" checked={override} onChange={e => setOverride(e.target.checked)} />This batch is full — admit anyway</label>}
        </div>
        {hasPayment && (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/60 dark:bg-emerald-950/20 p-4 space-y-3">
            <p className="text-sm text-slate-700 dark:text-slate-300">Applicant says they paid <b>{pkr(app.payment_amount)}</b> via <b>{METHOD[app.payment_method] || '—'}</b>{app.payment_ref ? <> (ref <b>{app.payment_ref}</b>)</> : null}.
              {app.payment_proof_url && <> <a href={app.payment_proof_url} target="_blank" rel="noreferrer" className="text-indigo-600 underline">View receipt</a></>}</p>
            <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200"><input type="checkbox" checked={confirmPay} onChange={e => setConfirmPay(e.target.checked)} className="w-4 h-4" />I checked the account — record this payment</label>
            {confirmPay && <div><label className={lbl}>Amount received (PKR)</label><input type="number" min="1" required className={INPUT_CLS} value={amount} onChange={e => setAmount(e.target.value)} /></div>}
          </div>
        )}
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" icon={CheckCircle2} loading={busy}>Confirm admission</Button></div>
      </form>
    </Modal>
  );
}

function ResultModal({ result, onClose }) {
  const c = result.credentials;
  const copy = async () => { try { await navigator.clipboard.writeText(`Username: ${c.username}\nPassword: ${c.temp_password}`); toast.success('Copied'); } catch { toast.error('Copy failed'); } };
  return (
    <Modal isOpen onClose={onClose} title="Student admitted" size="md">
      <div className="p-6 space-y-5">
        <div className="flex items-center gap-3"><span className="w-11 h-11 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center"><UserCheck size={22} /></span>
          <div><p className="font-bold text-slate-800 dark:text-white">{result.student.name}</p><p className="text-xs text-slate-500">{result.student.admission_number} · Roll {result.student.roll_number} · {result.batch.name}</p></div></div>
        <div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 p-4 text-sm">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">Student portal login — share it once</p>
          <p>Username: <b className="font-mono">{c.username}</b></p>
          <p>Password: <b className="font-mono">{c.temp_password}</b></p>
          <p className="text-xs text-slate-400 mt-1.5">{c.emailed ? 'Also emailed to the student.' : 'Not emailed — please share it yourself. They must change it at first login.'}</p>
          <Button variant="secondary" size="sm" icon={Copy} className="mt-3" onClick={copy}>Copy login</Button>
        </div>
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 mb-2">Fee invoices</p>
          <ul className="text-sm divide-y divide-slate-100 dark:divide-slate-700">
            {result.invoices.map(i => (
              <li key={i.id} className="py-2 flex items-center justify-between gap-3"><span className="text-slate-600 dark:text-slate-300">{i.invoice_no}{i.billing_month ? ` · ${i.billing_month}` : ' · registration + 1st'}</span>
                <span className="font-semibold text-slate-800 dark:text-slate-100">{pkr(i.total_amount)} <span className={`ml-1 text-[11px] rounded-full px-2 py-0.5 ${i.status === 'paid' ? 'bg-emerald-100 text-emerald-700' : i.status === 'partial' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>{i.status}</span></span></li>))}
          </ul>
          {result.receipts.length > 0 && <p className="text-xs text-emerald-600 mt-2 inline-flex items-center gap-1"><Receipt size={12} />Receipt {result.receipts.map(r => r.receipt_no).join(', ')} recorded.</p>}
        </div>
        <div className="flex justify-between gap-2">
          <Link to={`/fees/student/${result.student.id}`}><Button variant="secondary" icon={ExternalLink}>Open fee account</Button></Link>
          <Button onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}

function DetailModal({ app, onClose, onApprove, onReject }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  async function reject(e) {
    e.preventDefault(); setBusy(true);
    try { await rejectApplication(app.id, note); toast.success('Application rejected'); onReject(); } catch (ex) { toast.error(errMsg(ex)); } finally { setBusy(false); }
  }
  return (
    <Modal isOpen onClose={onClose} title={app.full_name} size="lg">
      <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 capitalize ${BADGE[app.status]}`}>{app.status}</span>
          <span className="text-xs font-mono text-slate-500">{app.tracking_code}</span>
          <span className="text-xs text-slate-400">Applied {fmt(app.created_at)}</span>
        </div>
        <div className="grid sm:grid-cols-3 gap-4">
          <Info label="Course" value={app.course_name} /><Info label="Preferred batch" value={app.batch_name} /><Info label="Fee" value={`${pkr(app.fee)} + ${pkr(app.registration_fee)}`} />
          <Info label="Father / guardian" value={app.father_name} /><Info label="Gender" value={app.gender} /><Info label="Date of birth" value={app.date_of_birth && fmt(app.date_of_birth)} />
          <Info label="CNIC / B-Form" value={app.cnic} /><Info label="Education" value={app.education} /><Info label="Occupation" value={app.occupation} />
          <Info label="City" value={app.city} /><Info label="Heard about us" value={app.how_heard} /><Info label="Address" value={app.address} />
        </div>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
          <a href={`tel:${app.phone}`} className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300 hover:text-indigo-600"><Phone size={14} />{app.phone}</a>
          {app.whatsapp && <span className="text-slate-500">WhatsApp {app.whatsapp}</span>}
          {app.email && <span className="inline-flex items-center gap-1.5 text-slate-500"><Mail size={14} />{app.email}</span>}
        </div>
        {app.message && <div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 p-3.5 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line">{app.message}</div>}
        {app.payment_method && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 text-sm grid sm:grid-cols-4 gap-3">
            <Info label="Payment method" value={METHOD[app.payment_method]} /><Info label="Amount" value={app.payment_amount != null ? pkr(app.payment_amount) : '—'} /><Info label="Reference" value={app.payment_ref} />
            <div><p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">Receipt</p>
              {app.payment_proof_url ? <a href={app.payment_proof_url} target="_blank" rel="noreferrer" className="text-sm text-indigo-600 inline-flex items-center gap-1"><FileText size={13} />Open file</a> : <p className="text-sm text-slate-800 dark:text-slate-200">—</p>}</div>
          </div>)}
        {app.review_note && <p className="text-sm text-slate-600 dark:text-slate-300"><b>Review note:</b> {app.review_note}{app.reviewed_by ? ` — ${app.reviewed_by}` : ''}</p>}
        {app.student_id && <Link to={`/fees/student/${app.student_id}`} className="text-sm text-indigo-600 inline-flex items-center gap-1.5"><ExternalLink size={13} />Open student fee account</Link>}

        {app.status === 'pending' && (rejecting
          ? <form onSubmit={reject} className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-700">
            <label className={lbl}>Reason for rejection (applicant will see this)</label>
            <textarea required rows={3} className={INPUT_CLS} value={note} onChange={e => setNote(e.target.value)} maxLength={500} />
            <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={() => setRejecting(false)}>Back</Button><Button type="submit" variant="danger" loading={busy}>Reject application</Button></div>
          </form>
          : <div className="flex justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700">
            <Button variant="secondary" icon={XCircle} onClick={() => setRejecting(true)}>Reject</Button>
            <Button icon={CheckCircle2} onClick={onApprove}>Approve & enrol</Button>
          </div>)}
      </div>
    </Modal>
  );
}

export default function InstituteApplicationsPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'pending';
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [courses, setCourses] = useState([]);
  const [batches, setBatches] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [approving, setApproving] = useState(null);
  const [result, setResult] = useState(null);
  const [adding, setAdding] = useState(params.get('new') === '1');

  const load = useCallback(async () => {
    try {
      const r = await getApplications({ status: status || undefined, search: search || undefined });
      setRows(unwrap(r)); setTotal(r.total ?? 0);
    } catch (e) { toast.error(errMsg(e, 'Could not load applications')); setRows([]); }
  }, [status, search]);
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);
  useEffect(() => {
    getCourses().then(r => setCourses((unwrap(r) || []).filter(c => c.is_active))).catch(() => {});
    getBatches().then(r => setBatches((unwrap(r) || []).filter(b => b.status === 'active').map(b => ({ ...b, seats_left: Math.max(b.capacity - b.enrolled, 0) })))).catch(() => {});
  }, []);

  const open = rows?.find(r => r.id === openId);
  const closeAdd = () => { setAdding(false); if (params.get('new')) setParams(status ? { status } : {}); };
  const prefill = adding ? { full_name: params.get('name') || '', phone: params.get('phone') || '', email: params.get('email') || '', city: params.get('city') || '', course_id: params.get('course') || '' } : {};
  const tabs = [['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected'], ['', 'All']];

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        <PageHeader icon={ClipboardList} title="Admission applications" subtitle="Review online applications and enrol students" actions={<Button icon={Plus} onClick={() => setAdding(true)}>New admission</Button>} />
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {tabs.map(([v, l]) => (
              <button key={v} onClick={() => setParams(v ? { status: v } : { status: '' })} className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${status === v ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>{l}</button>))}
          </div>
          <div className="relative ml-auto w-full sm:w-72"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${INPUT_CLS} pl-9`} placeholder="Search name, phone, CNIC, tracking code" value={search} onChange={e => setSearch(e.target.value)} /></div>
        </div>

        {!rows ? <PageLoader /> : rows.length === 0
          ? <EmptyState icon={ClipboardList} title={status === 'pending' ? 'No pending applications' : 'Nothing here'} description="Applications submitted on your public admission page show up here." actionLabel="New admission" onAction={() => setAdding(true)} />
          : <>
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700">
              {rows.map(a => (
                <button key={a.id} onClick={() => setOpenId(a.id)} className="w-full text-left px-5 py-4 flex flex-wrap items-center gap-x-6 gap-y-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition">
                  <div className="min-w-0 flex-1 basis-56"><p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{a.full_name}</p><p className="text-xs text-slate-500 truncate">{a.phone} · {a.course_name}</p></div>
                  {a.payment_amount > 0 && <span className="text-xs font-semibold text-emerald-600 inline-flex items-center gap-1"><Receipt size={12} />{pkr(a.payment_amount)} paid</span>}
                  <span className="text-xs text-slate-400 w-24">{fmt(a.created_at)}</span>
                  <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 capitalize ${BADGE[a.status]}`}>{a.status}</span>
                </button>))}
            </div>
            <p className="text-xs text-slate-400">{rows.length} of {total}</p>
          </>}
      </div>

      {open && !approving && <DetailModal app={open} onClose={() => setOpenId(null)} onApprove={() => setApproving(open)} onReject={() => { setOpenId(null); load(); }} />}
      {approving && <ApproveModal app={approving} onClose={() => setApproving(null)} onDone={(r) => { setApproving(null); setOpenId(null); setResult(r); load(); }} />}
      {result && <ResultModal result={result} onClose={() => setResult(null)} />}
      {adding && (
        <Modal isOpen onClose={closeAdd} title="New admission (walk-in / phone)" size="xl">
          <div className="p-6 max-h-[78vh] overflow-y-auto">
            <ApplicationForm courses={courses} batches={batches} initial={prefill} submitLabel="Save application"
              onSubmit={async (payload) => { await createApplication(payload); toast.success('Application saved — review it to enrol the student'); closeAdd(); setParams({ status: 'pending' }); load(); }} />
          </div>
        </Modal>)}
    </Layout>
  );
}
