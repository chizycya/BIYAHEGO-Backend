import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { assertFound } from '../common/helpers/assert-found';
import type { AuthUser } from '../common/types/auth-user';
import { LookupService } from '../prisma/lookup.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookup: LookupService,
  ) {}

  findAll() {
    return this.prisma.user.findMany({ orderBy: { user_id: 'asc' } });
  }

  async findOne(id: number, actor: AuthUser) {
    this.assertSelfOrAdmin(id, actor);
    return assertFound(await this.prisma.user.findUnique({ where: { user_id: id } }), 'User', id);
  }

  async create(dto: CreateUserDto) {
    const role_id = dto.role_id ?? (await this.lookup.roleId('customer'));
    assertFound(await this.prisma.role.findUnique({ where: { role_id } }), 'Role', role_id);
    const password_hash = await bcrypt.hash(dto.password, 10);
    return this.prisma.user.create({
      data: {
        role_id,
        full_name: dto.full_name,
        email: dto.email,
        mobile_number: dto.mobile_number ?? null,
        password_hash,
      },
    });
  }

  async update(id: number, dto: UpdateUserDto, actor: AuthUser) {
    this.assertSelfOrAdmin(id, actor);
    if (dto.role_id !== undefined && actor.role !== 'admin') {
      throw new ForbiddenException('Only an admin can change a role');
    }

    const data: Prisma.UserUncheckedUpdateInput = {};
    if (dto.full_name !== undefined) data.full_name = dto.full_name;
    if (dto.email !== undefined) data.email = dto.email;
    if (dto.mobile_number !== undefined) data.mobile_number = dto.mobile_number;
    if (dto.role_id !== undefined) {
      assertFound(await this.prisma.role.findUnique({ where: { role_id: dto.role_id } }), 'Role', dto.role_id);
      data.role_id = dto.role_id;
    }
    if (dto.password !== undefined) data.password_hash = await bcrypt.hash(dto.password, 10);

    return this.prisma.user.update({ where: { user_id: id }, data });
  }

  remove(id: number) {
    return this.prisma.user.delete({ where: { user_id: id } });
  }

  /** A customer may only reach their own user record. */
  private assertSelfOrAdmin(id: number, actor: AuthUser) {
    if (actor.role !== 'admin' && actor.user_id !== id) {
      throw new ForbiddenException('You can only access your own account');
    }
  }
}
