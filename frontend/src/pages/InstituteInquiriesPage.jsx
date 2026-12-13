import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { PhoneCall, Plus, Search, MessageSquarePlus, Trash2, Phone, Mail, CalendarClock, UserPlus, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../components/layout/Layout';
import PageHeader from '../components/ui/PageHeader';
import Button from '../components/ui/Button';
import Modal from '../components/ui/Modal';
import EmptyState from '../components/ui/EmptyState';
import { PageLoader } from '../components/ui/Spinner';
import { INPUT_CLS, SELECT_CLS } from '../components/ui/Input';
import {
  getInquiries, createInquiry, updateInquiry, deleteInquiry, getInquiryNotes, addInquiryNote, getCourses, unwrap, errMsg,
} from '../api/institute';

const STATUSES = ['new', 'contacted', 'interested', 'converted', 'lost'];
const SOURCES = [['walk_in', 'Walk-in'], ['phone', 'Phone call'], ['whatsapp', 'WhatsApp'], ['facebook', 'Facebook'], ['instagram', 'Instagram'], ['referral', 'Referral'], ['website', 'Website'], ['other', 'Other']];
const BADGE = {
  new: 'bg-sky-100 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300',
  contacted: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  interested: 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300',
  converted: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
  lost: 'bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-400',
};
const lbl = 'block text-xs font-semibold text-slate-600 dark:text-slate-400 uppercase tracking-wide mb-1.5';
const fmt = (d) => new Date(d).toLocaleDateString('en-PK', { day: 'numeric', month: 'short', year: 'numeric' });
const waLink = (phone) => {
  const d = String(phone).replace(/\D/g, '');
  return `https://wa.me/${d.startsWith('0') ? `92${d.slice(1)}` : d}`;
};

function NewInquiryModal({ courses, onClose, onSaved }) {
  const [f, setF] = useState({ full_name: '', phone: '', email: '', city: '', course_id: '', source: 'walk_in', message: '', follow_up_date: '' });
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setF(p => ({ ...p, [k]: e.target.value }));
  async function save(e) {
    e.preventDefault(); setSaving(true);
    try { await createInquiry(f); toast.success('Inquiry added'); onSaved(); } catch (ex) { toast.error(errMsg(ex)); } finally { setSaving(false); }
  }
  return (
    <Modal isOpen onClose={onClose} title="Add inquiry" size="md">
      <form onSubmit={save} className="p-6 space-y-4">
        <div className="grid sm:grid-cols-2 gap-4">
          <div><label className={lbl}>Name *</label><input required className={INPUT_CLS} value={f.full_name} onChange={set('full_name')} /></div>
          <div><label className={lbl}>Phone *</label><input required inputMode="tel" className={INPUT_CLS} value={f.phone} onChange={set('phone')} /></div>
          <div><label className={lbl}>Email</label><input type="email" className={INPUT_CLS} value={f.email} onChange={set('email')} /></div>
          <div><label className={lbl}>City</label><input className={INPUT_CLS} value={f.city} onChange={set('city')} /></div>
          <div><label className={lbl}>Interested in</label><select className={SELECT_CLS} value={f.course_id} onChange={set('course_id')}><option value="">—</option>{courses.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <div><label className={lbl}>Source</label><select className={SELECT_CLS} value={f.source} onChange={set('source')}>{SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="sm:col-span-2"><label className={lbl}>Follow up on</label><input type="date" className={INPUT_CLS} value={f.follow_up_date} onChange={set('follow_up_date')} /></div>
          <div className="sm:col-span-2"><label className={lbl}>Notes</label><textarea rows={3} className={INPUT_CLS} value={f.message} onChange={set('message')} /></div>
        </div>
        <div className="flex justify-end gap-2"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" loading={saving}>Add</Button></div>
      </form>
    </Modal>
  );
}

function DetailModal({ inquiry, onClose, onChanged }) {
  const navigate = useNavigate();
  const [notes, setNotes] = useState(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const loadNotes = useCallback(() => getInquiryNotes(inquiry.id).then(r => setNotes(unwrap(r) || [])).catch(() => setNotes([])), [inquiry.id]);
  useEffect(() => { loadNotes(); }, [loadNotes]);

  async function patch(data) {
    try { await updateInquiry(inquiry.id, data); onChanged(); } catch (e) { toast.error(errMsg(e)); }
  }
  async function addNote(e) {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy(true);
    try { await addInquiryNote(inquiry.id, note.trim()); setNote(''); await loadNotes(); onChanged(); } catch (ex) { toast.error(errMsg(ex)); } finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm('Delete this inquiry and its notes?')) return;
    try { await deleteInquiry(inquiry.id); toast.success('Deleted'); onChanged(true); } catch (e) { toast.error(errMsg(e)); }
  }
  const startAdmission = () => {
    const q = new URLSearchParams({ new: '1', name: inquiry.full_name, phone: inquiry.phone, email: inquiry.email || '', city: inquiry.city || '', course: inquiry.course_id || '', inquiry: inquiry.id });
    navigate(`/institute/applications?${q}`);
  };

  return (
    <Modal isOpen onClose={onClose} title={inquiry.full_name} size="lg">
      <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
          <a href={`tel:${inquiry.phone}`} className="inline-flex items-center gap-1.5 hover:text-indigo-600"><Phone size={14} />{inquiry.phone}</a>
          <a href={waLink(inquiry.phone)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-emerald-600 hover:underline"><MessageCircle size={14} />WhatsApp</a>
          {inquiry.email && <span className="inline-flex items-center gap-1.5"><Mail size={14} />{inquiry.email}</span>}
          {inquiry.city && <span>{inquiry.city}</span>}
        </div>
        <div className="grid sm:grid-cols-3 gap-3 text-sm">
          <div><label className={lbl}>Status</label>
            <select className={SELECT_CLS} value={inquiry.status} onChange={e => patch({ status: e.target.value })}>{STATUSES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></div>
          <div><label className={lbl}>Follow up on</label>
            <input type="date" className={INPUT_CLS} value={inquiry.follow_up_date ? String(inquiry.follow_up_date).slice(0, 10) : ''} onChange={e => patch({ follow_up_date: e.target.value || null })} /></div>
          <div><label className={lbl}>Interested in</label><p className="py-2.5 font-medium text-slate-800 dark:text-slate-200">{inquiry.course_name || '—'}</p></div>
        </div>
        {inquiry.message && <div className="rounded-xl bg-slate-50 dark:bg-slate-900/40 p-3.5 text-sm text-slate-700 dark:text-slate-300 whitespace-pre-line"><span className="text-xs font-semibold text-slate-400 uppercase block mb-1">Their message</span>{inquiry.message}</div>}

        <form onSubmit={addNote} className="flex gap-2">
          <input className={INPUT_CLS} placeholder="Add a note — e.g. called, wants evening batch…" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} />
          <Button type="submit" icon={MessageSquarePlus} loading={busy}>Add</Button>
        </form>
        <ul className="space-y-2.5">
          {(notes || []).map(n => (
            <li key={n.id} className="rounded-xl border border-slate-100 dark:border-slate-700 p-3 text-sm">
              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">{n.note}</p>
              <p className="text-[11px] text-slate-400 mt-1">{n.created_by} · {new Date(n.created_at).toLocaleString('en-PK')}</p>
            </li>))}
          {notes && notes.length === 0 && <li className="text-xs text-slate-400">No notes yet.</li>}
        </ul>

        <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-700">
          <button onClick={remove} className="text-sm text-slate-400 hover:text-red-500 inline-flex items-center gap-1.5"><Trash2 size={14} />Delete</button>
          {inquiry.status !== 'converted' && <Button icon={UserPlus} onClick={startAdmission}>Start admission</Button>}
        </div>
      </div>
    </Modal>
  );
}

export default function InstituteInquiriesPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || '';
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState('');
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState(null);

  const load = useCallback(async () => {
    try {
      const r = await getInquiries({ status: status || undefined, search: search || undefined });
      setRows(unwrap(r)); setTotal(r.total ?? r.data?.total ?? 0);
    } catch (e) { toast.error(errMsg(e, 'Could not load inquiries')); setRows([]); }
  }, [status, search]);
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);
  useEffect(() => { getCourses().then(r => setCourses(unwrap(r) || [])).catch(() => {}); }, []);

  const open = rows?.find(r => r.id === openId);
  const setStatus = (s) => setParams(s ? { status: s } : {});
  const tabs = [['', 'All'], ['new', 'New'], ['due', 'Follow-up due'], ['contacted', 'Contacted'], ['interested', 'Interested'], ['converted', 'Converted'], ['lost', 'Lost']];

  return (
    <Layout>
      <div className="p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto">
        <PageHeader icon={PhoneCall} title="Inquiries" subtitle="Leads from the website, calls and walk-ins" actions={<Button icon={Plus} onClick={() => setAdding(true)}>Add inquiry</Button>} />
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl flex-wrap">
            {tabs.map(([v, l]) => (
              <button key={v} onClick={() => setStatus(v)} className={`px-3.5 py-1.5 rounded-lg text-sm font-semibold transition ${status === v ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm' : 'text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'}`}>{l}</button>))}
          </div>
          <div className="relative ml-auto w-full sm:w-64"><Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className={`${INPUT_CLS} pl-9`} placeholder="Search name, phone, email" value={search} onChange={e => setSearch(e.target.value)} /></div>
        </div>

        {!rows ? <PageLoader /> : rows.length === 0
          ? <EmptyState icon={PhoneCall} title="No inquiries here" description="Inquiries from your public site appear here automatically. You can also log calls and walk-ins." actionLabel="Add inquiry" onAction={() => setAdding(true)} />
          : <>
            <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 divide-y divide-slate-100 dark:divide-slate-700">
              {rows.map(r => {
                const due = r.follow_up_date && !['converted', 'lost'].includes(r.status) && new Date(r.follow_up_date) <= new Date(new Date().toDateString());
                return (
                  <button key={r.id} onClick={() => setOpenId(r.id)} className="w-full text-left px-5 py-4 flex flex-wrap items-center gap-x-6 gap-y-1.5 hover:bg-slate-50 dark:hover:bg-slate-700/40 transition">
                    <div className="min-w-0 flex-1 basis-56">
                      <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">{r.full_name}</p>
                      <p className="text-xs text-slate-500 truncate">{r.phone}{r.course_name ? ` · ${r.course_name}` : ''}</p>
                    </div>
                    <span className="text-xs text-slate-400 w-24">{SOURCES.find(s => s[0] === r.source)?.[1] || r.source}</span>
                    {r.follow_up_date && <span className={`text-xs inline-flex items-center gap-1 ${due ? 'text-rose-600 font-semibold' : 'text-slate-400'}`}><CalendarClock size={12} />{fmt(r.follow_up_date)}</span>}
                    <span className="text-xs text-slate-400 w-24">{fmt(r.created_at)}</span>
                    <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 capitalize ${BADGE[r.status]}`}>{r.status}</span>
                  </button>);
              })}
            </div>
            <p className="text-xs text-slate-400">{rows.length} of {total}</p>
          </>}
      </div>
      {adding && <NewInquiryModal courses={courses} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      {open && <DetailModal inquiry={open} onClose={() => setOpenId(null)} onChanged={(closed) => { if (closed) setOpenId(null); load(); }} />}
    </Layout>
  );
}
