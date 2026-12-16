
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes, createHash } from 'crypto';
import * as bcrypt from 'bcrypt';
import { LookupService } from '../prisma/lookup.service';
import { PrismaService } from '../prisma/prisma.service';
import type { JwtPayload } from './jwt.strategy';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { MailService } from './mail.service';

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

const VERIFICATION_EXPIRY = 24 * 60 * 60 * 1000;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookup: LookupService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
  ) {}

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    const existing = await this.prisma.user.findUnique({
      where: { email },
    });

    if (existing) {
      throw new ConflictException(
        'Email already registered. If you have not verified your email, request a new verification link.',
      );
    }

    const role_id = await this.lookup.roleId('customer');
    const password_hash = await bcrypt.hash(dto.password, 10);

    const token = randomBytes(32).toString('hex');

    const user = await this.prisma.user.create({
      data: {
        role_id,
        full_name: dto.full_name,
        email,
        mobile_number: dto.mobile_number ?? null,
        password_hash,
        email_verified: false,
        email_verification_token: this.hashToken(token),
        email_verification_expiry: new Date(
          Date.now() + VERIFICATION_EXPIRY,
        ),
      },
      select: {
        user_id: true,
        full_name: true,
        email: true,
        mobile_number: true,
        role_id: true,
      },
    });

    await this.mail.sendVerificationEmail(email, token);

    return {
      ...user,
      message:
        'Account created. Please check your email to verify your account before logging in.',
    };
  }

  async verifyEmail(token: string) {
    if (!token || !/^[a-f0-9]{64}$/.test(token)) {
      throw new BadRequestException(
        'Invalid verification link.',
      );
    }

    const result = await this.prisma.user.updateMany({
      where: {
        email_verification_token: this.hashToken(token),
        email_verified: false,
        email_verification_expiry: {
          gt: new Date(),
        },
      },
      data: {
        email_verified: true,
        email_verification_token: null,
        email_verification_expiry: null,
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'Verification link is invalid, expired, or already used.',
      );
    }

    return {
      message:
        'Email verified successfully. You can now log in to BIYAHEGO.',
    };
  }

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({
      where: {
        email: dto.email.trim().toLowerCase(),
      },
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

    if (!user.email_verified) {
      throw new ForbiddenException(
        'Please verify your email before logging in. Check your inbox or spam folder.',
      );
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
