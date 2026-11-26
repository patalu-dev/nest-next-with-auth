import { describe, expect, it } from 'vitest';
import {
  formatAuditLabel,
  formatAuditReason,
  formatAuditValue,
  isPlainObject,
  sortAuditEntries,
} from './audit-details';

describe('audit detail formatting', () => {
  it('maps known keys and falls back to the raw key', () => {
    expect(formatAuditLabel('reason')).toBe('Lý do');
    expect(formatAuditLabel('rolesChanged')).toBe('Thay đổi vai trò');
    expect(formatAuditLabel('changes')).toBe('Thay đổi');
    expect(formatAuditLabel('from')).toBe('Trước');
    expect(formatAuditLabel('to')).toBe('Sau');
    expect(formatAuditLabel('customField')).toBe('customField');
  });

  it('maps known reasons and falls back to the raw reason', () => {
    expect(formatAuditReason('invalid-credentials')).toBe(
      'Sai tài khoản hoặc mật khẩu',
    );
    expect(formatAuditReason('locked')).toBe('Tài khoản đang bị khóa');
    expect(formatAuditReason('unknown')).toBeNull();
    expect(formatAuditReason(123)).toBeNull();
  });

  it('formats primitive values', () => {
    expect(formatAuditValue('rolesChanged', true)).toBe('Có');
    expect(formatAuditValue('activeChanged', false)).toBe('Không');
    expect(formatAuditValue('reason', 'inactive')).toBe(
      'Tài khoản bị vô hiệu hóa',
    );
    expect(formatAuditValue('reason', 'other')).toBe('other');
    expect(formatAuditValue('count', 3)).toBe('3');
    expect(formatAuditValue('empty', null)).toBeNull();
  });

  it('formats ISO dates as DD/MM/YYYY HH:mm:ss', () => {
    const iso = '2026-11-26T05:21:44.775Z';

    expect(formatAuditValue('createdAt', iso)).toMatch(
      /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/,
    );
    expect(formatAuditValue('lockedUntil', iso)).toMatch(
      /^\d{2}\/\d{2}\/\d{4} \d{2}:\d{2}:\d{2}$/,
    );
    expect(formatAuditValue('name', iso)).toBe(iso);
  });

  it('orders timestamp fields as createdAt, updatedAt, deletedAt at the end', () => {
    const entries = sortAuditEntries<string | number | null>([
      ['deletedAt', null],
      ['name', 'Alice'],
      ['createdAt', 'a'],
      ['id', 1],
      ['updatedAt', 'b'],
    ]);

    expect(entries.map(([key]) => key)).toEqual([
      'name',
      'id',
      'createdAt',
      'updatedAt',
      'deletedAt',
    ]);
  });

  it('detects plain objects only', () => {
    expect(isPlainObject({})).toBe(true);
    expect(isPlainObject({ a: 1 })).toBe(true);
    expect(isPlainObject([])).toBe(false);
    expect(isPlainObject(null)).toBe(false);
    expect(isPlainObject('text')).toBe(false);
  });
});
