import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { BookOpen, Clock, Layers, Pencil, Search, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { del, get, post, put, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { DAYS } from '../../components/tools.jsx';
import { catStyle, feeText } from '../../components/public.jsx';
import { Badge, Field, Loading, Modal, PageHeader, Spinner, Table, day, dt, money, useLoad } from '../../components/ui.jsx';

export function CourseForm({ course, onClose, onSaved }) {
  const [f, setF] = useState({ code: '', name: '', category: '', level: 'Beginner', tagline: '', duration_weeks: '', total_hours: '', fee: 0, registration_fee: 0, installments: 3, is_active: false, ...course });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => {
    setBusy(true);
    try { await (course?.id ? put(`/courses/${course.id}`, f) : post('/courses', f)); toast.success('Saved'); onSaved(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={course?.id ? 'Edit course' : 'New course'} onClose={onClose} wide footer={<button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save</button>}>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Code"><input className="input" value={f.code} onChange={set('code')} /></Field>
        <Field label="Name" className="sm:col-span-2"><input className="input" value={f.name} onChange={set('name')} /></Field>
        <Field label="Category"><input className="input" value={f.category || ''} onChange={set('category')} /></Field>
        <Field label="Level"><input className="input" value={f.level || ''} onChange={set('level')} /></Field>
        <Field label="Duration (weeks)"><input className="input" type="number" value={f.duration_weeks ?? ''} onChange={set('duration_weeks')} /></Field>
        <Field label="Total hours"><input className="input" type="number" value={f.total_hours ?? ''} onChange={set('total_hours')} /></Field>
        <Field label="Course fee (Rs)"><input className="input" type="number" min="0" value={f.fee} onChange={set('fee')} /></Field>
        <Field label="Registration fee (Rs)"><input className="input" type="number" min="0" value={f.registration_fee} onChange={set('registration_fee')} /></Field>
        <Field label="Instalments (incl. registration)"><input className="input" type="number" min="1" max="12" value={f.installments} onChange={set('installments')} /></Field>
        <Field label="Tagline" className="sm:col-span-3"><input className="input" value={f.tagline || ''} onChange={set('tagline')} /></Field>
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.is_active} onChange={set('is_active')} /> Open for admission (visible on the public website)</label>
    </Modal>
  );
}

export function BatchForm({ batch, courses, teachers, onClose, onSaved }) {
  const [f, setF] = useState({ course_id: '', label: '', schedule: '', mode: 'onsite', capacity: 25, room: '', admissions_open: true, status: 'active', ...batch,
    start_date: day(batch?.start_date), end_date: day(batch?.end_date), teacher_id: batch?.teacher_id || '',
    class_days: batch?.class_days || '', start_time: (batch?.start_time || '').slice(0, 5), end_time: (batch?.end_time || '').slice(0, 5), force: false });
  const [busy, setBusy] = useState(false);
  const [clash, setClash] = useState('');
  const days = f.class_days ? f.class_days.split(',').filter(Boolean) : [];
  const toggleDay = (d) => setF({ ...f, class_days: DAYS.filter((x) => (x === d ? !days.includes(d) : days.includes(x))).join(',') });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => {
    setBusy(true);
    try { await (batch?.id ? put(`/batches/${batch.id}`, f) : post('/batches', f)); toast.success('Saved'); onSaved(); }
    catch (e) { if (e.response?.data?.code === 'CLASH') setClash(e.response.data.message); toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={batch?.id ? 'Edit batch' : 'New batch'} onClose={onClose} footer={<button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save</button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Course"><select className="input" value={f.course_id} onChange={set('course_id')}><option value="">Select</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        <Field label="Batch label" hint="e.g. B1, Morning"><input className="input" value={f.label} onChange={set('label')} /></Field>
        <Field label="Start date"><input className="input" type="date" value={f.start_date} onChange={set('start_date')} /></Field>
        <Field label="End date"><input className="input" type="date" value={f.end_date} onChange={set('end_date')} /></Field>
        <Field label="Schedule"><input className="input" placeholder="Mon-Wed-Fri 4–6 PM" value={f.schedule || ''} onChange={set('schedule')} /></Field>
        <Field label="Mode"><select className="input" value={f.mode} onChange={set('mode')}><option value="onsite">On-site</option><option value="online">Online</option><option value="hybrid">Hybrid</option></select></Field>
        <Field label="Capacity"><input className="input" type="number" min="1" value={f.capacity} onChange={set('capacity')} /></Field>
        <Field label="Room"><input className="input" value={f.room || ''} onChange={set('room')} /></Field>
        <Field label="Teacher"><select className="input" value={f.teacher_id} onChange={set('teacher_id')}><option value="">—</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select></Field>
        <Field label="Status"><select className="input" value={f.status} onChange={set('status')}><option value="active">Active</option><option value="completed">Completed</option><option value="inactive">Inactive</option></select></Field>
      </div>
      <div className="mt-3 rounded-lg border border-slate-200 p-3">
        <div className="mb-2 text-xs font-semibold text-slate-600">Timetable (used for the weekly schedule and clash check)</div>
        <div className="mb-2 flex flex-wrap gap-1.5">{DAYS.map((d) => <button type="button" key={d} onClick={() => toggleDay(d)} className={`h-8 min-w-11 rounded-lg px-2 text-xs font-bold ${days.includes(d) ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-500'}`}>{d}</button>)}</div>
        <div className="grid grid-cols-2 gap-3"><Field label="Starts"><input className="input" type="time" value={f.start_time} onChange={set('start_time')} /></Field><Field label="Ends"><input className="input" type="time" value={f.end_time} onChange={set('end_time')} /></Field></div>
        {clash && <label className="mt-2 flex items-start gap-2 rounded bg-amber-50 p-2 text-sm text-amber-800"><input className="mt-1" type="checkbox" checked={f.force} onChange={set('force')} /><span>{clash}<br /><b>Save anyway</b></span></label>}
      </div>
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={!!f.admissions_open} onChange={set('admissions_open')} /> Admissions open (applicants can pick this batch)</label>
    </Modal>
  );
}

export default function Courses() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [c, lc, reloadC] = useLoad(() => get('/courses'));
  const [b, lb, reloadB] = useLoad(() => get('/batches'));
  const [t] = useLoad(() => get('/teachers'));
  const go = useNavigate();
  const [q, setQ] = useState('');
  const [cf, setCf] = useState(null);
  const [bf, setBf] = useState(null);
  const courses = c?.data || [];
  const removeCourse = async (x) => { if (!confirm(`Delete ${x.name}?`)) return; try { await del(`/courses/${x.id}`); reloadC(); } catch (e) { toast.error(errMsg(e)); } };
  const removeBatch = async (x) => { if (!confirm(`Delete batch ${x.name}?`)) return; try { await del(`/batches/${x.id}`); reloadB(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Courses" subtitle="Set the fee and tick “open for admission” to show a course on the public website."
        actions={isAdmin && <button className="btn-primary" onClick={() => setCf({})}>+ New course</button>} />
      <div className="relative mb-4 max-w-xs"><Search size={16} className="absolute left-3 top-2.5 text-slate-400" /><input className="input !pl-9" placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {lc ? <Loading /> : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {courses.filter((x) => !q || `${x.name} ${x.code} ${x.category}`.toLowerCase().includes(q.toLowerCase())).map((x) => {
            const [Icon, grad] = catStyle(x.category);
            return (
              <div key={x.id} role="link" tabIndex={0} onClick={() => go(`/app/courses/${x.id}`)} onKeyDown={(e) => e.key === 'Enter' && go(`/app/courses/${x.id}`)}
                className="card group flex cursor-pointer flex-col overflow-hidden transition hover:-translate-y-1 hover:shadow-2xl">
                <div className={`relative bg-gradient-to-br ${grad} p-5 text-white`}>
                  <Icon className="absolute -right-3 -top-3 opacity-20" size={92} />
                  <div className="flex items-center justify-between text-[11px] font-semibold">
                    <span className="rounded-full bg-white/20 px-2.5 py-0.5 backdrop-blur">{x.category || 'Course'}</span>
                    <span className="rounded-full bg-black/20 px-2.5 py-0.5">{x.is_active ? 'Open' : 'Hidden'}</span>
                  </div>
                  <h3 className="mt-3 text-lg font-bold leading-snug">{x.name}</h3>
                  <div className="text-xs text-white/80">{x.code} · {x.level}</div>
                </div>
                <div className="flex flex-1 flex-col p-4">
                  <p className="line-clamp-2 flex-1 text-sm text-slate-600">{x.tagline || 'No description yet.'}</p>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                    {x.duration_weeks && <span className="flex items-center gap-1"><Clock size={13} />{x.duration_weeks} wks</span>}
                    {x.total_hours && <span className="flex items-center gap-1"><BookOpen size={13} />{x.total_hours} hrs</span>}
                    <span className="flex items-center gap-1"><Layers size={13} />{(x.modules || []).length} modules</span>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                    {[[x.batches, 'Batches'], [x.students, 'Students'], [x.pending_applications, 'Pending']].map(([n, l]) => <div key={l} className="rounded-lg bg-white/60 py-1.5"><div className="text-base font-extrabold text-slate-900">{n}</div><div className="text-[10px] font-semibold uppercase text-slate-500">{l}</div></div>)}
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-200/60 pt-3">
                    <div className="text-lg font-extrabold text-slate-900">{feeText(x)}</div>
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      {isAdmin && <><button title="Edit" className="rounded-lg p-1.5 text-slate-500 hover:bg-white hover:text-emerald-700" onClick={() => setCf(x)}><Pencil size={16} /></button><button title="Delete" className="rounded-lg p-1.5 text-slate-400 hover:bg-white hover:text-red-600" onClick={() => removeCourse(x)}><Trash2 size={16} /></button></>}
                      <Link to={`/app/courses/${x.id}`} className="ml-1 text-sm font-semibold text-emerald-700">Open →</Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      <PageHeader title="Batches" className="mt-10" actions={isAdmin && <button className="btn-primary" onClick={() => setBf({})}>+ New batch</button>} />
      {lb ? <Loading /> : (
        <Table head={['Batch', 'Schedule', 'Starts', 'Teacher', 'Seats', 'Admissions', 'Status', '']} empty={b?.data?.length ? null : 'No batches yet. Create one so students can be enrolled.'}>
          {(b?.data || []).map((x) => (
            <tr key={x.id}><td className="td font-medium">{x.name}</td><td className="td">{x.schedule || '—'}</td><td className="td">{dt(x.start_date)}</td><td className="td">{x.teacher_name || '—'}</td>
              <td className="td">{x.enrolled}/{x.capacity}</td><td className="td"><Badge tone={x.admissions_open ? 'green' : 'slate'}>{x.admissions_open ? 'Open' : 'Closed'}</Badge></td><td className="td"><Badge>{x.status}</Badge></td>
              <td className="td whitespace-nowrap text-right">{isAdmin && <><button className="btn-ghost !py-1" onClick={() => setBf(x)}>Edit</button><button className="ml-1 text-xs text-red-600" onClick={() => removeBatch(x)}>Delete</button></>}</td></tr>
          ))}
        </Table>
      )}
      {cf && <CourseForm course={cf.id ? cf : null} onClose={() => setCf(null)} onSaved={() => { setCf(null); reloadC(); }} />}
      {bf && <BatchForm batch={bf.id ? bf : null} courses={courses} teachers={t?.data || []} onClose={() => setBf(null)} onSaved={() => { setBf(null); reloadB(); reloadC(); }} />}
    </>
  );
}
