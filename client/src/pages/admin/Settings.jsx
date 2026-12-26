import { useState } from 'react';
import toast from 'react-hot-toast';
import api, { del, get, patch, post, put, errMsg } from '../../api.js';
import { Logo, refreshInfo, useInfo } from '../../components/tools.jsx';
import { useAuth } from '../../auth.jsx';
import { Settings2 } from 'lucide-react';
import { Badge, CredentialsModal, Field, Loading, Modal, PageHeader, Spinner, Table, dt, useLoad } from '../../components/ui.jsx';

function BackupCard() {
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      const res = await api.get('/backup', { responseType: 'blob', timeout: 120000 });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(res.data);
      a.download = `pakskillshub-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
      toast.success('Backup downloaded');
    } catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };
  return (
    <div className="card mb-6 p-5">
      <h2 className="mb-1 font-bold">Database backup</h2>
      <p className="mb-3 text-sm text-slate-600">Download all students, fees and other records as one file, once a week. Keep it somewhere private: it holds personal details. Uploaded files, such as payment screenshots, are not inside it.</p>
      <button className="btn-primary" disabled={busy} onClick={download}>{busy && <Spinner />} Download backup</button>
    </div>
  );
}

function LogoCard() {
  const info = useInfo();
  const [busy, setBusy] = useState(false);
  const [v, setV] = useState(0);
  const upload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) return toast.error('Choose a PNG, JPG or WEBP image.');
    if (file.size > 280_000) return toast.error('The logo must be under 280 KB. Please use a smaller image.');
    const rd = new FileReader();
    rd.onload = async () => {
      setBusy(true);
      try { await put('/settings', { institute_logo: rd.result }); await refreshInfo(); setV((x) => x + 1); toast.success('Logo updated'); window.location.reload(); }
      catch (err) { toast.error(errMsg(err)); } finally { setBusy(false); }
    };
    rd.readAsDataURL(file);
  };
  const remove = async () => { try { await put('/settings', { institute_logo: '' }); await refreshInfo(); toast.success('Logo removed'); window.location.reload(); } catch (err) { toast.error(errMsg(err)); } };
  return (
    <div className="card mb-6 flex flex-wrap items-center gap-4 p-5" data-v={v}>
      <div className="flex h-20 w-32 items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white"><Logo className="max-h-16 max-w-28" fallback={<span className="text-xs text-slate-400">No logo</span>} /></div>
      <div className="flex-1"><h3 className="font-bold">Institute logo</h3><p className="text-xs text-slate-500">Shown on the website, receipts, vouchers, certificates and ID cards. PNG / JPG / WEBP, under 280 KB.</p></div>
      <label className="btn-primary cursor-pointer">{busy && <Spinner />} {info?.institute?.has_logo ? 'Change logo' : 'Upload logo'}<input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={upload} /></label>
      {info?.institute?.has_logo && <button className="btn-ghost" onClick={remove}>Remove</button>}
    </div>
  );
}

function Testimonials() {
  const [r, loading, reload] = useLoad(() => get('/testimonials'));
  const [nf, setNf] = useState(null);
  const add = async () => { try { await post('/testimonials', nf); setNf(null); reload(); toast.success('Review added'); } catch (e) { toast.error(errMsg(e)); } };
  const toggle = async (t) => { try { await patch(`/testimonials/${t.id}`, { is_published: !t.is_published }); reload(); } catch (e) { toast.error(errMsg(e)); } };
  const remove = async (t) => { if (!confirm('Delete this review?')) return; try { await del(`/testimonials/${t.id}`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Student reviews" subtitle="Add reviews (with the student's permission). Published ones appear on the home page." icon={Settings2} actions={<button className="btn-primary" onClick={() => setNf({ name: '', course: '', text: '', rating: 5 })}>+ Add review</button>} />
      {loading ? <Loading /> : (
        <Table head={['Name', 'Course', 'Review', 'Rating', 'Shown', '']} empty={r?.data?.length ? null : 'No reviews yet.'}>
          {(r?.data || []).map((t) => (
            <tr key={t.id}><td className="td font-medium">{t.name}</td><td className="td">{t.course || '—'}</td><td className="td max-w-xs truncate">{t.text}</td><td className="td">{'★'.repeat(t.rating)}</td><td className="td"><Badge>{t.is_published ? 'active' : 'inactive'}</Badge></td>
              <td className="td whitespace-nowrap text-right"><button className="btn-ghost !py-1" onClick={() => toggle(t)}>{t.is_published ? 'Hide' : 'Show'}</button><button className="ml-1 text-xs text-red-600" onClick={() => remove(t)}>Delete</button></td></tr>
          ))}
        </Table>
      )}
      {nf && (
        <Modal title="Add review" onClose={() => setNf(null)} footer={<button className="btn-primary" disabled={!nf.name.trim() || !nf.text.trim()} onClick={add}>Add</button>}>
          <div className="space-y-3">
            <Field label="Student name"><input className="input" value={nf.name} onChange={(e) => setNf({ ...nf, name: e.target.value })} /></Field>
            <Field label="Course"><input className="input" value={nf.course} onChange={(e) => setNf({ ...nf, course: e.target.value })} /></Field>
            <Field label="Review"><textarea className="input" rows={3} maxLength={600} value={nf.text} onChange={(e) => setNf({ ...nf, text: e.target.value })} /></Field>
            <Field label="Rating"><select className="input" value={nf.rating} onChange={(e) => setNf({ ...nf, rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} stars</option>)}</select></Field>
          </div>
        </Modal>
      )}
    </>
  );
}

const FIELDS = [
  ['institute_name', 'Institute name'], ['institute_tagline', 'Tagline'], ['institute_phone', 'Phone'], ['institute_email', 'Email'], ['institute_city', 'Address / city'],
];

export default function Settings() {
  const { user } = useAuth();
  const [s, loading] = useLoad(() => get('/settings'));
  const [u, lu, reloadU] = useLoad(() => get('/users'));
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [nu, setNu] = useState(null);
  const [creds, setCreds] = useState(null);
  const form = f || s?.data;
  if (loading || !form) return <Loading />;
  const set = (k) => (e) => setF({ ...form, [k]: e.target.value });
  const save = async () => { setBusy(true); try { await put('/settings', form); toast.success('Settings saved'); } catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); } };
  const createUser = async () => { try { const r = await post('/users', nu); setNu(null); setCreds(r.login); reloadU(); } catch (e) { toast.error(errMsg(e)); } };
  const toggle = async (x) => { try { await patch(`/users/${x.id}`, { is_active: !x.is_active }); reloadU(); } catch (e) { toast.error(errMsg(e)); } };
  const reset = async (x) => { if (!confirm(`Reset password for ${x.username}?`)) return; try { const r = await post(`/users/${x.id}/reset-password`); setCreds(r.login); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Settings" />
      <LogoCard />
      <div className="card mb-6 space-y-3 p-5">
        <h3 className="font-bold">Institute details (shown on the website, receipts and certificates)</h3>
        <div className="grid gap-3 sm:grid-cols-2">{FIELDS.map(([k, l]) => <Field key={k} label={l}><input className="input" value={form[k] || ''} onChange={set(k)} /></Field>)}</div>
        <Field label="Payment instructions shown on the admission form"><textarea className="input" rows={2} value={form.payment_note || ''} onChange={set('payment_note')} /></Field>
        <Field label="Payment accounts (bank / EasyPaisa / JazzCash numbers)"><textarea className="input" rows={4} value={form.payment_accounts || ''} onChange={set('payment_accounts')} placeholder={'EasyPaisa: 03xx xxxxxxx (Account title)\nBank: Meezan — IBAN PK00…'} /></Field>
        <button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save settings</button>
        <button className="btn-ghost ml-2" onClick={async () => { try { await post('/settings/test-email'); toast.success('Test email sent. Check your inbox.'); } catch (e) { toast.error(errMsg(e)); } }}>Send test email alert</button>
      </div>
      <BackupCard />
      <PageHeader title="Staff accounts" subtitle="Admins have full access; accountants handle fees; receptionists handle applications and inquiries only." actions={<button className="btn-primary" onClick={() => setNu({ username: '', name: '', role: 'accountant' })}>+ New staff account</button>} />
      {lu ? <Loading /> : (
        <Table head={['Username', 'Name', 'Role', 'Last login', 'Status', '']}>
          {(u?.data || []).map((x) => (
            <tr key={x.id}><td className="td">{x.username}</td><td className="td font-medium">{x.name}</td><td className="td capitalize">{x.role}</td><td className="td">{dt(x.last_login)}</td><td className="td"><Badge>{x.is_active ? 'active' : 'inactive'}</Badge></td>
              <td className="td whitespace-nowrap text-right">{x.id !== user.id && <><button className="btn-ghost !py-1" onClick={() => toggle(x)}>{x.is_active ? 'Disable' : 'Enable'}</button><button className="btn-ghost ml-1 !py-1" onClick={() => reset(x)}>Reset password</button></>}</td></tr>
          ))}
        </Table>
      )}
      {nu && (
        <Modal title="New staff account" onClose={() => setNu(null)} footer={<button className="btn-primary" onClick={createUser}>Create</button>}>
          <div className="space-y-3">
            <Field label="Full name"><input className="input" value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} /></Field>
            <Field label="Username"><input className="input" value={nu.username} onChange={(e) => setNu({ ...nu, username: e.target.value })} /></Field>
            <Field label="Role"><select className="input" value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })}><option value="accountant">Accountant</option><option value="receptionist">Receptionist (admission desk)</option><option value="admin">Admin</option></select></Field>
          </div>
        </Modal>
      )}
      <CredentialsModal creds={creds} onClose={() => setCreds(null)} title="Staff login" />
      <div className="mt-8"><Testimonials /></div>
    </>
  );
}
