import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../auth.jsx';
import { setToken } from '../api.js';
import { post, errMsg } from '../api.js';
import { Field, Spinner } from '../components/ui.jsx';
import { homeFor } from '../App.jsx';

export default function ChangePassword() {
  const { user, ready, refresh, logout } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ current_password: '', new_password: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  if (ready && !user) return <Navigate to="/login" replace />;
  const submit = async (e) => {
    e.preventDefault();
    if (f.new_password !== f.confirm) return toast.error('Passwords do not match.');
    setBusy(true);
    try {
      const r = await post('/auth/change-password', { current_password: f.current_password, new_password: f.new_password });
      setToken(r.data.token);
      await refresh(); toast.success('Password changed.');
      nav(homeFor(user));
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <div className="admin-shell flex items-center justify-center p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
        <h1 className="text-lg font-bold">Change your password</h1>
        {user?.must_change_password && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">You are using a temporary password. Please set your own to continue.</p>}
        <Field label="Current password"><input className="input" type="password" value={f.current_password} onChange={(e) => setF({ ...f, current_password: e.target.value })} /></Field>
        <Field label="New password" hint="At least 8 characters"><input className="input" type="password" value={f.new_password} onChange={(e) => setF({ ...f, new_password: e.target.value })} /></Field>
        <Field label="Confirm new password"><input className="input" type="password" value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy}>{busy && <Spinner />} Save password</button>
        <button type="button" className="block w-full text-center text-sm text-slate-500" onClick={() => { logout(); nav('/login'); }}>Log out</button>
      </form>
    </div>
  );
}
