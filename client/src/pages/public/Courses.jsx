import { useMemo, useState } from 'react';
import { useOutletContext, useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { ApiError, Loading } from '../../components/ui.jsx';
import { CourseCard } from '../../components/public.jsx';

export default function Courses() {
  const { info, failed } = useOutletContext();
  const [sp, setSp] = useSearchParams();
  const [q, setQ] = useState('');
  const cat = sp.get('category') || '';
  const cats = useMemo(() => [...new Set((info?.courses || []).map((c) => c.category).filter(Boolean))], [info]);
  if (!info) return failed ? <ApiError /> : <Loading />;
  const list = info.courses.filter((c) => (!cat || c.category === cat) && (!q || `${c.name} ${c.tagline} ${c.category}`.toLowerCase().includes(q.toLowerCase())));
  const pick = (c) => (c ? setSp({ category: c }) : setSp({}));
  return (
    <>
      <section className="bg-gradient-to-br from-emerald-900 to-sky-900 py-14 text-center text-white">
        <h1 className="text-3xl font-extrabold sm:text-4xl">All courses</h1>
        <p className="mx-auto mt-2 max-w-xl px-4 text-emerald-50/90">Practical, project-based programmes in programming, design, marketing and online income.</p>
      </section>
      <div className="mx-auto max-w-6xl px-4 py-10">
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-72"><Search size={16} className="absolute left-3 top-2.5 text-slate-400" /><input className="input !pl-9" placeholder="Search courses" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <button onClick={() => pick('')} className={`rounded-full px-4 py-1.5 text-sm font-medium ${!cat ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>All</button>
          {cats.map((c) => <button key={c} onClick={() => pick(c)} className={`rounded-full px-4 py-1.5 text-sm font-medium ${cat === c ? 'bg-brand-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{c}</button>)}
        </div>
        {list.length === 0 ? <p className="py-16 text-center text-slate-500">No courses match your search.</p> : (
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{list.map((c) => <CourseCard key={c.id} c={c} batches={info.batches} />)}</div>
        )}
      </div>
    </>
  );
}
