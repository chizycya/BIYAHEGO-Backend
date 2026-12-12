import { ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { assertFound } from '../common/helpers/assert-found';
import type { AuthUser } from '../common/types/auth-user';
import { LookupService } from '../prisma/lookup.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateBookingDto } from './dto/create-booking.dto';
import { UpdateBookingDto } from './dto/update-booking.dto';
import { computeAmount } from './pricing';

/** What the frontend Tickets page needs for each booking. */
const detailInclude = Prisma.validator<Prisma.BookingInclude>()({
  payment: { include: { payment_method: true, payment_status: true } },
  booking_status: true,
  fare_discount: true,
  seat: { include: { seat_type: true } },
  trip: { include: { route: true } },
});

const CLOSED_TRIP_STATUSES = ['Departed', 'Cancelled'];
const SERIALIZABLE = { isolationLevel: Prisma.TransactionIsolationLevel.Serializable };

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookup: LookupService,
  ) {}

  /** Admin sees every booking; a customer sees only their own. */
  findAll(actor: AuthUser) {
    return this.prisma.booking.findMany({
      where: actor.role === 'admin' ? {} : { user_id: actor.user_id },
      include: detailInclude,
      orderBy: { booking_id: 'desc' },
    });
  }

  async findOne(id: number, actor: AuthUser) {
    const booking = assertFound(
      await this.prisma.booking.findUnique({ where: { booking_id: id }, include: detailInclude }),
      'Booking',
      id,
    );
    this.assertOwner(booking.user_id, actor);
    return booking;
  }

  /**
   * Creates a booking AND its payment in one step.
   * Rules: the seat must belong to the trip's vehicle, the trip must be open,
   * the route needs a fare for the seat type, and the seat must not be taken.
   */
  async create(dto: CreateBookingDto, actor: AuthUser) {
    if (actor.role !== 'admin' && dto.user_id !== actor.user_id) {
      throw new ForbiddenException('You can only book for your own account');
    }

    const [user, trip, seat, method] = await Promise.all([
      this.prisma.user.findUnique({ where: { user_id: dto.user_id } }),
      this.prisma.trip.findUnique({ where: { trip_id: dto.trip_id }, include: { trip_status: true } }),
      this.prisma.seat.findUnique({ where: { seat_id: dto.seat_id } }),
      this.prisma.paymentMethod.findUnique({ where: { payment_method_id: dto.payment_method_id } }),
    ]);
    assertFound(user, 'User', dto.user_id);
    const foundTrip = assertFound(trip, 'Trip', dto.trip_id);
    const foundSeat = assertFound(seat, 'Seat', dto.seat_id);
    assertFound(method, 'Payment method', dto.payment_method_id);

    if (CLOSED_TRIP_STATUSES.includes(foundTrip.trip_status.status_name)) {
      throw new ConflictException(`This trip is ${foundTrip.trip_status.status_name} and cannot be booked`);
    }
    if (foundSeat.vehicle_id !== foundTrip.vehicle_id) {
      throw new ConflictException(`Seat ${foundSeat.seat_number} does not belong to this trip's vehicle`);
    }

    const fare = await this.prisma.fare.findUnique({
      where: { route_id_seat_type_id: { route_id: foundTrip.route_id, seat_type_id: foundSeat.seat_type_id } },
    });
    if (!fare) throw new ConflictException('No fare is set for this route and seat type');

    const discount = dto.discount_id
      ? assertFound(
          await this.prisma.fareDiscount.findUnique({ where: { discount_id: dto.discount_id } }),
          'Discount',
          dto.discount_id,
        )
      : await this.lookup.noDiscount();

    const [pendingId, unpaidId] = await Promise.all([
      this.lookup.bookingStatusId('Pending'),
      this.lookup.paymentStatusId('Unpaid'),
    ]);
    const amount = computeAmount(fare.base_fare, discount.discount_percent);

    // Serializable = the strictest isolation level. If two people book the same
    // seat at the same moment, one of them fails (409) instead of both succeeding.
    return this.prisma.$transaction(async (tx) => {

      // Only verified passengers may claim a fare discount.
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
        where: { trip_id: dto.trip_id, seat_id: dto.seat_id, booking_status: { status_name: { not: 'Cancelled' } } },
      });
      if (taken) throw new ConflictException(`Seat ${foundSeat.seat_number} is already booked on this trip`);

      return tx.booking.create({
        data: {
          user_id: dto.user_id,
          trip_id: dto.trip_id,
          seat_id: dto.seat_id,
          booking_status_id: pendingId,
          discount_id: discount.discount_id,
          payment: { create: { payment_method_id: dto.payment_method_id, payment_status_id: unpaidId, amount } },
        },
        include: { payment: true },
      });
    }, SERIALIZABLE);
  }

  /** Changes the booking status. A customer may only cancel; an admin may set any status. */
  async update(id: number, dto: UpdateBookingDto, actor: AuthUser) {
    const booking = assertFound(
      await this.prisma.booking.findUnique({ where: { booking_id: id }, include: { booking_status: true } }),
      'Booking',
      id,
    );
    this.assertOwner(booking.user_id, actor);

    const newStatus = assertFound(
      await this.prisma.bookingStatus.findUnique({ where: { booking_status_id: dto.booking_status_id } }),
      'Booking status',
      dto.booking_status_id,
    );
    const wasCancelled = booking.booking_status.status_name === 'Cancelled';
    const willBeCancelled = newStatus.status_name === 'Cancelled';

    if (actor.role !== 'admin') {
      if (!willBeCancelled) throw new ForbiddenException('Customers can only cancel their own booking');
      if (wasCancelled) throw new ConflictException('This booking is already cancelled');
    }

    // Re-opening a cancelled booking: the seat may have been booked by someone else meanwhile.
    return this.prisma.$transaction(async (tx) => {
      if (wasCancelled && !willBeCancelled) {
        const taken = await tx.booking.findFirst({
          where: {
            trip_id: booking.trip_id,
            seat_id: booking.seat_id,
            booking_id: { not: id },
            booking_status: { status_name: { not: 'Cancelled' } },
          },
        });
        if (taken) throw new ConflictException('This seat has been booked again, so the booking cannot be re-opened');
      }
      return tx.booking.update({
        where: { booking_id: id },
        data: { booking_status_id: newStatus.booking_status_id },
        include: { payment: true },
      });
    }, SERIALIZABLE);
  }

  /** Deletes a booking and its payment. A booking with a Paid payment must be cancelled and refunded instead. */
  async remove(id: number, actor: AuthUser) {
    const booking = assertFound(
      await this.prisma.booking.findUnique({
        where: { booking_id: id },
        include: { payment: { include: { payment_status: true } } },
      }),
      'Booking',
      id,
    );
    this.assertOwner(booking.user_id, actor);

    if (booking.payment?.payment_status.status_name === 'Paid') {
      throw new ConflictException('A paid booking cannot be deleted. Cancel it and refund the payment instead');
    }

    return this.prisma.$transaction(async (tx) => {
      if (booking.payment) await tx.payment.delete({ where: { payment_id: booking.payment.payment_id } });
      return tx.booking.delete({ where: { booking_id: id } });
    });
  }

  private assertOwner(ownerId: number, actor: AuthUser) {
    if (actor.role !== 'admin' && ownerId !== actor.user_id) {
      throw new ForbiddenException('You can only access your own bookings');
    }
  }
}
