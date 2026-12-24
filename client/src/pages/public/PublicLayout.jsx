import { useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Mail, MapPin, Menu, MessageCircle, Phone, X } from 'lucide-react';
import { get, logoSrc } from '../../api.js';
import { waLink } from '../../components/tools.jsx';
import { useLoad } from '../../components/ui.jsx';

const LINKS = [['/', 'Home', true], ['/courses', 'Courses'], ['/about', 'About'], ['/track', 'Track'], ['/verify', 'Verify']];

export default function PublicLayout() {
  const [d, loading] = useLoad(() => get('/public/info'));
  const info = d?.data?.courses ? d.data : null;
  const failed = !loading && !info;
  const i = info?.institute || {};
  const [open, setOpen] = useState(false);
  useLocation(); // re-render on navigation so the mobile menu state resets below
  const link = ({ isActive }) => `border-b-2 px-1 py-1 text-sm font-medium transition ${isActive ? 'border-[var(--amber)] text-[var(--deep)]' : 'border-transparent text-slate-600 hover:text-[var(--deep)]'}`;
  return (
    <div className="pub flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <Link to="/" className="display flex items-center gap-2 text-lg font-extrabold text-[var(--deep)]" onClick={() => setOpen(false)}>
            {i.has_logo ? <img src={logoSrc()} alt="" className="h-9 w-auto object-contain" /> : <img src="/icon.svg" alt="" className="h-9 w-9" />}
            <span className="leading-tight">{i.institute_name || 'Pak Skills Hub'}</span>
          </Link>
          <nav className="hidden items-center gap-5 md:flex">
            {LINKS.map(([to, label, end]) => <NavLink key={to} to={to} end={end} className={link}>{label}</NavLink>)}
            <Link to="/login" className="ml-3 text-sm font-semibold text-[var(--deep)]">Login</Link>
            <Link to="/apply" className="btn-primary !py-1.5">Apply now</Link>
          </nav>
          <button className="md:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
        </div>
        {open && (
          <nav className="space-y-1 border-t border-slate-100 bg-white px-4 py-3 md:hidden" onClick={() => setOpen(false)}>
            {LINKS.map(([to, label, end]) => <NavLink key={to} to={to} end={end} className={({ isActive }) => `block rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-50 text-brand-700' : 'text-slate-700'}`}>{label}</NavLink>)}
            <div className="flex gap-2 pt-2"><Link to="/login" className="btn-ghost flex-1">Login</Link><Link to="/apply" className="btn-primary flex-1">Apply now</Link></div>
          </nav>
        )}
      </header>
      <main className="flex-1"><Outlet context={{ info, failed }} /></main>
      <footer className="bg-[var(--night)] text-sm text-emerald-50/75">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 lg:grid-cols-4">
          <div className="lg:col-span-2">
            <div className="flex items-center gap-2 font-bold text-white"><img src="/icon.svg" alt="" className="h-8 w-8" />{i.institute_name}</div>
            <p className="mt-3 max-w-sm">{i.institute_tagline}</p>
          </div>
          <div>
            <div className="mb-3 font-semibold text-white">Explore</div>
            <ul className="space-y-2"><li><Link className="hover:text-white" to="/courses">All courses</Link></li><li><Link className="hover:text-white" to="/about">About us</Link></li><li><Link className="hover:text-white" to="/apply">Apply online</Link></li><li><Link className="hover:text-white" to="/track">Track application</Link></li><li><Link className="hover:text-white" to="/verify">Verify certificate</Link></li><li><a className="hover:text-white" href="https://pakskillshub.com/">Main website</a></li><li><a className="hover:text-white" href="https://pakskillshub.com/privacy/index-en.html">Privacy</a></li></ul>
          </div>
          <div>
            <div className="mb-3 font-semibold text-white">Contact</div>
            <ul className="space-y-2">
              {i.institute_phone && <li className="flex gap-2"><Phone size={15} className="mt-0.5 shrink-0" />{i.institute_phone}</li>}
              {i.institute_email && <li className="flex gap-2"><Mail size={15} className="mt-0.5 shrink-0" />{i.institute_email}</li>}
              {i.institute_city && <li className="flex gap-2"><MapPin size={15} className="mt-0.5 shrink-0" />{i.institute_city}</li>}
            </ul>
          </div>
        </div>
        <div className="border-t border-white/10 py-4 text-center text-xs text-emerald-50/50">© {new Date().getFullYear()} {i.institute_name}. All rights reserved.</div>
      </footer>
      {waLink(i.institute_phone, 'Assalam o Alaikum, I would like to know about admissions.') && (
        <a href={waLink(i.institute_phone, 'Assalam o Alaikum, I would like to know about admissions.')} target="_blank" rel="noreferrer" aria-label="Chat on WhatsApp"
          className="no-print fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25D366] text-white shadow-xl shadow-emerald-900/30 transition hover:scale-105"><MessageCircle size={26} /></a>
      )}
    </div>
  );
}
