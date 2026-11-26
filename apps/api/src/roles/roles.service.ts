import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { roleChanges, roleSnapshot } from '../audit/audit-snapshot';
import { escapeLike } from '../utils/sanitize';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';

@Injectable()
export class RolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(createRoleDto: CreateRoleDto, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const { permissionIds, ...roleData } = createRoleDto;
    await this.assertPermissionsExist(permissionIds);

    try {
      const saved = await this.prisma.role.create({
        data: {
          name: roleData.name,
          description: roleData.description || null,
          isActive: roleData.isActive ?? true,
          permissions: permissionIds?.length
            ? { connect: permissionIds.map((id) => ({ id })) }
            : undefined,
        },
        include: { permissions: true },
      });

      await this.auditService.log({
        actorId: currentUser?.id,
        actorUsername: currentUser?.username,
        action: 'create',
        subject: 'Role',
        targetId: saved.id,
        details: { snapshot: roleSnapshot(saved) },
      });
      return saved;
    } catch (error) {
      this.handleDuplicateName(error);
    }
  }

  async findAll(
    query: { name?: string; page?: number; limit?: number } = {},
    currentUser?: any,
  ) {
    const rawPage = Number(query.page ?? 1);
    const rawLimit = Number(query.limit ?? 10);
    const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(100, Math.max(1, Math.floor(rawLimit)))
      : 10;
    const skip = (page - 1) * limit;

    const superAdminRole = await this.prisma.role.findUnique({
      where: { name: 'super_admin' },
    });
    const callerIsSuperAdmin = await this.isSuperAdmin(currentUser, superAdminRole);

    const where: Prisma.RoleWhereInput = {};
    if (!callerIsSuperAdmin) {
      where.name = { not: 'super_admin' };
    }
    if (query.name) {
      where.name = {
        ...(typeof where.name === 'object' ? where.name : {}),
        contains: escapeLike(query.name).slice(0, 100),
        mode: 'insensitive',
      } as any;
    }

    const [items, total] = await Promise.all([
      this.prisma.role.findMany({
        where,
        include: { permissions: true },
        orderBy: { id: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.role.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  async findOne(id: number, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { permissions: true },
    });
    if (!role) {
      throw new NotFoundException(`Role #${id} not found`);
    }
    if (
      role.name === 'super_admin' &&
      !(await this.isSuperAdmin(currentUser))
    ) {
      throw new ForbiddenException('Chỉ super_admin mới được xem vai trò super_admin');
    }
    return role;
  }

  async update(id: number, updateRoleDto: UpdateRoleDto, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const { permissionIds, ...updateData } = updateRoleDto;

    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { permissions: true },
    });
    if (!role) {
      throw new NotFoundException(`Role #${id} not found`);
    }
    if (
      role.name === 'super_admin' &&
      !(await this.isSuperAdmin(currentUser))
    ) {
      throw new ForbiddenException('Chỉ super_admin mới được sửa vai trò super_admin');
    }

    // The super_admin role is a security invariant: renaming, disabling or
    // reducing its permissions could break every super-admin check.
    if (role.name === 'super_admin') {
      if (updateData.name !== undefined && updateData.name !== role.name) {
        throw new ForbiddenException('Không thể đổi tên vai trò super_admin');
      }
      if (updateData.isActive === false) {
        throw new ForbiddenException('Không thể vô hiệu hóa vai trò super_admin');
      }
      if (permissionIds !== undefined) {
        const currentIds = role.permissions
          .map((permission) => permission.id)
          .sort((left, right) => left - right);
        const nextIds = [...new Set(permissionIds)].sort((left, right) => left - right);
        const changed =
          currentIds.length !== nextIds.length ||
          currentIds.some((value, index) => value !== nextIds[index]);
        if (changed) {
          throw new ForbiddenException(
            'Không thể thay đổi quyền của vai trò super_admin',
          );
        }
      }
    }

    await this.assertPermissionsExist(permissionIds);

    const data: Prisma.RoleUpdateInput = {};
    if (updateData.name !== undefined) data.name = updateData.name;
    if (updateData.description !== undefined) {
      data.description = updateData.description || null;
    }
    if (updateData.isActive !== undefined) data.isActive = updateData.isActive;
    if (permissionIds !== undefined) {
      data.permissions = { set: permissionIds.map((permissionId) => ({ id: permissionId })) };
    }

    try {
      const saved = await this.prisma.role.update({
        where: { id },
        data,
        include: { permissions: true },
      });

      await this.auditService.log({
        actorId: currentUser?.id,
        actorUsername: currentUser?.username,
        action: 'update',
        subject: 'Role',
        targetId: saved.id,
        details: { changes: roleChanges(role, saved) },
      });
      return saved;
    } catch (error) {
      this.handleDuplicateName(error);
    }
  }

  async remove(id: number, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const role = await this.prisma.role.findUnique({
      where: { id },
      include: { permissions: true, _count: { select: { users: true } } },
    });
    if (!role) {
      throw new NotFoundException(`Role #${id} không tìm thấy`);
    }
    if (role.name === 'super_admin') {
      throw new ForbiddenException('Không thể xóa vai trò super_admin');
    }
    if (role._count.users > 0) {
      throw new ConflictException(
        'Không thể xóa vai trò này vì đang có người dùng sử dụng. Vui lòng gỡ vai trò khỏi tất cả người dùng trước khi thực hiện xóa.',
      );
    }

    await this.prisma.role.delete({ where: { id } });
    await this.auditService.log({
      actorId: currentUser?.id,
      actorUsername: currentUser?.username,
      action: 'delete',
      subject: 'Role',
      targetId: id,
      details: { snapshot: roleSnapshot(role) },
    });
    return { message: 'Xóa vai trò thành công' };
  }

  private async assertPermissionsExist(permissionIds?: number[]): Promise<void> {
    if (!permissionIds || permissionIds.length === 0) return;
    const uniqueIds = [...new Set(permissionIds)];
    const count = await this.prisma.permission.count({
      where: { id: { in: uniqueIds } },
    });
    if (count !== uniqueIds.length) {
      throw new ConflictException('Một hoặc nhiều quyền không tồn tại');
    }
  }

  private async isSuperAdmin(
    currentUser?: any,
    superAdminRole?: any,
  ): Promise<boolean> {
    if (!currentUser || !Array.isArray(currentUser.roles)) return false;
    const role =
      superAdminRole ??
      (await this.prisma.role.findUnique({ where: { name: 'super_admin' } }));
    if (!role) return false;
    return currentUser.roles.includes(role.id);
  }

  private handleDuplicateName(error: unknown): never {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === 'P2002'
    ) {
      throw new ConflictException('Tên vai trò đã tồn tại, vui lòng chọn tên khác');
    }
    throw error;
  }
}
