import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { LanguageProvider, useLanguage } from './i18n/LanguageContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ToastProvider } from './context/ToastContext';

import LandingPage from './pages/LandingPage';
import AuthPortalPage from './pages/auth/AuthPortalPage';
import SharedTrackingPage from './pages/public/SharedTrackingPage';
import UserPortal from './pages/user/UserPortal';
import DriverPortal from './pages/driver/DriverPortal';
import HospitalPortal from './pages/hospital/HospitalPortal';
import AdminPortal from './pages/admin/AdminPortal';

function ProtectedPortal({ expectedRole, children }) {
  const { account, role, loading } = useAuth();
  const { t } = useLanguage();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">{t('common.loading')}</div>;
  }
  if (!account || role !== expectedRole) {
    return <Navigate to={`/auth/${expectedRole}`} replace />;
  }
  return children;
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter>
              <Routes>
                <Route path="/" element={<LandingPage />} />
                <Route path="/auth/:role" element={<AuthPortalPage />} />
                <Route path="/track/:token" element={<SharedTrackingPage />} />

                <Route
                  path="/portal/user"
                  element={
                    <ProtectedPortal expectedRole="user">
                      <UserPortal />
                    </ProtectedPortal>
                  }
                />
                <Route
                  path="/portal/driver"
                  element={
                    <ProtectedPortal expectedRole="driver">
                      <DriverPortal />
                    </ProtectedPortal>
                  }
                />
                <Route
                  path="/portal/hospital"
                  element={
                    <ProtectedPortal expectedRole="hospital">
                      <HospitalPortal />
                    </ProtectedPortal>
                  }
                />
                <Route
                  path="/portal/admin"
                  element={
                    <ProtectedPortal expectedRole="admin">
                      <AdminPortal />
                    </ProtectedPortal>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
  );
}
