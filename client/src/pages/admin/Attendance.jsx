import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { get, put, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Empty, Loading, PageHeader, Spinner, Table, todayStr, useLoad } from '../../components/ui.jsx';

const OPTS = [['present', 'P', 'bg-emerald-600'], ['late', 'L', 'bg-amber-500'], ['absent', 'A', 'bg-red-600'], ['leave', 'Lv', 'bg-slate-500']];

export default function Attendance() {
  const { user } = useAuth();
  const [b] = useLoad(() => get('/batches'));
  const batches = (b?.data || []).filter((x) => x.status === 'active');
  const [batchId, setBatchId] = useState('');
  const [date, setDate] = useState(todayStr());
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState('mark');
  const [sum, setSum] = useState([]);

  useEffect(() => { if (!batchId && batches.length) setBatchId(String(batches[0].id)); }, [batches, batchId]);
  useEffect(() => {
    if (!batchId) return;
    setLoading(true);
    if (view === 'mark') get('/attendance', { batch_id: batchId, date }).then((r) => setRows(r.data.map((x) => ({ ...x, status: x.status || 'present' })))).catch((e) => toast.error(errMsg(e))).finally(() => setLoading(false));
    else get('/attendance/summary', { batch_id: batchId }).then((r) => setSum(r.data)).catch((e) => toast.error(errMsg(e))).finally(() => setLoading(false));
  }, [batchId, date, view]);

  const save = async () => {
    setBusy(true);
    try { await put('/attendance', { batch_id: Number(batchId), date, records: rows.map((r) => ({ student_id: r.student_id, status: r.status })) }); toast.success('Attendance saved'); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  const canEdit = user.role !== 'accountant';
  return (
    <>
      <PageHeader title="Attendance" subtitle={user.role === 'teacher' ? 'Your batches' : ''} />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <select className="input !w-72" value={batchId} onChange={(e) => setBatchId(e.target.value)}>{batches.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        {view === 'mark' && <input type="date" className="input !w-44" max={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} />}
        <button className={view === 'mark' ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setView('mark')}>Mark</button>
        <button className={view === 'summary' ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setView('summary')}>Summary</button>
      </div>
      {!batches.length ? <Empty>No active batches{user.role === 'teacher' ? ' assigned to you' : ''}.</Empty> : loading ? <Loading /> : view === 'mark' ? (
        <>
          <Table head={['Student', 'Status']} empty={rows.length ? null : 'No students enrolled in this batch.'}>
            {rows.map((r, i) => (
              <tr key={r.student_id}><td className="td font-medium">{r.full_name}<div className="text-xs text-slate-400">{r.student_no}</div></td>
                <td className="td"><div className="flex gap-1">{OPTS.map(([v, l, c]) => <button key={v} disabled={!canEdit} onClick={() => setRows(rows.map((x, j) => (j === i ? { ...x, status: v } : x)))} className={`h-8 min-w-9 rounded px-2 text-xs font-bold ${r.status === v ? `${c} text-white` : 'bg-slate-100 text-slate-500'}`}>{l}</button>)}</div></td></tr>
            ))}
          </Table>
          {rows.length > 0 && canEdit && <div className="mt-3 flex gap-2"><button className="btn-ghost" onClick={() => setRows(rows.map((x) => ({ ...x, status: 'present' })))}>All present</button><button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save attendance</button></div>}
        </>
      ) : (
        <Table head={['Student', 'Present', 'Late', 'Absent', 'Leave', 'Attendance %']} empty={sum.length ? null : 'No data.'}>
          {sum.map((s) => <tr key={s.student_id}><td className="td font-medium">{s.full_name}</td><td className="td">{s.present}</td><td className="td">{s.late}</td><td className="td">{s.absent}</td><td className="td">{s.leave}</td><td className={`td font-semibold ${s.percent !== null && s.percent < 75 ? 'text-red-600' : ''}`}>{s.percent === null ? '—' : `${s.percent}%`}</td></tr>)}
        </Table>
      )}
    </>
  );
}
