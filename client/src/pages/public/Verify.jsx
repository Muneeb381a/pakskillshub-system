import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BadgeCheck, XCircle } from 'lucide-react';
import { get, errMsg } from '../../api.js';
import { Field, Spinner, dt } from '../../components/ui.jsx';

export default function Verify() {
  const { no } = useParams();
  const nav = useNavigate();
  const [q, setQ] = useState(no || '');
  const [r, setR] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!no) return;
    setBusy(true); setR(null); setErr('');
    get(`/public/certificates/${encodeURIComponent(no.trim())}`).then((x) => setR(x.data)).catch((e) => setErr(errMsg(e))).finally(() => setBusy(false));
  }, [no]);
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="mb-1 text-2xl font-bold">Verify a certificate</h1>
      <p className="mb-5 text-sm text-slate-500">Enter the certificate number printed on the certificate.</p>
      <form onSubmit={(e) => { e.preventDefault(); nav(`/verify/${q.trim()}`); }} className="card space-y-3 p-5">
        <Field label="Certificate number"><input className="input uppercase" placeholder="PSH-C-2026-0001-K7M3QD" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
        <button className="btn-primary w-full" disabled={busy || !q.trim()}>{busy && <Spinner />} Verify</button>
      </form>
      {err && <div className="card mt-5 flex items-center gap-3 p-5 text-red-700"><XCircle /> {err}</div>}
      {r && (
        <div className={`card mt-5 space-y-1 p-5 text-sm ${r.revoked ? 'border-red-300' : 'border-emerald-300'}`}>
          <div className={`mb-2 flex items-center gap-2 text-base font-bold ${r.revoked ? 'text-red-700' : 'text-emerald-700'}`}>{r.revoked ? <><XCircle /> Certificate revoked</> : <><BadgeCheck /> Valid certificate</>}</div>
          <div>Awarded to: <b>{r.full_name}</b></div>
          <div>Course: <b>{r.course_name}</b>{r.total_hours ? ` (${r.total_hours} hrs)` : ''}</div>
          {r.grade && <div>Grade: <b>{r.grade}</b></div>}
          <div>Issued: <b>{dt(r.issued_on)}</b></div>
          <div className="text-slate-400">No. {r.cert_no}</div>
        </div>
      )}
    </div>
  );
}
