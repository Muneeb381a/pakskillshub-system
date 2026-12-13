import { useState } from 'react';
import { get } from '../../api.js';
import { Loading, PageHeader, Table, useLoad } from '../../components/ui.jsx';

const when = (t) => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });

export default function Audit() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(0);
  const [r, loading] = useLoad(() => get('/audit', { search: search || undefined, limit: 50, offset: page * 50 }), [search, page]);
  const total = r?.total || 0;
  return (
    <>
      <PageHeader title="Activity log" subtitle="Who did what — payments voided, fees changed, approvals, salary payments, settings and more." />
      <input className="input mb-3 !w-72" placeholder="Search action, person, detail" value={search} onChange={(e) => { setSearch(e.target.value); setPage(0); }} />
      {loading ? <Loading /> : (
        <>
          <Table head={['When', 'Who', 'Action', 'Detail']} empty={r?.data?.length ? null : 'No activity recorded yet.'}>
            {(r?.data || []).map((a) => (
              <tr key={a.id}><td className="td whitespace-nowrap text-slate-500">{when(a.at)}</td><td className="td font-medium">{a.user_name || 'System'}</td><td className="td"><span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs">{a.action}</span></td><td className="td text-slate-600">{a.detail || ''}</td></tr>
            ))}
          </Table>
          <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
            <button className="btn-ghost !py-1" disabled={page === 0} onClick={() => setPage(page - 1)}>← Newer</button>
            <span>{total ? `${page * 50 + 1}–${Math.min(total, page * 50 + 50)} of ${total}` : ''}</span>
            <button className="btn-ghost !py-1" disabled={(page + 1) * 50 >= total} onClick={() => setPage(page + 1)}>Older →</button>
          </div>
        </>
      )}
    </>
  );
}
