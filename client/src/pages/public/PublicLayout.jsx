import { Link, NavLink, Outlet } from 'react-router-dom';
import { GraduationCap, Phone, Mail, MapPin } from 'lucide-react';
import { get } from '../../api.js';
import { useLoad } from '../../components/ui.jsx';

export default function PublicLayout() {
  const [d, loading] = useLoad(() => get('/public/info'));
  const info = d?.data?.courses ? d.data : null;
  const failed = !loading && !info;
  const i = info?.institute || {};
  const link = ({ isActive }) => `rounded-lg px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-600 hover:text-brand-700'}`;
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="flex items-center gap-2 font-bold text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-600 text-white"><GraduationCap size={20} /></span>
            <span className="hidden sm:inline">{i.institute_name || 'Purelogics Digital Institute'}</span>
          </Link>
          <nav className="flex items-center gap-1">
            <NavLink to="/" end className={link}>Courses</NavLink>
            <NavLink to="/track" className={link}>Track</NavLink>
            <NavLink to="/verify" className={link}>Verify</NavLink>
            <Link to="/login" className="btn-ghost !py-1.5">Login</Link>
            <Link to="/apply" className="btn-primary !py-1.5">Apply now</Link>
          </nav>
        </div>
      </header>
      <main className="flex-1"><Outlet context={{ info, failed }} /></main>
      <footer className="bg-slate-900 py-8 text-sm text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 px-4">
          <div><div className="font-bold text-white">{i.institute_name}</div><div className="mt-1 text-slate-400">{i.institute_tagline}</div></div>
          <div className="space-y-1">
            {i.institute_phone && <div className="flex items-center gap-2"><Phone size={14} />{i.institute_phone}</div>}
            {i.institute_email && <div className="flex items-center gap-2"><Mail size={14} />{i.institute_email}</div>}
            {i.institute_city && <div className="flex items-center gap-2"><MapPin size={14} />{i.institute_city}</div>}
          </div>
        </div>
      </footer>
    </div>
  );
}
