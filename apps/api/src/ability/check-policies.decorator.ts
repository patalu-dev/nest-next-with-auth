import { SetMetadata } from '@nestjs/common';

export const CHECK_POLICIES_KEY = 'check_policies';

export interface PolicyRule {
  action: string;
  subject: string | (new (...args: any[]) => any);
}

export const CheckPolicies = (...rules: PolicyRule[]) =>
  SetMetadata(CHECK_POLICIES_KEY, rules);
