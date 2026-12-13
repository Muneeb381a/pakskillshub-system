import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { errMsg, get, put } from '../../api.js';
import { Field, Loading, PageHeader, Spinner, Stat, Table, dt, money, todayStr, useLoad } from '../../components/ui.jsx';
import { ArrowDownCircle, ArrowUpCircle, Banknote, Scale } from 'lucide-react';

export default function CashClosing() {
  const [day, setDay] = useState(todayStr());
  const [r, loading, reload] = useLoad(() => get('/closings', { day }), [day]);
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const d = r?.data;
  useEffect(() => { if (d) { setCounted(d.saved ? String(d.saved.counted) : ''); setNote(d.saved?.note || ''); } }, [d]);
  if (loading || !d) return <Loading />;
  const expected = d.live.expected;
  const diff = counted === '' ? null : Math.round((Number(counted) - expected) * 100) / 100;
  const close = async () => {
    setBusy(true);
    try { await put('/closings', { day, counted: Number(counted), note }); toast.success('Day closed'); reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Daily cash closing" subtitle="Count the drawer at the end of the day and compare it with what the system expects. Only cash payments are counted." />
      <div className="mb-4 flex items-center gap-2"><input type="date" className="input !w-44" max={todayStr()} value={day} onChange={(e) => setDay(e.target.value)} />{d.saved && <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">Closed by {d.saved.closed_by}</span>}</div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Opening cash" value={money(d.live.opening)} sub="Last counted amount" icon={Banknote} tone="sky" />
        <Stat label="Cash in" value={money(d.live.cash_in)} sub="Fees + other income" icon={ArrowDownCircle} />
        <Stat label="Cash out" value={money(d.live.cash_out)} sub="Expenses + salaries" icon={ArrowUpCircle} tone="amber" />
        <Stat label="Should be in drawer" value={money(expected)} icon={Scale} />
      </div>
      <div className="card mb-6 max-w-xl space-y-3 p-5">
        <Field label="Cash actually counted (Rs)"><input className="input" type="number" min="0" value={counted} onChange={(e) => setCounted(e.target.value)} /></Field>
        {diff !== null && <div className={`rounded-lg p-3 text-sm font-semibold ${diff === 0 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800'}`}>{diff === 0 ? 'Cash matches exactly.' : diff > 0 ? `Excess of ${money(diff)}` : `Short by ${money(-diff)}`}</div>}
        <Field label="Note (explain any difference)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <button className="btn-primary" disabled={busy || counted === ''} onClick={close}>{busy && <Spinner />} {d.saved ? 'Update closing' : 'Close the day'}</button>
      </div>
      <h3 className="mb-2 font-bold">Recent closings</h3>
      <Table head={['Date', 'Opening', 'In', 'Out', 'Counted', 'Difference', 'By']} empty={d.history.length ? null : 'No closings yet.'}>
        {d.history.map((h) => <tr key={h.day}><td className="td font-medium">{dt(h.day)}</td><td className="td">{money(h.opening)}</td><td className="td">{money(h.cash_in)}</td><td className="td">{money(h.cash_out)}</td><td className="td">{money(h.counted)}</td><td className={`td font-semibold ${h.difference ? 'text-red-600' : 'text-emerald-700'}`}>{h.difference ? money(h.difference) : 'OK'}</td><td className="td">{h.closed_by}</td></tr>)}
      </Table>
    </>
  );
}
