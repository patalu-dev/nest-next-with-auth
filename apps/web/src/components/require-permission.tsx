'use client';

import type { ReactNode } from 'react';
import { useAuth } from './auth-provider';
import { AccessDenied } from './access-denied';
import { FullPageSpinner } from './full-page-spinner';

export function RequirePermission({
  action,
  subject,
  children,
}: {
  action: string;
  subject: string;
  children: ReactNode;
}) {
  const { user, hydrated, can } = useAuth();

  if (!hydrated || !user) return <FullPageSpinner />;
  if (!can(action, subject)) return <AccessDenied />;
  return <>{children}</>;
}
