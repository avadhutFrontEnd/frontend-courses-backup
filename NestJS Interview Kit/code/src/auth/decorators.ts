// #region decorators
import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';

export interface RequestUser { id: number; role: string }

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

export const ROLES = 'roles';
export const Roles = (...roles: string[]) => SetMetadata(ROLES, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): RequestUser => context.switchToHttp().getRequest().user,
);
// #endregion
