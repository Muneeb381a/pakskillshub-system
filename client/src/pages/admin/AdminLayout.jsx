import { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, FileText, MessageCircle, BookOpen, Users, Wallet, UserSquare2, Banknote, Receipt, CalendarCheck, Award, Settings, LogOut, Menu, X, GraduationCap, Globe } from 'lucide-react';
import { useAuth } from '../../auth.jsx';

const NAV = [
  ['/app', 'Dashboard', LayoutDashboard, ['admin', 'accountant'], true],
  ['/app/applications', 'Applications', FileText, ['admin', 'accountant']],
  ['/app/inquiries', 'Inquiries', MessageCircle, ['admin', 'accountant']],
  ['/app/courses', 'Courses & Batches', BookOpen, ['admin', 'accountant']],
  ['/app/students', 'Students', Users, ['admin', 'accountant']],
  ['/app/fees', 'Fees & Receipts', Wallet, ['admin', 'accountant']],
  ['/app/teachers', 'Teachers', UserSquare2, ['admin', 'accountant']],
  ['/app/payroll', 'Salaries', Banknote, ['admin', 'accountant']],
  ['/app/ledger', 'Expenses & Income', Receipt, ['admin', 'accountant']],
  ['/app/attendance', 'Attendance', CalendarCheck, ['admin', 'teacher']],
  ['/app/certificates', 'Certificates', Award, ['admin', 'accountant']],
  ['/app/settings', 'Settings', Settings, ['admin']],
];

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const items = NAV.filter((n) => n[3].includes(user.role));
  const link = ({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium ${isActive ? 'bg-brand-600 text-white' : 'text-slate-300 hover:bg-slate-800'}`;
  const Side = (
    <div className="flex h-full flex-col bg-slate-900 p-4">
      <div className="mb-5 flex items-center gap-2 px-1 font-bold text-white"><span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600"><GraduationCap size={18} /></span>Purelogics Institute</div>
      <nav className="flex-1 space-y-1 overflow-y-auto">
        {items.map(([to, label, Icon, , end]) => <NavLink key={to} to={to} end={end} className={link} onClick={() => setOpen(false)}><Icon size={17} />{label}</NavLink>)}
      </nav>
      <a href="/" target="_blank" rel="noreferrer" className="mt-3 flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-slate-400 hover:bg-slate-800"><Globe size={17} />Public website</a>
      <div className="mt-2 border-t border-slate-700 pt-3 text-xs text-slate-400">
        <div className="font-semibold text-slate-200">{user.name}</div><div className="capitalize">{user.role}</div>
        <button onClick={() => { logout(); nav('/login'); }} className="mt-2 flex items-center gap-2 text-slate-300 hover:text-white"><LogOut size={14} />Log out</button>
      </div>
    </div>
  );
  return (
    <div className="flex min-h-screen">
      <aside className="no-print hidden w-60 shrink-0 lg:block"><div className="fixed inset-y-0 w-60">{Side}</div></aside>
      {open && <div className="no-print fixed inset-0 z-40 lg:hidden"><div className="absolute inset-0 bg-black/50" onClick={() => setOpen(false)} /><div className="relative h-full w-64">{Side}</div></div>}
      <div className="min-w-0 flex-1">
        <header className="no-print flex items-center gap-3 border-b border-slate-200 bg-white px-4 py-3 lg:hidden">
          <button onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button><b>Purelogics Institute</b>
        </header>
        <main className="p-4 sm:p-6"><Outlet /></main>
      </div>
    </div>
  );
}
