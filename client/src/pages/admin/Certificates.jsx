import { useState } from 'react';
import toast from 'react-hot-toast';
import { get, post, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Logo, QR } from '../../components/tools.jsx';
import { Badge, Field, Loading, Modal, PageHeader, Print, Spinner, Table, dt, todayStr, useLoad } from '../../components/ui.jsx';

export function CertificatePrint({ id, onClose }) {
  const [r, loading] = useLoad(() => get(`/certificates/${id}/print`), [id]);
  const c = r?.data;
  const url = `${window.location.origin}/verify/${c?.cert_no || ''}`;
  return (
    <Modal title="Certificate" onClose={onClose} wide>
      {loading ? <Loading /> : !c ? <p>Not found.</p> : (
        <Print>
          <div className="mx-auto max-w-2xl border-[6px] border-double border-emerald-700 bg-white p-10 text-center">
            <div className="mb-2 flex justify-center"><Logo className="h-16 w-auto" /></div>
            <div className="text-xs font-bold uppercase tracking-[0.3em] text-emerald-700">{c.institute.institute_name}</div>
            <div className="mt-4 text-3xl font-extrabold tracking-wide text-slate-900">Certificate of Completion</div>
            <div className="mt-6 text-sm text-slate-500">This is to certify that</div>
            <div className="my-2 border-b-2 border-sky-600 pb-1 text-3xl font-bold text-slate-900">{c.student_name}</div>
            {c.father_name && <div className="text-xs text-slate-500">S/D of {c.father_name}</div>}
            <div className="mt-4 text-sm text-slate-600">has successfully completed the course</div>
            <div className="mt-1 text-xl font-bold text-emerald-800">{c.course_name}</div>
            <div className="mt-1 text-xs text-slate-500">{c.duration_weeks ? `${c.duration_weeks} weeks` : ''}{c.total_hours ? ` · ${c.total_hours} hours` : ''}{c.grade ? ` · Grade ${c.grade}` : ''}</div>
            <div className="mt-8 flex items-end justify-between text-xs text-slate-600">
              <div>Issued: <b>{dt(c.issued_on)}</b><br />{c.institute.institute_city}</div>
              <div className="text-right">Certificate no.<br /><b className="text-sm">{c.cert_no}</b></div>
            </div>
            <div className="mt-6 flex items-center justify-center gap-3 text-left text-[10px] text-slate-400"><QR text={url} size={64} /><span>Scan to verify this certificate,<br />or visit {url}</span></div>
            <div className="mt-6 flex justify-between px-8 text-xs text-slate-500"><span className="border-t border-slate-400 px-6 pt-1">Instructor</span><span className="border-t border-slate-400 px-6 pt-1">Director</span></div>
          </div>
        </Print>
      )}
    </Modal>
  );
}

function IssueModal({ onClose, onDone }) {
  const [q, setQ] = useState('');
  const [list, setList] = useState([]);
  const [stu, setStu] = useState(null);
  const [enr, setEnr] = useState('');
  const [f, setF] = useState({ grade: '', issued_on: todayStr() });
  const [busy, setBusy] = useState(false);
  const search = async (v) => { setQ(v); if (v.length > 1) setList((await get('/students', { search: v, limit: 8 })).data); else setList([]); };
  const pick = async (s) => { const r = await get(`/students/${s.id}`); setStu(r.data); setList([]); setEnr(''); };
  const issued = new Set((stu?.certificates || []).map((c) => c.course_name));
  const options = (stu?.enrollments || []).filter((e) => e.status !== 'dropped' && !issued.has(e.course_name));
  const save = async () => {
    setBusy(true);
    try { await post('/certificates', { enrollment_id: Number(enr), ...f }); toast.success('Certificate issued'); onDone(); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title="Issue certificate" onClose={onClose} footer={<button className="btn-primary" disabled={busy || !enr} onClick={save}>{busy && <Spinner />} Issue</button>}>
      <Field label="Find student"><input className="input" placeholder="Name, phone or student no." value={q} onChange={(e) => search(e.target.value)} /></Field>
      {list.length > 0 && <ul className="mt-1 rounded-lg border border-slate-200">{list.map((s) => <li key={s.id}><button className="w-full px-3 py-2 text-left text-sm hover:bg-slate-50" onClick={() => pick(s)}>{s.full_name} <span className="text-slate-400">· {s.student_no}</span></button></li>)}</ul>}
      {stu && (
        <div className="mt-3 space-y-3">
          <p className="text-sm">Student: <b>{stu.student.full_name}</b></p>
          <Field label="Course"><select className="input" value={enr} onChange={(e) => setEnr(e.target.value)}><option value="">Select enrolment</option>{options.map((e) => <option key={e.id} value={e.id}>{e.course_name} — {e.batch_name} ({e.status})</option>)}</select></Field>
          {!options.length && <p className="text-sm text-amber-700">No eligible enrolment (already certified or none).</p>}
          <div className="grid grid-cols-2 gap-3"><Field label="Grade"><input className="input" placeholder="A, B+, Pass…" value={f.grade} onChange={(e) => setF({ ...f, grade: e.target.value })} /></Field>
            <Field label="Issue date"><input className="input" type="date" value={f.issued_on} onChange={(e) => setF({ ...f, issued_on: e.target.value })} /></Field></div>
        </div>
      )}
    </Modal>
  );
}

export default function Certificates() {
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [r, loading, reload] = useLoad(() => get('/certificates', { search: search || undefined }), [search]);
  const [issue, setIssue] = useState(false);
  const [print, setPrint] = useState(null);
  const revoke = async (c) => {
    if (!confirm(c.revoked ? 'Restore this certificate?' : 'Revoke this certificate? It will show as invalid on the verification page.')) return;
    try { await post(`/certificates/${c.id}/revoke`, { revoked: !c.revoked }); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  return (
    <>
      <PageHeader title="Certificates" actions={user.role === 'admin' && <button className="btn-primary" onClick={() => setIssue(true)}>+ Issue certificate</button>} />
      <input className="input mb-3 !w-64" placeholder="Search name / number" value={search} onChange={(e) => setSearch(e.target.value)} />
      {loading ? <Loading /> : (
        <Table head={['Number', 'Student', 'Course', 'Grade', 'Issued', 'Status', '']} empty={r?.data?.length ? null : 'No certificates issued yet.'}>
          {(r?.data || []).map((c) => (
            <tr key={c.id}><td className="td text-slate-500">{c.cert_no}</td><td className="td font-medium">{c.student_name}</td><td className="td">{c.course_name}</td><td className="td">{c.grade || '—'}</td><td className="td">{dt(c.issued_on)}</td><td className="td"><Badge tone={c.revoked ? 'red' : 'green'}>{c.revoked ? 'revoked' : 'valid'}</Badge></td>
              <td className="td whitespace-nowrap text-right"><button className="btn-ghost !py-1" onClick={() => setPrint(c.id)}>Print</button>{user.role === 'admin' && <button className="ml-1 text-xs text-red-600" onClick={() => revoke(c)}>{c.revoked ? 'Restore' : 'Revoke'}</button>}</td></tr>
          ))}
        </Table>
      )}
      {issue && <IssueModal onClose={() => setIssue(false)} onDone={() => { setIssue(false); reload(); }} />}
      {print && <CertificatePrint id={print} onClose={() => setPrint(null)} />}
    </>
  );
}
