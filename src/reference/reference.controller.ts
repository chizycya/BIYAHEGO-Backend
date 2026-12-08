import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { ReferenceService } from './reference.service';

const BODY_HELP = {
  schema: {
    type: 'object' as const,
    description:
      'Fields depend on :name. roles: role_name. seat-types: type_name. discounts: discount_name and discount_percent. ' +
      'trip-statuses, booking-statuses, payment-statuses: status_name. payment-methods: method_name.',
    example: { type_name: 'Business' },
  },
};

@ApiTags('Reference')
@ApiBearerAuth()
@Controller('reference')
export class ReferenceController {
  constructor(private readonly reference: ReferenceService) {}

  @Public()
  @Get(':name')
  @ApiOperation({
    summary: 'List a lookup table (roles, seat-types, discounts, trip-statuses, booking-statuses, payment-methods, payment-statuses)',
  })
  list(@Param('name') name: string, @CurrentUser() actor: AuthUser | null) {
    return this.reference.list(name, actor);
  }

  @Post(':name')
  @Roles('admin')
  @ApiBody(BODY_HELP)
  @ApiOperation({ summary: 'Add a value to a lookup table (admin)' })
  create(@Param('name') name: string, @Body() body: Record<string, unknown>) {
    return this.reference.create(name, body);
  }

  @Put(':name/:id')
  @Roles('admin')
  @ApiBody(BODY_HELP)
  @ApiOperation({ summary: 'Change a value in a lookup table (admin). Values used by the system are protected' })
  update(@Param('name') name: string, @Param('id', ParseIntPipe) id: number, @Body() body: Record<string, unknown>) {
    return this.reference.update(name, id, body);
  }

  @Delete(':name/:id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete a value from a lookup table (admin). Returns 409 if it is in use' })
  remove(@Param('name') name: string, @Param('id', ParseIntPipe) id: number) {
    return this.reference.remove(name, id);
  }
}
