import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Outlet, useLocation } from 'react-router-dom';
import { Bell, CalendarDays, Menu, X } from 'lucide-react';
import { useAuth } from '../../auth.jsx';
import { get } from '../../api.js';
import { navFor } from '../../nav.js';
import { announce } from '../../alerts.js';
import Sidebar from '../../components/Sidebar.jsx';

export default function AdminLayout() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('psh_sb') === '1');
  const [badges, setBadges] = useState({});
  const isStaff = user.role !== 'teacher';
  const refreshKey = pathname === '/app/applications' || pathname === '/app/inquiries';

  const seen = useRef(null);
  const [perm, setPerm] = useState(() => (typeof Notification === 'undefined' ? 'unsupported' : Notification.permission));
  const askAlerts = () => Notification.requestPermission().then((p) => { setPerm(p); if (p === 'granted') toast.success('Alerts are on. Keep the portal open in a tab.'); });

  // Live counters for the sidebar (pending applications, new inquiries).
  useEffect(() => {
    if (!isStaff) return undefined;
    const load = () => get('/counts').then((r) => {
      const now = r.data;
      setBadges({ '/app/applications': now.applications, '/app/inquiries': now.inquiries });
      const was = seen.current;
      seen.current = now;
      if (was && now.applications > was.applications) announce('New admission application', '/app/applications');
      if (was && now.inquiries > was.inquiries) announce('New inquiry', '/app/inquiries');
      const waiting = now.applications + now.inquiries;
      document.title = `${waiting ? `(${waiting}) ` : ''}Pak Skills Hub portal`;
    }).catch(() => {});
    load();
    const t = setInterval(load, 45000);
    return () => clearInterval(t);
  }, [isStaff, refreshKey]);

  useEffect(() => setOpen(false), [pathname]);
  const toggle = () => setCollapsed((c) => { localStorage.setItem('psh_sb', c ? '0' : '1'); return !c; });
  const [, title, Icon] = navFor(pathname);

  return (
    <div className="admin-shell flex">
      <aside className={`no-print hidden shrink-0 transition-[width] duration-200 lg:block ${collapsed ? 'w-[72px]' : 'w-64'}`}>
        <div className={`fixed inset-y-0 z-40 border-r border-black/20 shadow-xl transition-[width] duration-200 ${collapsed ? 'w-[72px]' : 'w-64'}`}>
          <Sidebar collapsed={collapsed} onToggle={toggle} badges={badges} />
        </div>
      </aside>
      {open && (
        <div className="no-print fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <div className="relative h-full w-72 max-w-[85vw] shadow-2xl"><Sidebar badges={badges} onNavigate={() => setOpen(false)} /></div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="glass-bar no-print sticky top-0 z-30 flex h-16 items-center gap-3 px-4 sm:px-6">
          <button className="rounded-lg p-1.5 text-slate-700 lg:hidden" aria-label="Menu" onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-xs text-slate-500"><Icon size={13} /> Pak Skills Hub <span className="text-slate-300">/</span></div>
            <div className="truncate text-[15px] font-bold leading-tight text-slate-900">{title}</div>
          </div>
          {isStaff && perm === 'default' && <button className="btn-ghost !py-1.5" onClick={askAlerts}><Bell size={15} /> <span className="hidden sm:inline">Turn on alerts</span></button>}
          <div className="hidden items-center gap-2 rounded-lg border border-slate-200/80 bg-white/60 px-3 py-1.5 text-xs font-medium text-slate-600 sm:flex">
            <CalendarDays size={14} className="text-emerald-600" />
            {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}
          </div>
        </header>
        <main className="p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
