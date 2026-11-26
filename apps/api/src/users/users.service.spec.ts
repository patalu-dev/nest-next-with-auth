import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { UsersService } from './users.service';

jest.mock('bcrypt');

const bcryptMock = require('bcrypt') as any;

function makeUser(overrides: Record<string, any> = {}) {
  return {
    id: 1,
    name: 'Alice',
    username: 'alice',
    email: 'alice@example.com',
    password: 'hashed',
    refreshToken: 'refresh-hash',
    isActive: true,
    tokenVersion: 0,
    mustChangePassword: false,
    deletedAt: null,
    roles: [{ id: 1, name: 'user' }],
    ...overrides,
  };
}

describe('UsersService', () => {
  let prisma: any;
  let auditService: any;
  let service: UsersService;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma = {
      user: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        deleteMany: jest.fn(),
      },
      role: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
      },
    };
    auditService = { log: jest.fn() };
    bcryptMock.hash.mockResolvedValue('hashed');
    bcryptMock.genSalt.mockResolvedValue('salt');
    bcryptMock.compare.mockResolvedValue(false);
    service = new UsersService(prisma, auditService);
  });

  describe('create', () => {
    it('blocks a non super_admin from assigning super_admin', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 9, name: 'super_admin' });

      await expect(
        service.create(
          {
            name: 'Bob',
            username: 'bob',
            isActive: true,
            roleIds: [9],
          },
          { id: 1, username: 'alice', roles: [1] },
        ),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('fails closed when no authenticated actor is provided', async () => {
      await expect(
        service.create({
          name: 'Bob',
          username: 'bob',
          isActive: true,
          roleIds: [1],
        }),
      ).rejects.toThrow(ForbiddenException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('rejects a username already used by an active account', async () => {
      prisma.user.findFirst.mockResolvedValue(makeUser({ id: 2 }));
      prisma.role.count.mockResolvedValue(1);

      await expect(
        service.create(
          {
            name: 'Bob',
            username: 'alice',
            isActive: true,
            roleIds: [1],
          },
          { id: 99, username: 'admin', roles: [1] },
        ),
      ).rejects.toThrow(ConflictException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });
  });

  describe('findAll', () => {
    it('hides super_admin accounts from non super_admin callers', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 9, name: 'super_admin' });
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);

      await service.findAll({}, { id: 1, username: 'alice', roles: [1] });

      const where = prisma.user.findMany.mock.calls[0][0].where;
      expect(where.roles.none).toEqual({ id: 9 });
    });

    it('does not hide super_admin from super_admin callers', async () => {
      prisma.role.findUnique.mockResolvedValue({ id: 9, name: 'super_admin' });
      prisma.user.findMany.mockResolvedValue([]);
      prisma.user.count.mockResolvedValue(0);

      await service.findAll({}, { id: 1, username: 'root', roles: [9] });

      const where = prisma.user.findMany.mock.calls[0][0].where;
      expect(where.roles).toBeUndefined();
    });
  });

  describe('update', () => {
    const currentUser = { id: 99, username: 'admin', roles: [1] };

    beforeEach(() => {
      prisma.role.findMany.mockResolvedValue([{ id: 1, name: 'admin' }]);
      prisma.role.findUnique.mockResolvedValue(null);
      prisma.role.count.mockResolvedValue(1);
    });

    it('prevents locking your own account', async () => {
      prisma.user.findFirst.mockResolvedValue(makeUser({ id: 99, isActive: true }));

      await expect(
        service.update(99, { isActive: false }, { id: 99, username: 'admin', roles: [1] }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('prevents changing your own roles', async () => {
      prisma.user.findFirst.mockResolvedValue(makeUser({ id: 99, roles: [{ id: 1 }] }));

      await expect(
        service.update(99, { roleIds: [2] }, { id: 99, username: 'admin', roles: [1] }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('bumps tokenVersion when roles change', async () => {
      prisma.user.findFirst.mockResolvedValue(
        makeUser({ id: 5, roles: [{ id: 1, name: 'user' }] }),
      );
      prisma.user.update.mockResolvedValue(makeUser({ id: 5, roles: [{ id: 2 }] }));

      await service.update(5, { roleIds: [2] }, currentUser);

      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 5 },
          data: { tokenVersion: { increment: 1 } },
        }),
      );
    });
  });

  describe('delete/reset guardrails', () => {
    it('prevents deleting yourself', async () => {
      await expect(
        service.remove(1, { id: 1, username: 'alice', roles: [1] }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('prevents resetting your own password through the admin endpoint', async () => {
      prisma.role.findMany.mockResolvedValue([{ id: 1, name: 'admin' }]);
      prisma.role.findUnique.mockResolvedValue(null);
      prisma.user.findFirst.mockResolvedValue(makeUser({ id: 1, roles: [] }));

      await expect(
        service.resetPassword(1, { id: 1, username: 'alice', roles: [1] }),
      ).rejects.toThrow(ForbiddenException);
    });

    it('throws NotFound when soft delete affects no rows', async () => {
      prisma.role.findUnique.mockResolvedValue(null);
      prisma.user.findUnique.mockResolvedValue(null);
      prisma.user.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.remove(404, { id: 1, username: 'alice', roles: [1] }),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
