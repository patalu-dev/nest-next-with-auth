import type { AuthUser, Permission } from './types';

/** Mirror of the backend CASL rules, used only for FE hints/guards. */
export function can(
  user: AuthUser | null,
  action: string,
  subject: string,
  data?: Record<string, any>,
): boolean {
  if (!user) return false;

  try {
    const checkConditions = (conditions: unknown, row: any) => {
      if (!conditions) return true;
      if (!row) return false;

      try {
        const rawCond =
          typeof conditions === 'string' ? conditions : JSON.stringify(conditions);

        let resolvedStr = rawCond.replace(
          /"\$\{user\.id\}"/g,
          JSON.stringify(String(user.id)),
        );
        resolvedStr = resolvedStr.replace(
          /"\$\{user\.username\}"/g,
          JSON.stringify(user.username),
        );
        resolvedStr = resolvedStr.replace(/\$\{user\.id\}/g, String(user.id));
        resolvedStr = resolvedStr.replace(
          /\$\{user\.username\}/g,
          String(user.username),
        );

        const condObj = JSON.parse(resolvedStr);
        for (const key in condObj) {
          if (String(row[key]) !== String(condObj[key])) return false;
        }
        return true;
      } catch {
        return false;
      }
    };

    let allPermissions: Permission[] = [];
    if (user.roles && Array.isArray(user.roles)) {
      allPermissions = user.roles.flatMap((role) =>
        Array.isArray(role.permissions) ? role.permissions : [],
      );
    }
    if (allPermissions.length === 0 && Array.isArray(user.permissions)) {
      allPermissions = user.permissions;
    }

    const actionMatches = (permission: Permission) =>
      permission.action === 'manage' ||
      permission.action === action ||
      (typeof permission.action === 'string' &&
        permission.action
          .split(',')
          .map((a) => a.trim())
          .includes(action));
    const subjectMatches = (permission: Permission) =>
      permission.subject === 'all' || permission.subject === subject;

    const isForbidden = allPermissions.some(
      (permission) =>
        permission.inverted &&
        actionMatches(permission) &&
        subjectMatches(permission) &&
        checkConditions(permission.conditions, data),
    );
    if (isForbidden) return false;

    return allPermissions.some(
      (permission) =>
        !permission.inverted &&
        actionMatches(permission) &&
        subjectMatches(permission) &&
        checkConditions(permission.conditions, data),
    );
  } catch {
    return false;
  }
}
