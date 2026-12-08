import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateSeatDto } from './dto/create-seat.dto';
import { UpdateSeatDto } from './dto/update-seat.dto';
import { SeatsService } from './seats.service';

@ApiTags('Seats')
@ApiBearerAuth()
@Roles('admin')
@Controller('seats')
export class SeatsController {
  constructor(private readonly seats: SeatsService) {}

  @Get()
  @ApiQuery({ name: 'vehicle_id', required: false, type: Number })
  @ApiOperation({ summary: 'List seats, optionally of one vehicle (admin)' })
  findAll(@Query('vehicle_id', new ParseIntPipe({ optional: true })) vehicle_id?: number) {
    return this.seats.findAll(vehicle_id);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get one seat (admin)' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.seats.findOne(id);
  }

  @Post()
  @ApiOperation({ summary: 'Create a seat (admin)' })
  create(@Body() dto: CreateSeatDto) {
    return this.seats.create(dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a seat (admin)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateSeatDto) {
    return this.seats.update(id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a seat (admin). Returns 409 if it has bookings' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.seats.remove(id);
  }
}
