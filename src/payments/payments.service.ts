
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';

import { Prisma } from '@prisma/client';
import { assertFound } from '../common/helpers/assert-found';
import type { AuthUser } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { UpdatePaymentDto } from './dto/update-payment.dto';


const detailInclude = Prisma.validator<Prisma.PaymentInclude>()({
  booking: {
    select: {
      booking_id: true,
      user_id: true,
      trip_id: true,
      seat_id: true,
      booking_status_id: true,
      discount_id: true,
      created_at: true,
      boarded_at: true,
    },
  },
  payment_method: true,
  payment_status: true,
});


@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Admin sees all payments; customers see only their own payments. */
  findAll(actor: AuthUser) {
    return this.prisma.payment.findMany({
      where:
        actor.role === 'admin'
          ? {}
          : {
              booking: {
                user_id: actor.user_id,
              },
            },
      include: detailInclude,
      orderBy: {
        payment_id: 'desc',
      },
    });
  }

  async findOne(id: number, actor: AuthUser) {
    const payment = assertFound(
      await this.prisma.payment.findUnique({
        where: {
          payment_id: id,
        },
        include: detailInclude,
      }),
      'Payment',
      id,
    );

    this.assertOwner(payment.booking.user_id, actor);

    return payment;
  }

  /**
   * Admin: change payment method and/or status.
   * Customer: change payment method only while Unpaid.
   * Paid payments automatically confirm pending bookings.
   */
  async update(
    id: number,
    dto: UpdatePaymentDto,
    actor: AuthUser,
  ) {
    if (
      dto.payment_method_id === undefined &&
      dto.payment_status_id === undefined
    ) {
      throw new BadRequestException(
        'Send payment_method_id or payment_status_id',
      );
    }

    if (
      dto.payment_status_id !== undefined &&
      actor.role !== 'admin'
    ) {
      throw new ForbiddenException(
        'Only an admin can change the payment status',
      );
    }

    return this.prisma.$transaction(
      async (tx) => {
        const payment = assertFound(
          await tx.payment.findUnique({
            where: {
              payment_id: id,
            },
            include: detailInclude,
          }),
          'Payment',
          id,
        );

        this.assertOwner(payment.booking.user_id, actor);

        const data: Prisma.PaymentUncheckedUpdateInput = {};

        let markAsPaid = false;

        // Validate and update the payment status.
        if (dto.payment_status_id !== undefined) {
          const status = assertFound(
            await tx.paymentStatus.findUnique({
              where: {
                payment_status_id: dto.payment_status_id,
              },
            }),
            'Payment status',
            dto.payment_status_id,
          );

          data.payment_status_id = status.payment_status_id;

          if (status.status_name === 'Paid') {
            markAsPaid = true;

            // Preserve the original payment date.
            data.paid_at = payment.paid_at ?? new Date();
          }

          if (status.status_name === 'Unpaid') {
            data.paid_at = null;
          }
        }

        // Validate and update the payment method.
        if (dto.payment_method_id !== undefined) {
          if (
            actor.role !== 'admin' &&
            payment.payment_status.status_name !== 'Unpaid'
          ) {
            throw new ConflictException(
              'The payment method can only be changed while the payment is Unpaid',
            );
          }

          assertFound(
            await tx.paymentMethod.findUnique({
              where: {
                payment_method_id: dto.payment_method_id,
              },
            }),
            'Payment method',
            dto.payment_method_id,
          );

          data.payment_method_id = dto.payment_method_id;
        }

        // Automatically confirm the booking when payment is Paid.
        if (markAsPaid) {
          const bookingStatus = assertFound(
            await tx.bookingStatus.findUnique({
              where: {
                booking_status_id:
                  payment.booking.booking_status_id,
              },
            }),
            'Booking status',
            payment.booking.booking_status_id,
          );

          if (bookingStatus.status_name === 'Cancelled') {
            throw new ConflictException(
              'Cannot mark a cancelled booking as paid',
            );
          }

          if (bookingStatus.status_name === 'Pending') {
            const confirmedStatus =
              await tx.bookingStatus.findFirst({
                where: {
                  status_name: 'Confirmed',
                },
              });

            if (!confirmedStatus) {
              throw new ConflictException(
                'Confirmed booking status was not found',
              );
            }

            await tx.booking.update({
              where: {
                booking_id: payment.booking_id,
              },
              data: {
                booking_status_id:
                  confirmedStatus.booking_status_id,
              },
            });
          }
        }

        // Return the updated payment and booking information.
        return tx.payment.update({
          where: {
            payment_id: id,
          },
          data,
          include: detailInclude,
        });
      },
      {
        isolationLevel:
          Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }

  private assertOwner(ownerId: number, actor: AuthUser) {
    if (
      actor.role !== 'admin' &&
      ownerId !== actor.user_id
    ) {
      throw new ForbiddenException(
        'You can only access your own payments',
      );
    }
  }
}
