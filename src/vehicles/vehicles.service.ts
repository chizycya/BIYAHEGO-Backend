import { Injectable } from '@nestjs/common';
import { assertFound } from '../common/helpers/assert-found';
import { PrismaService } from '../prisma/prisma.service';
import { CreateVehicleDto } from './dto/create-vehicle.dto';
import { UpdateVehicleDto } from './dto/update-vehicle.dto';

@Injectable()
export class VehiclesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.vehicle.findMany({ include: { operator: true }, orderBy: { vehicle_id: 'asc' } });
  }

  async findOne(id: number) {
    return assertFound(
      await this.prisma.vehicle.findUnique({ where: { vehicle_id: id }, include: { operator: true } }),
      'Vehicle',
      id,
    );
  }

  async create(dto: CreateVehicleDto) {
    await this.assertOperator(dto.operator_id);
    return this.prisma.vehicle.create({ data: dto });
  }

  async update(id: number, dto: UpdateVehicleDto) {
    if (dto.operator_id !== undefined) await this.assertOperator(dto.operator_id);
    return this.prisma.vehicle.update({ where: { vehicle_id: id }, data: dto });
  }

  remove(id: number) {
    return this.prisma.vehicle.delete({ where: { vehicle_id: id } });
  }

  private async assertOperator(operator_id: number) {
    assertFound(await this.prisma.operator.findUnique({ where: { operator_id } }), 'Operator', operator_id);
  }
}
