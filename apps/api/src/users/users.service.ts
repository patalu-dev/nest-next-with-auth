import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { userChanges, userSnapshot } from '../audit/audit-snapshot';
import { escapeLike } from '../utils/sanitize';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const MAX_FAILED_LOGIN_ATTEMPTS = 10;
const LOGIN_LOCK_MINUTES = 15;

type UserWithRoles = Prisma.UserGetPayload<{ include: { roles: true } }>;
type UserWithRolesAndPermissions = Prisma.UserGetPayload<{
  include: { roles: { include: { permissions: true } } };
}>;

export interface UserListQuery {
  name?: string;
  username?: string;
  email?: string;
  role?: string;
  status?: string;
  page?: number;
  limit?: number;
  showDeleted?: string;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async create(createUserDto: CreateUserDto, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const { roleIds, ...userData } = createUserDto;

    if (roleIds && roleIds.length > 0) {
      const superAdminId = await this.getSuperAdminRoleId();
      const callerIsSuperAdmin = await this.isSuperAdmin(currentUser);
      if (superAdminId && roleIds.includes(superAdminId) && !callerIsSuperAdmin) {
        throw new ForbiddenException('Chỉ super_admin mới được gán quyền super_admin');
      }
    }

    const hashedPassword = await bcrypt.hash(userData.password || '123456', await bcrypt.genSalt());

    await this.assertUsernameAvailable(userData.username);
    if (userData.email) {
      await this.assertEmailAvailable(userData.email);
    }
    await this.assertRolesExist(roleIds);

    try {
      const saved = await this.prisma.user.create({
        data: {
          name: userData.name,
          username: userData.username,
          email: userData.email || null,
          password: hashedPassword,
          isActive: userData.isActive,
          // Admin sets the initial password -> force a change on first login.
          mustChangePassword: true,
          roles: roleIds?.length
            ? { connect: roleIds.map((id) => ({ id })) }
            : undefined,
        },
        include: { roles: true },
      });

      await this.auditService.log({
        actorId: currentUser?.id,
        actorUsername: currentUser?.username,
        action: 'create',
        subject: 'User',
        targetId: saved.id,
        details: { snapshot: userSnapshot(saved) },
      });
      return this.toSafeUser(saved);
    } catch (error) {
      this.handlePrismaError(error, createUserDto.username);
    }
  }

  async findAll(query: UserListQuery = {}, currentUser?: any, maxLimit = 100) {
    const rawPage = Number(query.page ?? 1);
    const rawLimit = Number(query.limit ?? 10);
    const page = Number.isFinite(rawPage) ? Math.max(1, Math.floor(rawPage)) : 1;
    const limit = Number.isFinite(rawLimit)
      ? Math.min(maxLimit, Math.max(1, Math.floor(rawLimit)))
      : 10;
    const skip = (page - 1) * limit;

    const where: Prisma.UserWhereInput = {
      deletedAt: query.showDeleted === 'true' ? { not: null } : null,
    };

    const superAdminRole = await this.prisma.role.findUnique({
      where: { name: 'super_admin' },
    });
    const callerIsSuperAdmin = await this.isSuperAdmin(currentUser, superAdminRole);

    const roleFilter: any = {};
    if (!callerIsSuperAdmin && superAdminRole) {
      roleFilter.none = { id: superAdminRole.id };
    }
    if (query.role) {
      const roles = query.role.split(',').filter(Boolean);
      if (roles.length > 0) {
        roleFilter.some = { name: { in: roles } };
      }
    }
    if (Object.keys(roleFilter).length > 0) {
      where.roles = roleFilter;
    }

    if (query.name) {
      where.name = {
        contains: escapeLike(query.name).slice(0, 100),
        mode: 'insensitive',
      };
    }
    if (query.username) {
      where.username = {
        contains: escapeLike(query.username).slice(0, 100),
        mode: 'insensitive',
      };
    }
    if (query.email) {
      where.email = {
        contains: escapeLike(query.email).slice(0, 100),
        mode: 'insensitive',
      };
    }
    if (query.status === 'active') where.isActive = true;
    if (query.status === 'inactive') where.isActive = false;

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        include: { roles: true },
        orderBy: { id: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((item) => this.toSafeUser(item)),
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  // CSV export: same filters/authorization as findAll but with a 5000 cap,
  // instead of the 100 cap used by the normal list.
  async exportAll(query: UserListQuery = {}, currentUser?: any) {
    const result = await this.findAll(
      { ...query, page: 1, limit: 5000 },
      currentUser,
      5000,
    );
    return { items: result.items, total: result.total };
  }

  async findOne(id: number, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { roles: true },
    });
    if (!user) {
      throw new NotFoundException(`User #${id} not found`);
    }

    if (currentUser) {
      const targetIsSA = await this.targetIsSuperAdmin(user);
      if (targetIsSA && !(await this.isSuperAdmin(currentUser))) {
        throw new ForbiddenException(
          'Chỉ super_admin mới được xem tài khoản super_admin',
        );
      }
    }
    return this.toSafeUser(user);
  }

