import {
  permissionChanges,
  permissionSnapshot,
  roleChanges,
  roleSnapshot,
  userChanges,
  userSnapshot,
} from './audit-snapshot';

function user(overrides: Record<string, any> = {}) {
  return {
    id: 1,
    name: 'Alice',
    username: 'alice',
    email: 'alice@example.com',
    password: 'secret-hash',
    refreshToken: 'refresh-hash',
    isActive: true,
    mustChangePassword: false,
    failedLoginAttempts: 0,
    lockedUntil: null,
    tokenVersion: 0,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    deletedAt: null,
    roles: [{ id: 1, name: 'user' }],
    ...overrides,
  };
}

function permission(overrides: Record<string, any> = {}) {
  return {
    id: 1,
    name: 'Read users',
    action: 'read',
    subject: 'User',
    description: null,
    inverted: false,
    conditions: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-02T00:00:00.000Z'),
    ...overrides,
  };
}

describe('audit snapshots', () => {
  it('user snapshot keeps useful fields and strips secrets', () => {
    const snapshot = userSnapshot(user())!;
    expect(snapshot.username).toBe('alice');
    expect(snapshot.roles).toEqual(['user']);
    expect(snapshot.createdAt).toBe('2026-01-01T00:00:00.000Z');
    expect(snapshot).not.toHaveProperty('password');
    expect(snapshot).not.toHaveProperty('refreshToken');
  });

  it('role snapshot includes its permissions', () => {
    const snapshot = roleSnapshot({
      id: 2,
      name: 'editor',
      description: 'Editor',
      isActive: true,
      permissions: [permission()],
    })!;
    expect(snapshot.name).toBe('editor');
    expect(snapshot.permissions).toHaveLength(1);
    expect(snapshot.permissions[0]).toMatchObject({
      action: 'read',
      subject: 'User',
    });
  });

  it('permission snapshot includes conditions', () => {
    const snapshot = permissionSnapshot(
      permission({ conditions: { ownerId: '${user.id}' } }),
    )!;
    expect(snapshot.conditions).toEqual({ ownerId: '${user.id}' });
  });

  it('userChanges only returns changed fields', () => {
    const before = user();
    const after = user({
      name: 'Alice Updated',
      roles: [{ id: 2, name: 'admin' }],
    });

    const changes = userChanges(before, after);
    expect(changes.name).toEqual({ from: 'Alice', to: 'Alice Updated' });
    expect(changes.roles).toEqual({ from: ['user'], to: ['admin'] });
    expect(changes.email).toBeUndefined();
  });

  it('returns an empty object when nothing changed', () => {
    expect(userChanges(user(), user())).toEqual({});
  });

  it('roleChanges detects permission changes', () => {
    const before = {
      id: 2,
      name: 'editor',
      description: null,
      isActive: true,
      permissions: [permission()],
    };
    const after = {
      ...before,
      permissions: [permission({ id: 2, name: 'Read roles', subject: 'Role' })],
    };

    const changes = roleChanges(before, after);
    expect(changes.permissions).toBeDefined();
  });

  it('permissionChanges detects action and condition changes', () => {
    const before = permission();
    const after = permission({
      action: 'manage',
      subject: 'all',
      conditions: { ownerId: '${user.id}' },
    });

    const changes = permissionChanges(before, after);
    expect(changes.action).toEqual({ from: 'read', to: 'manage' });
    expect(changes.conditions).toEqual({
      from: null,
      to: { ownerId: '${user.id}' },
    });
  });
});
