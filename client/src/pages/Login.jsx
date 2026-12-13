import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { GraduationCap } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { errMsg } from '../api.js';
import { Field, Spinner } from '../components/ui.jsx';
import { homeFor } from '../App.jsx';

export default function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ username: '', password: '' });
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    try {
      const u = await login(f.username, f.password);
      nav(u.must_change_password ? '/change-password' : homeFor(u));
    } catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
  };
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-emerald-50 to-sky-50 p-4">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4 p-7">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-brand-600 text-white"><GraduationCap /></div>
          <h1 className="text-lg font-bold">Purelogics Digital Institute</h1>
          <p className="text-sm text-slate-500">Staff, teacher &amp; student login</p>
        </div>
        <Field label="Username"><input className="input" autoFocus autoComplete="username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></Field>
        <button className="btn-primary w-full" disabled={busy || !f.username || !f.password}>{busy && <Spinner />} Log in</button>
        <Link to="/" className="block text-center text-sm text-slate-500 hover:text-brand-700">← Back to website</Link>
      </form>
    </div>
  );
}
