import { Body, Controller, Delete, Get, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../common/decorators/public.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { CreateOperatorDto } from './dto/create-operator.dto';
import { UpdateOperatorDto } from './dto/update-operator.dto';
import { OperatorsService } from './operators.service';

@ApiTags('Operators')
@ApiBearerAuth()
@Controller('operators')
export class OperatorsController {
  constructor(private readonly operators: OperatorsService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List operators' })
  findAll() {
    return this.operators.findAll();
  }

  @Public()
  @Get(':id')
  @ApiOperation({ summary: 'Get one operator' })
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.operators.findOne(id);
  }

  @Post()
  @Roles('admin')
  @ApiOperation({ summary: 'Create an operator (admin)' })
  create(@Body() dto: CreateOperatorDto) {
    return this.operators.create(dto);
  }

  @Put(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Update an operator (admin)' })
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateOperatorDto) {
    return this.operators.update(id, dto);
  }

  @Delete(':id')
  @Roles('admin')
  @ApiOperation({ summary: 'Delete an operator (admin). Returns 409 if it still has vehicles' })
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.operators.remove(id);
  }
}
