import { BadRequestException, Injectable } from '@nestjs/common';
import { assertFound } from '../common/helpers/assert-found';
import { PrismaService } from '../prisma/prisma.service';
import { CreateRouteDto } from './dto/create-route.dto';
import { UpdateRouteDto } from './dto/update-route.dto';

@Injectable()
export class RoutesService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.route.findMany({ orderBy: [{ origin: 'asc' }, { destination: 'asc' }] });
  }

  async findOne(id: number) {
    return assertFound(await this.prisma.route.findUnique({ where: { route_id: id } }), 'Route', id);
  }

  create(dto: CreateRouteDto) {
    this.assertDifferent(dto.origin, dto.destination);
    return this.prisma.route.create({ data: dto });
  }

  async update(id: number, dto: UpdateRouteDto) {
    if (dto.origin !== undefined || dto.destination !== undefined) {
      const current = await this.findOne(id);
      this.assertDifferent(dto.origin ?? current.origin, dto.destination ?? current.destination);
    }
    return this.prisma.route.update({ where: { route_id: id }, data: dto });
  }

  remove(id: number) {
    return this.prisma.route.delete({ where: { route_id: id } });
  }

  private assertDifferent(origin: string, destination: string) {
    if (origin.toLowerCase() === destination.toLowerCase()) {
      throw new BadRequestException('origin and destination must be different');
    }
  }
}
