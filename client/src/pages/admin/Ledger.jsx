import { useState } from 'react';
import toast from 'react-hot-toast';
import { del, get, post, put, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { ExportButton } from '../../components/tools.jsx';
import { Field, Loading, Modal, PageHeader, Spinner, Stat, Table, day, dt, money, todayStr, useLoad } from '../../components/ui.jsx';

function Form({ kind, row, categories, onClose, onSaved }) {
  const exp = kind === 'expenses';
  const catKey = exp ? 'category' : 'source';
  const dateKey = exp ? 'expense_date' : 'income_date';
  const [f, setF] = useState({ [catKey]: '', title: '', amount: '', [dateKey]: todayStr(), method: 'cash', reference: '', note: '', ...row, [dateKey]: day(row?.[dateKey]) || todayStr() });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try { const body = { ...f, amount: Number(f.amount) }; await (row?.id ? put(`/${kind === 'expenses' ? 'expenses' : 'income'}/${row.id}`, body) : post(`/${kind === 'expenses' ? 'expenses' : 'income'}`, body)); toast.success('Saved'); onSaved(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`${row?.id ? 'Edit' : 'New'} ${exp ? 'expense' : 'income'}`} onClose={onClose} footer={<button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save</button>}>
      <datalist id="cats">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={exp ? 'Category' : 'Source'}><input className="input" list="cats" placeholder={exp ? 'Rent, Electricity, Internet…' : 'Workshop, Seminar…'} value={f[catKey]} onChange={set(catKey)} /></Field>
        <Field label="Title"><input className="input" value={f.title} onChange={set('title')} /></Field>
        <Field label="Amount (Rs)"><input className="input" type="number" min="1" value={f.amount} onChange={set('amount')} /></Field>
        <Field label="Date"><input className="input" type="date" value={f[dateKey]} onChange={set(dateKey)} /></Field>
        <Field label="Method"><select className="input" value={f.method} onChange={set('method')}>{['cash', 'bank', 'easypaisa', 'jazzcash', 'cheque', 'other'].map((m) => <option key={m}>{m}</option>)}</select></Field>
        {exp && <Field label="Reference"><input className="input" value={f.reference || ''} onChange={set('reference')} /></Field>}
      </div>
      <Field label="Note" className="mt-3"><input className="input" value={f.note || ''} onChange={set('note')} /></Field>
    </Modal>
  );
}

export default function Ledger() {
  const { user } = useAuth();
  const [kind, setKind] = useState('expenses');
  const [from, setFrom] = useState(`${todayStr().slice(0, 8)}01`);
  const [to, setTo] = useState(todayStr());
  const [r, loading, reload] = useLoad(() => get(`/${kind}`, { from, to }), [kind, from, to]);
  const [edit, setEdit] = useState(null);
  const exp = kind === 'expenses';
  const remove = async (x) => { if (!confirm('Delete this record?')) return; try { await del(`/${kind}/${x.id}`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Expenses & income" actions={<><ExportButton type={exp ? 'expenses' : 'income'} params={{ from, to }} /><button className="btn-primary" onClick={() => setEdit({})}>+ Add {exp ? 'expense' : 'income'}</button></>} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className={exp ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setKind('expenses')}>Expenses</button>
        <button className={!exp ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setKind('income')}>Other income</button>
        <input type="date" className="input !w-40" value={from} onChange={(e) => setFrom(e.target.value)} /> <span className="text-slate-400">to</span>
        <input type="date" className="input !w-40" value={to} onChange={(e) => setTo(e.target.value)} />
      </div>
      <div className="mb-3 max-w-xs"><Stat label={`Total ${exp ? 'expenses' : 'income'}`} value={money(r?.total_amount)} tone={exp ? 'amber' : 'green'} /></div>
      {loading ? <Loading /> : (
        <Table head={['Date', exp ? 'Category' : 'Source', 'Title', 'Amount', 'Method', '']} empty={r?.data?.length ? null : 'No records in this period.'}>
          {(r?.data || []).map((x) => (
            <tr key={x.id}><td className="td">{dt(x.expense_date || x.income_date)}</td><td className="td">{x.category || x.source}</td><td className="td font-medium">{x.title}</td><td className="td">{money(x.amount)}</td><td className="td capitalize">{x.method}</td>
              <td className="td whitespace-nowrap text-right"><button className="btn-ghost !py-1" onClick={() => setEdit(x)}>Edit</button>{user.role === 'admin' && <button className="ml-1 text-xs text-red-600" onClick={() => remove(x)}>Delete</button>}</td></tr>
          ))}
        </Table>
      )}
      {edit && <Form kind={kind} row={edit.id ? edit : null} categories={r?.categories || []} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); }} />}
    </>
  );
}
