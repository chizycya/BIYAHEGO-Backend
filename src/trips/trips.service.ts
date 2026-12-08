import { BadRequestException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { assertFound } from '../common/helpers/assert-found';
import { PrismaService } from '../prisma/prisma.service';
import { CreateTripDto } from './dto/create-trip.dto';
import { UpdateTripDto } from './dto/update-trip.dto';
import { toTripView, tripInclude } from './trip-view';

@Injectable()
export class TripsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(route_id?: number) {
    const trips = await this.prisma.trip.findMany({
      where: route_id === undefined ? {} : { route_id },
      include: tripInclude,
      orderBy: { departure_time: 'asc' },
    });
    return trips.map(toTripView);
  }

  async findOne(id: number) {
    const trip = await this.prisma.trip.findUnique({ where: { trip_id: id }, include: tripInclude });
    return toTripView(assertFound(trip, 'Trip', id));
  }

  /** Seats of the trip's vehicle with their class, price and whether they are still free. */
  async findSeats(id: number) {
    const trip = assertFound(
      await this.prisma.trip.findUnique({
        where: { trip_id: id },
        select: { trip_id: true, route_id: true, vehicle_id: true },
      }),
      'Trip',
      id,
    );

    const [seats, fares, taken] = await Promise.all([
      this.prisma.seat.findMany({
        where: { vehicle_id: trip.vehicle_id },
        include: { seat_type: true },
        orderBy: { seat_id: 'asc' },
      }),
      this.prisma.fare.findMany({ where: { route_id: trip.route_id } }),
      this.prisma.booking.findMany({
        where: { trip_id: trip.trip_id, booking_status: { status_name: { not: 'Cancelled' } } },
        select: { seat_id: true },
      }),
    ]);

    const priceBySeatType = new Map(fares.map((fare) => [fare.seat_type_id, fare.base_fare]));
    const takenSeatIds = new Set(taken.map((booking) => booking.seat_id));

    return seats.map((seat) => ({
      seat_id: seat.seat_id,
      seat_number: seat.seat_number,
      seat_type: seat.seat_type.type_name,
      price: priceBySeatType.get(seat.seat_type_id) ?? null,
      is_available: !takenSeatIds.has(seat.seat_id),
    }));
  }

  async create(dto: CreateTripDto) {
    const departure_time = new Date(dto.departure_time);
    const arrival_time = new Date(dto.arrival_time);
    this.assertTimes(departure_time, arrival_time);
    await this.assertParents(dto.route_id, dto.vehicle_id, dto.trip_status_id);

    return this.prisma.trip.create({
      data: {
        route_id: dto.route_id,
        vehicle_id: dto.vehicle_id,
        trip_status_id: dto.trip_status_id,
        departure_time,
        arrival_time,
      },
    });
  }

  async update(id: number, dto: UpdateTripDto) {
    const current = assertFound(await this.prisma.trip.findUnique({ where: { trip_id: id } }), 'Trip', id);
    const data: Prisma.TripUncheckedUpdateInput = {};

    if (dto.route_id !== undefined) data.route_id = dto.route_id;
    if (dto.vehicle_id !== undefined) data.vehicle_id = dto.vehicle_id;
    if (dto.trip_status_id !== undefined) data.trip_status_id = dto.trip_status_id;

    const departure_time = dto.departure_time ? new Date(dto.departure_time) : current.departure_time;
    const arrival_time = dto.arrival_time ? new Date(dto.arrival_time) : current.arrival_time;
    this.assertTimes(departure_time, arrival_time);
    if (dto.departure_time) data.departure_time = departure_time;
    if (dto.arrival_time) data.arrival_time = arrival_time;

    await this.assertParents(dto.route_id, dto.vehicle_id, dto.trip_status_id);
    return this.prisma.trip.update({ where: { trip_id: id }, data });
  }

  remove(id: number) {
    return this.prisma.trip.delete({ where: { trip_id: id } });
  }

  private assertTimes(departure: Date, arrival: Date) {
    if (arrival.getTime() <= departure.getTime()) {
      throw new BadRequestException('arrival_time must be later than departure_time');
    }
  }

  private async assertParents(route_id?: number, vehicle_id?: number, trip_status_id?: number) {
    if (route_id !== undefined) {
      assertFound(await this.prisma.route.findUnique({ where: { route_id } }), 'Route', route_id);
    }
    if (vehicle_id !== undefined) {
      assertFound(await this.prisma.vehicle.findUnique({ where: { vehicle_id } }), 'Vehicle', vehicle_id);
    }
    if (trip_status_id !== undefined) {
      assertFound(
        await this.prisma.tripStatus.findUnique({ where: { trip_status_id } }),
        'Trip status',
        trip_status_id,
      );
    }
  }
}
