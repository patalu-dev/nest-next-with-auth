import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { permissionChanges, permissionSnapshot } from '../audit/audit-snapshot';
import { escapeLike } from '../utils/sanitize';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';

const ALLOWED_ACTIONS = new Set([
  'view',
  'manage',
  'create',
  'read',
  'update',
  'delete',
]);
const ALLOWED_SUBJECTS = new Set(['all', 'User', 'Role', 'Permission']);

@Injectable()
export class PermissionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(createPermissionDto: CreatePermissionDto, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }
    await this.assertPermissionAllowed(createPermissionDto, currentUser);

    const saved = await this.prisma.permission.create({
      data: {
        name: createPermissionDto.name,
        action: createPermissionDto.action,
        subject: createPermissionDto.subject,
        description: createPermissionDto.description || null,
        inverted: createPermissionDto.inverted ?? false,
      },
    });

    await this.auditService.log({
      actorId: currentUser?.id,
      actorUsername: currentUser?.username,
      action: 'create',
      subject: 'Permission',
      targetId: saved.id,
      details: { snapshot: permissionSnapshot(saved) },
    });
    return saved;
  }

  async findAll(
    query: {
      name?: string;
      action?: string;
      subject?: string;
      search?: string;
      page?: number;
      limit?: number;
    } = {},
  ) {
    const rawPage = Number(query.page ?? 1);
    const rawLimit = Number(query.limit ?? 10);
    const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, Math.floor(rawLimit)))
      : 10;

    const where: Prisma.PermissionWhereInput = {};

    if (query.search) {
      const search = escapeLike(query.search).slice(0, 100);
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { action: { contains: search, mode: 'insensitive' } },
        { subject: { contains: search, mode: 'insensitive' } },
      ];
    } else {
      if (query.name) {
        where.name = {
          contains: escapeLike(query.name).slice(0, 100),
          mode: 'insensitive',
        };
      }
      if (query.action) {
        where.action = {
          contains: escapeLike(query.action).slice(0, 50),
          mode: 'insensitive',
        };
      }
      if (query.subject) {
        where.subject = {
          contains: escapeLike(query.subject).slice(0, 100),
          mode: 'insensitive',
        };
      }
    }

    // Ordering priority cannot be expressed with Prisma orderBy, so sort the
    // matching rows in memory before paginating (permission tables are small).
    const rows = await this.prisma.permission.findMany({ where });
    const priority = (permission: { subject: string; action: string }) => {
      if (permission.subject === 'all' && permission.action === 'manage') return 1;
      if (
        permission.subject === 'all' &&
        (permission.action === 'read' || permission.action.includes('read'))
      ) {
        return 2;
      }
      if (permission.subject === 'all') return 3;
      return 4;
    };

    rows.sort((a, b) => {
      const byPriority = priority(a) - priority(b);
      if (byPriority !== 0) return byPriority;
      const bySubject = a.subject.localeCompare(b.subject);
      if (bySubject !== 0) return bySubject;
      return a.action.localeCompare(b.action);
    });

    const total = rows.length;
    const items = rows.slice((page - 1) * limit, (page - 1) * limit + limit);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: number) {
    const permission = await this.prisma.permission.findUnique({ where: { id } });
    if (!permission) {
      throw new NotFoundException(`Permission #${id} not found`);
    }
    return permission;
  }

  async update(
    id: number,
    updatePermissionDto: UpdatePermissionDto,
    currentUser?: any,
  ) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }
    const permission = await this.findOne(id);
    const merged = { ...permission, ...updatePermissionDto };
    await this.assertPermissionAllowed(merged, currentUser);

    const saved = await this.prisma.permission.update({
      where: { id },
      data: {
        name: updatePermissionDto.name ?? permission.name,
        action: updatePermissionDto.action ?? permission.action,
        subject: updatePermissionDto.subject ?? permission.subject,
        description:
          updatePermissionDto.description !== undefined
            ? updatePermissionDto.description || null
            : permission.description,
        inverted: updatePermissionDto.inverted ?? permission.inverted,
      },
    });

    await this.auditService.log({
      actorId: currentUser?.id,
      actorUsername: currentUser?.username,
      action: 'update',
      subject: 'Permission',
      targetId: saved.id,
      details: { changes: permissionChanges(permission, saved) },
    });
    return saved;
  }

  async remove(id: number, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }
    const permission = await this.findOne(id);

    // Block deleting a permission that is still attached to roles (parity with
    // the old FK RESTRICT behavior) instead of silently cascading.
    const roleCount = await this.prisma.role.count({
      where: { permissions: { some: { id } } },
    });
    if (roleCount > 0) {
      throw new ConflictException(
        'Không thể xóa quyền này vì đang được gắn với một hoặc nhiều vai trò. Vui lòng gỡ quyền này khỏi các vai trò trước khi thực hiện xóa.',
      );
    }

    const removed = await this.prisma.permission.delete({ where: { id } });
    await this.auditService.log({
      actorId: currentUser?.id,
      actorUsername: currentUser?.username,
      action: 'delete',
      subject: 'Permission',
      targetId: id,
      details: { snapshot: permissionSnapshot(permission) },
    });
    return removed;
  }

  async getAvailableActions(): Promise<string[]> {
    return ['view', 'manage', 'create', 'read', 'update', 'delete'];
  }

  async getAvailableSubjects(): Promise<string[]> {
    return ['all', 'User', 'Role', 'Permission'];
  }

  private async assertPermissionAllowed(
    dto: { action?: string; subject?: string; conditions?: any },
    currentUser: any,
  ): Promise<void> {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const actions = String(dto.action ?? '')
      .split(',')
      .map((action) => action.trim())
      .filter(Boolean);
    if (actions.length === 0 || !actions.every((action) => ALLOWED_ACTIONS.has(action))) {
      throw new BadRequestException('Action không hợp lệ');
    }
    if (!dto.subject || !ALLOWED_SUBJECTS.has(dto.subject)) {
      throw new BadRequestException('Subject không hợp lệ');
    }
    if (dto.conditions !== undefined && dto.conditions !== null) {
      // The API only checks action/subject, it does not evaluate per-row
      // conditions, so reject creation to avoid implying row-level ACL.
      throw new BadRequestException(
        'Conditions chưa được hỗ trợ (chưa có kiểm tra theo từng bản ghi). Vui lòng để trống.',
      );
    }

    const isElevated = actions.includes('manage') || dto.subject === 'all';
    if (isElevated && !(await this.isSuperAdmin(currentUser))) {
      throw new ForbiddenException(
        'Chỉ super_admin mới được tạo/sửa quyền manage/all',
      );
    }
  }

  private async isSuperAdmin(currentUser?: any): Promise<boolean> {
    if (!currentUser || !Array.isArray(currentUser.roles)) return false;
    const role = await this.prisma.role.findUnique({ where: { name: 'super_admin' } });
    if (!role) return false;
    return currentUser.roles.includes(role.id);
  }
}
