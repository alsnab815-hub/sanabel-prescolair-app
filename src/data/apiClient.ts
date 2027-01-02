const TOKEN_STORAGE_KEY = 'sanabel_auth_token';

export function getStoredToken(): string | null {
  try {
    return window.sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null): void {
  try {
    if (token) {
      window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token);
    } else {
      window.sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
    // عدم تخزين أي رمز أو كلمة مرور كنص واضح في localStorage
    window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage restriction
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...((options.headers as Record<string, string>) || {}),
  };

  let res: Response;
  try {
    res = await fetch(path, {
      ...options,
      credentials: 'include',
      headers,
    });
  } catch {
    throw new Error(
      'تعذّر الاتصال بخادم التطبيق حالياً. يرجى التحقق من اتصالك بالإنترنت والمحاولة مجدداً.'
    );
  }

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    if (res.status === 401 && path !== '/api/auth/login') {
      setStoredToken(null);
    }
    throw new Error(data?.error || `خطأ في الطلب (${res.status})`);
  }
  return data;
}
