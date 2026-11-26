import { SetMetadata } from '@nestjs/common';

export const ALLOW_WHEN_MUST_CHANGE_PASSWORD = 'allowWhenMustChangePassword';

/**
 * Allow the route even when the user still has to change their password
 * (login/profile/change-password/logout only).
 */
export const AllowWhenMustChangePassword = () =>
  SetMetadata(ALLOW_WHEN_MUST_CHANGE_PASSWORD, true);
