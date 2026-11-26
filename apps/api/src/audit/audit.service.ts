import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { escapeLike } from '../utils/sanitize';
import { buildAuditSearchText } from './audit-search';

export interface AuditEntry {
  actorId?: number | null;
  actorUsername?: string | null;
  action: string;
  subject: string;
  targetId?: string | number | null;
  success?: boolean;
  details?: Record<string, unknown> | null;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Write an audit log. Never throws: logging must not break business logic.
   */
  async log(entry: AuditEntry): Promise<void> {
    try {
      const data: Prisma.AuditLogCreateInput = {
        actorId: entry.actorId ?? null,
        actorUsername: entry.actorUsername
          ? String(entry.actorUsername).slice(0, 50)
          : null,
        action: String(entry.action).slice(0, 50),
        subject: String(entry.subject).slice(0, 100),
        targetId:
          entry.targetId === undefined || entry.targetId === null
            ? null
            : String(entry.targetId).slice(0, 100),
        success: entry.success ?? true,
        detailsSearch: buildAuditSearchText(entry.subject, entry.details),
        ip: entry.ip ? String(entry.ip).slice(0, 64) : null,
      };
      // Passing plain null to a nullable Json column is not valid Prisma input;
      // leaving it undefined stores SQL NULL.
      if (entry.details !== undefined && entry.details !== null) {
        data.details = entry.details as Prisma.InputJsonValue;
      }

      await this.prisma.auditLog.create({ data });
    } catch (error) {
      console.error('Không ghi được audit log:', (error as Error)?.message);
    }
  }

  async findAll(query?: {
    action?: string;
    subject?: string;
    actor?: string;
    details?: string;
    page?: number;
    limit?: number;
  }) {
    const rawPage = Number(query?.page ?? 1);
    const rawLimit = Number(query?.limit ?? 20);
    const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, Math.floor(rawLimit)))
      : 20;

    const where: Prisma.AuditLogWhereInput = {};
    if (query?.action) where.action = query.action.slice(0, 50);
    const subject = query?.subject?.trim().slice(0, 100);
    if (subject) {
      where.subject = { equals: subject, mode: 'insensitive' };
    }
    if (query?.actor) where.actorUsername = query.actor.slice(0, 50);

    const detailsTerm = query?.details?.trim().slice(0, 100);
    if (detailsTerm) {
      if (!subject) {
        throw new BadRequestException(
          'Vui lòng chọn đối tượng trước khi tìm theo chi tiết',
        );
      }
      where.detailsSearch = {
        contains: escapeLike(detailsTerm.toLowerCase()),
      };
    }

    const [rows, total] = await Promise.all([
      this.prisma.auditLog.findMany({
        where,
        orderBy: { id: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    const items = rows.map(({ detailsSearch: _detailsSearch, ...item }) => item);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }
}
