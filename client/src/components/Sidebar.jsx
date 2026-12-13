import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { ChevronsLeft, ChevronsRight, ChevronUp, ExternalLink, GraduationCap, KeyRound, LogOut } from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { NAV_GROUPS } from '../nav.js';
import { Logo } from './tools.jsx';

const initials = (n = '') => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') || 'U';

function UserMenu({ collapsed }) {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const h = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);
  return (
    <div ref={ref} className="relative border-t border-white/[0.07] p-3">
      {open && (
        <div className="absolute inset-x-3 bottom-[calc(100%-0.25rem)] z-10 overflow-hidden rounded-xl border border-white/10 bg-[#111a2e] p-1 shadow-2xl" style={collapsed ? { width: 200 } : undefined}>
          <Link to="/change-password" className="sb-menu"><KeyRound size={16} /> Change password</Link>
          <a href="/" target="_blank" rel="noreferrer" className="sb-menu"><ExternalLink size={16} /> Public website</a>
          <button className="sb-menu text-rose-300 hover:!text-rose-200" onClick={() => { logout(); nav('/login'); }}><LogOut size={16} /> Log out</button>
        </div>
      )}
      <button onClick={() => setOpen(!open)} className={`flex w-full items-center gap-3 rounded-lg p-2 text-left transition hover:bg-white/[0.06] ${collapsed ? 'justify-center' : ''}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-sm font-bold text-emerald-300 ring-1 ring-emerald-400/30">{initials(user.name)}</span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-sm font-medium text-slate-100">{user.name}</span><span className="block text-xs capitalize text-slate-400">{user.role}</span></span>
            <ChevronUp size={15} className={`text-slate-500 transition ${open ? '' : 'rotate-180'}`} />
          </>
        )}
      </button>
    </div>
  );
}

export default function Sidebar({ collapsed = false, onToggle, badges = {}, onNavigate }) {
  const { user } = useAuth();
  return (
    <div className="relative flex h-full flex-col bg-[#0b1220] text-slate-300">
      {onToggle && (
        <button onClick={onToggle} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} className="absolute -right-3 top-[1.3rem] z-40 flex h-6 w-6 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 shadow transition hover:bg-emerald-50 hover:text-emerald-700">
          {collapsed ? <ChevronsRight size={14} /> : <ChevronsLeft size={14} />}
        </button>
      )}
      {/* Brand */}
      <div className={`flex h-16 shrink-0 items-center border-b border-white/[0.07] ${collapsed ? 'justify-center' : 'gap-3 px-5'}`}>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-emerald-500 text-white"><Logo className="h-9 w-9 bg-white p-0.5" fallback={<GraduationCap size={19} strokeWidth={2} />} /></span>
        {!collapsed && <div className="min-w-0 leading-tight"><div className="truncate text-[15px] font-semibold text-white">Purelogics</div><div className="text-[11px] text-slate-400">Digital Institute</div></div>}
      </div>

      {/* Navigation */}
      <nav className="sb-scroll flex-1 overflow-y-auto px-3 py-3">
        {NAV_GROUPS.map(([group, items], gi) => {
          const visible = items.filter((i) => i[3].includes(user.role));
          if (!visible.length) return null;
          return (
            <div key={group} className={gi ? 'mt-4' : ''}>
              {collapsed ? (gi > 0 && <div className="mx-3 mb-3 border-t border-white/[0.07]" />) : (group !== 'Overview' && <div className="mb-1 px-3 text-[11px] font-medium uppercase tracking-wider text-slate-500">{group}</div>)}
              <ul className="space-y-0.5">
                {visible.map(([to, label, Icon, , end]) => (
                  <li key={to}>
                    <NavLink to={to} end={end} title={collapsed ? label : undefined} onClick={onNavigate} className={({ isActive }) => `sb-item ${isActive ? 'active' : ''} ${collapsed ? 'justify-center' : ''}`}>
                      <Icon size={18} strokeWidth={1.75} className="sb-icon shrink-0" />
                      {!collapsed && <span className="flex-1 truncate">{label}</span>}
                      {badges[to] > 0 && (collapsed
                        ? <span className="absolute right-2 top-1.5 h-2 w-2 rounded-full bg-amber-400" />
                        : <span className="rounded-md bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-semibold text-amber-300 ring-1 ring-amber-400/30">{badges[to]}</span>)}
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </nav>

      <UserMenu collapsed={collapsed} />
    </div>
  );
}
