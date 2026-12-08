import { SetMetadata } from '@nestjs/common';
import type { RoleName } from '../types/auth-user';

export const ROLES_KEY = 'roles';

/** Only the listed roles may call the route, for example @Roles('admin'). */
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);
