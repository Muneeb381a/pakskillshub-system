import { useState } from 'react';
import { Link } from 'react-router-dom';
import { get } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import StudentForm from '../../components/StudentForm.jsx';
import { ExportButton } from '../../components/tools.jsx';
import { Badge, CredentialsModal, Loading, PageHeader, Table, dt, money, useLoad } from '../../components/ui.jsx';

export default function Students() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [r, loading, reload] = useLoad(() => get('/students', { search: search || undefined, status: status || undefined }), [search, status]);
  const { user } = useAuth();
  const [adding, setAdding] = useState(false);
  const [creds, setCreds] = useState(null);
  return (
    <>
      <PageHeader title="Students" subtitle={r ? `${r.total} students` : ''}
        actions={user.role !== 'receptionist' && <button className="btn-primary" onClick={() => setAdding(true)}>+ Add student</button>} />
      <div className="mb-3 flex flex-wrap gap-2">
        <input className="input !w-64" placeholder="Search name, phone, student no, CNIC" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select className="input !w-40" value={status} onChange={(e) => setStatus(e.target.value)}><option value="">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="graduated">Graduated</option></select>
        <ExportButton type="students" />
      </div>
      {loading ? <Loading /> : (
        <Table head={['No.', 'Name', 'Phone', 'Courses', 'Joined', 'Balance due', 'Status']} empty={r?.data?.length ? null : 'No students found.'}>
          {(r?.data || []).map((s) => (
            <tr key={s.id} className="hover:bg-slate-50">
              <td className="td text-slate-500">{s.student_no}</td>
              <td className="td font-medium"><Link className="text-brand-700 hover:underline" to={`/app/students/${s.id}`}>{s.full_name}</Link></td>
              <td className="td">{s.phone}</td><td className="td">{s.courses || '—'}</td><td className="td">{dt(s.joined_on)}</td>
              <td className={`td ${s.balance > 0 ? 'font-semibold text-red-600' : ''}`}>{money(s.balance)}</td><td className="td"><Badge>{s.status}</Badge></td>
            </tr>
          ))}
        </Table>
      )}
      {adding && <StudentForm onClose={() => setAdding(false)} onSaved={(d) => { setAdding(false); setCreds(d.credentials); reload(); }} />}
      <CredentialsModal creds={creds} onClose={() => setCreds(null)} title="Student login" />
    </>
  );
}
