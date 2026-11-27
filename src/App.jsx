import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Volunteers from './pages/Volunteers';
import Departments from './pages/Departments';
import Tithes from './pages/Tithes';
import Notifications from './pages/Notifications';
import NotificationsVisitors from './pages/NotificationsVisitors';
import WhatsAppSettings from './pages/WhatsAppSettings';
import Administradores from './pages/Administradores';
import Login from './pages/Login';
import PublicRegister from './pages/PublicRegister';
import Members from './pages/Members';
import Visitors from './pages/Visitors';
import Leaders from './pages/Leaders';
import PublicFeedback from './pages/PublicFeedback';
import FeedbackDashboard from './pages/FeedbackDashboard';
import VisitorConfirmation from './pages/VisitorConfirmation';
import PublicDecisions from './pages/PublicDecisions';
import SocialDashboard from './pages/SocialDashboard';
import PublicSocialRegistration from './pages/PublicSocialRegistration';
import { AppProvider } from './context/AppContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ChurchProvider } from './context/ChurchContext';

// Guard: redireciona para /login se não autenticado
const PrivateRoute = ({ children }) => {
  const { user, authLoading } = useAuth();

  if (authLoading) {
    return (
      <div style={{ position: 'fixed', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color)', flexDirection: 'column', gap: '1rem', zIndex: 9999 }}>
        <div style={{ width: '48px', height: '48px', borderRadius: '50%', border: '4px solid var(--border-color)', borderTopColor: 'var(--primary)', animation: 'spin 0.8s linear infinite' }} />
        <p style={{ color: 'var(--text-muted)' }}>Verificando sessão...</p>
      </div>
    );
  }

  return user ? children : <Navigate to="/login" replace />;
};

function AppRoutes() {
  const { user, authLoading } = useAuth();

  if (authLoading) return null;

  return (
    <ChurchProvider>
      <AppProvider>
        <Routes>
          <Route
            path="/login"
            element={user ? <Navigate to="/" replace /> : <Login />}
          />
          <Route path="/register/:type?" element={<PublicRegister />} />
          <Route path="/pesquisa/:churchId?" element={<PublicFeedback />} />
          <Route path="/confirmar/:visitorId" element={<VisitorConfirmation />} />
          <Route path="/decisoes" element={<PublicDecisions />} />
          <Route path="/cadastro-social/:campaignId" element={<PublicSocialRegistration />} />
          <Route
            path="/"
            element={
              <PrivateRoute>
                <Layout />
              </PrivateRoute>
            }
          >
            <Route index element={<Dashboard />} />
            <Route path="volunteers" element={<Volunteers />} />
            <Route path="members" element={<Members />} />
            <Route path="visitors" element={<Visitors />} />
            <Route path="coordenadores" element={<Leaders />} />
            <Route path="departments" element={<Departments />} />
            <Route path="tithes" element={<Tithes />} />
            <Route path="notifications" element={<Notifications />} />
            <Route path="notifications/visitantes" element={<NotificationsVisitors />} />
            <Route path="whatsapp" element={<WhatsAppSettings />} />
            <Route path="administradores" element={<Administradores />} />
            <Route path="feedback" element={<FeedbackDashboard />} />
            <Route path="social" element={<SocialDashboard />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppProvider>
    </ChurchProvider>
  );
}

function App() {
  return (
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  );
}

export default App;
