import toast from 'react-hot-toast';
import { get, patch, errMsg } from '../../api.js';
import { WhatsAppLink } from '../../components/tools.jsx';
import { Loading, PageHeader, Table, dt, useLoad } from '../../components/ui.jsx';

export default function Demos() {
  const [r, loading, reload] = useLoad(() => get('/demos'));
  const update = async (id, body) => { try { await patch(`/inquiries/${id}`, body); reload(); } catch (e) { toast.error(errMsg(e)); } };
  if (loading) return <Loading />;
  const { today, tomorrow } = r;
  const all = r.data || [];
  const groups = [
    ['Today', all.filter((d) => d.demo_date === today)],
    ['Tomorrow', all.filter((d) => d.demo_date === tomorrow)],
    ['Later', all.filter((d) => d.demo_date > tomorrow)],
    ['Last 14 days', all.filter((d) => d.demo_date < today).reverse()],
  ];
  return (
    <>
      <PageHeader title="Demo classes" subtitle="Who is coming for a free demo, who came, and who took admission." />
      {!all.length && <p className="text-sm text-slate-500">No demo classes booked. Bookings from the website appear here; you can also set a demo date from an inquiry's Notes.</p>}
      {groups.filter(([, list]) => list.length).map(([name, list]) => (
        <section key={name} className="mb-6">
          <h2 className="mb-2 font-bold">{name} ({list.length})</h2>
          <Table head={['Date', 'Time', 'Name', 'Phone', 'Course', 'Came?', '']}>
            {list.map((d) => (
              <tr key={d.id}>
                <td className="td">{dt(d.demo_date)}</td><td className="td">{d.demo_time || '—'}</td>
                <td className="td font-medium">{d.full_name}</td><td className="td">{d.phone}</td><td className="td">{d.course_name || '—'}</td>
                <td className="td">
                  <select className="input !w-32 !py-1" value={d.demo_result || ''} onChange={(e) => update(d.id, { demo_result: e.target.value || null })}>
                    <option value="">Not marked</option><option value="attended">Attended</option><option value="missed">Missed</option>
                  </select>
                </td>
                <td className="td whitespace-nowrap text-right">
                  <WhatsAppLink phone={d.phone} text={`Assalam o Alaikum ${d.full_name}, your free demo class at Pak Skills Hub is on ${dt(d.demo_date)}${d.demo_time ? ` at ${d.demo_time}` : ''}. Please confirm.`} />
                  {d.status === 'converted' ? <span className="ml-2 text-xs font-semibold text-emerald-700">Admitted</span>
                    : <button className="btn-ghost ml-2 !py-1" onClick={() => update(d.id, { status: 'converted' })}>Mark admitted</button>}
                </td>
              </tr>
            ))}
          </Table>
        </section>
      ))}
    </>
  );
}
