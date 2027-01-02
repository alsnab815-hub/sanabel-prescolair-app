import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../application/AuthContext';
import { SanabelLogo } from '../components/brand/SanabelLogo';
import { ToastContainer } from '../components/ui/ToastContainer';
import { OfficialHeader } from './layout/OfficialHeader';
import { OfficialLoginPage } from '../features/auth/OfficialLoginPage';
import { AdministrationPage } from '../features/admin/AdministrationPage';
import { EducatorFormPage } from '../features/educator/EducatorFormPage';
import { OfficialParentPortalPage } from '../features/parent/OfficialParentPortalPage';
import { SanabelAiWidget } from '../features/ai/SanabelAiWidget';

export function AppRoutes() {
  const { user, authChecked } = useAuth();

  if (!authChecked) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-ivory p-6 text-center">
        <SanabelLogo size={54} showText />
        <p className="text-xs text-sage-600">
          جاري التحقق من الجلسة وتجهيز النظام...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <BrowserRouter>
        <ToastContainer />
        <Routes>
          <Route path="/login" element={<OfficialLoginPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </BrowserRouter>
    );
  }

  const homePath =
    user.role === 'admin'
      ? '/admin'
      : user.role === 'teacher'
        ? '/educator'
        : '/parent';

  return (
    <BrowserRouter>
      <div className="min-h-screen bg-ivory text-slate-900">
        <OfficialHeader />
        <ToastContainer />
        <Routes>
          {user.role === 'admin' && (
            <Route path="/admin" element={<AdministrationPage />} />
          )}
          {user.role === 'teacher' && (
            <Route path="/educator" element={<EducatorFormPage />} />
          )}
          {user.role === 'parent' && (
            <Route path="/parent" element={<OfficialParentPortalPage />} />
          )}
          <Route path="*" element={<Navigate to={homePath} replace />} />
        </Routes>
        <SanabelAiWidget />
      </div>
    </BrowserRouter>
  );
}
