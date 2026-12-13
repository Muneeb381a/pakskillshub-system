import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, GraduationCap, LogOut, Menu, X } from 'lucide-react';
import { useAuth } from '../../auth.jsx';
import { get } from '../../api.js';
import { NAV_GROUPS, navFor } from '../../nav.js';

const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'U';

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [badges, setBadges] = useState({});
  const isStaff = user.role === 'admin' || user.role === 'accountant';

  // Live counters for the sidebar (pending applications, new inquiries).
  useEffect(() => {
    if (!isStaff) return undefined;
    const load = () => get('/dashboard').then((r) => setBadges({ '/app/applications': r.data.applications.pending, '/app/inquiries': r.data.inquiries.new_inquiries })).catch(() => {});
    load();
    const t = setInterval(load, 90000);
    return () => clearInterval(t);
  }, [isStaff, pathname === '/app/applications' || pathname === '/app/inquiries']);

  useEffect(() => setOpen(false), [pathname]);
  const [, title] = navFor(pathname);

  const Side = (
    <div className="glass-dark flex h-full flex-col px-4 py-5">
      <div className="mb-6 flex items-center gap-3 px-1">
        <span className="floaty flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 to-sky-500 text-white shadow-lg shadow-emerald-500/30"><GraduationCap size={22} /></span>
        <div className="leading-tight"><div className="font-extrabold text-white">Purelogics</div><div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-emerald-300">Digital Institute</div></div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto pr-1">
        {NAV_GROUPS.map(([group, items]) => {
          const visible = items.filter((i) => i[3].includes(user.role));
          if (!visible.length) return null;
          return (
            <div key={group}>
              <div className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.2em] text-emerald-300/60">{group}</div>
              <div className="space-y-1">
                {visible.map(([to, label, Icon, , end]) => (
                  <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
                    <span className="nav-chip"><Icon size={16} /></span>
                    <span className="flex-1">{label}</span>
                    {badges[to] > 0 && <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-extrabold text-amber-950 shadow">{badges[to]}</span>}
                  </NavLink>
                ))}
              </div>
            </div>
          );
        })}
      </nav>

      <a href="/" target="_blank" rel="noreferrer" className="nav-item mt-3"><span className="nav-chip"><ExternalLink size={15} /></span>Public website</a>
      <div className="mt-3 flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.07] p-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-sky-500 text-sm font-extrabold text-white">{initials(user.name)}</span>
        <div className="min-w-0 flex-1 leading-tight"><div className="truncate text-sm font-semibold text-white">{user.name}</div><div className="text-[11px] capitalize text-emerald-300">{user.role}</div></div>
        <button title="Log out" onClick={() => { logout(); nav('/login'); }} className="rounded-lg p-2 text-emerald-100/70 hover:bg-white/10 hover:text-white"><LogOut size={16} /></button>
      </div>
    </div>
  );

  return (
    <div className="admin-shell flex">
      <aside className="no-print hidden w-72 shrink-0 lg:block"><div className="fixed inset-y-0 w-72">{Side}</div></aside>
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative h-full w-72 max-w-[85vw]">{Side}</div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="glass-bar no-print sticky top-0 z-30 flex items-center gap-3 px-4 py-3 sm:px-6">
          <button className="rounded-lg p-1.5 lg:hidden" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-widest text-slate-500">Purelogics Institute</div>
            <div className="truncate font-extrabold text-slate-900">{title}</div>
          </div>
          <div className="hidden text-right text-xs text-slate-500 sm:block">
            <div className="font-semibold text-slate-700">{new Date().toLocaleDateString('en-GB', { weekday: 'long' })}</div>
            {new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
          </div>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-sky-600 text-xs font-extrabold text-white shadow">{initials(user.name)}</span>
        </header>
        <main className="p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
