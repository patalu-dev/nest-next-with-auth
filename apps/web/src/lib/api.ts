import { API_BASE_URL } from './api-config';
import { applyCsrfHeader } from './csrf';
import { clearCurrentUser, getCurrentUser, resetActivity } from './auth-store';

let refreshPromise: Promise<boolean> | null = null;

export async function refreshAuthToken(): Promise<boolean> {
  if (!getCurrentUser()) {
    clearCurrentUser();
    return false;
  }

  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const headers = new Headers();
      applyCsrfHeader(headers, 'POST');
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
      if (!response.ok) throw new Error('Refresh token invalid');
      return true;
    } catch {
      clearCurrentUser();
      return false;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function request(
  path: string,
  options: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(options.headers || {});
  const method = (options.method || 'GET').toUpperCase();
  applyCsrfHeader(headers, method);

  let response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (response.ok) resetActivity();

  if (response.status === 401 && path !== '/auth/login' && path !== '/auth/refresh') {
    const refreshed = await refreshAuthToken();

    if (refreshed) {
      // Cookies were rotated by /auth/refresh -> refresh the CSRF header too.
      applyCsrfHeader(headers, method);
      response = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
        credentials: 'include',
      });
      if (response.ok) resetActivity();
      return response;
    }

    clearCurrentUser();
    throw new Error('Phiên làm việc hết hạn hoặc chưa xác thực');
  }

  return response;
}

export async function readError(response: Response): Promise<string> {
  const data = await response.json().catch(() => null);
  const message = (data as any)?.message;
  if (Array.isArray(message)) return message.join(', ');
  return message || 'Có lỗi xảy ra, vui lòng thử lại';
}
