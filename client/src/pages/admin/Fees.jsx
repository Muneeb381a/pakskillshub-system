import { useState } from 'react';
import toast from 'react-hot-toast';
import { get, patch, post, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { ExportButton, Logo, useInfo } from '../../components/tools.jsx';
import { Badge, Field, Loading, Modal, PageHeader, Print, Spinner, Stat, Table, dt, money, todayStr, useLoad } from '../../components/ui.jsx';

const METHODS = ['cash', 'bank', 'easypaisa', 'jazzcash', 'cheque', 'other'];

export function VoucherModal({ id, onClose }) {
  const [r, loading] = useLoad(() => get(`/invoices/${id}/voucher`), [id]);
  const v = r?.data;
  const accounts = (v?.institute.payment_accounts || '').split('\n').filter(Boolean);
  const copy = (label) => (
    <div className="rounded-lg border-2 border-slate-800 p-5 text-sm">
      <div className="flex items-center gap-3 border-b border-slate-300 pb-3"><Logo className="h-10 w-auto" />
        <div className="flex-1 text-center"><div className="text-base font-extrabold">{v.institute.institute_name}</div><div className="text-xs text-slate-500">{v.institute.institute_city} · {v.institute.institute_phone}</div></div>
        <span className="rounded bg-slate-900 px-2 py-0.5 text-[10px] font-bold tracking-widest text-white">FEE VOUCHER — {label}</span></div>
      <div className="mt-3 grid grid-cols-2 gap-y-1"><div>Voucher no: <b>{v.invoice.invoice_no}</b></div><div className="text-right">Due date: <b>{dt(v.invoice.due_date)}</b></div>
        <div>Student: <b>{v.invoice.full_name}</b></div><div className="text-right">ID: <b>{v.invoice.student_no}</b></div>
        {v.enrollment && <div className="col-span-2">Course: <b>{v.enrollment.course_name}</b> · {v.enrollment.batch_name}</div>}
        <div className="col-span-2">For: <b>{v.invoice.title}</b></div></div>
      <div className="my-3 grid grid-cols-3 rounded bg-slate-100 p-2 text-center text-xs"><div>Amount<br /><b>{money(Number(v.invoice.amount) - Number(v.invoice.discount))}</b></div><div>Paid<br /><b>{money(v.invoice.paid)}</b></div><div>Payable<br /><b className="text-base">{money(v.invoice.balance)}</b></div></div>
      {accounts.length > 0 && <div className="text-xs"><b>Pay to:</b><ul className="ml-4 list-disc">{accounts.map((a, n) => <li key={n}>{a}</li>)}</ul></div>}
      {v.institute.payment_note && <div className="mt-1 text-xs text-slate-500">{v.institute.payment_note}</div>}
      <div className="mt-6 flex justify-between text-xs text-slate-500"><span>Stamp &amp; signature ________</span><span>Date ________</span></div>
    </div>
  );
  return (
    <Modal title="Fee voucher" onClose={onClose} wide>
      {loading ? <Loading /> : !v ? <p>Not found.</p> : <Print><div className="mx-auto max-w-xl space-y-4">{copy('STUDENT COPY')}{copy('OFFICE COPY')}</div></Print>}
    </Modal>
  );
}

export function DueDateModal({ invoice, onClose, onDone }) {
  const [due, setDue] = useState(invoice.due_date ? new Date(invoice.due_date).toLocaleDateString('en-CA') : '');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try { await patch(`/invoices/${invoice.id}/due-date`, { due_date: due }); toast.success('Due date changed'); onDone(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Change due date" onClose={onClose} footer={<button className="btn-primary" disabled={busy || !due} onClick={save}>{busy && <Spinner />} Save</button>}>
      <p className="mb-3 text-sm text-slate-600">{invoice.invoice_no} · {invoice.title}</p>
      <Field label="New due date"><input className="input" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></Field>
    </Modal>
  );
}

export function PayModal({ invoice, onClose, onDone }) {
  const [f, setF] = useState({ amount: invoice.balance, method: 'cash', reference: '', paid_on: todayStr(), note: '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try { const r = await post('/payments', { invoice_id: invoice.id, ...f, amount: Number(f.amount) }); toast.success('Payment recorded'); onDone(r.data.payment_id); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Collect payment — ${invoice.student_name || ''}`} onClose={onClose} footer={<button className="btn-primary" disabled={busy || !(Number(f.amount) > 0)} onClick={save}>{busy && <Spinner />} Record payment</button>}>
      <p className="mb-3 text-sm text-slate-600">{invoice.invoice_no} · {invoice.title} · balance <b>{money(invoice.balance)}</b></p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Amount (Rs)"><input className="input" type="number" min="1" value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Method"><select className="input" value={f.method} onChange={set('method')}>{METHODS.map((m) => <option key={m} value={m}>{m}</option>)}</select></Field>
        <Field label="Date"><input className="input" type="date" max={todayStr()} value={f.paid_on} onChange={set('paid_on')} /></Field>
        <Field label="Reference / transaction ID"><input className="input" value={f.reference} onChange={set('reference')} /></Field>
      </div>
      <Field label="Note" className="mt-3"><input className="input" value={f.note} onChange={set('note')} /></Field>
    </Modal>
  );
}

export function PaymentReceiptModal({ id, onClose }) {
  const [r, loading] = useLoad(() => get(`/payments/${id}`), [id]);
  const p = r?.data;
  return (
    <Modal title="Fee receipt" onClose={onClose} wide>
      {loading ? <Loading /> : !p ? <p>Receipt not found.</p> : (
        <Print>
          <div className="mx-auto max-w-xl rounded-lg border-2 border-slate-800 p-6 text-sm">
            <div className="flex justify-center"><Logo className="mb-2 h-12 w-auto" /></div>
            <div className="text-center"><div className="text-lg font-extrabold">{p.institute.institute_name}</div><div className="text-xs text-slate-500">{p.institute.institute_city} · {p.institute.institute_phone}</div>
              <div className="mt-2 inline-block rounded bg-slate-900 px-3 py-0.5 text-xs font-bold tracking-widest text-white">FEE RECEIPT{p.is_void ? ' — VOID' : ''}</div></div>
            <div className="mt-4 grid grid-cols-2 gap-y-1"><div>Receipt no: <b>{p.receipt_no}</b></div><div className="text-right">Date: <b>{dt(p.paid_on)}</b></div>
              <div>Student: <b>{p.student_name}</b></div><div className="text-right">ID: <b>{p.student_no}</b></div>
              {p.father_name && <div>Father: <b>{p.father_name}</b></div>}<div className="col-span-2">For: <b>{p.invoice_title}</b> ({p.invoice_no})</div></div>
            <div className="my-4 rounded bg-slate-100 p-3 text-center"><div className="text-xs text-slate-500">Amount received</div><div className="text-2xl font-extrabold">{money(p.amount)}</div><div className="text-xs capitalize text-slate-500">via {p.method}{p.reference ? ` · ref ${p.reference}` : ''}</div></div>
            <div className="grid grid-cols-3 text-center text-xs"><div>Invoice<br /><b>{money(Number(p.invoice_amount) - Number(p.invoice_discount))}</b></div><div>Paid so far<br /><b>{money(p.invoice_paid)}</b></div><div>Balance<br /><b>{money(Number(p.invoice_amount) - Number(p.invoice_discount) - Number(p.invoice_paid))}</b></div></div>
            <div className="mt-8 flex justify-between text-xs text-slate-500"><span>Received by: {p.received_by}</span><span>Authorised signature ________</span></div>
          </div>
        </Print>
      )}
    </Modal>
  );
}

export default function Fees() {
  const { user } = useAuth();
  const [tab, setTab] = useState('open');
  const [search, setSearch] = useState('');
  const [inv, li, reloadI] = useLoad(() => get('/invoices', { status: tab === 'overdue' ? undefined : tab, overdue: tab === 'overdue' ? 'true' : undefined, search: search || undefined }), [tab, search]);
  const [pay, lp, reloadP] = useLoad(() => (tab === 'payments' ? get('/payments', { search: search || undefined }) : null), [tab, search]);
  const [payFor, setPayFor] = useState(null);
  const [rec, setRec] = useState(null);
  const [voidFor, setVoidFor] = useState(null);
  const [vch, setVch] = useState(null);
  const [dueFor, setDueFor] = useState(null);
  const [reason, setReason] = useState('');
  const reload = () => { reloadI(); reloadP(); };
  const doVoid = async () => {
    try { await post(`/payments/${voidFor}/void`, { reason }); toast.success('Payment voided'); setVoidFor(null); setReason(''); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const discount = async (i) => {
    const v = prompt(`New discount for ${i.invoice_no} (Rs):`, i.discount); if (v === null) return;
    try { await patch(`/invoices/${i.id}`, { discount: Number(v) }); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const tabs = [['open', 'Open'], ['overdue', 'Overdue'], ['paid', 'Paid'], ['payments', 'Payments / receipts']];
  return (
    <>
      <PageHeader title="Fees & receipts" />
      <div className="mb-3 flex flex-wrap gap-2">
        {tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} className={tab === k ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{l}</button>)}
        <input className="input !w-56" placeholder="Search student / invoice / receipt" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ExportButton type={tab === 'payments' ? 'payments' : 'invoices'} />
      </div>
      {tab !== 'payments' ? (li ? <Loading /> : (
        <>
          {tab !== 'paid' && <div className="mb-3 max-w-xs"><Stat label="Total due (filtered)" value={money(inv?.total_due)} tone="red" /></div>}
          <Table head={['Invoice', 'Student', 'For', 'Due', 'Total', 'Paid', 'Balance', 'Status', '']} empty={inv?.data?.length ? null : 'No invoices.'}>
            {(inv?.data || []).map((i) => (
              <tr key={i.id}><td className="td text-slate-500">{i.invoice_no}</td><td className="td font-medium">{i.student_name}<div className="text-xs text-slate-400">{i.student_no}</div></td><td className="td">{i.title}</td>
                <td className={`td ${i.is_overdue ? 'font-semibold text-red-600' : ''}`}>{dt(i.due_date)}</td><td className="td">{money(Number(i.amount) - Number(i.discount))}</td><td className="td">{money(i.paid)}</td><td className="td">{money(i.balance)}</td><td className="td"><Badge>{i.status}</Badge></td>
                <td className="td whitespace-nowrap text-right">{['unpaid', 'partial'].includes(i.status) && <button className="btn-primary !py-1" onClick={() => setPayFor(i)}>Collect</button>}{i.status !== 'cancelled' && <button className="ml-1 text-xs text-brand-700 underline" onClick={() => setVch(i.id)}>Voucher</button>}{['unpaid', 'partial'].includes(i.status) && <button className="ml-1 text-xs text-slate-500 underline" onClick={() => setDueFor(i)}>Date</button>}{user.role === 'admin' && i.status !== 'cancelled' && <button className="ml-1 text-xs text-slate-500 underline" onClick={() => discount(i)}>Discount</button>}</td></tr>
            ))}
          </Table>
        </>
      )) : (lp ? <Loading /> : (
        <>
          <div className="mb-3 max-w-xs"><Stat label="Total received (filtered)" value={money(pay?.total_amount)} /></div>
          <Table head={['Receipt', 'Date', 'Student', 'Invoice', 'Amount', 'Method', 'By', '']} empty={pay?.data?.length ? null : 'No payments.'}>
            {(pay?.data || []).map((p) => (
              <tr key={p.id} className={p.is_void ? 'text-slate-400 line-through' : ''}><td className="td">{p.receipt_no}</td><td className="td">{dt(p.paid_on)}</td><td className="td font-medium">{p.student_name}</td><td className="td">{p.invoice_no}</td><td className="td">{money(p.amount)}</td><td className="td capitalize">{p.method}</td><td className="td">{p.received_by}</td>
                <td className="td whitespace-nowrap text-right"><button className="btn-ghost !py-1" onClick={() => setRec(p.id)}>Receipt</button>{user.role === 'admin' && !p.is_void && <button className="ml-1 text-xs text-red-600" onClick={() => setVoidFor(p.id)}>Void</button>}</td></tr>
            ))}
          </Table>
        </>
      ))}
      {payFor && <PayModal invoice={payFor} onClose={() => setPayFor(null)} onDone={(pid) => { setPayFor(null); reload(); setRec(pid); }} />}
      {rec && <PaymentReceiptModal id={rec} onClose={() => setRec(null)} />}
      {vch && <VoucherModal id={vch} onClose={() => setVch(null)} />}
      {dueFor && <DueDateModal invoice={dueFor} onClose={() => setDueFor(null)} onDone={() => { setDueFor(null); reload(); }} />}
      {voidFor && <Modal title="Void payment" onClose={() => setVoidFor(null)} footer={<button className="btn-danger" disabled={!reason.trim()} onClick={doVoid}>Void payment</button>}>
        <Field label="Reason"><input className="input" value={reason} onChange={(e) => setReason(e.target.value)} /></Field></Modal>}
    </>
  );
}
