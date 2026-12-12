import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { VerifyDiscountDto } from './dto/verify-discount.dto';
import { UsersService } from './users.service';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'List all users (admin)' })
  findAll() {
    return this.users.findAll();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one user (admin, or the user themselves)' })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser) {
    return this.users.findOne(id, actor);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Create a user (admin)' })
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a user (admin, or the user themselves; only an admin can change role_id)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto, @CurrentUser() actor: AuthUser) {
    return this.users.update(id, dto, actor);
  }


  @Put(':id/verify-discount')
  @Roles('admin')
  @ApiOperation({
    summary: 'Approve passenger discount eligibility (admin)',
  })
  verifyDiscount(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyDiscountDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.users.verifyDiscount(
      id,
      dto.discount_id,
      actor,
    );
  }

  @Delete(':id/verify-discount')
  @Roles('admin')
  @ApiOperation({
    summary: 'Revoke passenger discount eligibility (admin)',
  })
  revokeDiscount(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.users.revokeDiscount(id, actor);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete a user (admin). Returns 409 if the user has bookings' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.users.remove(id);
  }
}
