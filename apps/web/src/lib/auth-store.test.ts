import { beforeEach, describe, expect, it } from 'vitest';
import {
  clearCurrentUser,
  getCurrentUser,
  getSessionExpired,
  hydrateUser,
  setCurrentUser,
  setSessionExpired,
} from './auth-store';
import type { AuthUser } from './types';

const user: AuthUser = {
  id: 7,
  username: 'alice',
  name: 'Alice',
  mustChangePassword: false,
  roles: [{ id: 1, name: 'user', permissions: [] }],
};

describe('auth store', () => {
  beforeEach(() => {
    localStorage.clear();
    clearCurrentUser();
    setSessionExpired(false);
  });

  it('stores the user in memory and localStorage', () => {
    setCurrentUser(user);
    expect(getCurrentUser()?.username).toBe('alice');
    expect(JSON.parse(localStorage.getItem('user')!)).toMatchObject({
      id: 7,
      username: 'alice',
    });
  });

  it('clears the user from both stores', () => {
    setCurrentUser(user);
    clearCurrentUser();
    expect(getCurrentUser()).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('hydrates the user from localStorage', () => {
    localStorage.setItem('user', JSON.stringify(user));
    hydrateUser();
    expect(getCurrentUser()?.id).toBe(7);
  });

  it('ignores corrupted localStorage data', () => {
    localStorage.setItem('user', '{not-json');
    hydrateUser();
    expect(getCurrentUser()).toBeNull();
    expect(localStorage.getItem('user')).toBeNull();
  });

  it('tracks the session-expired flag', () => {
    expect(getSessionExpired()).toBe(false);
    setSessionExpired(true);
    expect(getSessionExpired()).toBe(true);
    setCurrentUser(user);
    expect(getSessionExpired()).toBe(false);
  });
});
