'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  getIdleMs,
  getServerSnapshot,
  getSnapshot,
  hydrateUser,
  resetActivity,
  setSessionExpired,
  subscribe,
} from '@/lib/auth-store';
import { can as canCheck } from '@/lib/permissions';
import { login as loginAction, logout as logoutAction } from '@/lib/auth-actions';
import type { AuthUser } from '@/lib/types';
import { InactivityDialog } from './inactivity-dialog';

const INACTIVITY_ENABLED =
  process.env.NEXT_PUBLIC_INACTIVITY_ENABLED === 'true';
const INACTIVITY_LIMIT = 30 * 60 * 1000;

type AuthContextValue = {
  user: AuthUser | null;
  hydrated: boolean;
  isAuthenticated: boolean;
  isSessionExpired: boolean;
  inactivityEnabled: boolean;
  can: (action: string, subject: string, data?: Record<string, any>) => boolean;
  login: typeof loginAction;
  logout: typeof logoutAction;
  resetInactivityTimer: () => void;
  checkInactivity: () => void;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  useEffect(() => {
    hydrateUser();
  }, []);

  useEffect(() => {
    if (!INACTIVITY_ENABLED) return;

    const onActivity = () => resetActivity();
    window.addEventListener('mousemove', onActivity);
    window.addEventListener('keydown', onActivity);
    window.addEventListener('click', onActivity);

    const interval = window.setInterval(() => {
      if (!getSnapshot().user) return;
      if (getIdleMs() > INACTIVITY_LIMIT) {
        setSessionExpired(true);
      }
    }, 60 * 1000);

    return () => {
      window.removeEventListener('mousemove', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('click', onActivity);
      window.clearInterval(interval);
    };
  }, []);

  const resetInactivityTimer = useCallback(() => {
    if (INACTIVITY_ENABLED) resetActivity();
  }, []);

  const checkInactivity = useCallback(() => {
    if (!INACTIVITY_ENABLED || !getSnapshot().user) return;
    if (getIdleMs() > INACTIVITY_LIMIT) setSessionExpired(true);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: snapshot.user,
      hydrated: snapshot.hydrated,
      isAuthenticated: !!snapshot.user,
      isSessionExpired: snapshot.sessionExpired,
      inactivityEnabled: INACTIVITY_ENABLED,
      can: (action, subject, data) => canCheck(snapshot.user, action, subject, data),
      login: loginAction,
      logout: logoutAction,
      resetInactivityTimer,
      checkInactivity,
    }),
    [snapshot.user, snapshot.hydrated, snapshot.sessionExpired, resetInactivityTimer, checkInactivity],
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {INACTIVITY_ENABLED ? <InactivityDialog /> : null}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used inside <AuthProvider>');
  }
  return context;
}
