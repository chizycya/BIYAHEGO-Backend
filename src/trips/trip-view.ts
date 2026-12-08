import { Prisma } from '@prisma/client';

/** Everything the frontend route cards need, loaded in one query. */
export const tripInclude = Prisma.validator<Prisma.TripInclude>()({
  route: { include: { fares: { include: { seat_type: true }, orderBy: { base_fare: 'asc' } } } },
  vehicle: { include: { operator: true, _count: { select: { seats: true } } } },
  trip_status: true,
  _count: { select: { bookings: { where: { booking_status: { status_name: { not: 'Cancelled' } } } } } },
});

export type TripRow = Prisma.TripGetPayload<{ include: typeof tripInclude }>;

/** Shapes a database trip into the response documented for GET /api/trips. */
export function toTripView(trip: TripRow) {
  const totalSeats = trip.vehicle._count.seats;
  const activeBookings = trip._count.bookings;
  return {
    trip_id: trip.trip_id,
    route: { route_id: trip.route.route_id, origin: trip.route.origin, destination: trip.route.destination },
    operator: trip.vehicle.operator.operator_name,
    vehicle_type: trip.vehicle.vehicle_type,
    plate_number: trip.vehicle.plate_number,
    trip_status: trip.trip_status.status_name,
    departure_time: trip.departure_time,
    arrival_time: trip.arrival_time,
    fares: trip.route.fares.map((fare) => ({ seat_type: fare.seat_type.type_name, base_fare: fare.base_fare })),
    total_seats: totalSeats,
    available_seats: Math.max(totalSeats - activeBookings, 0),
  };
}
