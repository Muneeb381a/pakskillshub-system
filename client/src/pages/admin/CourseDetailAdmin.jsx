import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { ArrowLeft, BookOpen, CheckCircle2, ChevronDown, Clock, ExternalLink, Layers, ListChecks, Pencil, Plus, Trash2, Users, Wallet } from 'lucide-react';
import { get, put, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Empty, Field, Loading, Modal, Spinner, Table, dt, money, useLoad } from '../../components/ui.jsx';
import { catStyle } from '../../components/public.jsx';
import { BatchForm, CourseForm } from './Courses.jsx';

/** Edit the syllabus: modules (title + topics, one topic per line) and learning outcomes (one per line). */
function CurriculumEditor({ course, onClose, onSaved }) {
  const [mods, setMods] = useState((course.modules || []).map((m) => ({ title: m.title, topics: (m.topics || []).join('\n') })));
  const [outcomes, setOutcomes] = useState((course.outcomes || []).join('\n'));
  const [busy, setBusy] = useState(false);
  const upd = (i, k, v) => setMods(mods.map((m, j) => (j === i ? { ...m, [k]: v } : m)));
  const move = (i, d) => { const a = [...mods]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; setMods(a); };
  const save = async () => {
    setBusy(true);
    try {
      const modules = mods.filter((m) => m.title.trim()).map((m) => ({ title: m.title.trim(), topics: m.topics.split('\n').map((t) => t.trim()).filter(Boolean) }));
      await put(`/courses/${course.id}`, { ...course, modules, outcomes: outcomes.split('\n').map((t) => t.trim()).filter(Boolean) });
      toast.success('Curriculum saved'); onSaved();
    } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal wide title={`Curriculum — ${course.name}`} onClose={onClose} footer={<button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save curriculum</button>}>
      <div className="space-y-3">
        {mods.map((m, i) => (
          <div key={i} className="rounded-xl border border-slate-200 bg-white/70 p-3">
            <div className="mb-2 flex items-center gap-2">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-sm font-bold text-white">{i + 1}</span>
              <input className="input" placeholder="Module title" value={m.title} onChange={(e) => upd(i, 'title', e.target.value)} />
              <button className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Move up" onClick={() => move(i, -1)}>↑</button>
              <button className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Move down" onClick={() => move(i, 1)}>↓</button>
              <button className="rounded p-1.5 text-red-500 hover:bg-red-50" title="Remove module" onClick={() => setMods(mods.filter((_, j) => j !== i))}><Trash2 size={16} /></button>
            </div>
            <textarea className="input" rows={3} placeholder="Topics — one per line" value={m.topics} onChange={(e) => upd(i, 'topics', e.target.value)} />
          </div>
        ))}
        <button className="btn-ghost" onClick={() => setMods([...mods, { title: '', topics: '' }])}><Plus size={16} /> Add module</button>
        <Field label="Learning outcomes (one per line)"><textarea className="input" rows={5} value={outcomes} onChange={(e) => setOutcomes(e.target.value)} /></Field>
      </div>
    </Modal>
  );
}

