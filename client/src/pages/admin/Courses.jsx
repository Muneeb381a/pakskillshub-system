import { useState } from 'react';
import toast from 'react-hot-toast';
import { del, get, post, put, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Field, Loading, Modal, PageHeader, Spinner, Table, day, dt, money, useLoad } from '../../components/ui.jsx';

function CourseForm({ course, onClose, onSaved }) {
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

function BatchForm({ batch, courses, teachers, onClose, onSaved }) {
  const [f, setF] = useState({ course_id: '', label: '', schedule: '', mode: 'onsite', capacity: 25, room: '', admissions_open: true, status: 'active', ...batch,
    start_date: day(batch?.start_date), end_date: day(batch?.end_date), teacher_id: batch?.teacher_id || '' });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => {
    setBusy(true);
    try { await (batch?.id ? put(`/batches/${batch.id}`, f) : post('/batches', f)); toast.success('Saved'); onSaved(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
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
  const [cf, setCf] = useState(null);
  const [bf, setBf] = useState(null);
  const courses = c?.data || [];
  const removeCourse = async (x) => { if (!confirm(`Delete ${x.name}?`)) return; try { await del(`/courses/${x.id}`); reloadC(); } catch (e) { toast.error(errMsg(e)); } };
  const removeBatch = async (x) => { if (!confirm(`Delete batch ${x.name}?`)) return; try { await del(`/batches/${x.id}`); reloadB(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Courses" subtitle="Set the fee and tick “open for admission” to show a course on the public website."
        actions={isAdmin && <button className="btn-primary" onClick={() => setCf({})}>+ New course</button>} />
      {lc ? <Loading /> : (
        <Table head={['Code', 'Course', 'Fee', 'Reg.', 'Inst.', 'Batches', 'Students', 'Status', '']}>
          {courses.map((x) => (
            <tr key={x.id}><td className="td text-slate-500">{x.code}</td><td className="td font-medium">{x.name}</td><td className="td">{money(x.fee)}</td><td className="td">{money(x.registration_fee)}</td>
              <td className="td">{x.installments}</td><td className="td">{x.batches}</td><td className="td">{x.students}</td>
              <td className="td"><Badge tone={x.is_active ? 'green' : 'slate'}>{x.is_active ? 'Open' : 'Hidden'}</Badge></td>
              <td className="td whitespace-nowrap text-right">{isAdmin && <><button className="btn-ghost !py-1" onClick={() => setCf(x)}>Edit</button><button className="ml-1 text-xs text-red-600" onClick={() => removeCourse(x)}>Delete</button></>}</td></tr>
          ))}
        </Table>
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
