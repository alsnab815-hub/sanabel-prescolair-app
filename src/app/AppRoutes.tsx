import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from '../application/AuthContext';
import { SanabelLogo } from '../components/brand/SanabelLogo';
import { ToastContainer } from '../components/ui/ToastContainer';
import { OfficialHeader } from './layout/OfficialHeader';
import { OfficialLoginPage } from '../features/auth/OfficialLoginPage';

const AdministrationPage = lazy(() =>
  import('../features/admin/AdministrationPage').then((m) => ({ default: m.AdministrationPage }))
);
const EducatorFormPage = lazy(() =>
  import('../features/educator/EducatorFormPage').then((m) => ({ default: m.EducatorFormPage }))
);
const OfficialParentPortalPage = lazy(() =>
  import('../features/parent/OfficialParentPortalPage').then((m) => ({
    default: m.OfficialParentPortalPage,
  }))
);
const SanabelAiWidget = lazy(() =>
  import('../features/ai/SanabelAiWidget').then((m) => ({ default: m.SanabelAiWidget }))
);

function RouteLoadingFallback() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 p-6 text-center">
      <SanabelLogo size={46} showText />
      <p className="text-xs font-semibold text-sage-600">جارٍ تحميل الفضاء...</p>
    </div>
  );
}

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
        <Suspense fallback={<RouteLoadingFallback />}>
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
        </Suspense>
        <Suspense fallback={null}>
          <SanabelAiWidget />
        </Suspense>
      </div>
    </BrowserRouter>
  );
}
