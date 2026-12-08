import { Injectable } from '@nestjs/common';
import { assertFound } from '../common/helpers/assert-found';
import { PrismaService } from '../prisma/prisma.service';
import { CreateSeatDto } from './dto/create-seat.dto';
import { UpdateSeatDto } from './dto/update-seat.dto';

@Injectable()
export class SeatsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll(vehicle_id?: number) {
    return this.prisma.seat.findMany({
      where: vehicle_id === undefined ? {} : { vehicle_id },
      include: { seat_type: true },
      orderBy: [{ vehicle_id: 'asc' }, { seat_id: 'asc' }],
    });
  }

  async findOne(id: number) {
    return assertFound(
      await this.prisma.seat.findUnique({ where: { seat_id: id }, include: { seat_type: true } }),
      'Seat',
      id,
    );
  }

  async create(dto: CreateSeatDto) {
    await this.assertParents(dto.vehicle_id, dto.seat_type_id);
    return this.prisma.seat.create({ data: dto });
  }

  async update(id: number, dto: UpdateSeatDto) {
    await this.assertParents(dto.vehicle_id, dto.seat_type_id);
    return this.prisma.seat.update({ where: { seat_id: id }, data: dto });
  }

  remove(id: number) {
    return this.prisma.seat.delete({ where: { seat_id: id } });
  }

  private async assertParents(vehicle_id?: number, seat_type_id?: number) {
    if (vehicle_id !== undefined) {
      assertFound(await this.prisma.vehicle.findUnique({ where: { vehicle_id } }), 'Vehicle', vehicle_id);
    }
    if (seat_type_id !== undefined) {
      assertFound(await this.prisma.seatType.findUnique({ where: { seat_type_id } }), 'Seat type', seat_type_id);
    }
  }
}
