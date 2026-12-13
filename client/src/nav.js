import { BookOpen, Award, Banknote, CalendarCheck, FileText, GraduationCap, LayoutDashboard, MessageCircle, Receipt, Settings, UserSquare2, Users, Wallet } from 'lucide-react';

/** Sidebar structure: [section, [[path, label, Icon, roles, end?], …]] */
export const NAV_GROUPS = [
  ['Overview', [['/app', 'Dashboard', LayoutDashboard, ['admin', 'accountant'], true]]],
  ['Admissions', [
    ['/app/applications', 'Applications', FileText, ['admin', 'accountant']],
    ['/app/inquiries', 'Inquiries', MessageCircle, ['admin', 'accountant']],
  ]],
  ['Academics', [
    ['/app/courses', 'Courses & Batches', BookOpen, ['admin', 'accountant']],
    ['/app/students', 'Students', Users, ['admin', 'accountant']],
    ['/app/attendance', 'Attendance', CalendarCheck, ['admin', 'teacher']],
    ['/app/certificates', 'Certificates', Award, ['admin', 'accountant']],
  ]],
  ['Finance', [
    ['/app/fees', 'Fees & Receipts', Wallet, ['admin', 'accountant']],
    ['/app/ledger', 'Expenses & Income', Receipt, ['admin', 'accountant']],
    ['/app/payroll', 'Salaries', Banknote, ['admin', 'accountant']],
  ]],
  ['People & System', [
    ['/app/teachers', 'Teachers', UserSquare2, ['admin', 'accountant']],
    ['/app/settings', 'Settings', Settings, ['admin']],
  ]],
];
export const ALL_NAV = NAV_GROUPS.flatMap(([, items]) => items);
export const navFor = (pathname) => {
  const hit = [...ALL_NAV].sort((a, b) => b[0].length - a[0].length).find(([p, , , , end]) => (end ? pathname === p : pathname === p || pathname.startsWith(p + '/')));
  return hit || [null, 'Dashboard', GraduationCap];
};