export default function CourseDetailAdmin() {
  const { id } = useParams();
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [c, loading, reload] = useLoad(() => get('/courses'), [id]);
  const [b, , reloadB] = useLoad(() => get('/batches', { course_id: id }), [id]);
  const [st] = useLoad(() => get('/students', { course_id: id, limit: 100 }), [id]);
  const [t] = useLoad(() => get('/teachers'));
  const [open, setOpen] = useState(0);
  const [edit, setEdit] = useState(false);
  const [curr, setCurr] = useState(false);
  const [bf, setBf] = useState(null);
  const [saving, setSaving] = useState(false);
  if (loading) return <Loading />;
  const course = (c?.data || []).find((x) => String(x.id) === id);
  if (!course) return <div className="py-20 text-center"><p className="text-slate-600">Course not found.</p><Link to="/app/courses" className="btn-primary mt-4">Back to courses</Link></div>;
  const [Icon, grad] = catStyle(course.category);
  const modules = course.modules || [];
  const outcomes = course.outcomes || [];
  const batches = b?.data || [];
  const students = st?.data || [];
  const toggleOpen = async () => {
    setSaving(true);
    try { await put(`/courses/${course.id}`, { ...course, is_active: !course.is_active }); toast.success(course.is_active ? 'Course hidden from the website' : 'Course is now open for admission'); reload(); }
    catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-5">
      <Link to="/app/courses" className="inline-flex items-center gap-1 text-sm font-medium text-slate-600 hover:text-emerald-700"><ArrowLeft size={15} /> All courses</Link>

      <section className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${grad} p-6 text-white shadow-xl sm:p-8`}>
        <Icon className="pointer-events-none absolute -right-4 -top-4 text-white/15" size={190} />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
              <span className="rounded-full bg-white/20 px-3 py-0.5 backdrop-blur">{course.category || 'Course'}</span>
              <span className="rounded-full bg-black/20 px-3 py-0.5">{course.code}</span>
              <span className={`rounded-full px-3 py-0.5 ${course.is_active ? 'bg-white text-emerald-700' : 'bg-black/25'}`}>{course.is_active ? 'Open for admission' : 'Hidden from website'}</span>
            </div>
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight sm:text-4xl">{course.name}</h1>
            {course.tagline && <p className="mt-2 text-white/90">{course.tagline}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={`/courses/${course.id}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur hover:bg-white/25"><ExternalLink size={15} /> Public page</a>
            {isAdmin && <button onClick={() => setEdit(true)} className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-900 shadow hover:bg-slate-50"><Pencil size={15} /> Edit details</button>}
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {[[Wallet, 'Course fee', Number(course.fee) > 0 ? money(course.fee) : 'Not set', `Reg. ${money(course.registration_fee)} · ${course.installments} instalment${course.installments > 1 ? 's' : ''}`],
          [Clock, 'Duration', course.duration_weeks ? `${course.duration_weeks} weeks` : '—', course.total_hours ? `${course.total_hours} hours` : ''],
          [Layers, 'Modules', modules.length, `${modules.reduce((n, m) => n + (m.topics?.length || 0), 0)} topics`],
          [Users, 'Students', course.students, `${course.pending_applications} pending applications`],
          [BookOpen, 'Batches', batches.length, course.level]].map(([I, l, v, s]) => (
          <div key={l} className="card p-4"><div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-500"><I size={14} className="text-emerald-600" />{l}</div><div className="mt-1 text-xl font-extrabold text-slate-900">{v}</div><div className="truncate text-xs text-slate-500">{s}</div></div>
        ))}
      </div>

      <div className="grid gap-5 xl:grid-cols-3">
        <div className="space-y-5 xl:col-span-2">
          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-extrabold text-slate-900"><ListChecks size={18} className="text-emerald-600" /> Curriculum</h2>
              {isAdmin && <button className="btn-ghost !py-1.5" onClick={() => setCurr(true)}><Pencil size={14} /> Edit curriculum</button>}</div>
            {course.description && <p className="mb-4 text-sm text-slate-600">{course.description}</p>}
            {modules.length === 0 ? <Empty>No modules added yet.{isAdmin ? ' Use “Edit curriculum” to add them.' : ''}</Empty> : (
              <div className="space-y-2">
                {modules.map((m, i) => (
                  <div key={i} className="overflow-hidden rounded-xl border border-white/80 bg-white/60">
                    <button className="flex w-full items-center gap-3 px-4 py-3 text-left" onClick={() => setOpen(open === i ? -1 : i)}>
                      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${grad} text-sm font-bold text-white`}>{i + 1}</span>
                      <span className="flex-1 font-semibold text-slate-900">{m.title}</span>
                      <span className="text-xs text-slate-500">{m.topics?.length || 0} topics</span>
                      <ChevronDown size={18} className={`text-slate-400 transition ${open === i ? 'rotate-180' : ''}`} />
                    </button>
                    {open === i && (m.topics?.length ? <ul className="space-y-1.5 border-t border-slate-200/60 px-4 py-3 pl-16 text-sm text-slate-700">{m.topics.map((tp, k) => <li key={k} className="list-disc">{tp}</li>)}</ul> : <p className="border-t border-slate-200/60 px-4 py-3 text-sm text-slate-400">No topics listed.</p>)}
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="card p-5">
            <div className="mb-3 flex items-center justify-between"><h2 className="flex items-center gap-2 font-extrabold text-slate-900"><BookOpen size={18} className="text-emerald-600" /> Batches</h2>
              {isAdmin && <button className="btn-primary !py-1.5" onClick={() => setBf({ course_id: course.id })}><Plus size={14} /> New batch</button>}</div>
            <Table head={['Batch', 'Schedule', 'Starts', 'Teacher', 'Seats', 'Status']} empty={batches.length ? null : 'No batches for this course yet.'}>
              {batches.map((x) => (
                <tr key={x.id}><td className="td font-medium">{x.label}</td><td className="td">{x.schedule || '—'}</td><td className="td">{dt(x.start_date)}</td><td className="td">{x.teacher_name || '—'}</td><td className="td">{x.enrolled}/{x.capacity}</td>
                  <td className="td"><Badge>{x.status}</Badge>{x.admissions_open && <span className="ml-1 text-[11px] font-semibold text-emerald-700">· admissions open</span>}</td></tr>
              ))}
            </Table>
          </section>

          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 font-extrabold text-slate-900"><Users size={18} className="text-emerald-600" /> Enrolled students</h2>
            <Table head={['No.', 'Name', 'Phone', 'Balance due', 'Status']} empty={students.length ? null : 'No students in this course yet.'}>
              {students.map((s) => (
                <tr key={s.id}><td className="td text-slate-500">{s.student_no}</td><td className="td font-medium"><Link className="text-emerald-700 hover:underline" to={`/app/students/${s.id}`}>{s.full_name}</Link></td><td className="td">{s.phone}</td>
                  <td className={`td ${s.balance > 0 ? 'font-semibold text-red-600' : ''}`}>{money(s.balance)}</td><td className="td"><Badge>{s.status}</Badge></td></tr>
              ))}
            </Table>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="card p-5">
            <h2 className="mb-3 flex items-center gap-2 font-extrabold text-slate-900"><CheckCircle2 size={18} className="text-emerald-600" /> Learning outcomes</h2>
            {outcomes.length === 0 ? <p className="text-sm text-slate-400">No outcomes listed.</p> : <ul className="space-y-2">{outcomes.map((o, i) => <li key={i} className="flex gap-2 text-sm text-slate-700"><CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-500" />{o}</li>)}</ul>}
          </section>
          <section className="card p-5 text-sm">
            <h2 className="mb-3 font-extrabold text-slate-900">Details</h2>
            <dl className="space-y-2">
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Level</dt><dd className="font-medium">{course.level}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Category</dt><dd className="font-medium">{course.category || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-slate-500">Instalments</dt><dd className="font-medium">{course.installments}</dd></div>
            </dl>
            {course.prerequisites && <p className="mt-3 rounded-lg bg-white/60 p-3 text-slate-600"><b>Prerequisites:</b> {course.prerequisites}</p>}
            {isAdmin && <button className={`mt-4 w-full ${course.is_active ? 'btn-ghost' : 'btn-primary'}`} disabled={saving} onClick={toggleOpen}>{saving && <Spinner />}{course.is_active ? 'Hide from website' : 'Open for admission'}</button>}
          </section>
        </aside>
      </div>

      {edit && <CourseForm course={course} onClose={() => setEdit(false)} onSaved={() => { setEdit(false); reload(); }} />}
      {curr && <CurriculumEditor course={course} onClose={() => setCurr(false)} onSaved={() => { setCurr(false); reload(); }} />}
      {bf && <BatchForm batch={bf} courses={c.data} teachers={t?.data || []} onClose={() => setBf(null)} onSaved={() => { setBf(null); reloadB(); reload(); }} />}
    </div>
  );
}
