import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Link2, Trash2 } from 'lucide-react';
import { del, errMsg, get, post, put } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Empty, Field, Loading, Modal, PageHeader, Spinner, Table, dt, todayStr, useLoad } from '../../components/ui.jsx';

const KINDS = ['quiz', 'assignment', 'midterm', 'final', 'project'];
const MKINDS = ['link', 'slides', 'video', 'assignment', 'note'];
const gradeTone = (g) => (g === 'A' ? 'text-emerald-700' : g === 'F' ? 'text-red-600' : 'text-slate-700');

function MarksModal({ assessment, onClose, onDone }) {
  const [r, loading] = useLoad(() => get(`/assessments/${assessment.id}/marks`));
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (r) setRows(r.data.students.map((s) => ({ ...s, marks: s.marks ?? '' }))); }, [r]);
  const total = Number(assessment.total);
  const save = async () => {
    setBusy(true);
    try { await put(`/assessments/${assessment.id}/marks`, { marks: rows.map((x) => ({ student_id: x.student_id, marks: x.marks === '' ? null : Number(x.marks), remark: x.remark })) }); toast.success('Marks saved'); onDone(); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={`${assessment.title} — out of ${total}`} onClose={onClose} wide footer={<button className="btn-primary" disabled={busy || !rows} onClick={save}>{busy && <Spinner />} Save marks</button>}>
      {loading || !rows ? <Loading /> : !rows.length ? <Empty>No students in this batch.</Empty> : (
        <div className="max-h-[60vh] overflow-y-auto">
          <table className="w-full"><thead><tr><th className="th">Student</th><th className="th w-28">Marks</th><th className="th">Remark</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{rows.map((s, i) => (
              <tr key={s.student_id}><td className="td font-medium">{s.full_name}<div className="text-xs text-slate-400">{s.student_no}</div></td>
                <td className="td"><input className={`input !py-1 ${Number(s.marks) > total ? 'border-red-400' : ''}`} type="number" min="0" max={total} step="0.5" value={s.marks} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, marks: e.target.value } : x)))} /></td>
                <td className="td"><input className="input !py-1" maxLength={200} value={s.remark || ''} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, remark: e.target.value } : x)))} /></td></tr>
            ))}</tbody></table>
        </div>
      )}
    </Modal>
  );
}

