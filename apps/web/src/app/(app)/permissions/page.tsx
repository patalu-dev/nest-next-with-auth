import type { Metadata } from 'next';
import { RequirePermission } from '@/components/require-permission';
import { PermissionsClient } from './permissions-client';

export const metadata: Metadata = {
  title: 'Quản lý quyền',
};

export default function PermissionsPage() {
  return (
    <RequirePermission action="view" subject="Permission">
      <PermissionsClient />
    </RequirePermission>
  );
}
