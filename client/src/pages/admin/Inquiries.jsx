import { useState } from 'react';
import toast from 'react-hot-toast';
import { del, get, patch, post, errMsg } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { ExportButton } from '../../components/tools.jsx';
import { Badge, Field, Loading, Modal, PageHeader, Spinner, Table, dt, useLoad } from '../../components/ui.jsx';

const STATUSES = ['new', 'contacted', 'interested', 'converted', 'lost'];
const SOURCES = { website: 'Website', google: 'Google', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', tiktok: 'TikTok', whatsapp: 'WhatsApp', flyer: 'Flyer', banner: 'Banner', walk_in: 'Walk-in', phone: 'Phone call', referral: 'Referral', other: 'Other' };

function Notes({ inq, onClose, onChange }) {
  const [n, loading, reload] = useLoad(() => get(`/inquiries/${inq.id}/notes`));
  const [text, setText] = useState('');
  const [fu, setFu] = useState(inq.follow_up_date?.slice(0, 10) || '');
  const [demo, setDemo] = useState({ demo_date: inq.demo_date || '', demo_time: inq.demo_time || '' });
  const saveDemo = async () => { try { await patch(`/inquiries/${inq.id}`, { demo_date: demo.demo_date || null, demo_time: demo.demo_time }); toast.success('Demo class saved'); onChange(); } catch (e) { toast.error(errMsg(e)); } };
  const add = async () => {
    try { await post(`/inquiries/${inq.id}/notes`, { note: text }); setText(''); reload(); } catch (e) { toast.error(errMsg(e)); }
  };
  const saveFu = async () => { try { await patch(`/inquiries/${inq.id}`, { follow_up_date: fu || null }); toast.success('Follow-up saved'); onChange(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <Modal title={`${inq.full_name} — ${inq.phone}`} onClose={onClose}>
      <p className="mb-3 text-sm text-slate-600">{inq.course_name ? `Interested in ${inq.course_name}. ` : ''}{inq.message}</p>
      <div className="mb-4 flex items-end gap-2"><Field label="Follow-up date" className="flex-1"><input type="date" className="input" value={fu} onChange={(e) => setFu(e.target.value)} /></Field><button className="btn-ghost" onClick={saveFu}>Save</button></div>
      <div className="mb-4 flex items-end gap-2">
        <Field label="Demo class date" className="flex-1"><input type="date" className="input" value={demo.demo_date} onChange={(e) => setDemo({ ...demo, demo_date: e.target.value })} /></Field>
        <Field label="Time" className="flex-1"><input className="input" placeholder="3:00 PM" value={demo.demo_time} onChange={(e) => setDemo({ ...demo, demo_time: e.target.value })} /></Field>
        <button className="btn-ghost" onClick={saveDemo}>Save</button>
      </div>
      <div className="mb-3 flex gap-2"><input className="input" placeholder="Add a note (call summary…)" value={text} onChange={(e) => setText(e.target.value)} /><button className="btn-primary" disabled={!text.trim()} onClick={add}>Add</button></div>
      {loading ? <Loading /> : <ul className="space-y-2 text-sm">{(n?.data || []).map((x) => <li key={x.id} className="rounded-lg bg-slate-50 p-2">{x.note}<div className="text-xs text-slate-400">{x.created_by} · {dt(x.created_at)}</div></li>)}{!n?.data?.length && <li className="text-slate-400">No notes yet.</li>}</ul>}
    </Modal>
  );
}

export default function Inquiries() {
  const { user } = useAuth();
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [r, loading, reload] = useLoad(() => get('/inquiries', { status: status || undefined, search: search || undefined }), [status, search]);
  const [sources] = useLoad(() => get('/inquiry-sources'), [r]);
  const [sel, setSel] = useState(null);
  const change = async (id, body) => { try { await patch(`/inquiries/${id}`, body); reload(); } catch (e) { toast.error(errMsg(e)); } };
  const setS = (id, s) => change(id, { status: s });
  const remove = async (id) => { if (!confirm('Delete this inquiry?')) return; try { await del(`/inquiries/${id}`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Inquiries" subtitle="People who asked a question on the website. Follow up and convert them to admissions." actions={<ExportButton type="inquiries" />} />
      <div className="mb-3 flex flex-wrap gap-2">
        {['', 'due', ...STATUSES].map((s) => <button key={s} onClick={() => setStatus(s)} className={status === s ? 'btn-primary !py-1.5' : 'btn-ghost !py-1.5'}>{s === '' ? 'All' : s === 'due' ? 'Follow-up due' : s}</button>)}
        <input className="input !w-56" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>
      {!!sources?.data?.length && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-slate-500">Last 30 days came from:</span>
          {sources.data.map((x) => <span key={x.source} className="rounded-full border border-slate-200 bg-white px-3 py-1">{SOURCES[x.source] || x.source}: <b>{x.total}</b>{x.converted ? ` (${x.converted} admitted)` : ''}</span>)}
        </div>
      )}
      {loading ? <Loading /> : (
        <Table head={['Name', 'Phone', 'Course', 'Source', 'Received', 'Follow-up', 'Status', '']} empty={r?.data?.length ? null : 'No inquiries.'}>
          {(r?.data || []).map((i) => (
            <tr key={i.id}>
              <td className="td font-medium">{i.full_name}</td><td className="td">{i.phone}</td><td className="td">{i.course_name || '—'}</td>
              <td className="td"><select className="input !w-32 !py-1" value={i.source} onChange={(e) => change(i.id, { source: e.target.value })}>{Object.entries(SOURCES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></td>
              <td className="td">{dt(i.created_at)}</td><td className="td">{dt(i.follow_up_date)}</td>
              <td className="td"><select className="input !w-32 !py-1" value={i.status} onChange={(e) => setS(i.id, e.target.value)}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></td>
              <td className="td text-right"><button className="btn-ghost !py-1" onClick={() => setSel(i)}>Notes</button>{user.role === 'admin' && <button className="ml-1 text-xs text-red-600" onClick={() => remove(i.id)}>Delete</button>}</td>
            </tr>
          ))}
        </Table>
      )}
      {sel && <Notes inq={sel} onClose={() => setSel(null)} onChange={reload} />}
    </>
  );
}
