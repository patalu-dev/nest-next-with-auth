'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from './auth-provider';
import { FullPageSpinner } from './full-page-spinner';

export function AuthGuard({ children }: { children: ReactNode }) {
  const { user, hydrated } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (!hydrated) return;
    if (!user) {
      const shouldKeepRedirect =
        pathname && pathname !== '/' && pathname !== '/change-password';
      const query = shouldKeepRedirect
        ? `?redirect=${encodeURIComponent(pathname)}`
        : '';
      router.replace(`/${query}`);
      return;
    }
    if (user.mustChangePassword) {
      router.replace('/');
    }
  }, [hydrated, user, pathname, router]);

  if (!hydrated || !user || user.mustChangePassword) {
    return <FullPageSpinner />;
  }

  return <>{children}</>;
}
