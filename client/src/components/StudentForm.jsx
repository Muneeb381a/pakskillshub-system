import { useState } from 'react';
import toast from 'react-hot-toast';
import { get, post, put, errMsg } from '../api.js';
import { useAuth } from '../auth.jsx';
import { Field, Modal, Spinner, useLoad } from './ui.jsx';

const FIELDS = [
  ['full_name', 'Full name *'], ['father_name', 'Father name'], ['phone', 'Phone *'], ['whatsapp', 'WhatsApp'],
  ['cnic', 'CNIC / B-Form'], ['date_of_birth', 'Date of birth', 'date'], ['email', 'Email', 'email'], ['city', 'City'],
  ['education', 'Education'], ['occupation', 'Occupation'],
];

/** Add a new student (no `student`), or edit an existing one. */
export default function StudentForm({ student, onClose, onSaved }) {
  const { user } = useAuth();
  const adding = !student;
  const [batches] = useLoad(() => (adding ? get('/batches') : Promise.resolve({ data: [] })), []);
  const [f, setF] = useState(() => ({
    ...Object.fromEntries([...FIELDS.map(([k]) => k), 'gender', 'address'].map((k) => [k, student?.[k] || ''])),
    date_of_birth: student?.date_of_birth ? new Date(student.date_of_birth).toLocaleDateString('en-CA') : '',
    status: student?.status || 'active', batch_id: '', discount: 0, installments: '',
  }));
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const save = async (extra = {}) => {
    setBusy(true);
    try {
      if (adding) {
        const r = await post('/students', { ...f, batch_id: Number(f.batch_id) || null, discount: Number(f.discount) || 0, ...extra });
        toast.success('Student added'); onSaved(r.data);
      } else {
        await put(`/students/${student.id}`, f);
        toast.success('Saved'); onSaved();
      }
    } catch (e) {
      const code = e.response?.data?.code;
      if (code === 'DUPLICATE_PHONE' && confirm(`${errMsg(e)}\nAdd another student with the same phone?`)) return save({ ...extra, allow_duplicate: true });
      if (code === 'BATCH_FULL' && confirm(`${errMsg(e)}\nEnrol anyway?`)) return save({ ...extra, override_capacity: true });
      toast.error(errMsg(e));
    } finally { setBusy(false); }
  };

  return (
    <Modal wide title={adding ? 'Add student' : 'Edit student'} onClose={onClose}
      footer={<button className="btn-primary" disabled={busy || !f.full_name.trim() || (adding && !f.phone.trim())} onClick={() => save()}>{busy && <Spinner />} {adding ? 'Add student' : 'Save'}</button>}>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map(([k, label, type]) => <Field key={k} label={label}><input className="input" type={type || 'text'} value={f[k]} onChange={set(k)} /></Field>)}
        <Field label="Gender"><select className="input" value={f.gender} onChange={set('gender')}><option value="">—</option><option value="male">Male</option><option value="female">Female</option></select></Field>
        {!adding && <Field label="Status"><select className="input" value={f.status} onChange={set('status')}><option value="active">Active</option><option value="inactive">Inactive</option><option value="graduated">Graduated</option></select></Field>}
        <Field label="Address" className="sm:col-span-2"><input className="input" value={f.address} onChange={set('address')} /></Field>
        {adding && <Field label="Batch" hint="Choosing a batch also creates the fee plan. You can also enrol later."><select className="input" value={f.batch_id} onChange={set('batch_id')}><option value="">Not now</option>{(batches?.data || []).filter((x) => x.status === 'active').map((x) => <option key={x.id} value={x.id}>{x.course_name ? `${x.course_name} — ` : ''}{x.name} ({x.enrolled}/{x.capacity})</option>)}</select></Field>}
        {adding && f.batch_id && <Field label="Instalments" hint="Leave empty for the course default."><input className="input" type="number" min="1" max="12" placeholder="Course default" value={f.installments} onChange={set('installments')} /></Field>}
        {adding && user.role === 'admin' && <Field label="Discount (Rs)"><input className="input" type="number" min="0" value={f.discount} onChange={set('discount')} /></Field>}
      </div>
    </Modal>
  );
}
