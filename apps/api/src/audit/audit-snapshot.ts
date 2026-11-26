type AnyRecord = Record<string, any>;

function toIso(value: unknown): string | null {
  if (value instanceof Date) return value.toISOString();
  if (value === undefined || value === null) return null;
  return String(value);
}

export function permissionSnapshot(permission: AnyRecord) {
  if (!permission) return null;
  return {
    id: permission.id,
    name: permission.name,
    action: permission.action,
    subject: permission.subject,
    description: permission.description ?? null,
    inverted: permission.inverted,
    conditions: permission.conditions ?? null,
    createdAt: toIso(permission.createdAt),
    updatedAt: toIso(permission.updatedAt),
  };
}

export function roleSnapshot(role: AnyRecord) {
  if (!role) return null;
  return {
    id: role.id,
    name: role.name,
    description: role.description ?? null,
    isActive: role.isActive,
    createdAt: toIso(role.createdAt),
    updatedAt: toIso(role.updatedAt),
    permissions: (role.permissions ?? []).map(permissionSnapshot),
  };
}

export function userSnapshot(user: AnyRecord) {
  if (!user) return null;
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email ?? null,
    isActive: user.isActive,
    mustChangePassword: user.mustChangePassword,
    failedLoginAttempts: user.failedLoginAttempts,
    lockedUntil: toIso(user.lockedUntil),
    tokenVersion: user.tokenVersion,
    createdAt: toIso(user.createdAt),
    updatedAt: toIso(user.updatedAt),
    deletedAt: toIso(user.deletedAt),
    roles: (user.roles ?? [])
      .map((role: AnyRecord) => role.name)
      .filter(Boolean),
  };
}

function userDiffValues(user: AnyRecord) {
  return {
    name: user.name,
    username: user.username,
    email: user.email ?? null,
    isActive: user.isActive,
    roles: (user.roles ?? [])
      .map((role: AnyRecord) => role.name)
      .filter(Boolean)
      .sort(),
  };
}

function roleDiffValues(role: AnyRecord) {
  return {
    name: role.name,
    description: role.description ?? null,
    isActive: role.isActive,
    permissions: (role.permissions ?? [])
      .map(
        (permission: AnyRecord) =>
          `${permission.name ?? permission.id} (${permission.action}:${permission.subject})`,
      )
      .sort(),
  };
}

function permissionDiffValues(permission: AnyRecord) {
  return {
    name: permission.name,
    action: permission.action,
    subject: permission.subject,
    description: permission.description ?? null,
    inverted: permission.inverted,
    conditions: permission.conditions ?? null,
  };
}

export function diffSnapshot(
  before: AnyRecord,
  after: AnyRecord,
  fields: string[],
) {
  const changes: Record<string, { from: unknown; to: unknown }> = {};

  for (const field of fields) {
    const from = before[field] ?? null;
    const to = after[field] ?? null;
    if (JSON.stringify(from) !== JSON.stringify(to)) {
      changes[field] = { from, to };
    }
  }

  return changes;
}

export function userChanges(before: AnyRecord, after: AnyRecord) {
  return diffSnapshot(userDiffValues(before), userDiffValues(after), [
    'name',
    'username',
    'email',
    'isActive',
    'roles',
  ]);
}

export function roleChanges(before: AnyRecord, after: AnyRecord) {
  return diffSnapshot(roleDiffValues(before), roleDiffValues(after), [
    'name',
    'description',
    'isActive',
    'permissions',
  ]);
}

export function permissionChanges(before: AnyRecord, after: AnyRecord) {
  return diffSnapshot(permissionDiffValues(before), permissionDiffValues(after), [
    'name',
    'action',
    'subject',
    'description',
    'inverted',
    'conditions',
  ]);
}
