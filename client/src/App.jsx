import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NotificationProvider } from './context/NotificationContext';
import ProtectedRoute from './components/ProtectedRoute';
import AppLayout from './layouts/AppLayout';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';

import DashboardPage from './pages/DashboardPage';
import ProjectsOverviewPage from './pages/ProjectsOverviewPage';
import ProjectDetailsPage from './pages/ProjectDetailsPage';
import RequirementsPage from './pages/RequirementsPage';
import RequirementDetailsPage from './pages/RequirementDetailsPage';
import ScopeCreepMonitorPage from './pages/ScopeCreepMonitorPage';
import ChangeRequestsPage from './pages/ChangeRequestsPage';
import ChangeRequestDetailsPage from './pages/ChangeRequestDetailsPage';
import ImpactAnalysisPage from './pages/ImpactAnalysisPage';
import TasksPage from './pages/TasksPage';
import KanbanBoardPage from './pages/KanbanBoardPage';
import TeamManagementPage from './pages/TeamManagementPage';
import NotificationsPage from './pages/NotificationsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import ReportsPage from './pages/ReportsPage';
import AuditHistoryPage from './pages/AuditHistoryPage';
import ProfilePage from './pages/ProfilePage';
import AdminSettingsPage from './pages/AdminSettingsPage';

export default function App() {
  return (
    <AuthProvider>
      <NotificationProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Pages */}
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />

            {/* Authenticated Pages */}
            <Route element={<ProtectedRoute />}>
              <Route element={<AppLayout />}>
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/projects" element={<ProjectsOverviewPage />} />
                <Route path="/projects/:id" element={<ProjectDetailsPage />} />
                <Route path="/requirements" element={<RequirementsPage />} />
                <Route path="/requirements/:id" element={<RequirementDetailsPage />} />
                <Route path="/scope-creep" element={<ScopeCreepMonitorPage />} />
                <Route path="/change-requests" element={<ChangeRequestsPage />} />
                <Route path="/change-requests/:id" element={<ChangeRequestDetailsPage />} />
                <Route path="/impact-analysis" element={<ImpactAnalysisPage />} />
                <Route path="/tasks" element={<TasksPage />} />
                <Route path="/kanban" element={<KanbanBoardPage />} />
                <Route path="/team" element={<TeamManagementPage />} />
                <Route path="/notifications" element={<NotificationsPage />} />
                <Route path="/analytics" element={<AnalyticsPage />} />
                <Route path="/reports" element={<ReportsPage />} />
                <Route path="/audit-history" element={<AuditHistoryPage />} />
                <Route path="/profile" element={<ProfilePage />} />

                {/* Admin-Only Route */}
                <Route element={<ProtectedRoute allowedRoles={['Admin']} />}>
                  <Route path="/admin/settings" element={<AdminSettingsPage />} />
                </Route>
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </NotificationProvider>
    </AuthProvider>
  );
}
