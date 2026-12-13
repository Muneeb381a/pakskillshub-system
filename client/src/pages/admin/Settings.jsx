import { useState } from 'react';
import toast from 'react-hot-toast';
import { get, patch, post, put, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, CredentialsModal, Field, Loading, Modal, PageHeader, Spinner, Table, dt, useLoad } from '../../components/ui.jsx';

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
      <div className="card mb-6 space-y-3 p-5">
        <h3 className="font-bold">Institute details (shown on the website, receipts and certificates)</h3>
        <div className="grid gap-3 sm:grid-cols-2">{FIELDS.map(([k, l]) => <Field key={k} label={l}><input className="input" value={form[k] || ''} onChange={set(k)} /></Field>)}</div>
        <Field label="Payment instructions shown on the admission form"><textarea className="input" rows={2} value={form.payment_note || ''} onChange={set('payment_note')} /></Field>
        <Field label="Payment accounts (bank / EasyPaisa / JazzCash numbers)"><textarea className="input" rows={4} value={form.payment_accounts || ''} onChange={set('payment_accounts')} placeholder={'EasyPaisa: 03xx xxxxxxx (Account title)\nBank: Meezan — IBAN PK00…'} /></Field>
        <button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save settings</button>
      </div>
      <PageHeader title="Staff accounts" subtitle="Admins have full access; accountants handle fees and records." actions={<button className="btn-primary" onClick={() => setNu({ username: '', name: '', role: 'accountant' })}>+ New staff account</button>} />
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
            <Field label="Role"><select className="input" value={nu.role} onChange={(e) => setNu({ ...nu, role: e.target.value })}><option value="accountant">Accountant</option><option value="admin">Admin</option></select></Field>
          </div>
        </Modal>
      )}
      <CredentialsModal creds={creds} onClose={() => setCreds(null)} title="Staff login" />
    </>
  );
}
