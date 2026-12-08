import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser, RoleName } from '../common/types/auth-user';
import { getJwtSecret } from './jwt.config';

export interface JwtPayload {
  sub: number;
  email: string;
  role: RoleName;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor() {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: getJwtSecret(),
    });
  }

  /** Runs after the token signature is verified. The result becomes request.user. */
  validate(payload: JwtPayload): AuthUser {
    return { user_id: payload.sub, email: payload.email, role: payload.role };
  }
}
