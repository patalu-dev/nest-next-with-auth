import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { PermissionsService } from './permissions.service';

function makePermission(overrides: Record<string, any> = {}) {
  return {
    id: 1,
    name: 'Read users',
    action: 'read',
    subject: 'User',
    description: null,
    inverted: false,
    conditions: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('PermissionsService', () => {
  let prisma: any;
  let auditService: any;
  let service: PermissionsService;

  beforeEach(() => {
    prisma = {
      permission: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      role: {
        findUnique: jest.fn(),
        count: jest.fn(),
      },
    };
    auditService = { log: jest.fn() };
    service = new PermissionsService(prisma, auditService);
  });

  it('fails closed when no authenticated actor is provided', async () => {
    await expect(
      service.create({
        name: 'Read users',
        action: 'read',
        subject: 'User',
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.permission.create).not.toHaveBeenCalled();
  });

  it('rejects unsupported conditions', async () => {
    await expect(
      service.create(
        {
          name: 'Conditional',
          action: 'read',
          subject: 'User',
          conditions: { ownerId: '${user.id}' },
        },
        { id: 1, username: 'root', roles: [9] },
      ),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.permission.create).not.toHaveBeenCalled();
  });

  it('reserves manage/all creation for super_admin', async () => {
    prisma.role.findUnique.mockResolvedValue({ id: 9, name: 'super_admin' });

    await expect(
      service.create(
        {
          name: 'Manage all',
          action: 'manage',
          subject: 'all',
        },
        { id: 1, username: 'admin', roles: [1] },
      ),
    ).rejects.toThrow(ForbiddenException);
  });

  it('allows super_admin to create manage/all', async () => {
    prisma.role.findUnique.mockResolvedValue({ id: 9, name: 'super_admin' });
    prisma.permission.create.mockResolvedValue(
      makePermission({ action: 'manage', subject: 'all' }),
    );

    const result = await service.create(
      { name: 'Manage all', action: 'manage', subject: 'all' },
      { id: 1, username: 'root', roles: [9] },
    );

    expect(result.action).toBe('manage');
    expect(auditService.log).toHaveBeenCalled();
  });

  it('blocks deleting a permission still attached to a role', async () => {
    prisma.permission.findUnique.mockResolvedValue(makePermission());
    prisma.role.count.mockResolvedValue(1);

    await expect(
      service.remove(1, { id: 1, username: 'root', roles: [9] }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.permission.delete).not.toHaveBeenCalled();
  });

  it('deletes an unused permission', async () => {
    prisma.permission.findUnique.mockResolvedValue(makePermission());
    prisma.role.count.mockResolvedValue(0);
    prisma.permission.delete.mockResolvedValue(makePermission());

    const result = await service.remove(1, { id: 1, username: 'root', roles: [9] });

    expect(result.id).toBe(1);
    expect(prisma.permission.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });
});
