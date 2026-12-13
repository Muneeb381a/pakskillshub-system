import { useCallback, useEffect, useMemo, useState } from 'react';
import { Layers, Plus, Pencil, Trash2, Users, CalendarDays, Eye, EyeOff, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import TabBar from '../components/ui/TabBar';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Spinner';
import { INPUT_CLS, SELECT_CLS } from '../components/ui/Input';
import { getTeachers } from '../api/teachers';
import {
  getCourses, createCourse, updateCourse, deleteCourse,
  getBatches, createBatch, updateBatch, deleteBatch, unwrap, errMsg,
} from '../api/institute';

const pkr = (n) => `PKR ${Math.round(Number(n || 0)).toLocaleString('en-PK')}`;
const LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'All levels'];
const lbl = 'block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5';

const toLines = (arr) => (arr || []).join('\n');
const fromLines = (s) => s.split('\n').map(x => x.trim()).filter(Boolean);

// ── Course modal ─────────────────────────────────────────────────────────────
function CourseModal({ course, onClose, onSaved }) {
  const isNew = !course?.id;
  const [f, setF] = useState(() => ({
    code: '', name: '', tagline: '', description: '', category: '', level: 'Beginner', duration_weeks: '', total_hours: '',
    fee: '', registration_fee: '', installments: 1, prerequisites: '', is_active: true, sort_order: 0,
    ...course,
    outcomesText: toLines(course?.outcomes),
    modules: (course?.modules || []).map(m => ({ title: m.title, topicsText: (m.topics || []).join(', ') })),
  }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const setModule = (i, k, v) => setF(p => ({ ...p, modules: p.modules.map((m, j) => (j === i ? { ...m, [k]: v } : m)) }));

  async function save(e) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      ...f,
      outcomes: fromLines(f.outcomesText),
      modules: f.modules.filter(m => m.title.trim()).map(m => ({ title: m.title.trim(), topics: m.topicsText.split(',').map(t => t.trim()).filter(Boolean) })),
    };
    try {
      if (isNew) await createCourse(payload); else await updateCourse(course.id, payload);
      toast.success(isNew ? 'Course created' : 'Course updated');
      onSaved();
    } catch (ex) { toast.error(errMsg(ex)); } finally { setSaving(false); }
  }

  const per = Number(f.installments) > 0 ? Number(f.fee || 0) / Number(f.installments) : 0;

  return (
    <Modal isOpen onClose={onClose} title={isNew ? 'New course' : `Edit ${course.name}`} size="xl">
      <form onSubmit={save} className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
        <div className="grid sm:grid-cols-3 gap-4">
          <div><label className={lbl}>Code *</label><input required maxLength={20} className={INPUT_CLS} value={f.code} onChange={set('code')} placeholder="WEBDEV" /></div>
          <div className="sm:col-span-2"><label className={lbl}>Course name *</label><input required className={INPUT_CLS} value={f.name} onChange={set('name')} placeholder="Web Development" /></div>
          <div className="sm:col-span-3"><label className={lbl}>Tagline</label><input maxLength={250} className={INPUT_CLS} value={f.tagline} onChange={set('tagline')} placeholder="One line shown on the course card" /></div>
          <div className="sm:col-span-3"><label className={lbl}>Description</label><textarea rows={3} className={INPUT_CLS} value={f.description} onChange={set('description')} /></div>
          <div><label className={lbl}>Category</label><input className={INPUT_CLS} value={f.category} onChange={set('category')} placeholder="Development, Design, Marketing…" /></div>
          <div><label className={lbl}>Level</label><select className={SELECT_CLS} value={f.level} onChange={set('level')}>{LEVELS.map(l => <option key={l}>{l}</option>)}</select></div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className={lbl}>Weeks</label><input type="number" min="0" className={INPUT_CLS} value={f.duration_weeks ?? ''} onChange={set('duration_weeks')} /></div>
            <div><label className={lbl}>Hours</label><input type="number" min="0" className={INPUT_CLS} value={f.total_hours ?? ''} onChange={set('total_hours')} /></div>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 grid sm:grid-cols-3 gap-4">
          <div><label className={lbl}>Course fee (PKR)</label><input type="number" min="0" className={INPUT_CLS} value={f.fee} onChange={set('fee')} /></div>
          <div><label className={lbl}>Registration fee (PKR)</label><input type="number" min="0" className={INPUT_CLS} value={f.registration_fee} onChange={set('registration_fee')} /></div>
          <div><label className={lbl}>Installments</label><input type="number" min="1" max="12" className={INPUT_CLS} value={f.installments} onChange={set('installments')} /></div>
          <p className="sm:col-span-3 text-xs text-slate-500">
            On approval the system creates {Number(f.installments) || 1} invoice(s): registration + first installment now, then {Math.max((Number(f.installments) || 1) - 1, 0)} monthly invoice(s) of about {pkr(per)} each.
          </p>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2"><label className={lbl + ' !mb-0'}>Modules</label>
            <Button type="button" variant="secondary" size="sm" icon={Plus} onClick={() => setF(p => ({ ...p, modules: [...p.modules, { title: '', topicsText: '' }] }))}>Add module</Button></div>
          <div className="space-y-2.5">
            {f.modules.map((m, i) => (
              <div key={i} className="flex gap-2 items-start">
                <span className="mt-2.5 w-6 text-xs font-bold text-slate-400">{i + 1}</span>
                <div className="flex-1 grid sm:grid-cols-5 gap-2">
                  <input className={`${INPUT_CLS} sm:col-span-2`} placeholder="Module title" value={m.title} onChange={e => setModule(i, 'title', e.target.value)} />
                  <input className={`${INPUT_CLS} sm:col-span-3`} placeholder="Topics, comma separated" value={m.topicsText} onChange={e => setModule(i, 'topicsText', e.target.value)} />
                </div>
                <button type="button" onClick={() => setF(p => ({ ...p, modules: p.modules.filter((_, j) => j !== i) }))} className="mt-2 p-1.5 text-slate-400 hover:text-red-500"><Trash2 size={15} /></button>
              </div>))}
            {f.modules.length === 0 && <p className="text-xs text-slate-400">No modules yet. Applicants see these on the course page.</p>}
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className={lbl}>Learning outcomes (one per line)</label><textarea rows={4} className={INPUT_CLS} value={f.outcomesText} onChange={set('outcomesText')} /></div>
          <div><label className={lbl}>Requirements</label><textarea rows={4} className={INPUT_CLS} value={f.prerequisites || ''} onChange={set('prerequisites')} /></div>
        </div>

        <div className="flex items-center justify-between pt-1">
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
            <input type="checkbox" checked={!!f.is_active} onChange={set('is_active')} className="w-4 h-4 rounded" />Show on the public site
          </label>
          <div className="flex gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>{isNew ? 'Create course' : 'Save changes'}</Button></div>
        </div>
      </form>
    </Modal>
  );
}

