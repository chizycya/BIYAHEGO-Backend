import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { AuthUser } from '../common/types/auth-user';
import { BookingsService } from './bookings.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';

@ApiTags('Bookings')
@ApiBearerAuth()
@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @ApiOperation({ summary: 'List bookings with their payment (admin: all, customer: own)' })
  findAll(@CurrentUser() actor: AuthUser) {
    return this.bookings.findAll(actor);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one booking (admin, or its owner)' })
  findOne(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser) {
    return this.bookings.findOne(id, actor);
  }

  @Post()
  @ApiOperation({ summary: 'Book a seat. Creates the booking (Pending) and its payment (Unpaid)' })
  create(@Body() dto: CreateBookingDto, @CurrentUser() actor: AuthUser) {
    return this.bookings.create(dto, actor);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Change the booking status (a customer can only cancel)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateBookingDto, @CurrentUser() actor: AuthUser) {
    return this.bookings.update(id, dto, actor);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a booking and its payment (not allowed when the payment is Paid)' })
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser) {
    return this.bookings.remove(id, actor);
  }
}