function Assessments({ batchId }) {
  const [r, loading, reload] = useLoad(() => get('/assessments', { batch_id: batchId }), [batchId]);
  const [res, lr, reloadRes] = useLoad(() => get(`/batches/${batchId}/results`), [batchId]);
  const [nf, setNf] = useState(null);
  const [sel, setSel] = useState(null);
  const create = async () => {
    try { await post('/assessments', { batch_id: Number(batchId), ...nf, total_marks: Number(nf.total_marks) }); setNf(null); reload(); reloadRes(); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const remove = async (a) => { if (!confirm(`Delete "${a.title}" and all its marks?`)) return; try { await del(`/assessments/${a.id}`); reload(); reloadRes(); } catch (e) { toast.error(errMsg(e)); } };
  const d = res?.data;
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between"><h3 className="font-bold">Quizzes, assignments &amp; exams</h3><button className="btn-primary" onClick={() => setNf({ title: '', kind: 'quiz', total_marks: 20, held_on: todayStr() })}>+ New</button></div>
      {loading ? <Loading /> : (
        <Table head={['Title', 'Type', 'Date', 'Total', 'Marked', '']} empty={r?.data?.length ? null : 'Nothing yet. Add a quiz or exam, then enter marks.'}>
          {(r?.data || []).map((a) => (
            <tr key={a.id}><td className="td font-medium">{a.title}</td><td className="td capitalize">{a.kind}</td><td className="td">{dt(a.held_on)}</td><td className="td">{a.total}</td><td className="td">{a.marked}</td>
              <td className="td whitespace-nowrap text-right"><button className="btn-primary !py-1" onClick={() => setSel(a)}>Enter marks</button><button className="ml-1 p-1 text-slate-400 hover:text-red-600" title="Delete" onClick={() => remove(a)}><Trash2 size={15} /></button></td></tr>
          ))}
        </Table>
      )}
      <div><h3 className="mb-2 font-bold">Results sheet</h3>
        {lr || !d ? <Loading /> : (
          <div className="card overflow-x-auto"><table className="w-full min-w-[640px]">
            <thead className="border-b border-slate-200 bg-slate-50"><tr><th className="th">Student</th>{d.assessments.map((a) => <th key={a.id} className="th">{a.title}<div className="font-normal normal-case text-slate-400">/{a.total}</div></th>)}<th className="th">Total</th><th className="th">%</th><th className="th">Grade</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{d.students.map((s) => (
              <tr key={s.id}><td className="td font-medium">{s.full_name}</td>{s.scores.map((v, i) => <td key={i} className="td">{v ?? '—'}</td>)}<td className="td">{s.out_of ? `${s.obtained}/${s.out_of}` : '—'}</td><td className="td">{s.percentage ?? '—'}{s.percentage != null && '%'}</td><td className={`td font-bold ${gradeTone(s.grade)}`}>{s.grade || '—'}</td></tr>
            ))}</tbody></table>{!d.students.length && <Empty>No students in this batch.</Empty>}</div>
        )}
        <p className="mt-1 text-xs text-slate-400">Grade guide: A ≥ 85%, B ≥ 75%, C ≥ 65%, D ≥ 50%, F below. Use it when issuing certificates.</p>
      </div>
      {nf && (
        <Modal title="New assessment" onClose={() => setNf(null)} footer={<button className="btn-primary" disabled={!nf.title.trim() || !(Number(nf.total_marks) > 0)} onClick={create}>Create</button>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Title" className="sm:col-span-2"><input className="input" value={nf.title} onChange={(e) => setNf({ ...nf, title: e.target.value })} placeholder="Quiz 1 — HTML basics" /></Field>
            <Field label="Type"><select className="input" value={nf.kind} onChange={(e) => setNf({ ...nf, kind: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
            <Field label="Total marks"><input className="input" type="number" min="1" value={nf.total_marks} onChange={(e) => setNf({ ...nf, total_marks: e.target.value })} /></Field>
            <Field label="Date"><input className="input" type="date" value={nf.held_on} onChange={(e) => setNf({ ...nf, held_on: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
      {sel && <MarksModal assessment={sel} onClose={() => setSel(null)} onDone={() => { setSel(null); reload(); reloadRes(); }} />}
    </div>
  );
}

function Materials({ batchId }) {
  const [r, loading, reload] = useLoad(() => get('/materials', { batch_id: batchId }), [batchId]);
  const [nf, setNf] = useState(null);
  const add = async () => { try { await post('/materials', { batch_id: Number(batchId), ...nf }); setNf(null); reload(); toast.success('Shared with the batch'); } catch (e) { toast.error(errMsg(e)); } };
  const remove = async (m) => { if (!confirm(`Remove "${m.title}"?`)) return; try { await del(`/materials/${m.id}`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between"><div><h3 className="font-bold">Class materials</h3><p className="text-xs text-slate-500">Links to slides, videos, assignments (Google Drive, YouTube…) — students see these in their portal.</p></div><button className="btn-primary" onClick={() => setNf({ title: '', kind: 'link', url: '', note: '' })}>+ Add</button></div>
      {loading ? <Loading /> : (
        <Table head={['Title', 'Type', 'Link / note', 'Added', '']} empty={r?.data?.length ? null : 'No materials shared yet.'}>
          {(r?.data || []).map((m) => (
            <tr key={m.id}><td className="td font-medium">{m.title}</td><td className="td capitalize">{m.kind}</td>
              <td className="td max-w-xs truncate">{m.url ? <a className="inline-flex items-center gap-1 text-brand-700 hover:underline" href={m.url} target="_blank" rel="noreferrer"><Link2 size={13} /> Open</a> : null}{m.note && <span className="ml-2 text-slate-500">{m.note}</span>}</td>
              <td className="td">{dt(m.created_at)}</td><td className="td text-right"><button className="p-1 text-slate-400 hover:text-red-600" onClick={() => remove(m)}><Trash2 size={15} /></button></td></tr>
          ))}
        </Table>
      )}
      {nf && (
        <Modal title="Add class material" onClose={() => setNf(null)} footer={<button className="btn-primary" disabled={!nf.title.trim() || (!nf.url.trim() && !nf.note.trim())} onClick={add}>Share</button>}>
          <div className="space-y-3">
            <Field label="Title"><input className="input" value={nf.title} onChange={(e) => setNf({ ...nf, title: e.target.value })} /></Field>
            <Field label="Type"><select className="input" value={nf.kind} onChange={(e) => setNf({ ...nf, kind: e.target.value })}>{MKINDS.map((k) => <option key={k}>{k}</option>)}</select></Field>
            <Field label="Link (https://…)"><input className="input" value={nf.url} onChange={(e) => setNf({ ...nf, url: e.target.value })} /></Field>
            <Field label="Note (optional)"><textarea className="input" rows={2} value={nf.note} onChange={(e) => setNf({ ...nf, note: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function Results() {
  const { user } = useAuth();
  const [b] = useLoad(() => get('/batches'));
  const batches = (b?.data || []).filter((x) => x.status === 'active' || x.status === 'completed');
  const [batchId, setBatchId] = useState('');
  const [tab, setTab] = useState('results');
  useEffect(() => { if (!batchId && batches.length) setBatchId(String(batches[0].id)); }, [batches, batchId]);
  return (
    <>
      <PageHeader title="Results & materials" subtitle={user.role === 'teacher' ? 'Your batches' : 'Marks, grades and class materials per batch'} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <select className="input !w-72" value={batchId} onChange={(e) => setBatchId(e.target.value)}>{batches.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
        <button className={tab === 'results' ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setTab('results')}>Marks &amp; results</button>
        <button className={tab === 'materials' ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'} onClick={() => setTab('materials')}>Class materials</button>
      </div>
      {!batches.length ? <Empty>No batches{user.role === 'teacher' ? ' assigned to you' : ''} yet.</Empty> : !batchId ? <Loading /> : tab === 'results' ? <Assessments batchId={batchId} key={`a${batchId}`} /> : <Materials batchId={batchId} key={`m${batchId}`} />}
    </>
  );
}
