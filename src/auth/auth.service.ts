
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { LookupService } from '../prisma/lookup.service';
import { PrismaService } from '../prisma/prisma.service';
import type { JwtPayload } from './jwt.strategy';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';

// Used when the email does not exist, so the answer takes the same time
// as a wrong password (this hides which emails are registered).
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookup: LookupService,
    private readonly jwt: JwtService,
  ) {}

  /** Creates a customer account. The role is always "customer", never taken from the request. */
  async register(dto: RegisterDto) {
    const role_id = await this.lookup.roleId('customer');
    const password_hash = await bcrypt.hash(dto.password, 10);

    return this.prisma.user.create({
      data: {
        role_id,
        full_name: dto.full_name,
        email: dto.email,
        mobile_number: dto.mobile_number ?? null,
        password_hash,
      },
      select: {
        user_id: true,
        full_name: true,
        email: true,
        mobile_number: true,
        role_id: true,
      },
    });
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { role: true },
      omit: { password_hash: false },
    });

    const passwordOk = await bcrypt.compare(
      dto.password,
      user?.password_hash ?? DUMMY_HASH,
    );

    if (!user || !passwordOk) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const payload: JwtPayload = {
      sub: user.user_id,
      email: user.email,
      role: user.role.role_name as JwtPayload['role'],
    };

    return {
      access_token: await this.jwt.signAsync(payload),
      user: {
        user_id: user.user_id,
        full_name: user.full_name,
        email: user.email,
        mobile_number: user.mobile_number,
        role_id: user.role_id,
        role: user.role.role_name,
      },
    };
  }
}
