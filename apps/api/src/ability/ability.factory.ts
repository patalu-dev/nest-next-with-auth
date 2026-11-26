import { Injectable } from '@nestjs/common';
import { AbilityBuilder, createMongoAbility, MongoAbility } from '@casl/ability';
import { PrismaService } from '../prisma/prisma.service';

export type AppAbility = MongoAbility;

@Injectable()
export class AbilityFactory {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Build a CASL Ability for a user from the roleIds in the JWT.
   * Roles/permissions are loaded fresh from the DB on every check.
   */
  async createForUser(user: {
    id: number;
    username: string;
    roles: number[];
  }): Promise<AppAbility> {
    const { can, cannot, build } = new AbilityBuilder(createMongoAbility);

    if (!user.roles || user.roles.length === 0) {
      return build();
    }

    const roles = await this.prisma.role.findMany({
      where: { id: { in: user.roles }, isActive: true },
      include: { permissions: true },
    });

    for (const role of roles) {
      for (const permission of role.permissions) {
        let conditions: any = undefined;
        if (permission.conditions) {
          try {
            const rawCond =
              typeof permission.conditions === 'string'
                ? permission.conditions
                : JSON.stringify(permission.conditions);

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

            conditions = JSON.parse(resolvedStr);
          } catch {
            // Fail-closed: a broken condition skips (denies) this rule.
            continue;
          }
        }

        const actions = permission.action.split(',').map((a) => a.trim());
        for (const action of actions) {
          if (permission.inverted) {
            cannot(action, permission.subject, conditions);
          } else {
            can(action, permission.subject, conditions);
          }
        }
      }
    }

    return build();
  }
}
