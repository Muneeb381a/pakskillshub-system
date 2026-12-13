import { useState } from 'react';
import toast from 'react-hot-toast';
import { get, patch, post, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Field, Loading, Modal, PageHeader, Print, Spinner, Stat, Table, dt, money, todayStr, useLoad } from '../../components/ui.jsx';

function Slip({ id, onClose }) {
  const [r, loading] = useLoad(() => get(`/payroll/${id}/slip`), [id]);
  const s = r?.data;
  return (
    <Modal title="Salary slip" onClose={onClose} wide>
      {loading ? <Loading /> : !s ? <p>Not found.</p> : (
        <Print>
          <div className="mx-auto max-w-lg rounded-lg border-2 border-slate-800 p-6 text-sm">
            <div className="text-center"><div className="text-lg font-extrabold">{s.institute.institute_name}</div><div className="text-xs text-slate-500">Salary slip — {s.month}</div></div>
            <div className="mt-4">Teacher: <b>{s.full_name}</b>{s.specialization ? ` (${s.specialization})` : ''}</div>
            <table className="mt-3 w-full"><tbody>
              <tr><td className="py-1">Basic salary</td><td className="text-right">{money(s.base)}</td></tr>
              <tr><td className="py-1">Bonus</td><td className="text-right">{money(s.bonus)}</td></tr>
              <tr><td className="py-1">Deductions</td><td className="text-right">− {money(s.deductions)}</td></tr>
              <tr className="border-t-2 border-slate-800 font-bold"><td className="py-1">Net payable</td><td className="text-right">{money(s.net)}</td></tr>
            </tbody></table>
            <div className="mt-3 text-xs text-slate-500">{s.status === 'paid' ? `Paid on ${dt(s.paid_on)} via ${s.method}` : 'Not yet paid'}{s.note ? ` · ${s.note}` : ''}</div>
            <div className="mt-8 text-right text-xs text-slate-500">Authorised signature ________</div>
          </div>
        </Print>
      )}
    </Modal>
  );
}

export default function Payroll() {
  const { user } = useAuth();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [r, loading, reload] = useLoad(() => get('/payroll', { month }), [month]);
  const [edit, setEdit] = useState(null);
  const [slip, setSlip] = useState(null);
  const [busy, setBusy] = useState(false);
  const generate = async () => {
    try { const x = await post('/payroll/generate', { month }); toast.success(x.created ? `${x.created} salary records created` : 'Already generated'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const save = async () => {
    setBusy(true);
    try { await patch(`/payroll/${edit.id}`, { base: Number(edit.base), bonus: Number(edit.bonus), deductions: Number(edit.deductions), note: edit.note }); setEdit(null); reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const pay = async (row) => {
    const method = prompt('Payment method (cash / bank / easypaisa / jazzcash / cheque):', 'bank'); if (!method) return;
    try { await post(`/payroll/${row.id}/pay`, { method: method.toLowerCase(), paid_on: todayStr() }); toast.success('Marked as paid'); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const unpay = async (row) => { if (!confirm('Mark this salary as unpaid again?')) return; try { await post(`/payroll/${row.id}/unpay`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  const t = r?.totals;
  return (
    <>
      <PageHeader title="Teacher salaries" actions={<><input type="month" className="input !w-44" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} /><button className="btn-primary" onClick={generate}>Generate payroll</button></>} />
      {t && <div className="mb-4 grid grid-cols-3 gap-3"><Stat label="Total" value={money(t.net)} /><Stat label="Paid" value={money(t.paid)} /><Stat label="Pending" value={money(t.pending)} tone="amber" /></div>}
      {loading ? <Loading /> : (
        <Table head={['Teacher', 'Basic', 'Bonus', 'Deductions', 'Net', 'Status', '']} empty={r?.data?.length ? null : 'No salary records for this month. Press “Generate payroll”.'}>
          {(r?.data || []).map((x) => (
            <tr key={x.id}><td className="td font-medium">{x.full_name}</td><td className="td">{money(x.base)}</td><td className="td">{money(x.bonus)}</td><td className="td">{money(x.deductions)}</td><td className="td font-semibold">{money(x.net)}</td>
              <td className="td"><Badge>{x.status}</Badge>{x.paid_on && <div className="text-xs text-slate-400">{dt(x.paid_on)}</div>}</td>
              <td className="td whitespace-nowrap text-right">
                {x.status !== 'paid' && <><button className="btn-ghost !py-1" onClick={() => setEdit({ ...x })}>Adjust</button><button className="btn-primary ml-1 !py-1" onClick={() => pay(x)}>Pay</button></>}
                <button className="btn-ghost ml-1 !py-1" onClick={() => setSlip(x.id)}>Slip</button>
                {x.status === 'paid' && user.role === 'admin' && <button className="ml-1 text-xs text-red-600" onClick={() => unpay(x)}>Undo</button>}</td></tr>
          ))}
        </Table>
      )}
      {edit && (
        <Modal title={`Adjust — ${edit.full_name}`} onClose={() => setEdit(null)} footer={<button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save</button>}>
          <div className="grid gap-3 sm:grid-cols-3">
            {['base', 'bonus', 'deductions'].map((k) => <Field key={k} label={k[0].toUpperCase() + k.slice(1)}><input className="input" type="number" min="0" value={edit[k]} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} /></Field>)}
          </div>
          <Field label="Note" className="mt-3"><input className="input" value={edit.note || ''} onChange={(e) => setEdit({ ...edit, note: e.target.value })} /></Field>
          <p className="mt-3 text-sm text-slate-600">Net: <b>{money(Number(edit.base) + Number(edit.bonus) - Number(edit.deductions))}</b></p>
        </Modal>
      )}
      {slip && <Slip id={slip} onClose={() => setSlip(null)} />}
    </>
  );
}
