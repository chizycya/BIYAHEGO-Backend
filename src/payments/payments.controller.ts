import { Body, Controller, Get, Param, ParseIntPipe, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { UpdatePaymentDto } from './dto/update-payment.dto';
import { PaymentsService } from './payments.service';

@ApiTags('Payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  @ApiOperation({ summary: 'List payments (admin: all, customer: own)' })
  findAll(@CurrentUser() actor: AuthUser) {
    return this.payments.findAll(actor);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one payment (admin, or its owner)' })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser) {
    return this.payments.findOne(id, actor);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Change the payment method, or (admin only) the payment status' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdatePaymentDto, @CurrentUser() actor: AuthUser) {
    return this.payments.update(id, dto, actor);
  }
}
