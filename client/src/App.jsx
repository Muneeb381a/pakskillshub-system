import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import { Loading } from './components/ui.jsx';
import PublicLayout from './pages/public/PublicLayout.jsx';
import Home from './pages/public/Home.jsx';
import Courses_ from './pages/public/Courses.jsx';
import CourseDetail from './pages/public/CourseDetail.jsx';
import About from './pages/public/About.jsx';
import Apply from './pages/public/Apply.jsx';
import Track from './pages/public/Track.jsx';
import Verify from './pages/public/Verify.jsx';
import Login from './pages/Login.jsx';
import ChangePassword from './pages/ChangePassword.jsx';
import AdminLayout from './pages/admin/AdminLayout.jsx';
import Dashboard from './pages/admin/Dashboard.jsx';
import Applications from './pages/admin/Applications.jsx';
import Inquiries from './pages/admin/Inquiries.jsx';
import Courses from './pages/admin/Courses.jsx';
import CourseDetailAdmin from './pages/admin/CourseDetailAdmin.jsx';
import Students from './pages/admin/Students.jsx';
import StudentDetail from './pages/admin/StudentDetail.jsx';
import Fees from './pages/admin/Fees.jsx';
import Teachers from './pages/admin/Teachers.jsx';
import Payroll from './pages/admin/Payroll.jsx';
import Ledger from './pages/admin/Ledger.jsx';
import Attendance from './pages/admin/Attendance.jsx';
import Certificates from './pages/admin/Certificates.jsx';
import Settings from './pages/admin/Settings.jsx';
import Portal from './pages/Portal.jsx';

export const homeFor = (u) => (u.role === 'student' ? '/portal' : u.role === 'teacher' ? '/app/attendance' : '/app');

function Guard({ roles, children }) {
  const { user, ready } = useAuth();
  if (!ready) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.must_change_password) return <Navigate to="/change-password" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user)} replace />;
  return children;
}

export default function App() {
  const staff = ['admin', 'accountant'];
  const S = (el) => <Guard roles={staff}>{el}</Guard>;
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Home />} />
        <Route path="/courses" element={<Courses_ />} />
        <Route path="/courses/:id" element={<CourseDetail />} />
        <Route path="/about" element={<About />} />
        <Route path="/apply" element={<Apply />} />
        <Route path="/track" element={<Track />} />
        <Route path="/verify" element={<Verify />} />
        <Route path="/verify/:no" element={<Verify />} />
      </Route>
      <Route path="/login" element={<Login />} />
      <Route path="/change-password" element={<ChangePassword />} />
      <Route path="/portal" element={<Guard roles={['student']}><Portal /></Guard>} />
      <Route path="/app" element={<Guard roles={['admin', 'accountant', 'teacher']}><AdminLayout /></Guard>}>
        <Route index element={S(<Dashboard />)} />
        <Route path="applications" element={S(<Applications />)} />
        <Route path="inquiries" element={S(<Inquiries />)} />
        <Route path="courses" element={S(<Courses />)} />
        <Route path="courses/:id" element={S(<CourseDetailAdmin />)} />
        <Route path="students" element={S(<Students />)} />
        <Route path="students/:id" element={S(<StudentDetail />)} />
        <Route path="fees" element={S(<Fees />)} />
        <Route path="teachers" element={S(<Teachers />)} />
        <Route path="payroll" element={S(<Payroll />)} />
        <Route path="ledger" element={S(<Ledger />)} />
        <Route path="attendance" element={<Attendance />} />
        <Route path="certificates" element={S(<Certificates />)} />
        <Route path="settings" element={<Guard roles={['admin']}><Settings /></Guard>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
