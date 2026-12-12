
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { assertFound } from '../common/helpers/assert-found';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { AssignDriverDto } from './dto/assign-driver.dto';
import { CreateTripDto } from './dto/create-trip.dto';
import { UpdateTripDto } from './dto/update-trip.dto';
import { UpdateTripStatusDto } from './dto/update-trip-status.dto';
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
    const trip = await this.prisma.trip.findUnique({
      where: { trip_id: id },
      include: tripInclude,
    });

    return toTripView(assertFound(trip, 'Trip', id));
  }

  /** Returns only trips assigned to the authenticated driver. */
  async findAssigned(actor: AuthUser) {
    const trips = await this.prisma.trip.findMany({
      where: { driver_id: actor.user_id },
      include: tripInclude,
      orderBy: { departure_time: 'asc' },
    });

    return trips.map(toTripView);
  }

  /**
   * Admin assigns or unassigns a driver to a trip.
   * The selected account must have the driver role.
   */
  async assignDriver(id: number, dto: AssignDriverDto) {
    if (dto.driver_id === undefined) {
      throw new BadRequestException(
        'Send driver_id with a valid user ID or null to unassign',
      );
    }

    assertFound(
      await this.prisma.trip.findUnique({
        where: { trip_id: id },
      }),
      'Trip',
      id,
    );

    if (dto.driver_id !== null) {
      const driver = assertFound(
        await this.prisma.user.findUnique({
          where: { user_id: dto.driver_id },
          include: { role: true },
        }),
        'Driver',
        dto.driver_id,
      );

      if (driver.role.role_name !== 'driver') {
        throw new BadRequestException(
          'The selected user does not have the driver role',
        );
      }
    }

    return this.prisma.trip.update({
      where: { trip_id: id },
      data: { driver_id: dto.driver_id },
      include: {
        driver: {
          select: {
            user_id: true,
            full_name: true,
            email: true,
            mobile_number: true,
          },
        },
        route: true,
        vehicle: true,
        trip_status: true,
      },
    });
  }

  /** Passenger manifest is accessible only to the assigned driver. */
  async findManifest(id: number, actor: AuthUser) {
    const trip = assertFound(
      await this.prisma.trip.findUnique({
        where: { trip_id: id },
        select: {
          trip_id: true,
          driver_id: true,
          departure_time: true,
          arrival_time: true,
          route: {
            select: {
              origin: true,
              destination: true,
            },
          },
          vehicle: {
            select: {
              plate_number: true,
              vehicle_type: true,
            },
          },
        },
      }),
      'Trip',
      id,
    );

    if (trip.driver_id !== actor.user_id) {
      throw new ForbiddenException(
        'You can only access the passenger manifest of your assigned trips',
      );
    }

    const passengers = await this.prisma.booking.findMany({
      where: {
        trip_id: id,
        booking_status: {
          status_name: {
            in: ['Confirmed', 'Boarded'],
          },
        },
        payment: {
          is: {
            payment_status: {
              is: { status_name: 'Paid' },
            },
          },
        },
      },
      select: {
        booking_id: true,
        created_at: true,
        user: {
          select: {
            user_id: true,
            full_name: true,
            mobile_number: true,
          },
        },
        seat: {
          select: {
            seat_id: true,
            seat_number: true,
            seat_type: {
              select: { type_name: true },
            },
          },
        },
        booking_status: {
          select: { status_name: true },
        },
        boarded_at: true,
        fare_discount: {
          select: {
            discount_name: true,
            discount_percent: true,
          },
        },
        payment: {
          select: {
            payment_status: {
              select: { status_name: true },
            },
          },
        },
      },
      orderBy: { booking_id: 'asc' },
    });

    return {
      trip,
      passengers,
    };
  }

  /**
   * Driver updates the status of their assigned trip.
   * Only valid status transitions are allowed.
   */
  async updateAssignedStatus(
    id: number,
    dto: UpdateTripStatusDto,
    actor: AuthUser,
  ) {
    const trip = assertFound(
      await this.prisma.trip.findUnique({
        where: { trip_id: id },
        include: { trip_status: true },
      }),
      'Trip',
      id,
    );

    if (trip.driver_id !== actor.user_id) {
      throw new ForbiddenException(
        'You can only update trips assigned to you',
      );
    }

    const currentStatus = trip.trip_status.status_name;

    const allowedTransitions: Record<string, string> = {
      Waiting: 'Boarding',
      'On time': 'Boarding',
      Boarding: 'Departed',
      Departed: 'Completed',
    };

    if (allowedTransitions[currentStatus] !== dto.status_name) {
      throw new BadRequestException(
        `Cannot change trip status from ${currentStatus} to ${dto.status_name}`,
      );
    }

    const nextStatus = assertFound(
      await this.prisma.tripStatus.findUnique({
        where: { status_name: dto.status_name },
      }),
      'Trip status',
      dto.status_name,
    );

    const updated = await this.prisma.trip.update({
      where: { trip_id: id },
      data: {
        trip_status_id: nextStatus.trip_status_id,
      },
      include: tripInclude,
    });

    return toTripView(updated);
  }

  /** Seats of the trip's vehicle with their class, price and availability. */
  async findSeats(id: number) {
    const trip = assertFound(
      await this.prisma.trip.findUnique({
        where: { trip_id: id },
        select: {
          trip_id: true,
          route_id: true,
          vehicle_id: true,
        },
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
      this.prisma.fare.findMany({
        where: { route_id: trip.route_id },
      }),
      this.prisma.booking.findMany({
        where: {
          trip_id: trip.trip_id,
          booking_status: {
            status_name: { not: 'Cancelled' },
          },
        },
        select: { seat_id: true },
      }),
    ]);

    const priceBySeatType = new Map(
      fares.map((fare) => [fare.seat_type_id, fare.base_fare]),
    );

    const takenSeatIds = new Set(
      taken.map((booking) => booking.seat_id),
    );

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

    await this.assertParents(
      dto.route_id,
      dto.vehicle_id,
      dto.trip_status_id,
    );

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
    const current = assertFound(
      await this.prisma.trip.findUnique({
        where: { trip_id: id },
      }),
      'Trip',
      id,
    );

    const data: Prisma.TripUncheckedUpdateInput = {};

    if (dto.route_id !== undefined) data.route_id = dto.route_id;
    if (dto.vehicle_id !== undefined) data.vehicle_id = dto.vehicle_id;

    if (dto.trip_status_id !== undefined) {
      data.trip_status_id = dto.trip_status_id;
    }

    const departure_time = dto.departure_time
      ? new Date(dto.departure_time)
      : current.departure_time;

    const arrival_time = dto.arrival_time
      ? new Date(dto.arrival_time)
      : current.arrival_time;

    this.assertTimes(departure_time, arrival_time);

    if (dto.departure_time) data.departure_time = departure_time;
    if (dto.arrival_time) data.arrival_time = arrival_time;

    await this.assertParents(
      dto.route_id,
      dto.vehicle_id,
      dto.trip_status_id,
    );

    return this.prisma.trip.update({
      where: { trip_id: id },
      data,
    });
  }

  remove(id: number) {
    return this.prisma.trip.delete({
      where: { trip_id: id },
    });
  }

  private assertTimes(departure: Date, arrival: Date) {
    if (arrival.getTime() <= departure.getTime()) {
      throw new BadRequestException(
        'arrival_time must be later than departure_time',
      );
    }
  }

  private async assertParents(
    route_id?: number,
    vehicle_id?: number,
    trip_status_id?: number,
  ) {
    if (route_id !== undefined) {
      assertFound(
        await this.prisma.route.findUnique({
          where: { route_id },
        }),
        'Route',
        route_id,
      );
    }

    if (vehicle_id !== undefined) {
      assertFound(
        await this.prisma.vehicle.findUnique({
          where: { vehicle_id },
        }),
        'Vehicle',
        vehicle_id,
      );
    }

    if (trip_status_id !== undefined) {
      assertFound(
        await this.prisma.tripStatus.findUnique({
          where: { trip_status_id },
        }),
        'Trip status',
        trip_status_id,
      );
    }
  }
}
