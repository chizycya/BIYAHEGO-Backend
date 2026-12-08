/**
 * OPTIONAL demo data taken from the frontend sample file (public/mock-api/routes.json):
 * 4 operators, 4 vehicles with seats, 4 routes, fares and 4 trips for tomorrow.
 * Run it AFTER the normal seed:  npm run seed:demo
 * Safe to run many times.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const DEMO = [
  { operator: 'Butuan Airport Shuttle', vehicle: 'Airport Van', plate: 'DEMO-101', seats: 10, origin: 'Langihan Terminal', destination: 'Bancasi Airport', fare: 80, departure: '06:30', arrival: '07:05', status: 'On time' },
  { operator: 'Butuan City Loop', vehicle: 'Modern Jeepney', plate: 'DEMO-204', seats: 18, origin: 'Robinsons Butuan', destination: 'Caraga State University', fare: 25, departure: '07:15', arrival: '07:55', status: 'Boarding' },
  { operator: 'Agusan Coastal Transit', vehicle: 'Air-conditioned Bus', plate: 'DEMO-318', seats: 24, origin: 'Butuan Integrated Bus Terminal', destination: 'Nasipit Port', fare: 95, departure: '08:30', arrival: '09:25', status: 'On time' },
  { operator: 'Masao Libertad Line', vehicle: 'Multicab', plate: 'DEMO-412', seats: 12, origin: 'Libertad Public Market', destination: 'Masao Port', fare: 35, departure: '09:10', arrival: '09:45', status: 'On time' },
];

/** Tomorrow's date in Philippine time (UTC+8), as YYYY-MM-DD. */
function tomorrowInManila() {
  const manilaNow = new Date(Date.now() + 8 * 60 * 60 * 1000);
  manilaNow.setUTCDate(manilaNow.getUTCDate() + 1);
  return manilaNow.toISOString().slice(0, 10);
}

/** Seat labels: A1, A2, B1, B2, ... */
function seatLabel(index) {
  return String.fromCharCode(65 + Math.floor(index / 2)) + ((index % 2) + 1);
}

async function main() {
  const normal = await prisma.seatType.findUnique({ where: { type_name: 'Normal' } });
  const vip = await prisma.seatType.findUnique({ where: { type_name: 'VIP' } });
  if (!normal || !vip) throw new Error('Run "npx prisma db seed" first.');
  const date = tomorrowInManila();

  for (const item of DEMO) {
    const operator = await prisma.operator.upsert({
      where: { operator_name: item.operator },
      update: {},
      create: { operator_name: item.operator },
    });
    const vehicle = await prisma.vehicle.upsert({
      where: { plate_number: item.plate },
      update: {},
      create: { operator_id: operator.operator_id, plate_number: item.plate, vehicle_type: item.vehicle },
    });

    // The first two seats are VIP, the rest are Normal.
    for (let i = 0; i < item.seats; i++) {
      const seat_number = seatLabel(i);
      await prisma.seat.upsert({
        where: { vehicle_id_seat_number: { vehicle_id: vehicle.vehicle_id, seat_number } },
        update: {},
        create: { vehicle_id: vehicle.vehicle_id, seat_number, seat_type_id: i < 2 ? vip.seat_type_id : normal.seat_type_id },
      });
    }

    const route = await prisma.route.upsert({
      where: { origin_destination: { origin: item.origin, destination: item.destination } },
      update: {},
      create: { origin: item.origin, destination: item.destination },
    });
    const fares = [
      [normal, item.fare],
      [vip, Math.round(item.fare * 1.5)],
    ];
    for (const [seatType, base_fare] of fares) {
      await prisma.fare.upsert({
        where: { route_id_seat_type_id: { route_id: route.route_id, seat_type_id: seatType.seat_type_id } },
        update: {},
        create: { route_id: route.route_id, seat_type_id: seatType.seat_type_id, base_fare },
      });
    }

    const status = await prisma.tripStatus.findUnique({ where: { status_name: item.status } });
    const departure_time = new Date(`${date}T${item.departure}:00+08:00`);
    const arrival_time = new Date(`${date}T${item.arrival}:00+08:00`);
    const existing = await prisma.trip.findFirst({
      where: { route_id: route.route_id, vehicle_id: vehicle.vehicle_id, departure_time },
    });
    if (!existing) {
      await prisma.trip.create({
        data: { route_id: route.route_id, vehicle_id: vehicle.vehicle_id, trip_status_id: status.trip_status_id, departure_time, arrival_time },
      });
    }
  }
  console.log(`Demo data ready: ${DEMO.length} routes with trips on ${date}.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
