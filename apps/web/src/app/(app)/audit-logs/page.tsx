import type { Metadata } from 'next';
import { RequirePermission } from '@/components/require-permission';
import { AuditLogsClient } from './audit-logs-client';

export const metadata: Metadata = {
  title: 'Audit logs',
};

export default function AuditLogsPage() {
  return (
    <RequirePermission action="read" subject="all">
      <AuditLogsClient />
    </RequirePermission>
  );
}
