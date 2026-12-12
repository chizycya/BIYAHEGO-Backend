
import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';

import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { AuthUser } from '../common/types/auth-user';

import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { VerifyBoardingDto } from './dto/verify-boarding.dto';

@ApiTags('Bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(
    private readonly bookings: BookingsService,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List bookings (admin: all, customer: own)',
  })
  findAll(@CurrentUser() actor: AuthUser) {
    return this.bookings.findAll(actor);
  }

  @Get(':id')
  @ApiOperation({
    summary: 'Get one booking (admin, or its owner)',
  })
  findOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.bookings.findOne(id, actor);
  }

  @Post()
  @ApiOperation({
    summary: 'Create a booking and its payment',
  })
  create(
    @Body() dto: CreateBookingDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.bookings.create(dto, actor);
  }

  @Post(':id/verify-boarding')
  @Roles('driver')
  @ApiOperation({
    summary: 'Verify passenger boarding using their PIN',
  })
  verifyBoarding(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: VerifyBoardingDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.bookings.verifyBoarding(id, dto, actor);
  }

  @Post(':id/report-passenger-no-show')
  @Roles('driver')
  @ApiOperation({
    summary: 'Report a passenger who did not show up',
  })
  reportPassengerNoShow(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.bookings.reportPassengerNoShow(id, actor);
  }

  @Post(':id/report-driver-no-show')
  @Roles('customer')
  @ApiOperation({
    summary: 'Report an assigned driver who did not arrive',
  })
  reportDriverNoShow(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.bookings.reportDriverNoShow(id, actor);
  }

  @Put(':id')
  @ApiOperation({
    summary: 'Change booking status (customers can only cancel)',
  })
  update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBookingDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.bookings.update(id, dto, actor);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete a booking and its unpaid payment',
  })
  remove(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.bookings.remove(id, actor);
  }
}