// ── Batch modal ──────────────────────────────────────────────────────────────
function BatchModal({ batch, courses, teachers, onClose, onSaved }) {
  const isNew = !batch?.id;
  const [f, setF] = useState(() => ({
    course_id: '', section: '', schedule: '', mode: 'onsite', capacity: 25, room_number: '',
    admissions_open: true, status: 'active', ...batch,
    start_date: batch?.start_date ? String(batch.start_date).slice(0, 10) : '',
    end_date: batch?.end_date ? String(batch.end_date).slice(0, 10) : '',
    teacher_id: batch?.teacher_id || '',
  }));
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  async function save(e) {
    e.preventDefault(); setSaving(true);
    try {
      if (isNew) await createBatch(f); else await updateBatch(batch.id, f);
      toast.success(isNew ? 'Batch created' : 'Batch updated'); onSaved();
    } catch (ex) { toast.error(errMsg(ex)); } finally { setSaving(false); }
  }
  return (
    <Modal isOpen onClose={onClose} title={isNew ? 'New batch' : `Edit ${batch.name}`} size="lg">
      <form onSubmit={save} className="p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className={lbl}>Course *</label>
            <select required className={SELECT_CLS} value={f.course_id} onChange={set('course_id')}><option value="">Select…</option>{courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className={lbl}>Batch label *</label><input required maxLength={10} className={INPUT_CLS} value={f.section} onChange={set('section')} placeholder="B1" /></div>
          <div><label className={lbl}>Start date</label><input type="date" className={INPUT_CLS} value={f.start_date} onChange={set('start_date')} /></div>
          <div><label className={lbl}>End date</label><input type="date" className={INPUT_CLS} value={f.end_date} onChange={set('end_date')} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Class timing</label><input maxLength={150} className={INPUT_CLS} value={f.schedule} onChange={set('schedule')} placeholder="Mon–Wed–Fri, 4:00–6:00 PM" /></div>
          <div><label className={lbl}>Mode</label><select className={SELECT_CLS} value={f.mode} onChange={set('mode')}><option value="onsite">On-site</option><option value="online">Online</option><option value="hybrid">Hybrid</option></select></div>
          <div><label className={lbl}>Seats</label><input type="number" min="1" className={INPUT_CLS} value={f.capacity} onChange={set('capacity')} /></div>
          <div><label className={lbl}>Instructor</label>
            <select className={SELECT_CLS} value={f.teacher_id} onChange={set('teacher_id')}><option value="">Not assigned</option>{teachers.map(t => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select></div>
          <div><label className={lbl}>Room</label><input maxLength={20} className={INPUT_CLS} value={f.room_number || ''} onChange={set('room_number')} /></div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex gap-5 text-sm text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={!!f.admissions_open} onChange={set('admissions_open')} className="w-4 h-4 rounded" />Admissions open</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.status === 'active'} onChange={e => setF(p => ({ ...p, status: e.target.checked ? 'active' : 'inactive' }))} className="w-4 h-4 rounded" />Active</label>
          </div>
          <div className="flex gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>{isNew ? 'Create batch' : 'Save'}</Button></div>
        </div>
      </form>
    </Modal>
  );
}

export default function InstituteCoursesPage() {
  const [tab, setTab] = useState('courses');
  const [courses, setCourses] = useState(null);
  const [batches, setBatches] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [courseModal, setCourseModal] = useState(null);   // null | {} | course
  const [batchModal, setBatchModal] = useState(null);

  const load = useCallback(async () => {
    try {
      const [c, b] = await Promise.all([getCourses(), getBatches()]);
      setCourses(unwrap(c)); setBatches(unwrap(b));
    } catch (e) { toast.error(errMsg(e, 'Could not load courses')); setCourses([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { getTeachers({ limit: 200 }).then(r => setTeachers(unwrap(r) || [])).catch(() => {}); }, []);

  const activeBatches = useMemo(() => batches.filter(b => b.status === 'active').length, [batches]);

  async function removeCourse(c) {
    if (!window.confirm(`Delete "${c.name}"?`)) return;
    try { await deleteCourse(c.id); toast.success('Course deleted'); load(); } catch (e) { toast.error(errMsg(e)); }
  }
  async function removeBatch(b) {
    if (!window.confirm(`Delete batch "${b.name}"?`)) return;
    try { await deleteBatch(b.id); toast.success('Batch deleted'); load(); } catch (e) { toast.error(errMsg(e)); }
  }

  if (!courses) return <Layout><PageLoader /></Layout>;

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        <PageHeader icon={Layers} title="Courses & batches" subtitle={`${courses.length} courses · ${activeBatches} active batches`}
          actions={tab === 'courses'
            ? <Button icon={Plus} onClick={() => setCourseModal({})}>New course</Button>
            : <Button icon={Plus} onClick={() => setBatchModal({})} disabled={courses.length === 0}>New batch</Button>} />
        <TabBar tabs={[{ id: 'courses', label: 'Courses', icon: Layers }, { id: 'batches', label: 'Batches', icon: CalendarDays }]} active={tab} onChange={setTab} />

        {tab === 'courses' && (courses.length === 0
          ? <EmptyState icon={Layers} title="No courses yet" description="Add the courses you teach. Applicants will see them on your public admission page." actionLabel="Add first course" onAction={() => setCourseModal({})} />
          : <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
            {courses.map(c => (
              <div key={c.id} className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 flex flex-col">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0"><p className="text-[11px] font-bold tracking-wider text-indigo-600 dark:text-indigo-400">{c.code}</p>
                    <h3 className="font-bold text-slate-800 dark:text-white truncate">{c.name}</h3></div>
                  <span title={c.is_active ? 'Visible on the public site' : 'Hidden from the public site'} className={c.is_active ? 'text-emerald-500' : 'text-slate-400'}>{c.is_active ? <Eye size={16} /> : <EyeOff size={16} />}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1 line-clamp-2 min-h-[2rem]">{c.tagline || c.description}</p>
                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500">
                  {c.duration_weeks && <span className="inline-flex items-center gap-1"><Clock size={12} />{c.duration_weeks} wks</span>}
                  <span className="inline-flex items-center gap-1"><Users size={12} />{c.students} students</span>
                  <span>{c.batches} batch{c.batches === 1 ? '' : 'es'}</span>
                  {c.pending_applications > 0 && <span className="text-amber-600 font-semibold">{c.pending_applications} pending</span>}
                </div>
                <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-700 flex items-center justify-between">
                  <div><p className="font-extrabold text-slate-800 dark:text-white">{pkr(c.fee)}</p><p className="text-[11px] text-slate-400">+ {pkr(c.registration_fee)} reg. · {c.installments}×</p></div>
                  <div className="flex gap-1">
                    <button onClick={() => setCourseModal(c)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700" title="Edit"><Pencil size={15} /></button>
                    <button onClick={() => removeCourse(c)} className="p-2 rounded-lg text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20" title="Delete"><Trash2 size={15} /></button>
                  </div>
                </div>
              </div>))}
          </div>)}

        {tab === 'batches' && (batches.length === 0
          ? <EmptyState icon={CalendarDays} title="No batches yet" description="A batch is a group of students taking a course together. Attendance, timetable and exams work per batch." actionLabel="Add first batch" onAction={() => setBatchModal({})} />
          : <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase tracking-wide text-slate-400 border-b border-slate-100 dark:border-slate-700">
                <th className="px-4 py-3">Batch</th><th className="px-4 py-3">Starts</th><th className="px-4 py-3">Timing</th><th className="px-4 py-3">Instructor</th><th className="px-4 py-3">Seats</th><th className="px-4 py-3">Admissions</th><th className="px-4 py-3" /></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                {batches.map(b => (
                  <tr key={b.id} className={b.status === 'active' ? '' : 'opacity-50'}>
                    <td className="px-4 py-3 font-semibold text-slate-800 dark:text-slate-200">{b.name}</td>
                    <td className="px-4 py-3 text-slate-500">{b.start_date ? String(b.start_date).slice(0, 10) : '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{b.schedule || '—'}</td>
                    <td className="px-4 py-3 text-slate-500">{b.teacher_name || '—'}</td>
                    <td className="px-4 py-3"><span className={b.enrolled >= b.capacity ? 'text-rose-600 font-semibold' : ''}>{b.enrolled}/{b.capacity}</span></td>
                    <td className="px-4 py-3"><span className={`text-[11px] font-semibold rounded-full px-2 py-0.5 ${b.admissions_open ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>{b.admissions_open ? 'Open' : 'Closed'}</span></td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button onClick={() => setBatchModal(b)} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-700"><Pencil size={15} /></button>
                      <button onClick={() => removeBatch(b)} className="p-2 rounded-lg text-slate-400 hover:text-red-500"><Trash2 size={15} /></button>
                    </td>
                  </tr>))}
              </tbody>
            </table>
          </div>)}
      </div>

      {courseModal && <CourseModal course={courseModal} onClose={() => setCourseModal(null)} onSaved={() => { setCourseModal(null); load(); }} />}
      {batchModal && <BatchModal batch={batchModal} courses={courses} teachers={teachers} onClose={() => setBatchModal(null)} onSaved={() => { setBatchModal(null); load(); }} />}
    </Layout>
  );
}
