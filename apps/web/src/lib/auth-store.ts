'use client';

import type { AuthUser } from './types';

export type AuthSnapshot = {
  user: AuthUser | null;
  sessionExpired: boolean;
  hydrated: boolean;
};

const EMPTY_SNAPSHOT: AuthSnapshot = {
  user: null,
  sessionExpired: false,
  hydrated: false,
};

let snapshot: AuthSnapshot = EMPTY_SNAPSHOT;
let lastActivity = Date.now();
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSnapshot(): AuthSnapshot {
  return snapshot;
}

export function getServerSnapshot(): AuthSnapshot {
  return EMPTY_SNAPSHOT;
}

export function getCurrentUser(): AuthUser | null {
  return snapshot.user;
}

export function getSessionExpired(): boolean {
  return snapshot.sessionExpired;
}

export function resetActivity() {
  lastActivity = Date.now();
}

export function getIdleMs() {
  return Date.now() - lastActivity;
}

export function hydrateUser() {
  if (typeof window === 'undefined') return;
  const stored = window.localStorage.getItem('user');
  let user: AuthUser | null = null;
  if (stored) {
    try {
      const parsed = JSON.parse(stored);
      if (parsed && typeof parsed.id === 'number' && Array.isArray(parsed.roles)) {
        user = parsed;
      }
    } catch {
      window.localStorage.removeItem('user');
    }
  }
  snapshot = { ...snapshot, user, hydrated: true };
  emit();
}

export function setCurrentUser(user: AuthUser | null) {
  snapshot = { ...snapshot, user, sessionExpired: false, hydrated: true };
  if (typeof window !== 'undefined') {
    if (user) {
      window.localStorage.setItem('user', JSON.stringify(user));
    } else {
      window.localStorage.removeItem('user');
    }
  }
  resetActivity();
  emit();
}

export function clearCurrentUser() {
  snapshot = { ...snapshot, user: null, hydrated: true };
  if (typeof window !== 'undefined') {
    window.localStorage.removeItem('user');
  }
  emit();
}

export function setSessionExpired(value: boolean) {
  snapshot = { ...snapshot, sessionExpired: value };
  emit();
}
