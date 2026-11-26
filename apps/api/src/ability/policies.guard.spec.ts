import { ForbiddenException } from '@nestjs/common';
import { createMongoAbility } from '@casl/ability';
import { PoliciesGuard } from './policies.guard';

function contextFor(user?: any) {
  return {
    getHandler: () => ({}),
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as any;
}

describe('PoliciesGuard', () => {
  let reflector: any;
  let abilityFactory: any;
  let guard: PoliciesGuard;

  beforeEach(() => {
    reflector = { get: jest.fn() };
    abilityFactory = { createForUser: jest.fn() };
    guard = new PoliciesGuard(reflector, abilityFactory);
  });

  it('allows routes without policies', async () => {
    reflector.get.mockReturnValue(undefined);
    await expect(guard.canActivate(contextFor({ id: 1 }))).resolves.toBe(true);
  });

  it('rejects unauthenticated users when a policy exists', async () => {
    reflector.get.mockReturnValue([{ action: 'read', subject: 'User' }]);
    await expect(guard.canActivate(contextFor(undefined))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('rejects when CASL denies the policy', async () => {
    reflector.get.mockReturnValue([{ action: 'read', subject: 'User' }]);
    abilityFactory.createForUser.mockResolvedValue(
      createMongoAbility([{ action: 'read', subject: 'Role' }]),
    );
    await expect(guard.canActivate(contextFor({ id: 1 }))).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('passes when CASL allows the policy', async () => {
    reflector.get.mockReturnValue([{ action: 'read', subject: 'User' }]);
    abilityFactory.createForUser.mockResolvedValue(
      createMongoAbility([{ action: 'read', subject: 'User' }]),
    );
    await expect(guard.canActivate(contextFor({ id: 1 }))).resolves.toBe(true);
  });

  it('fails closed when the matching rule has conditions', async () => {
    reflector.get.mockReturnValue([{ action: 'read', subject: 'User' }]);
    abilityFactory.createForUser.mockResolvedValue(
      createMongoAbility([
        { action: 'read', subject: 'User', conditions: { ownerId: 1 } },
      ]),
    );
    await expect(guard.canActivate(contextFor({ id: 1 }))).rejects.toThrow(
      ForbiddenException,
    );
  });
});
