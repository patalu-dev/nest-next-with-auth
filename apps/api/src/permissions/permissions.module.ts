import { Module } from '@nestjs/common';
import { AbilityModule } from '../ability/ability.module';
import { AuditModule } from '../audit/audit.module';
import { PermissionsController } from './permissions.controller';
import { PermissionsService } from './permissions.service';

@Module({
  imports: [AbilityModule, AuditModule],
  controllers: [PermissionsController],
  providers: [PermissionsService],
  exports: [PermissionsService],
})
export class PermissionsModule {}
