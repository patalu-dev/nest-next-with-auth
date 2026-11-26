import { ConflictException, ForbiddenException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RolesService } from './roles.service';

function makeRole(overrides: Record<string, any> = {}) {
  return {
    id: 1,
    name: 'editor',
    description: 'Editor',
    isActive: true,
    permissions: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('RolesService', () => {
  let prisma: any;
  let auditService: any;
  let service: RolesService;

  beforeEach(() => {
    prisma = {
      role: {
        create: jest.fn(),
        findUnique: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        update: jest.fn(),
        delete: jest.fn(),
      },
      permission: {
        count: jest.fn(),
      },
    };
    auditService = { log: jest.fn() };
    service = new RolesService(prisma, auditService);
  });

  it('maps a duplicate role name to a 409', async () => {
    prisma.role.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicate', {
        code: 'P2002',
        clientVersion: '6.19.3',
      }),
    );

    await expect(
      service.create(
        { name: 'editor' },
        { id: 9, username: 'root', roles: [9] },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('fails closed when no authenticated actor is provided', async () => {
    await expect(service.create({ name: 'editor' })).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('refuses to rename the super_admin role', async () => {
    prisma.role.findUnique
      .mockResolvedValueOnce(
        makeRole({ id: 9, name: 'super_admin', permissions: [] }),
      )
      .mockResolvedValueOnce({ id: 9, name: 'super_admin' });

    await expect(
      service.update(
        9,
        { name: 'super_owner' },
        { id: 1, username: 'root', roles: [9] },
      ),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.role.update).not.toHaveBeenCalled();
  });

  it('refuses to delete the super_admin role', async () => {
    prisma.role.findUnique.mockResolvedValue({
      ...makeRole({ id: 9, name: 'super_admin' }),
      _count: { users: 0 },
    });

    await expect(
      service.remove(9, { id: 1, username: 'root', roles: [9] }),
    ).rejects.toThrow(ForbiddenException);
    expect(prisma.role.delete).not.toHaveBeenCalled();
  });

  it('hides the super_admin role from non super_admin callers', async () => {
    prisma.role.findUnique.mockResolvedValue({ id: 9, name: 'super_admin' });
    prisma.role.findMany.mockResolvedValue([]);
    prisma.role.count.mockResolvedValue(0);

    await service.findAll({}, { id: 1, username: 'admin', roles: [1] });

    const where = prisma.role.findMany.mock.calls[0][0].where;
    expect(where.name).toEqual({ not: 'super_admin' });
  });

  it('blocks viewing the super_admin role for non super_admin callers', async () => {
    prisma.role.findUnique
      .mockResolvedValueOnce(makeRole({ id: 9, name: 'super_admin' }))
      .mockResolvedValueOnce({ id: 9, name: 'super_admin' });

    await expect(
      service.findOne(9, { id: 1, username: 'admin', roles: [1] }),
    ).rejects.toThrow(ForbiddenException);
  });

  it('blocks deleting a role that still has users', async () => {
    prisma.role.findUnique.mockResolvedValue({
      ...makeRole(),
      _count: { users: 2 },
    });

    await expect(
      service.remove(1, { id: 9, username: 'root', roles: [9] }),
    ).rejects.toThrow(ConflictException);
    expect(prisma.role.delete).not.toHaveBeenCalled();
  });

  it('deletes an unused role', async () => {
    prisma.role.findUnique.mockResolvedValue({
      ...makeRole(),
      _count: { users: 0 },
    });
    prisma.role.delete.mockResolvedValue(makeRole());

    await service.remove(1, { id: 9, username: 'root', roles: [9] });

    expect(prisma.role.delete).toHaveBeenCalledWith({ where: { id: 1 } });
  });
});
