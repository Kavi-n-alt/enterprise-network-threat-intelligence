import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import Login from '@/pages/Login';
import AppLayout from '@/components/AppLayout';
import Dashboard from '@/pages/Dashboard';
import ThreatEvents from '@/pages/ThreatEvents';
import Alerts from '@/pages/Alerts';
import Predictions from '@/pages/Predictions';
import ModelRegistry from '@/pages/ModelRegistry';
import DriftDetection from '@/pages/DriftDetection';
import AuditLogs from '@/pages/AuditLogs';
import Monitoring from '@/pages/Monitoring';
import DataIngestion from '@/pages/DataIngestion';
import Profile from '@/pages/Profile';
import Settings from '@/pages/Settings';
import Notifications from '@/pages/Notifications';

function ProtectedRoutes() {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="animate-pulse text-slate-400">Loading ENTIP…</div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/" element={<Dashboard />} />
        <Route path="/threats" element={<ThreatEvents />} />
        <Route path="/alerts" element={<Alerts />} />
        <Route path="/predictions" element={<Predictions />} />
        <Route path="/models" element={<ModelRegistry />} />
        <Route path="/drift" element={<DriftDetection />} />
        <Route path="/audit" element={<AuditLogs />} />
        <Route path="/monitoring" element={<Monitoring />} />
        <Route path="/ingest" element={<DataIngestion />} />
        <Route path="/profile" element={<Profile />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/*" element={<ProtectedRoutes />} />
        </Routes>
      </AuthProvider>
    </ThemeProvider>
  );
}
