import { formatDateTime } from './date-format';

export const AUDIT_KEY_LABELS: Record<string, string> = {
  reason: 'Lý do',
  username: 'Tài khoản',
  email: 'Email',
  rolesChanged: 'Thay đổi vai trò',
  activeChanged: 'Thay đổi trạng thái',
  action: 'Hành động',
  subject: 'Đối tượng',
  inverted: 'Quyền cấm',
  name: 'Tên',
  description: 'Mô tả',
  id: 'ID',
  targetId: 'ID đối tượng',
  roleId: 'ID vai trò',
  permissionId: 'ID quyền',
  roles: 'Vai trò',
  permissions: 'Quyền',
  changes: 'Thay đổi',
  snapshot: 'Dữ liệu',
  from: 'Trước',
  to: 'Sau',
  isActive: 'Trạng thái hoạt động',
  mustChangePassword: 'Bắt buộc đổi mật khẩu',
  failedLoginAttempts: 'Số lần đăng nhập sai',
  lockedUntil: 'Khóa đến',
  tokenVersion: 'Phiên bản token',
  createdAt: 'Ngày tạo',
  updatedAt: 'Ngày cập nhật',
  deletedAt: 'Ngày xóa',
  conditions: 'Điều kiện',
};

export const AUDIT_REASON_LABELS: Record<string, string> = {
  'invalid-credentials': 'Sai tài khoản hoặc mật khẩu',
  locked: 'Tài khoản đang bị khóa',
  inactive: 'Tài khoản bị vô hiệu hóa',
};

const AUDIT_DATE_KEYS = new Set([
  'createdAt',
  'updatedAt',
  'deletedAt',
  'lockedUntil',
]);

const AUDIT_DATE_FIELD_ORDER = ['createdAt', 'updatedAt', 'deletedAt'];

export function sortAuditEntries<T>(entries: [string, T][]): [string, T][] {
  return entries
    .map((entry, index) => ({
      entry,
      index,
      dateIndex: AUDIT_DATE_FIELD_ORDER.indexOf(entry[0]),
    }))
    .sort((left, right) => {
      if (left.dateIndex !== -1 && right.dateIndex !== -1) {
        return left.dateIndex - right.dateIndex;
      }
      if (left.dateIndex !== -1) return 1;
      if (right.dateIndex !== -1) return -1;
      return left.index - right.index;
    })
    .map(({ entry }) => entry);
}

export function formatAuditLabel(key: string): string {
  return AUDIT_KEY_LABELS[key] ?? key;
}

export function formatAuditDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) {
    return null;
  }

  return formatDateTime(value);
}

export function formatAuditReason(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  return AUDIT_REASON_LABELS[value] ?? null;
}

export function isPlainObject(
  value: unknown,
): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function formatAuditValue(
  key: string,
  value: unknown,
): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? 'Có' : 'Không';
  if (typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (key === 'reason') return formatAuditReason(value) ?? value;
    if (AUDIT_DATE_KEYS.has(key)) {
      return formatAuditDate(value) ?? value;
    }
    return value;
  }
  return null;
}
