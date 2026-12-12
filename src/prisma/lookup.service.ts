
import {
  Injectable,
  InternalServerErrorException,
} from '@nestjs/common';

import { PrismaService } from './prisma.service';

@Injectable()
export class LookupService {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  private missing(what: string) {
    return new InternalServerErrorException(
      `Reference data "${what}" is missing. Run "npx prisma db seed" first.`,
    );
  }

  async roleId(
    name: 'customer' | 'admin' | 'driver',
  ): Promise<number> {
    const row = await this.prisma.role.findUnique({
      where: { role_name: name },
    });

    if (!row) throw this.missing(`role ${name}`);

    return row.role_id;
  }

  async bookingStatusId(
    name:
      | 'Pending'
      | 'Confirmed'
      | 'Cancelled'
      | 'Boarded'
      | 'Passenger no-show'
      | 'Refunded',
  ): Promise<number> {
    const row = await this.prisma.bookingStatus.findUnique({
      where: { status_name: name },
    });

    if (!row) {
      throw this.missing(`booking status ${name}`);
    }

    return row.booking_status_id;
  }

  async paymentStatusId(
    name: 'Unpaid' | 'Paid' | 'Refunded',
  ): Promise<number> {
    const row = await this.prisma.paymentStatus.findUnique({
      where: { status_name: name },
    });

    if (!row) {
      throw this.missing(`payment status ${name}`);
    }

    return row.payment_status_id;
  }

  async noDiscount() {
    const row = await this.prisma.fareDiscount.findUnique({
      where: { discount_name: 'None' },
    });

    if (!row) throw this.missing('discount None');

    return row;
  }
}
