import { useState } from 'react';
import toast from 'react-hot-toast';
import { get, errMsg } from '../../api.js';
import { Badge, Field, Spinner, dt } from '../../components/ui.jsx';

export default function Track() {
  const [f, setF] = useState({ code: '', phone: '' });
  const [r, setR] = useState(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true); setR(null);
    try { setR((await get(`/public/applications/${encodeURIComponent(f.code.trim())}`, { phone: f.phone })).data); }
    catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <h1 className="mb-1 text-2xl font-bold">Track your application</h1>
      <p className="mb-5 text-sm text-slate-500">Enter the tracking code you received and the phone number you applied with.</p>
      <form onSubmit={submit} className="card space-y-3 p-5">
        <Field label="Tracking code"><input className="input uppercase" placeholder="PLDI-XXXXXX" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} /></Field>
        <Field label="Phone number"><input className="input" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy || !f.code || !f.phone}>{busy && <Spinner />} Check status</button>
      </form>
      {r && (
        <div className="card mt-5 space-y-2 p-5 text-sm">
          <div className="flex items-center justify-between"><b className="text-base">{r.full_name}</b><Badge>{r.status}</Badge></div>
          <div>Course: <b>{r.course_name}</b></div>
          {r.batch_name && <div>Batch: <b>{r.batch_name}</b>{r.schedule ? ` · ${r.schedule}` : ''}{r.start_date ? ` · starts ${dt(r.start_date)}` : ''}</div>}
          <div className="text-slate-500">Applied on {dt(r.created_at)}</div>
          {r.status === 'approved' && <p className="rounded-lg bg-emerald-50 p-3 text-emerald-800">Congratulations! Your admission is confirmed. Our team has shared your student login — use <b>Login</b> to see your fees and attendance.</p>}
          {r.status === 'rejected' && r.review_note && <p className="rounded-lg bg-red-50 p-3 text-red-700">{r.review_note}</p>}
          {r.status === 'pending' && <p className="rounded-lg bg-amber-50 p-3 text-amber-800">Your application is under review. We will contact you soon.</p>}
        </div>
      )}
    </div>
  );
}
