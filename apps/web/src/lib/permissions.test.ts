import { describe, expect, it } from 'vitest';
import { can } from './permissions';
import type { AuthUser } from './types';

function userWith(permissions: any[]): AuthUser {
  return {
    id: 1,
    username: 'alice',
    name: 'Alice',
    mustChangePassword: false,
    roles: [{ id: 1, name: 'role', permissions }],
  };
}

describe('can()', () => {
  it('returns false without a user', () => {
    expect(can(null, 'read', 'User')).toBe(false);
  });

  it('grants manage/all', () => {
    const user = userWith([{ action: 'manage', subject: 'all' }]);
    expect(can(user, 'read', 'User')).toBe(true);
    expect(can(user, 'delete', 'Role')).toBe(true);
  });

  it('matches exact action/subject', () => {
    const user = userWith([{ action: 'view', subject: 'Role' }]);
    expect(can(user, 'view', 'Role')).toBe(true);
    expect(can(user, 'view', 'User')).toBe(false);
    expect(can(user, 'update', 'Role')).toBe(false);
  });

  it('supports comma-separated actions', () => {
    const user = userWith([
      { action: 'create, update,delete', subject: 'Permission' },
    ]);
    expect(can(user, 'create', 'Permission')).toBe(true);
    expect(can(user, 'update', 'Permission')).toBe(true);
    expect(can(user, 'delete', 'Permission')).toBe(true);
    expect(can(user, 'read', 'Permission')).toBe(false);
  });

  it('lets an inverted rule override an allow rule', () => {
    const user = userWith([
      { action: 'manage', subject: 'all' },
      { action: 'view', subject: 'Role', inverted: true },
    ]);
    expect(can(user, 'read', 'User')).toBe(true);
    expect(can(user, 'view', 'Role')).toBe(false);
  });

  it('checks interpolation conditions against the row', () => {
    const user = userWith([
      {
        action: 'read',
        subject: 'User',
        conditions: { ownerId: '${user.id}' },
      },
    ]);
    expect(can(user, 'read', 'User', { ownerId: 1 })).toBe(true);
    expect(can(user, 'read', 'User', { ownerId: 2 })).toBe(false);
    expect(can(user, 'read', 'User')).toBe(false);
  });

  it('fails closed on broken conditions', () => {
    const user = userWith([
      { action: 'read', subject: 'User', conditions: '{broken' },
    ]);
    expect(can(user, 'read', 'User', { ownerId: 1 })).toBe(false);
  });
});