  findByUsername(username: string): Promise<UserWithRolesAndPermissions | null> {
    return this.prisma.user.findFirst({
      where: { username, deletedAt: null },
      include: { roles: { include: { permissions: true } } },
    });
  }

  findByIdWithRoles(id: number): Promise<UserWithRoles | null> {
    return this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { roles: true },
    });
  }

  findAuthUserById(id: number): Promise<UserWithRoles | null> {
    return this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { roles: true },
    });
  }

  async update(id: number, updateUserDto: UpdateUserDto, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }

    const { roleIds, ...updateData } = updateUserDto;

    const user = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { roles: true },
    });
    if (!user) {
      throw new NotFoundException(`User #${id} not found`);
    }

    // Only admin/super_admin may edit user details (password has its own route).
    if (currentUser) {
      if (!(await this.isAdminOrSuperAdmin(currentUser))) {
        throw new ForbiddenException('Chỉ admin mới được sửa thông tin người dùng');
      }
      const targetIsSA = await this.targetIsSuperAdmin(user);
      if (targetIsSA && !(await this.isSuperAdmin(currentUser))) {
        throw new ForbiddenException(
          'Chỉ super_admin mới được sửa tài khoản super_admin',
        );
      }
      if (roleIds && roleIds.length > 0) {
        const superAdminId = await this.getSuperAdminRoleId();
        if (
          superAdminId &&
          roleIds.includes(superAdminId) &&
          !(await this.isSuperAdmin(currentUser))
        ) {
          throw new ForbiddenException('Chỉ super_admin mới được gán quyền super_admin');
        }
      }
    }

    // Prevent locking/demoting yourself (one misclick can remove the last admin).
    // Only block when the value actually changes (the FE always sends roleIds).
    if (currentUser && Number(currentUser.id) === Number(id)) {
      if (updateData.isActive !== undefined && updateData.isActive !== user.isActive) {
        throw new ForbiddenException(
          'Không thể tự khóa hoặc mở khóa tài khoản của chính mình',
        );
      }
      if (roleIds !== undefined && this.haveRolesChanged(user.roles, roleIds)) {
        throw new ForbiddenException('Không thể tự thay đổi vai trò của chính mình');
      }
    }

    if ((updateData as any).password !== undefined) {
      throw new ForbiddenException(
        'Đổi mật khẩu phải dùng API change-password / reset-password riêng',
      );
    }

    if (updateData.username && updateData.username !== user.username) {
      await this.assertUsernameAvailable(updateData.username, id);
    }
    if (updateData.email && updateData.email !== user.email) {
      await this.assertEmailAvailable(updateData.email, id);
    }
    await this.assertRolesExist(roleIds);

    const rolesWillChange =
      roleIds !== undefined && this.haveRolesChanged(user.roles, roleIds);
    const activeWillChange =
      updateData.isActive !== undefined && updateData.isActive !== user.isActive;

    const data: Prisma.UserUpdateInput = {};
    if (updateData.name !== undefined) data.name = updateData.name;
    if (updateData.username !== undefined) data.username = updateData.username;
    if (updateData.email !== undefined) data.email = updateData.email || null;
    if (updateData.isActive !== undefined) data.isActive = updateData.isActive;
    if (roleIds !== undefined) {
      data.roles = { set: roleIds.map((roleId) => ({ id: roleId })) };
    }

    try {
      const saved = await this.prisma.user.update({
        where: { id },
        data,
        include: { roles: true },
      });

      // Permission/status changed -> revoke old tokens immediately so stale
      // privileges do not live until the access token expires (15 minutes).
      if (rolesWillChange || activeWillChange) {
        await this.bumpTokenVersion(id);
      }

      await this.auditService.log({
        actorId: currentUser?.id,
        actorUsername: currentUser?.username,
        action: 'update',
        subject: 'User',
        targetId: saved.id,
        details: { changes: userChanges(user, saved) },
      });
      return this.toSafeUser(saved);
    } catch (error) {
      this.handlePrismaError(error, updateUserDto.username);
    }
  }

  async remove(id: number, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }
    if (Number(currentUser.id) === Number(id)) {
      throw new ForbiddenException('Không thể tự xóa tài khoản của chính mình');
    }
    await this.assertNotSuperAdminTarget(id, currentUser, 'xóa');

    const target = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { roles: true },
    });
    if (!target) {
      throw new NotFoundException(`User #${id} không tìm thấy`);
    }

    try {
      const updated = await this.prisma.user.updateMany({
        where: { id, deletedAt: null },
        data: { deletedAt: new Date() },
      });
      if (updated.count === 0) {
        throw new NotFoundException(`User #${id} không tìm thấy`);
      }
      await this.auditService.log({
        actorId: currentUser?.id,
        actorUsername: currentUser?.username,
        action: 'delete',
        subject: 'User',
        targetId: id,
        details: { snapshot: userSnapshot(target) },
      });
      return { message: 'Xóa người dùng thành công' };
    } catch (error) {
      if (this.isPrismaError(error, 'P2003')) {
        throw new ConflictException(
          'Không thể xóa người dùng này vì đang có dữ liệu liên quan khác tham chiếu tới. Vui lòng kiểm tra lại.',
        );
      }
      throw error;
    }
  }

  async hardRemove(id: number, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }
    if (Number(currentUser.id) === Number(id)) {
      throw new ForbiddenException(
        'Không thể tự xóa vĩnh viễn tài khoản của chính mình',
      );
    }
    await this.assertNotSuperAdminTarget(id, currentUser, 'xóa vĩnh viễn');

    const target = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: true },
    });
    if (!target) {
      throw new NotFoundException(`User #${id} không tìm thấy`);
    }

    try {
      const deleted = await this.prisma.user.deleteMany({ where: { id } });
      if (deleted.count === 0) {
        throw new NotFoundException(`User #${id} không tìm thấy`);
      }
      await this.auditService.log({
        actorId: currentUser?.id,
        actorUsername: currentUser?.username,
        action: 'hard-delete',
        subject: 'User',
        targetId: id,
        details: { snapshot: userSnapshot(target) },
      });
      return { message: 'Xóa vĩnh viễn người dùng thành công' };
    } catch (error) {
      if (this.isPrismaError(error, 'P2003')) {
        throw new ConflictException(
          'Không thể xóa vĩnh viễn người dùng này vì đang có dữ liệu liên quan khác tham chiếu tới. Vui lòng kiểm tra lại.',
        );
      }
      throw error;
    }
  }

  async restore(id: number, currentUser?: any) {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }
    await this.assertNotSuperAdminTarget(id, currentUser, 'khôi phục');

    const target = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: true },
    });
    if (!target) {
      throw new NotFoundException(`User #${id} không tìm thấy hoặc chưa bị xóa`);
    }
    if (!target.deletedAt) {
      return { message: 'Tài khoản chưa bị xóa' };
    }

    await this.assertUsernameAvailable(target.username);
    if (target.email) {
      await this.assertEmailAvailable(target.email);
    }

    const restored = await this.prisma.user.update({
      where: { id },
      data: { deletedAt: null },
      include: { roles: true },
    });

    await this.auditService.log({
      actorId: currentUser?.id,
      actorUsername: currentUser?.username,
      action: 'restore',
      subject: 'User',
      targetId: id,
      details: { snapshot: userSnapshot(restored) },
    });
    return { message: 'Khôi phục người dùng thành công' };
  }

  async updateRefreshToken(id: number, refreshToken: string | null) {
    await this.prisma.user.update({ where: { id }, data: { refreshToken } });
  }

  // Internal use for password changes (self + admin reset), bypassing UpdateUserDto.
  async updatePassword(id: number, plainPassword: string, mustChangePassword = false) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User #${id} not found`);
    }
    const password = await bcrypt.hash(plainPassword, await bcrypt.genSalt());
    await this.prisma.user.update({
      where: { id },
      data: { password, mustChangePassword },
    });
    // Kick every old refresh session and bump tokenVersion so old access
    // tokens lose validity immediately.
    await this.updateRefreshToken(id, null);
    await this.bumpTokenVersion(id);
  }

  async bumpTokenVersion(id: number): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { tokenVersion: { increment: 1 } },
    });
  }

  // Admin resets the password to the default (123456), shown once, and the
  // user must change it on the next login. Only admin/super_admin may call,
  // and only super_admin may reset another super_admin.
  async resetPassword(id: number, currentUser: any) {
    if (!currentUser || !(await this.isAdminOrSuperAdmin(currentUser))) {
      throw new ForbiddenException(
        'Chỉ admin mới được đặt lại mật khẩu cho người khác',
      );
    }
    const target = await this.prisma.user.findFirst({
      where: { id, deletedAt: null },
      include: { roles: true },
    });
    if (!target) {
      throw new NotFoundException(`User #${id} not found`);
    }
    if (
      (await this.targetIsSuperAdmin(target)) &&
      !(await this.isSuperAdmin(currentUser))
    ) {
      throw new ForbiddenException(
        'Chỉ super_admin mới được đặt lại mật khẩu super_admin',
      );
    }
    if (currentUser.id === id) {
      throw new ForbiddenException('Dùng chức năng tự đổi mật khẩu cho chính mình');
    }

    await this.updatePassword(id, '123456', true);
    await this.auditService.log({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: 'reset-password',
      subject: 'User',
      targetId: id,
      details: {
        username: target.username,
        mustChangePassword: true,
        sessionsRevoked: true,
      },
    });
    return {
      message: `Đã đặt lại mật khẩu cho ${target.username} về mặc định (123456). Người dùng phải đổi mật khẩu khi đăng nhập.`,
    };
  }

  async recordFailedLogin(id: number): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) return;
    const attempts = (user.failedLoginAttempts ?? 0) + 1;
    if (attempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
      await this.prisma.user.update({
        where: { id },
        data: {
          failedLoginAttempts: 0,
          lockedUntil: new Date(Date.now() + LOGIN_LOCK_MINUTES * 60 * 1000),
        },
      });
    } else {
      await this.prisma.user.update({
        where: { id },
        data: { failedLoginAttempts: attempts },
      });
    }
  }

  async resetLoginFailures(id: number): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { failedLoginAttempts: 0, lockedUntil: null },
    });
  }

  private toSafeUser<
    T extends { password?: string | null; refreshToken?: string | null },
  >(user: T) {
    const { password: _password, refreshToken: _refreshToken, ...safe } = user;
    return safe;
  }

  private async getSuperAdminRoleId(): Promise<number | null> {
    const role = await this.prisma.role.findUnique({ where: { name: 'super_admin' } });
    return role ? role.id : null;
  }

  private async isSuperAdmin(currentUser?: any, superAdminRole?: any): Promise<boolean> {
    if (!currentUser || !Array.isArray(currentUser.roles)) return false;
    const role =
      superAdminRole ??
      (await this.prisma.role.findUnique({ where: { name: 'super_admin' } }));
    if (!role) return false;
    return currentUser.roles.includes(role.id);
  }

  private async isAdminOrSuperAdmin(currentUser?: any): Promise<boolean> {
    if (!currentUser || !Array.isArray(currentUser.roles)) return false;
    const roles = await this.prisma.role.findMany({
      where: { name: { in: ['admin', 'super_admin'] } },
    });
    const allowedIds = roles.map((role) => role.id);
    return currentUser.roles.some((id: number) => allowedIds.includes(id));
  }

  private async targetIsSuperAdmin(target: {
    roles?: { id: number; name?: string }[];
  }): Promise<boolean> {
    if (!target.roles || target.roles.length === 0) return false;
    if (target.roles.some((role) => (role as any).name === 'super_admin')) return true;
    const superAdminId = await this.getSuperAdminRoleId();
    if (!superAdminId) return false;
    return target.roles.some((role) => role.id === superAdminId);
  }

  private async assertNotSuperAdminTarget(
    id: number,
    currentUser: any | undefined,
    action: string,
  ): Promise<void> {
    if (!currentUser) {
      throw new ForbiddenException('Chưa xác thực người dùng');
    }
    const target = await this.prisma.user.findUnique({
      where: { id },
      include: { roles: true },
    });
    if (!target) return;
    if (
      (await this.targetIsSuperAdmin(target)) &&
      !(await this.isSuperAdmin(currentUser))
    ) {
      throw new ForbiddenException(
        `Chỉ super_admin mới được ${action} tài khoản super_admin`,
      );
    }
  }

  private haveRolesChanged(
    currentRoles: { id: number }[] | undefined,
    nextRoleIds: number[],
  ): boolean {
    const current = (currentRoles ?? [])
      .map((role) => Number(role.id))
      .sort((a, b) => a - b);
    const next = [...nextRoleIds].map((v) => Number(v)).sort((a, b) => a - b);
    return (
      current.length !== next.length || current.some((v, i) => v !== next[i])
    );
  }

  private async assertRolesExist(roleIds?: number[]): Promise<void> {
    if (!roleIds || roleIds.length === 0) return;
    const uniqueIds = [...new Set(roleIds)];
    const count = await this.prisma.role.count({ where: { id: { in: uniqueIds } } });
    if (count !== uniqueIds.length) {
      throw new ConflictException('Một hoặc nhiều vai trò không tồn tại');
    }
  }

  // Only one active account per username at a time (soft-deleted rows are
  // excluded). To reuse a username, soft delete the old account first.
  private async assertUsernameAvailable(
    username: string,
    excludeId?: number,
  ): Promise<void> {
    if (!username) return;
    const existing = await this.prisma.user.findFirst({
      where: { username, deletedAt: null },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Username "${username}" đang được dùng bởi tài khoản active #${existing.id}, phải xóa mềm trước khi tạo trùng`,
      );
    }
  }

  private async assertEmailAvailable(
    email: string,
    excludeId?: number,
  ): Promise<void> {
    if (!email) return;
    const existing = await this.prisma.user.findFirst({
      where: { email, deletedAt: null },
    });
    if (existing && existing.id !== excludeId) {
      throw new ConflictException(
        `Email "${email}" đang được dùng bởi tài khoản active #${existing.id}, phải xóa mềm trước khi tạo trùng`,
      );
    }
  }

  private isPrismaError(error: unknown, code: string): boolean {
    return (
      error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
    );
  }

  private handlePrismaError(error: unknown, username?: string): never {
    if (this.isPrismaError(error, 'P2002')) {
      throw new ConflictException(
        `Username hoặc email${username ? ` "${username}"` : ''} đã tồn tại`,
      );
    }
    throw error;
  }
}
