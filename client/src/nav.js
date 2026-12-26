import { BarChart3, BookOpen, Award, Banknote, CalendarCheck, CalendarClock, CalendarDays, ClipboardList, FileText, GraduationCap, History, LayoutDashboard, MessageCircle, Receipt, Settings, Tag, UserCheck, UserSquare2, Users, Vault, Wallet } from 'lucide-react';

const A = 'admin', C = 'accountant', R = 'receptionist', T = 'teacher';
/** Sidebar structure: [section, [[path, label, Icon, roles, end?], …]] */
export const NAV_GROUPS = [
  ['Overview', [['/app', 'Dashboard', LayoutDashboard, [A, C], true]]],
  ['Admissions', [
    ['/app/applications', 'Applications', FileText, [A, C, R]],
    ['/app/inquiries', 'Inquiries', MessageCircle, [A, C, R]],
    ['/app/demos', 'Demo classes', CalendarClock, [A, C, R]],
    ['/app/promos', 'Promo codes', Tag, [A, C]],
  ]],
  ['Academics', [
    ['/app/courses', 'Courses & Batches', BookOpen, [A, C, R]],
    ['/app/students', 'Students', Users, [A, C, R]],
    ['/app/timetable', 'Timetable', CalendarDays, [A, C, R, T]],
    ['/app/attendance', 'Attendance', CalendarCheck, [A, T]],
    ['/app/results', 'Results & materials', ClipboardList, [A, C, T]],
    ['/app/certificates', 'Certificates', Award, [A, C]],
  ]],
  ['Finance', [
    ['/app/fees', 'Fees & Receipts', Wallet, [A, C]],
    ['/app/ledger', 'Expenses & Income', Receipt, [A, C]],
    ['/app/payroll', 'Salaries', Banknote, [A, C]],
    ['/app/closing', 'Cash closing', Vault, [A, C]],
    ['/app/reports', 'Reports', BarChart3, [A, C]],
  ]],
  ['People & System', [
    ['/app/teachers', 'Teachers', UserSquare2, [A, C]],
    ['/app/staff-attendance', 'Teacher attendance', UserCheck, [A, C]],
    ['/app/audit', 'Activity log', History, [A]],
    ['/app/settings', 'Settings', Settings, [A]],
  ]],
];
export const ALL_NAV = NAV_GROUPS.flatMap(([, items]) => items);
export const navFor = (pathname) => {
  const hit = [...ALL_NAV].sort((a, b) => b[0].length - a[0].length).find(([p, , , , end]) => (end ? pathname === p : pathname === p || pathname.startsWith(p + '/')));
  return hit || [null, 'Dashboard', GraduationCap];
};
