import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '../types/auth-user';

/**
 * Gives a controller method the logged-in user.
 * On public routes without a token the value is null.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): AuthUser | null => {
    const request = context.switchToHttp().getRequest<{ user?: AuthUser | null }>();
    return request.user ?? null;
  },
);
