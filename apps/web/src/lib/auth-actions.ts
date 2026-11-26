import { API_BASE_URL } from './api-config';
import { applyCsrfHeader } from './csrf';
import { readError, request } from './api';
import { clearCurrentUser, setCurrentUser } from './auth-store';
import type { AuthUser, ChangePasswordResult } from './types';

export async function login(
  username: string,
  password: string,
): Promise<{ ok: true; user: AuthUser } | { ok: false; message: string }> {
  const headers = new Headers({ 'Content-Type': 'application/json' });
  applyCsrfHeader(headers, 'POST');

  const response = await fetch(`${API_BASE_URL}/auth/login`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ username, password }),
    credentials: 'include',
  });

  if (!response.ok) {
    return { ok: false, message: await readError(response) };
  }

  const data = await response.json();
  setCurrentUser(data.user);
  return { ok: true, user: data.user };
}

export async function logout(notifyServer = true): Promise<void> {
  if (notifyServer) {
    try {
      const headers = new Headers({ 'Content-Type': 'application/json' });
      applyCsrfHeader(headers, 'POST');
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        headers,
        credentials: 'include',
      });
    } catch {
      // ignore network errors; local state is cleared anyway
    }
  }
  clearCurrentUser();
}

export async function changePassword(
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResult> {
  const response = await request('/auth/change-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ currentPassword, newPassword }),
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  const data = (await response.json()) as ChangePasswordResult;
  if (!data?.user) {
    throw new Error('Không nhận được thông tin người dùng sau khi đổi mật khẩu');
  }
  setCurrentUser(data.user);
  return data;
}
