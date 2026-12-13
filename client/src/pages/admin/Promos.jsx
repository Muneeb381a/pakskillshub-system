import { useState } from 'react';
import toast from 'react-hot-toast';
import { Trash2 } from 'lucide-react';
import { del, errMsg, get, patch, post } from '../../api.js';
import { useAuth } from '../../auth.jsx';
import { Badge, Field, Loading, Modal, PageHeader, Table, dt, money, useLoad } from '../../components/ui.jsx';

export default function Promos() {
  const { user } = useAuth();
  const [r, loading, reload] = useLoad(() => get('/promos'));
  const [nf, setNf] = useState(null);
  const isAdmin = user.role === 'admin';
  const create = async () => {
    try { await post('/promos', { ...nf, value: Number(nf.value), max_uses: nf.max_uses ? Number(nf.max_uses) : undefined, valid_until: nf.valid_until || undefined }); setNf(null); reload(); toast.success('Promo code created'); }
    catch (e) { toast.error(errMsg(e)); }
  };
  const toggle = async (p) => { try { await patch(`/promos/${p.id}`, { is_active: !p.is_active }); reload(); } catch (e) { toast.error(errMsg(e)); } };
  const remove = async (p) => { if (!confirm(`Delete code ${p.code}?`)) return; try { await del(`/promos/${p.id}`); reload(); } catch (e) { toast.error(errMsg(e)); } };
  return (
    <>
      <PageHeader title="Promo codes" subtitle="Applicants enter a code on the admission form; the discount is applied automatically when you approve."
        actions={isAdmin && <button className="btn-primary" onClick={() => setNf({ code: '', kind: 'percent', value: 10, description: '', valid_until: '', max_uses: '' })}>+ New code</button>} />
      {loading ? <Loading /> : (
        <Table head={['Code', 'Discount', 'Description', 'Used', 'Valid until', 'Status', '']} empty={r?.data?.length ? null : 'No promo codes yet.'}>
          {(r?.data || []).map((p) => (
            <tr key={p.id}><td className="td font-mono font-bold">{p.code}</td><td className="td">{p.kind === 'percent' ? `${p.value}% off` : `${money(p.value)} off`}</td><td className="td">{p.description || '—'}</td>
              <td className="td">{p.used}{p.max_uses ? ` / ${p.max_uses}` : ''}</td><td className="td">{p.valid_until ? dt(p.valid_until) : 'No expiry'}</td><td className="td"><Badge>{p.is_active ? 'active' : 'inactive'}</Badge></td>
              <td className="td whitespace-nowrap text-right">{isAdmin && <><button className="btn-ghost !py-1" onClick={() => toggle(p)}>{p.is_active ? 'Disable' : 'Enable'}</button>{p.used === 0 && <button className="ml-1 p-1 text-slate-400 hover:text-red-600" onClick={() => remove(p)}><Trash2 size={15} /></button>}</>}</td></tr>
          ))}
        </Table>
      )}
      {nf && (
        <Modal title="New promo code" onClose={() => setNf(null)} footer={<button className="btn-primary" disabled={nf.code.trim().length < 3 || !(Number(nf.value) > 0)} onClick={create}>Create</button>}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code"><input className="input font-mono uppercase" value={nf.code} onChange={(e) => setNf({ ...nf, code: e.target.value.toUpperCase() })} placeholder="EID2026" /></Field>
            <Field label="Type"><select className="input" value={nf.kind} onChange={(e) => setNf({ ...nf, kind: e.target.value })}><option value="percent">Percent of course fee</option><option value="fixed">Fixed amount (Rs)</option></select></Field>
            <Field label={nf.kind === 'percent' ? 'Percent (1–100)' : 'Amount (Rs)'}><input className="input" type="number" min="1" value={nf.value} onChange={(e) => setNf({ ...nf, value: e.target.value })} /></Field>
            <Field label="Max uses (optional)"><input className="input" type="number" min="1" value={nf.max_uses} onChange={(e) => setNf({ ...nf, max_uses: e.target.value })} /></Field>
            <Field label="Valid until (optional)"><input className="input" type="date" value={nf.valid_until} onChange={(e) => setNf({ ...nf, valid_until: e.target.value })} /></Field>
            <Field label="Description"><input className="input" value={nf.description} onChange={(e) => setNf({ ...nf, description: e.target.value })} placeholder="Eid special" /></Field>
          </div>
        </Modal>
      )}
    </>
  );
}
