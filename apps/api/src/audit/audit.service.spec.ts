import { BadRequestException } from '@nestjs/common';
import { AuditService } from './audit.service';

describe('AuditService', () => {
  let prisma: any;
  let service: AuditService;

  beforeEach(() => {
    prisma = {
      auditLog: {
        create: jest.fn().mockResolvedValue({}),
        findMany: jest.fn().mockResolvedValue([]),
        count: jest.fn().mockResolvedValue(0),
      },
    };
    service = new AuditService(prisma);
  });

  it('stores denormalized detailsSearch when writing a log', async () => {
    await service.log({
      action: 'update',
      subject: 'User',
      details: {
        snapshot: { username: 'Alice', password: 'secret-hash' },
      },
    });

    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        detailsSearch: 'alice',
      }),
    });
    const data = prisma.auditLog.create.mock.calls[0][0].data;
    expect(data.detailsSearch).toBe('alice');
    expect(data.detailsSearch).not.toContain('secret-hash');
  });

  it('requires a subject when searching details', async () => {
    await expect(service.findAll({ details: 'alice' })).rejects.toThrow(
      BadRequestException,
    );
    expect(prisma.auditLog.findMany).not.toHaveBeenCalled();
  });

  it('searches detailsSearch with a lowercase escaped term', async () => {
    await service.findAll({ subject: 'User', details: 'ALICE' });

    const where = prisma.auditLog.findMany.mock.calls[0][0].where;
    expect(where.subject).toEqual({ equals: 'User', mode: 'insensitive' });
    expect(where.detailsSearch).toEqual({ contains: 'alice' });
  });

  it('does not add a details filter when no detail term is provided', async () => {
    await service.findAll({ subject: 'User' });

    const where = prisma.auditLog.findMany.mock.calls[0][0].where;
    expect(where.detailsSearch).toBeUndefined();
  });
});
