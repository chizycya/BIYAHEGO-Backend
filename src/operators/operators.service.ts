import { Injectable } from '@nestjs/common';
import { assertFound } from '../common/helpers/assert-found';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOperatorDto } from './dto/create-operator.dto';
import { UpdateOperatorDto } from './dto/update-operator.dto';

@Injectable()
export class OperatorsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.operator.findMany({ orderBy: { operator_name: 'asc' } });
  }

  async findOne(id: number) {
    return assertFound(await this.prisma.operator.findUnique({ where: { operator_id: id } }), 'Operator', id);
  }

  create(dto: CreateOperatorDto) {
    return this.prisma.operator.create({ data: dto });
  }

  update(id: number, dto: UpdateOperatorDto) {
    return this.prisma.operator.update({ where: { operator_id: id }, data: dto });
  }

  remove(id: number) {
    return this.prisma.operator.delete({ where: { operator_id: id } });
  }
}
