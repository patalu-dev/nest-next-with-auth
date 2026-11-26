import 'dotenv/config';
import { PrismaClient, Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

type SeedPermission = {
  name: string;
  action: string;
  subject: string;
  description: string;
  inverted: boolean;
};

async function ensurePermission(data: SeedPermission) {
  const existing = await prisma.permission.findFirst({
    where: {
      action: data.action,
      subject: data.subject,
      inverted: data.inverted,
    },
  });
  if (existing) return existing;
  return prisma.permission.create({ data });
}

async function main() {
  // Seed data is allowed by default (including production). Set
  // ALLOW_SEED=false if a deployment must never seed.
  if (process.env.ALLOW_SEED === 'false') {
    console.error('Seeding disabled by ALLOW_SEED=false.');
    process.exit(1);
  }

  console.log('STEP 1: Permissions');

  const defaultPermissions: SeedPermission[] = [
    {
      name: 'Toàn quyền',
      action: 'manage',
      subject: 'all',
      description: 'Toàn quyền quản lý hệ thống',
      inverted: false,
    },
    {
      name: 'Xem tất cả',
      action: 'read',
      subject: 'all',
      description: 'Xem tất cả thông tin',
      inverted: false,
    },
    {
      name: 'Xem menu người dùng',
      action: 'view',
      subject: 'User',
      description: 'Xem menu User',
      inverted: false,
    },
    {
      name: 'Tạo người dùng',
      action: 'create',
      subject: 'User',
      description: 'Tạo người dùng mới',
      inverted: false,
    },
    {
      name: 'Đọc người dùng',
      action: 'read',
      subject: 'User',
      description: 'Đọc thông tin người dùng',
      inverted: false,
    },
    {
      name: 'Sửa người dùng',
      action: 'update',
      subject: 'User',
      description: 'Cập nhật thông tin người dùng',
      inverted: false,
    },
    {
      name: 'Xóa người dùng',
      action: 'delete',
      subject: 'User',
      description: 'Xóa người dùng',
      inverted: false,
    },
    {
      name: 'Xem menu vai trò',
      action: 'view',
      subject: 'Role',
      description: 'Xem menu Role',
      inverted: false,
    },
    {
      name: 'Tạo vai trò',
      action: 'create',
      subject: 'Role',
      description: 'Tạo vai trò mới',
      inverted: false,
    },
    {
      name: 'Đọc vai trò',
      action: 'read',
      subject: 'Role',
      description: 'Đọc thông tin vai trò',
      inverted: false,
    },
    {
      name: 'Sửa vai trò',
      action: 'update',
      subject: 'Role',
      description: 'Cập nhật vai trò',
      inverted: false,
    },
    {
      name: 'Xóa vai trò',
      action: 'delete',
      subject: 'Role',
      description: 'Xóa vai trò',
      inverted: false,
    },
    {
      name: 'Xem menu quyền',
      action: 'view',
      subject: 'Permission',
      description: 'Xem menu Permission',
      inverted: false,
    },
    {
      name: 'Tạo quyền',
      action: 'create',
      subject: 'Permission',
      description: 'Tạo quyền mới',
      inverted: false,
    },
    {
      name: 'Đọc quyền',
      action: 'read',
      subject: 'Permission',
      description: 'Đọc thông tin quyền',
      inverted: false,
    },
    {
      name: 'Sửa quyền',
      action: 'update',
      subject: 'Permission',
      description: 'Cập nhật quyền',
      inverted: false,
    },
    {
      name: 'Xóa quyền',
      action: 'delete',
      subject: 'Permission',
      description: 'Xóa quyền',
      inverted: false,
    },
    {
      name: 'Ngăn truy cập Roles',
      action: 'create,update,delete,view',
      subject: 'Role',
      description: 'Ngăn truy cập Roles',
      inverted: true,
    },
    {
      name: 'Ngăn truy cập Permissions',
      action: 'create,update,view,delete',
      subject: 'Permission',
      description: 'Ngăn truy cập Permissions',
      inverted: true,
    },
  ];

  const savedPermissions: Awaited<ReturnType<typeof ensurePermission>>[] = [];
  for (const perm of defaultPermissions) {
    const saved = await ensurePermission(perm);
    savedPermissions.push(saved);
    console.log(`  ok ${perm.action}:${perm.subject}${perm.inverted ? ' (inverted)' : ''}`);
  }

  console.log('\nSTEP 2: Roles');

  const rolesData: Array<{
    name: string;
    description: string;
    perms: Array<{ a: string; s: string; i: boolean }>;
  }> = [
    {
      name: 'super_admin',
      description: 'Quản trị viên - toàn quyền',
      perms: [{ a: 'manage', s: 'all', i: false }],
    },
    {
      name: 'admin',
      description: 'Quản trị viên',
      perms: [
        { a: 'manage', s: 'all', i: false },
        { a: 'create,update,delete,view', s: 'Role', i: true },
        { a: 'create,update,view,delete', s: 'Permission', i: true },
      ],
    },
    {
      name: 'user',
      description: 'Người dùng thông thường',
      perms: [],
    },
  ];

  const savedRoles: Record<string, number> = {};
  for (const roleData of rolesData) {
    const permissionIds = roleData.perms
      .map((p) =>
        savedPermissions.find(
          (sp) => sp.action === p.a && sp.subject === p.s && sp.inverted === p.i,
        ),
      )
      .filter((p): p is (typeof savedPermissions)[number] => Boolean(p))
      .map((p) => ({ id: p.id }));

    const role = await prisma.role.upsert({
      where: { name: roleData.name },
      update: {
        description: roleData.description,
        permissions: { set: permissionIds },
      },
      create: {
        name: roleData.name,
        description: roleData.description,
        permissions: { connect: permissionIds },
      },
    });
    savedRoles[roleData.name] = role.id;
    console.log(`  ok ${roleData.name}`);
  }

  console.log('\nSTEP 3: Users');

  const usersData = [
    { name: 'Super Administrator', username: 'super_admin', roles: ['super_admin'] },
    { name: 'Administrator', username: 'admin', roles: ['admin'] },
    { name: 'User', username: 'user', roles: ['user'] },
  ];

  const defaultHash = await bcrypt.hash('123456', 10);

  for (const userData of usersData) {
    const existing = await prisma.user.findFirst({
      where: { username: userData.username, deletedAt: null },
    });

    let user = existing;
    if (!user) {
      user = await prisma.user.create({
        data: {
          name: userData.name,
          username: userData.username,
          password: defaultHash,
          isActive: true,
          mustChangePassword: true,
        },
      });
    } else {
      const usesDefaultPassword = await bcrypt.compare('123456', user.password);
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          name: userData.name,
          mustChangePassword: usesDefaultPassword ? true : user.mustChangePassword,
        },
      });
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        roles: {
          set: userData.roles.map((name) => ({ id: savedRoles[name] })),
        },
      },
    });
    console.log(`  ok ${userData.username}`);
  }

  console.log('\nSeed completed.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

// Keep the Prisma namespace import used for downstream type edits.
export type SeedJson = Prisma.InputJsonValue;
