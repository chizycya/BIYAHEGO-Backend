import { ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { assertFound } from '../common/helpers/assert-found';
import type { AuthUser } from '../common/types/auth-user';
import { LookupService } from '../prisma/lookup.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';

const safeUserSelect = {
  user_id: true,
  role_id: true,
  full_name: true,
  email: true,
  mobile_number: true,
  created_at: true,
  verified_discount_id: true,
  discount_verified_at: true,
  discount_verified_by: true,
} satisfies Prisma.UserSelect;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookup: LookupService,
  ) {}

 findAll() {
  return this.prisma.user.findMany({
    select: safeUserSelect,
    orderBy: { user_id: 'asc' },
  });
}

 async findOne(id: number, actor: AuthUser) {
  this.assertSelfOrAdmin(id, actor);

  return assertFound(
    await this.prisma.user.findUnique({
      where: { user_id: id },
      select: safeUserSelect,
    }),
    'User',
    id,
  );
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
  select: safeUserSelect,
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

    return this.prisma.user.update({
  where: { user_id: id },
  data,
  select: safeUserSelect,
});
  }


  /**
   * Admin approves a passenger's discount eligibility.
   */
  async verifyDiscount(
    id: number,
    discountId: number,
    actor: AuthUser,
  ) {
    if (actor.role !== 'admin') {
      throw new ForbiddenException(
        'Only an administrator can verify discounts',
      );
    }

    const user = assertFound(
      await this.prisma.user.findUnique({
        where: { user_id: id },
      }),
      'User',
      id,
    );

    const discount = assertFound(
      await this.prisma.fareDiscount.findUnique({
        where: { discount_id: discountId },
      }),
      'Discount',
      discountId,
    );

    if (discount.discount_name.toLowerCase() === 'none') {
      throw new ForbiddenException(
        'The None discount cannot be verified',
      );
    }

    return this.prisma.user.update({
      where: { user_id: user.user_id },
      data: {
        verified_discount_id: discount.discount_id,
        discount_verified_at: new Date(),
        discount_verified_by: actor.user_id,
      },
      select: {
        user_id: true,
        full_name: true,
        email: true,
        verified_discount_id: true,
        discount_verified_at: true,
        discount_verified_by: true,
      },
    });
  }

  /**
   * Admin revokes a passenger's discount eligibility.
   */
  async revokeDiscount(id: number, actor: AuthUser) {
    if (actor.role !== 'admin') {
      throw new ForbiddenException(
        'Only an administrator can revoke discounts',
      );
    }

    assertFound(
      await this.prisma.user.findUnique({
        where: { user_id: id },
      }),
      'User',
      id,
    );

    return this.prisma.user.update({
      where: { user_id: id },
      data: {
        verified_discount_id: null,
        discount_verified_at: null,
        discount_verified_by: null,
      },
      select: {
        user_id: true,
        full_name: true,
        verified_discount_id: true,
        discount_verified_at: true,
        discount_verified_by: true,
      },
    });
  }


  remove(id: number) {
  return this.prisma.user.delete({
    where: { user_id: id },
    select: safeUserSelect,
  });
}

  /** A customer may only reach their own user record. */
  private assertSelfOrAdmin(id: number, actor: AuthUser) {
    if (actor.role !== 'admin' && actor.user_id !== id) {
      throw new ForbiddenException('You can only access your own account');
    }
  }
}
