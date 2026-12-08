import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateTripDto } from './dto/create-trip.dto';
import { UpdateTripDto } from './dto/update-trip.dto';
import { TripsService } from './trips.service';

@ApiTags('Trips')
@ApiBearerAuth()
@Controller('trips')
export class TripsController {
  constructor(private readonly trips: TripsService) {}

  @Public()
  @Get()
  @ApiQuery({ name: 'route_id', required: false, type: Number })
  @ApiOperation({ summary: 'List trips with route, operator, fares and available seats' })
  findAll(@Query('route_id', new ParseIntPipe({ optional: true })) route_id?: number) {
    return this.trips.findAll(route_id);
  }

  @Public()
  @Get(':id/seats')
  @ApiOperation({ summary: 'Seats of a trip with seat type, price and availability' })
  findSeats(@Param('id', ParseIntPipe) id: number) {
    return this.trips.findSeats(id);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get one trip' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.trips.findOne(id);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Create a trip (admin)' })
  create(@Body() dto: CreateTripDto) {
    return this.trips.create(dto);
  }

  @Put(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update a trip (admin)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateTripDto) {
    return this.trips.update(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete a trip (admin). Returns 409 if it has bookings' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.trips.remove(id);
  }
}
