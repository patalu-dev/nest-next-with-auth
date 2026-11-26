import { PartialType, OmitType } from '@nestjs/mapped-types';
import { CreateUserDto } from './create-user.dto';

// Password is not allowed on the generic PATCH: password changes go through
// POST /auth/change-password (self) or POST /users/:id/reset-password (admin).
export class UpdateUserDto extends PartialType(
  OmitType(CreateUserDto, ['password'] as const),
) {}
