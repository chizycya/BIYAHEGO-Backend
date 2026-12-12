
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import { randomInt } from 'node:crypto';

import { assertFound } from '../common/helpers/assert-found';
import type { AuthUser } from '../common/types/auth-user';
import { LookupService } from '../prisma/lookup.service';
import { PrismaService } from '../prisma/prisma.service';

import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { VerifyBoardingDto } from './dto/verify-boarding.dto';
import { computeAmount } from './pricing';

/** Booking information returned to the frontend. */
const detailInclude = Prisma.validator<Prisma.BookingInclude>()({
  payment: {
    include: {
      payment_method: true,
      payment_status: true,
    },
  },
  booking_status: true,
  fare_discount: true,
  seat: {
    include: {
      seat_type: true,
    },
  },
  trip: {
    include: {
      route: true,
    },
  },
});

const CLOSED_TRIP_STATUSES = ['Departed', 'Cancelled', 'Completed'];

const SERIALIZABLE = {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
};

/** Never expose the stored boarding PIN hash in API responses. */
function withoutBoardingPinHash<
  T extends { boarding_pin_hash: string | null },
>(booking: T): Omit<T, 'boarding_pin_hash'> {
  const { boarding_pin_hash: _hash, ...safeBooking } = booking;
  return safeBooking;
}

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookup: LookupService,
  ) {}

  /** Admin sees all bookings; a customer sees only their own. */
  async findAll(actor: AuthUser) {
    const bookings = await this.prisma.booking.findMany({
      where:
        actor.role === 'admin'
          ? {}
          : { user_id: actor.user_id },
      include: detailInclude,
      orderBy: { booking_id: 'desc' },
    });

    return bookings.map(withoutBoardingPinHash);
  }

  async findOne(id: number, actor: AuthUser) {
    const booking = assertFound(
      await this.prisma.booking.findUnique({
        where: { booking_id: id },
        include: detailInclude,
      }),
      'Booking',
      id,
    );

    this.assertOwner(booking.user_id, actor);

    return withoutBoardingPinHash(booking);
  }

  /**
   * Creates a booking and payment in one transaction.
   * Generates a secure four-digit boarding PIN.
   */
  async create(dto: CreateBookingDto, actor: AuthUser) {
    if (
      actor.role !== 'admin' &&
      dto.user_id !== actor.user_id
    ) {
      throw new ForbiddenException(
        'You can only book for your own account',
      );
    }

    const [user, trip, seat, method] = await Promise.all([
      this.prisma.user.findUnique({
        where: { user_id: dto.user_id },
      }),
      this.prisma.trip.findUnique({
        where: { trip_id: dto.trip_id },
        include: { trip_status: true },
      }),
      this.prisma.seat.findUnique({
        where: { seat_id: dto.seat_id },
      }),
      this.prisma.paymentMethod.findUnique({
        where: {
          payment_method_id: dto.payment_method_id,
        },
      }),
    ]);

    assertFound(user, 'User', dto.user_id);

    const foundTrip = assertFound(trip, 'Trip', dto.trip_id);
    const foundSeat = assertFound(seat, 'Seat', dto.seat_id);

    assertFound(method, 'Payment method', dto.payment_method_id);

    if (
      CLOSED_TRIP_STATUSES.includes(
        foundTrip.trip_status.status_name,
      )
    ) {
      throw new ConflictException(
        `This trip is ${foundTrip.trip_status.status_name} and cannot be booked`,
      );
    }

    if (foundSeat.vehicle_id !== foundTrip.vehicle_id) {
      throw new ConflictException(
        `Seat ${foundSeat.seat_number} does not belong to this trip's vehicle`,
      );
    }

    const fare = await this.prisma.fare.findUnique({
      where: {
        route_id_seat_type_id: {
          route_id: foundTrip.route_id,
          seat_type_id: foundSeat.seat_type_id,
        },
      },
    });

    if (!fare) {
      throw new ConflictException(
        'No fare is set for this route and seat type',
      );
    }

    const discount = dto.discount_id
      ? assertFound(
          await this.prisma.fareDiscount.findUnique({
            where: { discount_id: dto.discount_id },
          }),
          'Discount',
          dto.discount_id,
        )
      : await this.lookup.noDiscount();

    const [pendingId, unpaidId] = await Promise.all([
      this.lookup.bookingStatusId('Pending'),
      this.lookup.paymentStatusId('Unpaid'),
    ]);

    const amount = computeAmount(
      fare.base_fare,
      discount.discount_percent,
    );

    const boardingPin = randomInt(0, 10000)
      .toString()
      .padStart(4, '0');

    const boardingPinHash = await bcrypt.hash(
      boardingPin,
      10,
    );

    const booking = await this.prisma.$transaction(
      async (tx) => {
        if (discount.discount_percent.gt(0)) {
          const passenger = assertFound(
            await tx.user.findUnique({
              where: { user_id: dto.user_id },
            }),
            'User',
            dto.user_id,
          );

          if (
            passenger.verified_discount_id !== discount.discount_id ||
            !passenger.discount_verified_at ||
            passenger.discount_verified_by === null
          ) {
            throw new ForbiddenException(
              'You are not verified for this discount. Please contact an administrator.',
            );
          }
        }

        const taken = await tx.booking.findFirst({
          where: {
            trip_id: dto.trip_id,
            seat_id: dto.seat_id,
            booking_status: {
              status_name: { not: 'Cancelled' },
            },
          },
        });

        if (taken) {
          throw new ConflictException(
            `Seat ${foundSeat.seat_number} is already booked on this trip`,
          );
        }

        return tx.booking.create({
          data: {
            user_id: dto.user_id,
            trip_id: dto.trip_id,
            seat_id: dto.seat_id,
            booking_status_id: pendingId,
            discount_id: discount.discount_id,
            boarding_pin_hash: boardingPinHash,
            payment: {
              create: {
                payment_method_id: dto.payment_method_id,
                payment_status_id: unpaidId,
                amount,
              },
            },
          },
          include: { payment: true },
        });
      },
      SERIALIZABLE,
    );

    return {
      ...withoutBoardingPinHash(booking),
      boarding_pin: boardingPin,
    };
  }

  /**
   * Verifies passenger boarding.
   * Only the assigned driver can perform this action.
   */
  async verifyBoarding(
    id: number,
    dto: VerifyBoardingDto,
    actor: AuthUser,
  ) {
    if (actor.role !== 'driver') {
      throw new ForbiddenException(
        'Only an assigned driver can verify passenger boarding',
      );
    }

    const booking = assertFound(
      await this.prisma.booking.findUnique({
        where: { booking_id: id },
        include: {
          trip: {
            select: { driver_id: true },
          },
          booking_status: true,
          payment: {
            include: {
              payment_status: true,
            },
          },
        },
      }),
      'Booking',
      id,
    );

    if (booking.trip.driver_id !== actor.user_id) {
      throw new ForbiddenException(
        'You can only verify passengers on your assigned trips',
      );
    }

    if (booking.booking_status.status_name !== 'Confirmed') {
      throw new ConflictException(
        'Only confirmed bookings can be boarded',
      );
    }

    if (booking.payment?.payment_status.status_name !== 'Paid') {
      throw new ConflictException(
        'The passenger must have a paid booking before boarding',
      );
    }

    if (!booking.boarding_pin_hash) {
      throw new ConflictException(
        'Boarding PIN is unavailable for this booking',
      );
    }

    const pinMatches = await bcrypt.compare(
      dto.pin,
      booking.boarding_pin_hash,
    );

    if (!pinMatches) {
      throw new ForbiddenException('Incorrect boarding PIN');
    }

    const boardedStatusId =
      await this.lookup.bookingStatusId('Boarded');

    const updated = await this.prisma.$transaction(
      async (tx) => {
        const result = await tx.booking.updateMany({
          where: {
            booking_id: id,
            booking_status_id: booking.booking_status_id,
            boarded_at: null,
          },
          data: {
            booking_status_id: boardedStatusId,
            boarded_at: new Date(),
          },
        });

        if (result.count !== 1) {
          throw new ConflictException(
            'This passenger has already been boarded or the booking has changed',
          );
        }

        return assertFound(
          await tx.booking.findUnique({
            where: { booking_id: id },
            include: detailInclude,
          }),
          'Booking',
          id,
        );
      },
      SERIALIZABLE,
    );

    return withoutBoardingPinHash(updated);
  }

  /**
   * Driver reports a passenger who did not show up.
   * Only the assigned driver can report.
   */
  async reportPassengerNoShow(id: number, actor: AuthUser) {
    if (actor.role !== 'driver') {
      throw new ForbiddenException(
        'Only drivers can report passenger no-shows',
      );
    }

    const booking = assertFound(
      await this.prisma.booking.findUnique({
        where: { booking_id: id },
        include: {
          trip: {
            select: {
              driver_id: true,
              departure_time: true,
            },
          },
          booking_status: true,
          payment: {
            include: {
              payment_status: true,
            },
          },
        },
      }),
      'Booking',
      id,
    );

    if (booking.trip.driver_id !== actor.user_id) {
      throw new ForbiddenException(
        'You can only report passengers on your assigned trips',
      );
    }

    if (booking.trip.departure_time.getTime() > Date.now()) {
      throw new ConflictException(
        'A passenger cannot be marked as no-show before the scheduled departure',
      );
    }

    if (booking.booking_status.status_name !== 'Confirmed') {
      throw new ConflictException(
        'Only confirmed bookings can be reported as passenger no-show',
      );
    }

    if (booking.payment?.payment_status.status_name !== 'Paid') {
      throw new ConflictException(
        'Only paid bookings can be reported as passenger no-show',
      );
    }

    const noShowStatusId =
      await this.lookup.bookingStatusId('Passenger no-show');

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.driverIncident.findFirst({
          where: {
            booking_id: id,
            incident_type: 'Passenger no-show',
          },
        });

        if (existing) {
          throw new ConflictException(
            'Passenger no-show has already been reported',
          );
        }

        const result = await tx.booking.updateMany({
          where: {
            booking_id: id,
            booking_status_id: booking.booking_status_id,
            boarded_at: null,
          },
          data: {
            booking_status_id: noShowStatusId,
          },
        });

        if (result.count !== 1) {
          throw new ConflictException(
            'The booking has changed or the passenger has already boarded',
          );
        }

        await tx.driverIncident.create({
          data: {
            trip_id: booking.trip_id,
            booking_id: id,
            driver_id: actor.user_id,
            reported_by: actor.user_id,
            incident_type: 'Passenger no-show',
            description:
              'Passenger did not arrive for the scheduled trip',
          },
        });

        const updated = assertFound(
          await tx.booking.findUnique({
            where: { booking_id: id },
            include: detailInclude,
          }),
          'Booking',
          id,
        );

        return withoutBoardingPinHash(updated);
      },
      SERIALIZABLE,
    );
  }

  /**
   * Passenger reports an assigned driver who did not arrive.
   * Updates the refund records in the database.
   */
  async reportDriverNoShow(id: number, actor: AuthUser) {
    if (actor.role !== 'customer') {
      throw new ForbiddenException(
        'Only passengers can report driver no-shows',
      );
    }

    const booking = assertFound(
      await this.prisma.booking.findUnique({
        where: { booking_id: id },
        include: {
          trip: {
            select: {
              driver_id: true,
              departure_time: true,
            },
          },
          booking_status: true,
          payment: {
            include: {
              payment_status: true,
            },
          },
        },
      }),
      'Booking',
      id,
    );

    this.assertOwner(booking.user_id, actor);

    if (!booking.trip.driver_id) {
      throw new ConflictException(
        'No driver is assigned to this trip',
      );
    }

    if (booking.trip.departure_time.getTime() > Date.now()) {
      throw new ConflictException(
        'A driver no-show cannot be reported before the scheduled departure',
      );
    }

    if (booking.booking_status.status_name !== 'Confirmed') {
      throw new ConflictException(
        'Only confirmed bookings can report a driver no-show',
      );
    }

    if (booking.payment?.payment_status.status_name !== 'Paid') {
      throw new ConflictException(
        'Only paid bookings can request a driver no-show refund',
      );
    }

    const refundedBookingStatusId =
      await this.lookup.bookingStatusId('Refunded');

    const refundedPaymentStatus =
      await this.prisma.paymentStatus.findUnique({
        where: { status_name: 'Refunded' },
      });

    if (!refundedPaymentStatus) {
      throw new InternalServerErrorException(
        'Refunded payment status is missing. Run the database seed.',
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        const existing = await tx.driverIncident.findFirst({
          where: {
            booking_id: id,
            incident_type: 'Driver no-show',
          },
        });

        if (existing) {
          throw new ConflictException(
            'Driver no-show has already been reported',
          );
        }

        const result = await tx.booking.updateMany({
          where: {
            booking_id: id,
            booking_status_id: booking.booking_status_id,
          },
          data: {
            booking_status_id: refundedBookingStatusId,
          },
        });

        if (result.count !== 1) {
          throw new ConflictException(
            'The booking has changed and cannot be refunded through this report',
          );
        }

        await tx.payment.update({
          where: { booking_id: id },
          data: {
            payment_status_id: refundedPaymentStatus.payment_status_id,
          },
        });

        await tx.driverIncident.create({
          data: {
            trip_id: booking.trip_id,
            booking_id: id,
            driver_id: booking.trip.driver_id!,
            reported_by: actor.user_id,
            incident_type: 'Driver no-show',
            description:
              'Assigned driver did not arrive for the scheduled trip',
          },
        });

        const updated = assertFound(
          await tx.booking.findUnique({
            where: { booking_id: id },
            include: detailInclude,
          }),
          'Booking',
          id,
        );

        return withoutBoardingPinHash(updated);
      },
      SERIALIZABLE,
    );
  }

  /**
   * Changes booking status.
   * A customer may only cancel their own booking.
   */
  async update(
    id: number,
    dto: UpdateBookingDto,
    actor: AuthUser,
  ) {
    const booking = assertFound(
      await this.prisma.booking.findUnique({
        where: { booking_id: id },
        include: { booking_status: true },
      }),
      'Booking',
      id,
    );

    this.assertOwner(booking.user_id, actor);

    const newStatus = assertFound(
      await this.prisma.bookingStatus.findUnique({
        where: {
          booking_status_id: dto.booking_status_id,
        },
      }),
      'Booking status',
      dto.booking_status_id,
    );

    const wasCancelled =
      booking.booking_status.status_name === 'Cancelled';

    const willBeCancelled =
      newStatus.status_name === 'Cancelled';

    if (actor.role !== 'admin') {
      if (!willBeCancelled) {
        throw new ForbiddenException(
          'Customers can only cancel their own booking',
        );
      }

      if (wasCancelled) {
        throw new ConflictException(
          'This booking is already cancelled',
        );
      }
    }

    const updated = await this.prisma.$transaction(
      async (tx) => {
        if (wasCancelled && !willBeCancelled) {
          const taken = await tx.booking.findFirst({
            where: {
              trip_id: booking.trip_id,
              seat_id: booking.seat_id,
              booking_id: { not: id },
              booking_status: {
                status_name: { not: 'Cancelled' },
              },
            },
          });

          if (taken) {
            throw new ConflictException(
              'This seat has been booked again, so the booking cannot be re-opened',
            );
          }
        }

        return tx.booking.update({
          where: { booking_id: id },
          data: {
            booking_status_id: newStatus.booking_status_id,
          },
          include: detailInclude,
        });
      },
      SERIALIZABLE,
    );

    return withoutBoardingPinHash(updated);
  }

  /**
   * Deletes a booking and its payment.
   * Paid bookings must be cancelled and refunded instead.
   */
  async remove(id: number, actor: AuthUser) {
    const booking = assertFound(
      await this.prisma.booking.findUnique({
        where: { booking_id: id },
        include: {
          payment: {
            include: {
              payment_status: true,
            },
          },
        },
      }),
      'Booking',
      id,
    );

    this.assertOwner(booking.user_id, actor);

    if (booking.payment?.payment_status.status_name === 'Paid') {
      throw new ConflictException(
        'A paid booking cannot be deleted. Cancel it and refund the payment instead',
      );
    }

    const deleted = await this.prisma.$transaction(
      async (tx) => {
        if (booking.payment) {
          await tx.payment.delete({
            where: {
              payment_id: booking.payment.payment_id,
            },
          });
        }

        return tx.booking.delete({
          where: { booking_id: id },
        });
      },
    );

    return withoutBoardingPinHash(deleted);
  }

  /** A customer may only access their own bookings. */
  private assertOwner(
    ownerId: number,
    actor: AuthUser,
  ) {
    if (
      actor.role !== 'admin' &&
      ownerId !== actor.user_id
    ) {
      throw new ForbiddenException(
        'You can only access your own bookings',
      );
    }
  }
}
