import { subject as caslSubject } from '@casl/ability';
import { AbilityFactory } from './ability.factory';

function permission(overrides: Record<string, any> = {}) {
  return {
    id: 1,
    name: 'perm',
    action: 'read',
    subject: 'User',
    inverted: false,
    conditions: null,
    ...overrides,
  };
}

describe('AbilityFactory', () => {
  let prisma: any;
  let factory: AbilityFactory;

  beforeEach(() => {
    prisma = { role: { findMany: jest.fn() } };
    factory = new AbilityFactory(prisma);
  });

  it('returns an empty ability when the user has no roles', async () => {
    const ability = await factory.createForUser({ id: 1, username: 'u', roles: [] });
    expect(ability.can('read', 'User')).toBe(false);
    expect(prisma.role.findMany).not.toHaveBeenCalled();
  });

  it('grants manage/all permissions', async () => {
    prisma.role.findMany.mockResolvedValue([
      { id: 1, permissions: [permission({ action: 'manage', subject: 'all' })] },
    ]);
    const ability = await factory.createForUser({ id: 1, username: 'u', roles: [1] });
    expect(ability.can('read', 'User')).toBe(true);
    expect(ability.can('delete', 'Role')).toBe(true);
  });

  it('supports comma-separated actions', async () => {
    prisma.role.findMany.mockResolvedValue([
      {
        id: 1,
        permissions: [
          permission({ action: 'create, update,delete', subject: 'Permission' }),
        ],
      },
    ]);
    const ability = await factory.createForUser({ id: 1, username: 'u', roles: [1] });
    expect(ability.can('create', 'Permission')).toBe(true);
    expect(ability.can('update', 'Permission')).toBe(true);
    expect(ability.can('delete', 'Permission')).toBe(true);
    expect(ability.can('read', 'Permission')).toBe(false);
  });

  it('honours inverted (cannot) rules', async () => {
    prisma.role.findMany.mockResolvedValue([
      {
        id: 1,
        permissions: [
          permission({ action: 'manage', subject: 'all' }),
          permission({ action: 'view', subject: 'Role', inverted: true }),
        ],
      },
    ]);
    const ability = await factory.createForUser({ id: 1, username: 'u', roles: [1] });
    expect(ability.can('read', 'User')).toBe(true);
    expect(ability.can('view', 'Role')).toBe(false);
  });

  it('interpolates ${user.id} conditions', async () => {
    prisma.role.findMany.mockResolvedValue([
      {
        id: 1,
        permissions: [
          permission({ conditions: { ownerId: '${user.id}' } }),
        ],
      },
    ]);
    const ability = await factory.createForUser({ id: 42, username: 'u', roles: [1] });
    expect(ability.can('read', caslSubject('User', { ownerId: '42' }))).toBe(true);
    expect(ability.can('read', caslSubject('User', { ownerId: '43' }))).toBe(false);
  });

  it('fails closed when conditions are broken JSON', async () => {
    prisma.role.findMany.mockResolvedValue([
      { id: 1, permissions: [permission({ conditions: '{broken' })] },
    ]);
    const ability = await factory.createForUser({ id: 1, username: 'u', roles: [1] });
    expect(ability.can('read', 'User')).toBe(false);
  });
});
