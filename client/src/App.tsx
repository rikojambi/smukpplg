import { useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './stores/auth';
import LoginPage from './pages/auth/LoginPage';
import SetupPage from './pages/auth/SetupPage';
import AdminLayout from './layouts/AdminLayout';
import ExaminerLayout from './layouts/ExaminerLayout';
import StudentLayout from './layouts/StudentLayout';
import AdminDashboard from './pages/admin/Dashboard';
import StudentsPage from './pages/admin/StudentsPage';
import ExaminersPage from './pages/admin/ExaminersPage';
import SessionsPage from './pages/admin/SessionsPage';
import SessionDetailPage from './pages/admin/SessionDetailPage';
import RubricsPage from './pages/admin/RubricsPage';
import MasterDataPage from './pages/admin/MasterDataPage';
import AnalyticsPage from './pages/admin/AnalyticsPage';
import RemediationPage from './pages/admin/RemediationPage';
import ReportsPage from './pages/admin/ReportsPage';
import UsersPage from './pages/admin/UsersPage';
import BackupsPage from './pages/admin/BackupsPage';
import SettingsPage from './pages/admin/SettingsPage';
import ExaminerAssignments from './pages/examiner/AssignmentsPage';
import AssessmentPage from './pages/examiner/AssessmentPage';
import { SchedulePage, ResultsPage, CompetenciesPage, RemedialsPage, CheckInPage } from './pages/student/Pages';
import StudentHome from './pages/student/HomePage';

function Loading() {
  return <div className="min-h-screen flex items-center justify-center text-slate-500">Memuat SIMUK-PPLG...</div>;
}

function RequireRole({ role, children }: { role: 'admin' | 'examiner' | 'student'; children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <Loading />;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== role) return <Navigate to={`/${user.role}`} replace />;
  return children;
}

export default function App() {
  const { user, loading, needsSetup, fetchMe, fetchSetup } = useAuth();
  useEffect(() => { fetchSetup(); fetchMe(); }, [fetchMe, fetchSetup]);

  if (loading || needsSetup === null) return <Loading />;

  return (
    <Routes>
      <Route path="/setup" element={needsSetup ? <SetupPage /> : <Navigate to="/login" replace />} />
      <Route path="/login" element={needsSetup ? <Navigate to="/setup" replace /> : user ? <Navigate to={`/${user.role}`} replace /> : <LoginPage />} />
      <Route path="/checkin/:token" element={<CheckInPage />} />

      <Route path="/admin" element={<RequireRole role="admin"><AdminLayout /></RequireRole>}>
        <Route index element={<AdminDashboard />} />
        <Route path="students" element={<StudentsPage />} />
        <Route path="examiners" element={<ExaminersPage />} />
        <Route path="sessions" element={<SessionsPage />} />
        <Route path="sessions/:id" element={<SessionDetailPage />} />
        <Route path="rubrics" element={<RubricsPage />} />
        <Route path="master" element={<MasterDataPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="remediation" element={<RemediationPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="users" element={<UsersPage />} />
        <Route path="backups" element={<BackupsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>

      <Route path="/examiner" element={<RequireRole role="examiner"><ExaminerLayout /></RequireRole>}>
        <Route index element={<ExaminerAssignments />} />
        <Route path="assess/:assignmentId" element={<AssessmentPage />} />
      </Route>

      <Route path="/student" element={<RequireRole role="student"><StudentLayout /></RequireRole>}>
        <Route index element={<StudentHome />} />
        <Route path="schedule" element={<SchedulePage />} />
        <Route path="results" element={<ResultsPage />} />
        <Route path="competencies" element={<CompetenciesPage />} />
        <Route path="remedials" element={<RemedialsPage />} />
      </Route>

      <Route path="*" element={<Navigate to={needsSetup ? '/setup' : user ? `/${user.role}` : '/login'} replace />} />
    </Routes>
  );
}
