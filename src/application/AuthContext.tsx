import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { apiRequest, setStoredToken } from '../data/apiClient';
import type { AuthUser, InstitutionSettingsDto } from '../domain/officialTypes';

export interface ToastNotice {
  id: string;
  text: string;
  tone: 'success' | 'info' | 'warning' | 'error';
}

const DEFAULT_INSTITUTION: InstitutionSettingsDto = {
  nameAr: 'مؤسسة السنابل للتربية والتعليم الأولي',
  nameFr: 'Institution Al-Sanabel – École préscolaire privée',
  nameEn: 'Al-Sanabel Private Preschool Institution',
  address: 'الأندلس بوسكورة المجموعة واحد العمارة 2 الطابق الأول',
  logoDataUrl: null,
};

interface AuthContextValue {
  user: AuthUser | null;
  authChecked: boolean;
  institution: InstitutionSettingsDto;
  refreshInstitution: () => Promise<void>;
  setInstitutionDirect: (inst: InstitutionSettingsDto) => void;
  login: (identifier: string, password: string, rememberMe?: boolean) => Promise<AuthUser>;
  logout: () => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  toasts: ToastNotice[];
  notify: (text: string, tone?: ToastNotice['tone']) => void;
  dismissToast: (id: string) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [institution, setInstitution] =
    useState<InstitutionSettingsDto>(DEFAULT_INSTITUTION);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, tone: ToastNotice['tone'] = 'success') => {
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
      window.setTimeout(() => dismissToast(id), 4000);
    },
    [dismissToast]
  );

  const refreshInstitution = useCallback(async () => {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await apiRequest<{ institution: InstitutionSettingsDto }>(
          '/api/institution'
        );
        if (res.institution) {
          setInstitution(res.institution);
          document.title = `${res.institution.nameAr} – نظام تقويم مكتسبات الطفل`;
        }
        return;
      } catch {
        if (attempt === 0) {
          await new Promise((r) => window.setTimeout(r, 700));
        }
      }
    }
  }, []);

  useEffect(() => {
    void refreshInstitution();
  }, [refreshInstitution]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiRequest<{ user: AuthUser }>('/api/auth/me');
        if (active) setUser(res.user);
      } catch {
        if (active) {
          setStoredToken(null);
          setUser(null);
        }
      } finally {
        if (active) setAuthChecked(true);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(
    async (identifier: string, password: string, rememberMe = false) => {
      const res = await apiRequest<{ token: string; user: AuthUser }>(
        '/api/auth/login',
        {
          method: 'POST',
          body: JSON.stringify({ identifier, password, rememberMe }),
        }
      );
      setStoredToken(res.token);
      setUser(res.user);
      notify(`مرحباً، ${res.user.fullName}`);
      return res.user;
    },
    [notify]
  );

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout network failure
    } finally {
      setStoredToken(null);
      setUser(null);
    }
  }, []);

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      await apiRequest('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      notify('تم تحديث كلمة المرور بنجاح.');
    },
    [notify]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authChecked,
        institution,
        refreshInstitution,
        setInstitutionDirect: setInstitution,
        login,
        logout,
        changePassword,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
