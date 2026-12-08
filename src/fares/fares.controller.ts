import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateFareDto } from './dto/create-fare.dto';
import { UpdateFareDto } from './dto/update-fare.dto';
import { FaresService } from './fares.service';

@ApiTags('Fares')
@ApiBearerAuth()
@Controller('fares')
export class FaresController {
  constructor(private readonly fares: FaresService) {}

  @Public()
  @Get()
  @ApiQuery({ name: 'route_id', required: false, type: Number })
  @ApiOperation({ summary: 'List fares, optionally of one route' })
  findAll(@Query('route_id', new ParseIntPipe({ optional: true })) route_id?: number) {
    return this.fares.findAll(route_id);
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get one fare' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.fares.findOne(id);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Create a fare for a route and seat type (admin)' })
  create(@Body() dto: CreateFareDto) {
    return this.fares.create(dto);
  }

  @Put(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update a fare (admin). Old payments keep the amount they were charged' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateFareDto) {
    return this.fares.update(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete a fare (admin)' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.fares.remove(id);
  }
}
