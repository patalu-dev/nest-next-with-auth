import type { Metadata } from 'next';
import { RequirePermission } from '@/components/require-permission';
import { RolesClient } from './roles-client';

export const metadata: Metadata = {
  title: 'Quản lý vai trò',
};

export default function RolesPage() {
  return (
    <RequirePermission action="view" subject="Role">
      <RolesClient />
    </RequirePermission>
  );
}
