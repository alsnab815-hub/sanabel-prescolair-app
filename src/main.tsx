import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles/index.css';
import { AuthProvider } from './application/AuthContext';
import { AppRoutes } from './app/AppRoutes';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <AppRoutes />
    </AuthProvider>
  </StrictMode>
);

// تسجيل Service Worker خفيف لتفعيل تثبيت التطبيق على الهاتف (PWA) دون تخزين بيانات API الحية
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore SW registration failure in restricted environments
    });
  });
}
