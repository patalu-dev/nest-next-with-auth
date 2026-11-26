import type { Metadata } from 'next';
import { RequirePermission } from '@/components/require-permission';
import { UsersClient } from './users-client';

export const metadata: Metadata = {
  title: 'Quản lý tài khoản',
};

export default function UsersPage() {
  return (
    <RequirePermission action="view" subject="User">
      <UsersClient />
    </RequirePermission>
  );
}
