import { get } from '../../api.js';
import { Empty, Loading, PageHeader, useLoad } from '../../components/ui.jsx';
import { DAYS } from '../../components/tools.jsx';

const COLORS = ['bg-emerald-100 border-emerald-300 text-emerald-900', 'bg-sky-100 border-sky-300 text-sky-900', 'bg-amber-100 border-amber-300 text-amber-900', 'bg-rose-100 border-rose-300 text-rose-900', 'bg-teal-100 border-teal-300 text-teal-900', 'bg-indigo-100 border-indigo-300 text-indigo-900'];

export default function Timetable() {
  const [r, loading] = useLoad(() => get('/timetable'));
  const rows = r?.data || [];
  const today = DAYS[(new Date().getDay() + 6) % 7];
  const byDay = Object.fromEntries(DAYS.map((d) => [d, rows.filter((b) => b.class_days.split(',').map((x) => x.trim()).includes(d))]));
  return (
    <>
      <PageHeader title="Timetable" subtitle="Weekly class schedule. Set days, time and room when creating or editing a batch." actions={<button className="btn-ghost no-print" onClick={() => window.print()}>Print</button>} />
      {loading ? <Loading /> : !rows.length ? <Empty>No batch has a class time yet. Open Courses &amp; Batches → a batch → add “class days” and times.</Empty> : (
        <div className="print-area grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          {DAYS.filter((d) => byDay[d].length || d !== 'Sun').map((d) => (
            <div key={d} className={`card p-3 ${d === today ? 'ring-2 ring-emerald-400' : ''}`}>
              <div className="mb-2 flex items-center justify-between"><h3 className="font-bold text-slate-900">{d}</h3>{d === today && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">TODAY</span>}</div>
              {!byDay[d].length ? <p className="py-3 text-center text-xs text-slate-400">No classes</p> : (
                <div className="space-y-2">{byDay[d].map((b) => (
                  <div key={b.id} className={`rounded-lg border p-2 text-xs ${COLORS[b.id % COLORS.length]}`}>
                    <div className="font-bold">{b.start_time}–{b.end_time}</div>
                    <div className="font-semibold">{b.name}</div>
                    <div className="opacity-80">{b.teacher_name || 'No teacher'}{b.room ? ` · ${b.room}` : ''}</div>
                  </div>
                ))}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </>
  );
}
