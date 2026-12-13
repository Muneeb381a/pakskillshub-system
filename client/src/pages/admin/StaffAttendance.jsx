import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { errMsg, get, put } from '../../api.js';
import { Empty, Loading, PageHeader, Spinner, Table, todayStr, useLoad } from '../../components/ui.jsx';

const OPTS = [['present', 'P', 'bg-emerald-600'], ['late', 'L', 'bg-amber-500'], ['absent', 'A', 'bg-red-600'], ['leave', 'Lv', 'bg-slate-500']];

export default function StaffAttendance() {
  const [date, setDate] = useState(todayStr());
  const [view, setView] = useState('mark');
  const [r, loading] = useLoad(() => get('/teacher-attendance', { date }), [date]);
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const month = date.slice(0, 7);
  const [sum, ls] = useLoad(() => (view === 'summary' ? get('/teacher-attendance/summary', { month }) : null), [view, month]);
  useEffect(() => { if (r) setRows(r.data.teachers.map((t) => ({ ...t, status: t.status || '' }))); }, [r]);
  const save = async () => {
    setBusy(true);
    try { await put('/teacher-attendance', { date, records: rows.map((t) => ({ teacher_id: t.teacher_id, status: t.status })) }); toast.success('Teacher attendance saved'); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <>
      <PageHeader title="Teacher attendance" subtitle="Each absent day is deducted from that month's salary (salary ÷ 26) when payroll is generated." />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input type="date" className="input !w-44" max={todayStr()} value={date} onChange={(e) => setDate(e.target.value)} />
        <button className={view === 'mark' ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setView('mark')}>Mark</button>
        <button className={view === 'summary' ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setView('summary')}>Monthly summary ({month})</button>
      </div>
      {view === 'mark' ? (loading ? <Loading /> : !rows.length ? <Empty>No active teachers.</Empty> : (
        <>
          <Table head={['Teacher', 'Status']}>
            {rows.map((t, i) => (
              <tr key={t.teacher_id}><td className="td font-medium">{t.name}</td>
                <td className="td"><div className="flex gap-1">{OPTS.map(([v, l, c]) => <button key={v} onClick={() => setRows(rows.map((x, j) => (j === i ? { ...x, status: x.status === v ? '' : v } : x)))} className={`h-8 min-w-9 rounded px-2 text-xs font-bold ${t.status === v ? `${c} text-white` : 'bg-slate-100 text-slate-500'}`}>{l}</button>)}</div></td></tr>
            ))}
          </Table>
          <div className="mt-3 flex gap-2"><button className="btn-ghost" onClick={() => setRows(rows.map((x) => ({ ...x, status: 'present' })))}>All present</button><button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save</button></div>
        </>
      )) : (ls || !sum ? <Loading /> : (
        <Table head={['Teacher', 'Present', 'Late', 'Absent', 'Leave']} empty={sum.data.rows.length ? null : 'No data.'}>
          {sum.data.rows.map((t) => <tr key={t.teacher_id}><td className="td font-medium">{t.name}</td><td className="td">{t.present}</td><td className="td">{t.late}</td><td className={`td ${t.absent ? 'font-semibold text-red-600' : ''}`}>{t.absent}</td><td className="td">{t.leave}</td></tr>)}
        </Table>
      ))}
    </>
  );
}
