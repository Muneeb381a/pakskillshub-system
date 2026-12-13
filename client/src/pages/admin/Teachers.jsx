import { useState } from 'react';
import toast from 'react-hot-toast';
import { del, get, post, put, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, CredentialsModal, Field, Loading, Modal, PageHeader, Spinner, Table, day, money, useLoad } from '../../components/ui.jsx';

function Form({ t, onClose, onSaved }) {
  const [f, setF] = useState({ full_name: '', phone: '', email: '', cnic: '', qualification: '', specialization: '', base_salary: 0, bank_details: '', status: 'active', create_login: true, username: '', ...t, join_date: day(t?.join_date) });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const save = async () => {
    setBusy(true);
    try { const r = await (t?.id ? put(`/teachers/${t.id}`, f) : post('/teachers', f)); toast.success('Saved'); onSaved(r.login); }
    catch (e) { toast.error(errMsg(e)); } finally { setBusy(false); }
  };
  return (
    <Modal title={t?.id ? 'Edit teacher' : 'New teacher'} onClose={onClose} wide footer={<button className="btn-primary" disabled={busy} onClick={save}>{busy && <Spinner />} Save</button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Full name *"><input className="input" value={f.full_name} onChange={set('full_name')} /></Field>
        <Field label="Phone"><input className="input" value={f.phone || ''} onChange={set('phone')} /></Field>
        <Field label="Email"><input className="input" type="email" value={f.email || ''} onChange={set('email')} /></Field>
        <Field label="CNIC"><input className="input" value={f.cnic || ''} onChange={set('cnic')} /></Field>
        <Field label="Qualification"><input className="input" value={f.qualification || ''} onChange={set('qualification')} /></Field>
        <Field label="Specialization"><input className="input" value={f.specialization || ''} onChange={set('specialization')} /></Field>
        <Field label="Joining date"><input className="input" type="date" value={f.join_date} onChange={set('join_date')} /></Field>
        <Field label="Monthly salary (Rs)"><input className="input" type="number" min="0" value={f.base_salary} onChange={set('base_salary')} /></Field>
        <Field label="Bank / payment details" className="sm:col-span-2"><input className="input" value={f.bank_details || ''} onChange={set('bank_details')} /></Field>
        {t?.id && <Field label="Status"><select className="input" value={f.status} onChange={set('status')}><option value="active">Active</option><option value="inactive">Inactive</option></select></Field>}
      </div>
      {!t?.id && <div className="mt-3 rounded-lg bg-slate-50 p-3"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.create_login} onChange={set('create_login')} /> Create a login so the teacher can mark attendance</label>
        {f.create_login && <Field label="Username (optional)" className="mt-2"><input className="input" value={f.username} onChange={set('username')} /></Field>}</div>}
    </Modal>
  );
}

export default function Teachers() {
  const { user } = useAuth();
  const isAdmin = user.role === 'admin';
  const [r, loading, reload] = useLoad(() => get('/teachers'));
  const [edit, setEdit] = useState(null);
  const [creds, setCreds] = useState(null);
  const remove = async (t) => { if (!confirm(`Delete ${t.full_name}?`)) return; try { await del(`/teachers/${t.id}`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Teachers" actions={isAdmin && <button className="btn-primary" onClick={() => setEdit({})}>+ New teacher</button>} />
      {loading ? <Loading /> : (
        <Table head={['Name', 'Phone', 'Specialization', 'Salary', 'Active batches', 'Login', 'Status', '']} empty={r?.data?.length ? null : 'No teachers yet.'}>
          {(r?.data || []).map((t) => (
            <tr key={t.id}><td className="td font-medium">{t.full_name}</td><td className="td">{t.phone || '—'}</td><td className="td">{t.specialization || '—'}</td><td className="td">{money(t.base_salary)}</td><td className="td">{t.active_batches}</td><td className="td text-slate-500">{t.username || '—'}</td><td className="td"><Badge>{t.status}</Badge></td>
              <td className="td whitespace-nowrap text-right">{isAdmin && <><button className="btn-ghost !py-1" onClick={() => setEdit(t)}>Edit</button><button className="ml-1 text-xs text-red-600" onClick={() => remove(t)}>Delete</button></>}</td></tr>
          ))}
        </Table>
      )}
      {edit && <Form t={edit.id ? edit : null} onClose={() => setEdit(null)} onSaved={(login) => { setEdit(null); reload(); if (login) setCreds(login); }} />}
      <CredentialsModal creds={creds} onClose={() => setCreds(null)} title="Teacher login created" />
    </>
  );
}
