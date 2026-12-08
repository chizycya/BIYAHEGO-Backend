/* eslint-disable @typescript-eslint/no-explicit-any */
import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { PrismaService } from '../src/prisma/prisma.service';

process.env.JWT_SECRET = 'test-secret-for-the-e2e-tests-only';

const D = (value: number | string) => new Prisma.Decimal(value);

/**
 * These tests start the real Nest application (guards, pipes, filters, services)
 * but replace the database with fakes, so they run without MySQL.
 */
function buildPrismaMock() {
  const delegate = () => ({
    findMany: jest.fn(),
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  });
  const mock: any = {
    role: delegate(), user: delegate(), operator: delegate(), vehicle: delegate(), seatType: delegate(),
    seat: delegate(), route: delegate(), tripStatus: delegate(), trip: delegate(), fare: delegate(),
    fareDiscount: delegate(), bookingStatus: delegate(), booking: delegate(), paymentMethod: delegate(),
    paymentStatus: delegate(), payment: delegate(),
    $connect: jest.fn(), $disconnect: jest.fn(),
  };
  mock.$transaction = jest.fn(async (callback: (tx: any) => unknown) => callback(mock));
  return mock;
}

describe('BiyaheGo API (e2e, fake database)', () => {
  let app: INestApplication;
  let prisma: any;
  let jwt: JwtService;
  let customerToken: string;
  let adminToken: string;

  beforeEach(async () => {
    prisma = buildPrismaMock();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    jwt = app.get(JwtService);
    customerToken = jwt.sign({ sub: 1, email: 'juan@example.com', role: 'customer' });
    adminToken = jwt.sign({ sub: 99, email: 'admin@example.com', role: 'admin' });
  });

  afterEach(async () => {
    await app.close();
  });

  const http = () => request(app.getHttpServer());

  describe('public and protected routes', () => {
    it('GET /api is public', async () => {
      await http().get('/api').expect(200).expect('Hello World!');
    });

    it('rejects a protected route without a token (401)', async () => {
      await http().get('/api/users').expect(401);
    });

    it('rejects a bad token (401)', async () => {
      await http().get('/api/users').set('Authorization', 'Bearer not-a-real-token').expect(401);
    });

    it('customers cannot call admin routes (403)', async () => {
      await http().get('/api/users').set('Authorization', `Bearer ${customerToken}`).expect(403);
      await http()
        .post('/api/operators')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ operator_name: 'X' })
        .expect(403);
    });

    it('lets an admin list users (200)', async () => {
      prisma.user.findMany.mockResolvedValue([{ user_id: 1, role_id: 1, full_name: 'Juan', email: 'j@e.com' }]);
      const res = await http().get('/api/users').set('Authorization', `Bearer ${adminToken}`).expect(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0]).not.toHaveProperty('password_hash');
    });

    it('operators are public to read', async () => {
      prisma.operator.findMany.mockResolvedValue([{ operator_id: 1, operator_name: 'Butuan Airport Shuttle' }]);
      await http().get('/api/operators').expect(200);
    });
  });

  describe('auth', () => {
    it('register: validation errors use the documented messages (400)', async () => {
      const res = await http()
        .post('/api/auth/register')
        .send({ full_name: '', email: 'juan', password: '123', role_id: 2 })
        .expect(400);
      expect(res.body.message).toEqual(
        expect.arrayContaining([
          'property role_id should not exist',
          'full_name should not be empty',
          'email must be an email',
          'password must be longer than or equal to 6 characters',
        ]),
      );
      expect(res.body.statusCode).toBe(400);
    });

    it('register: creates a customer, hashes the password, never returns it (201)', async () => {
      prisma.role.findUnique.mockResolvedValue({ role_id: 1, role_name: 'customer' });
      prisma.user.create.mockImplementation(async ({ data }: any) => ({
        user_id: 1, role_id: data.role_id, full_name: data.full_name, email: data.email,
        mobile_number: data.mobile_number, created_at: new Date('2026-11-25T01:15:42.118Z'),
      }));

      const res = await http()
        .post('/api/auth/register')
        .send({ full_name: 'Juan Dela Cruz', email: ' Juan@Example.com ', password: 'secret123', mobile_number: '09171234567' })
        .expect(201);

      expect(res.body).toMatchObject({ user_id: 1, role_id: 1, email: 'juan@example.com' });
      expect(res.body).not.toHaveProperty('password_hash');
      const saved = prisma.user.create.mock.calls[0][0].data;
      expect(saved.password_hash).not.toBe('secret123');
      expect(await bcrypt.compare('secret123', saved.password_hash)).toBe(true);
    });

    it('login: returns a token that works on a protected route (201)', async () => {
      const hash = await bcrypt.hash('secret123', 10);
      prisma.user.findUnique.mockImplementation(async ({ where }: any) =>
        where.email === 'juan@example.com'
          ? { user_id: 1, email: 'juan@example.com', password_hash: hash, role: { role_name: 'customer' } }
          : null,
      );
      const res = await http().post('/api/auth/login').send({ email: 'juan@example.com', password: 'secret123' }).expect(201);
      expect(typeof res.body.access_token).toBe('string');

      prisma.user.findUnique.mockResolvedValue({ user_id: 1, full_name: 'Juan' });
      await http().get('/api/users/1').set('Authorization', `Bearer ${res.body.access_token}`).expect(200);
      await http().get('/api/users/2').set('Authorization', `Bearer ${res.body.access_token}`).expect(403);
    });

    it('login: wrong password and unknown email both give the same 401', async () => {
      const hash = await bcrypt.hash('secret123', 10);
      prisma.user.findUnique.mockImplementation(async ({ where }: any) =>
        where.email === 'juan@example.com'
          ? { user_id: 1, email: 'juan@example.com', password_hash: hash, role: { role_name: 'customer' } }
          : null,
      );
      const wrong = await http().post('/api/auth/login').send({ email: 'juan@example.com', password: 'wrong-pass' }).expect(401);
      const unknown = await http().post('/api/auth/login').send({ email: 'nobody@example.com', password: 'secret123' }).expect(401);
      expect(wrong.body).toEqual({ message: 'Invalid credentials', error: 'Unauthorized', statusCode: 401 });
      expect(unknown.body).toEqual(wrong.body);
    });

    it('a customer cannot make themselves admin (403)', async () => {
      await http()
        .put('/api/users/1')
        .set('Authorization', `Bearer ${customerToken}`)
        .send({ role_id: 2 })
        .expect(403);
    });
  });

  describe('trips and pricing', () => {
    it('GET /api/trips returns the documented view with numbers and available seats', async () => {
      prisma.trip.findMany.mockResolvedValue([
        {
          trip_id: 1, route_id: 1, vehicle_id: 1, trip_status_id: 2,
          departure_time: new Date('2026-11-30T22:30:00.000Z'), arrival_time: new Date('2026-11-30T23:05:00.000Z'),
          route: {
            route_id: 1, origin: 'Langihan Terminal', destination: 'Bancasi Airport',
            fares: [
              { seat_type: { type_name: 'Normal' }, base_fare: D('80.00') },
              { seat_type: { type_name: 'VIP' }, base_fare: D('120.00') },
            ],
          },
          vehicle: { vehicle_type: 'Airport Van', plate_number: 'ABC 1234', operator: { operator_name: 'Butuan Airport Shuttle' }, _count: { seats: 10 } },
          trip_status: { status_name: 'On time' },
          _count: { bookings: 3 },
        },
      ]);
      const res = await http().get('/api/trips').expect(200);
      expect(res.body[0]).toMatchObject({
        trip_id: 1, operator: 'Butuan Airport Shuttle', trip_status: 'On time',
        total_seats: 10, available_seats: 7,
        fares: [{ seat_type: 'Normal', base_fare: 80 }, { seat_type: 'VIP', base_fare: 120 }],
      });
      expect(typeof res.body[0].fares[0].base_fare).toBe('number');
    });

    it('GET /api/trips/:id/seats shows price and availability', async () => {
      prisma.trip.findUnique.mockResolvedValue({ trip_id: 1, route_id: 1, vehicle_id: 1 });
      prisma.seat.findMany.mockResolvedValue([
        { seat_id: 1, seat_number: 'A1', seat_type_id: 4, seat_type: { type_name: 'VIP' } },
        { seat_id: 2, seat_number: 'A2', seat_type_id: 1, seat_type: { type_name: 'Normal' } },
      ]);
      prisma.fare.findMany.mockResolvedValue([
        { seat_type_id: 1, base_fare: D('80.00') },
        { seat_type_id: 4, base_fare: D('120.00') },
      ]);
      prisma.booking.findMany.mockResolvedValue([{ seat_id: 1 }]);
      const res = await http().get('/api/trips/1/seats').expect(200);
      expect(res.body).toEqual([
        { seat_id: 1, seat_number: 'A1', seat_type: 'VIP', price: 120, is_available: false },
        { seat_id: 2, seat_number: 'A2', seat_type: 'Normal', price: 80, is_available: true },
      ]);
    });

    it('rejects a trip whose arrival is before its departure (400)', async () => {
      await http()
        .post('/api/trips')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ route_id: 1, vehicle_id: 1, trip_status_id: 2, departure_time: '2026-12-01T07:00:00+08:00', arrival_time: '2026-12-01T06:00:00+08:00' })
        .expect(400);
    });
  });

  describe('bookings', () => {
    const body = { user_id: 1, trip_id: 1, seat_id: 2, discount_id: 2, payment_method_id: 1 };

    function arrangeBookingMocks() {
      prisma.user.findUnique.mockResolvedValue({ user_id: 1 });
      prisma.trip.findUnique.mockResolvedValue({ trip_id: 1, route_id: 1, vehicle_id: 1, trip_status: { status_name: 'On time' } });
      prisma.seat.findUnique.mockResolvedValue({ seat_id: 2, vehicle_id: 1, seat_type_id: 1, seat_number: 'A2' });
      prisma.paymentMethod.findUnique.mockResolvedValue({ payment_method_id: 1 });
      prisma.fare.findUnique.mockResolvedValue({ base_fare: D('80.00') });
      prisma.fareDiscount.findUnique.mockResolvedValue({ discount_id: 2, discount_percent: D('20.00') });
      prisma.bookingStatus.findUnique.mockResolvedValue({ booking_status_id: 1 });
      prisma.paymentStatus.findUnique.mockResolvedValue({ payment_status_id: 1 });
      prisma.booking.findFirst.mockResolvedValue(null);
      prisma.booking.create.mockImplementation(async ({ data }: any) => ({
        booking_id: 1, user_id: data.user_id, trip_id: data.trip_id, seat_id: data.seat_id,
        booking_status_id: data.booking_status_id, discount_id: data.discount_id, created_at: new Date(),
        payment: { payment_id: 1, booking_id: 1, ...data.payment.create, paid_at: null },
      }));
    }

    it('creates the booking and its payment with the discounted amount (201)', async () => {
      arrangeBookingMocks();
      const res = await http().post('/api/bookings').set('Authorization', `Bearer ${customerToken}`).send(body).expect(201);
      expect(res.body).toMatchObject({ booking_id: 1, booking_status_id: 1, discount_id: 2 });
      expect(res.body.payment).toMatchObject({ payment_status_id: 1, payment_method_id: 1, amount: 64, paid_at: null });
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), { isolationLevel: 'Serializable' });
    });

    it('rejects a seat that is already booked (409)', async () => {
      arrangeBookingMocks();
      prisma.booking.findFirst.mockResolvedValue({ booking_id: 7 });
      const res = await http().post('/api/bookings').set('Authorization', `Bearer ${customerToken}`).send(body).expect(409);
      expect(res.body.message).toBe('Seat A2 is already booked on this trip');
      expect(prisma.booking.create).not.toHaveBeenCalled();
    });

    it("rejects booking for someone else's account (403)", async () => {
      arrangeBookingMocks();
      await http().post('/api/bookings').set('Authorization', `Bearer ${customerToken}`).send({ ...body, user_id: 5 }).expect(403);
    });

    it('rejects a seat that belongs to another vehicle (409)', async () => {
      arrangeBookingMocks();
      prisma.seat.findUnique.mockResolvedValue({ seat_id: 2, vehicle_id: 9, seat_type_id: 1, seat_number: 'A2' });
      await http().post('/api/bookings').set('Authorization', `Bearer ${customerToken}`).send(body).expect(409);
    });

    it('rejects a trip that already departed (409)', async () => {
      arrangeBookingMocks();
      prisma.trip.findUnique.mockResolvedValue({ trip_id: 1, route_id: 1, vehicle_id: 1, trip_status: { status_name: 'Departed' } });
      await http().post('/api/bookings').set('Authorization', `Bearer ${customerToken}`).send(body).expect(409);
    });

    it('rejects a booking when the route has no fare for the seat type (409)', async () => {
      arrangeBookingMocks();
      prisma.fare.findUnique.mockResolvedValue(null);
      await http().post('/api/bookings').set('Authorization', `Bearer ${customerToken}`).send(body).expect(409);
    });

    it("a customer cannot read another customer's booking (403)", async () => {
      prisma.booking.findUnique.mockResolvedValue({ booking_id: 3, user_id: 42 });
      await http().get('/api/bookings/3').set('Authorization', `Bearer ${customerToken}`).expect(403);
    });

    it('a customer can only cancel, not confirm (403)', async () => {
      prisma.booking.findUnique.mockResolvedValue({ booking_id: 3, user_id: 1, trip_id: 1, seat_id: 2, booking_status: { status_name: 'Pending' } });
      prisma.bookingStatus.findUnique.mockResolvedValue({ booking_status_id: 2, status_name: 'Confirmed' });
      await http().put('/api/bookings/3').set('Authorization', `Bearer ${customerToken}`).send({ booking_status_id: 2 }).expect(403);
    });

    it('a customer can cancel their own booking (200)', async () => {
      prisma.booking.findUnique.mockResolvedValue({ booking_id: 3, user_id: 1, trip_id: 1, seat_id: 2, booking_status: { status_name: 'Pending' } });
      prisma.bookingStatus.findUnique.mockResolvedValue({ booking_status_id: 3, status_name: 'Cancelled' });
      prisma.booking.update.mockResolvedValue({ booking_id: 3, booking_status_id: 3 });
      await http().put('/api/bookings/3').set('Authorization', `Bearer ${customerToken}`).send({ booking_status_id: 3 }).expect(200);
    });

    it('a paid booking cannot be deleted (409)', async () => {
      prisma.booking.findUnique.mockResolvedValue({
        booking_id: 3, user_id: 1, payment: { payment_id: 5, payment_status: { status_name: 'Paid' } },
      });
      await http().delete('/api/bookings/3').set('Authorization', `Bearer ${customerToken}`).expect(409);
    });
  });

  describe('payments', () => {
    const payment = (statusName: string) => ({
      payment_id: 5, booking_id: 3, payment_method_id: 1, payment_status_id: 1, amount: D('64.00'),
      booking: { booking_id: 3, user_id: 1 }, payment_method: {}, payment_status: { status_name: statusName },
    });

    it('a customer cannot mark their own payment as paid (403)', async () => {
      prisma.payment.findUnique.mockResolvedValue(payment('Unpaid'));
      await http().put('/api/payments/5').set('Authorization', `Bearer ${customerToken}`).send({ payment_status_id: 2 }).expect(403);
    });

    it('an admin marks a payment as paid and paid_at is saved (200)', async () => {
      prisma.payment.findUnique.mockResolvedValue(payment('Unpaid'));
      prisma.paymentStatus.findUnique.mockResolvedValue({ payment_status_id: 2, status_name: 'Paid' });
      prisma.payment.update.mockImplementation(async ({ data }: any) => ({ ...payment('Paid'), ...data }));
      const res = await http().put('/api/payments/5').set('Authorization', `Bearer ${adminToken}`).send({ payment_status_id: 2 }).expect(200);
      expect(prisma.payment.update.mock.calls[0][0].data.paid_at).toBeInstanceOf(Date);
      expect(res.body.amount).toBe(64);
    });
  });

  describe('reference tables', () => {
    it('seat types are public to read', async () => {
      prisma.seatType.findMany.mockResolvedValue([{ seat_type_id: 1, type_name: 'Normal' }]);
      await http().get('/api/reference/seat-types').expect(200);
    });

    it('roles need a login and an admin', async () => {
      prisma.role.findMany.mockResolvedValue([{ role_id: 1, role_name: 'customer' }]);
      await http().get('/api/reference/roles').expect(401);
      await http().get('/api/reference/roles').set('Authorization', `Bearer ${customerToken}`).expect(403);
      await http().get('/api/reference/roles').set('Authorization', `Bearer ${adminToken}`).expect(200);
    });

    it('an unknown table is 404 and a bad body is 400', async () => {
      await http().get('/api/reference/colors').expect(404);
      await http()
        .post('/api/reference/discounts')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ discount_name: 'Promo', discount_percent: 150 })
        .expect(400);
    });

    it('values used by the system are protected (409)', async () => {
      prisma.role.findUnique.mockResolvedValue({ role_id: 1, role_name: 'customer' });
      await http().delete('/api/reference/roles/1').set('Authorization', `Bearer ${adminToken}`).expect(409);
    });
  });

  describe('database errors', () => {
    it('deleting a record that is in use gives 409 (P2003)', async () => {
      prisma.operator.delete.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('FK failed', { code: 'P2003', clientVersion: '6.16.3' }),
      );
      const res = await http().delete('/api/operators/1').set('Authorization', `Bearer ${adminToken}`).expect(409);
      expect(res.body.statusCode).toBe(409);
    });

    it('a duplicate unique value gives 409 (P2002)', async () => {
      prisma.operator.create.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Unique', { code: 'P2002', clientVersion: '6.16.3', meta: { target: ['operator_name'] } }),
      );
      const res = await http().post('/api/operators').set('Authorization', `Bearer ${adminToken}`).send({ operator_name: 'X' }).expect(409);
      expect(res.body.message).toContain('operator_name');
    });

    it('a missing record gives 404 (P2025)', async () => {
      prisma.operator.update.mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Not found', { code: 'P2025', clientVersion: '6.16.3' }),
      );
      await http().put('/api/operators/99').set('Authorization', `Bearer ${adminToken}`).send({ operator_name: 'Y' }).expect(404);
    });

    it('a non-numeric id gives 400', async () => {
      await http().get('/api/trips/abc').expect(400);
    });
  });
});
