import { Injectable } from '@nestjs/common';
import { assertFound } from '../common/helpers/assert-found';
import { PrismaService } from '../prisma/prisma.service';
import { CreateFareDto } from './dto/create-fare.dto';
import { UpdateFareDto } from './dto/update-fare.dto';

@Injectable()
export class FaresService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(route_id?: number) {
    return this.prisma.fare.findMany({
      where: route_id === undefined ? {} : { route_id },
      include: { seat_type: true },
      orderBy: [{ route_id: 'asc' }, { base_fare: 'asc' }],
    });
  }

  async findOne(id: number) {
    return assertFound(
      await this.prisma.fare.findUnique({ where: { fare_id: id }, include: { seat_type: true } }),
      'Fare',
      id,
    );
  }

  async create(dto: CreateFareDto) {
    await this.assertParents(dto.route_id, dto.seat_type_id);
    return this.prisma.fare.create({ data: dto });
  }

  async update(id: number, dto: UpdateFareDto) {
    await this.assertParents(dto.route_id, dto.seat_type_id);
    return this.prisma.fare.update({ where: { fare_id: id }, data: dto });
  }

  remove(id: number) {
    return this.prisma.fare.delete({ where: { fare_id: id } });
  }

  private async assertParents(route_id?: number, seat_type_id?: number) {
    if (route_id !== undefined) {
      assertFound(await this.prisma.route.findUnique({ where: { route_id } }), 'Route', route_id);
    }
    if (seat_type_id !== undefined) {
      assertFound(await this.prisma.seatType.findUnique({ where: { seat_type_id } }), 'Seat type', seat_type_id);
    }
  }
}
