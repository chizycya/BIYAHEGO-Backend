/**
 * Seeds the data the system cannot work without:
 *   - the lookup tables (roles, seat types, discounts, statuses, payment methods)
 *   - one admin account
 * Run it with:  npx prisma db seed
 * It is safe to run many times: existing rows are kept.
 */
require('dotenv/config');
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcrypt');

const prisma = new PrismaClient();

async function seedReferenceData() {
  const simple = [
   ['role', 'role_name', ['customer', 'admin', 'driver']],
    ['seatType', 'type_name', ['Normal', 'Economy', 'Business', 'VIP']],
   ['tripStatus', 'status_name', ['Waiting', 'Boarding', 'On time', 'Departed', 'Completed', 'Cancelled']],
    ['bookingStatus', 'status_name', ['Pending', 'Confirmed', 'Boarded', 'Passenger no-show', 'Cancelled', 'Refunded', 'Expired']],
    ['paymentMethod', 'method_name', ['Cash', 'E-wallet', 'Bank transfer']],
    ['paymentStatus', 'status_name', ['Unpaid', 'Paid', 'Refunded']],
  ];
  for (const [model, field, names] of simple) {
    for (const name of names) {
      await prisma[model].upsert({ where: { [field]: name }, update: {}, create: { [field]: name } });
    }
  }

  // The percentages are examples. The admin can change them later with PUT /api/reference/discounts/:id
  const discounts = [
    { discount_name: 'None', discount_percent: 0 },
    { discount_name: 'Student', discount_percent: 20 },
    { discount_name: 'Senior Citizen', discount_percent: 20 },
    { discount_name: 'PWD', discount_percent: 20 },
  ];
  for (const discount of discounts) {
    await prisma.fareDiscount.upsert({
      where: { discount_name: discount.discount_name },
      update: {},
      create: discount,
    });
  }
}

async function seedAdmin() {
  const email = (process.env.SEED_ADMIN_EMAIL || 'admin@biyahego.local').trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || 'Admin12345';
  const role = await prisma.role.findUnique({ where: { role_name: 'admin' } });

  await prisma.user.upsert({
    where: { email },
    update: {},
    create: {
      role_id: role.role_id,
      full_name: 'BiyaheGo Admin',
      email,
      password_hash: await bcrypt.hash(password, 10),
    },
  });

  console.log(`Admin account ready: ${email}`);
  if (!process.env.SEED_ADMIN_PASSWORD) {
    console.warn('WARNING: the default admin password (Admin12345) is used. Set SEED_ADMIN_PASSWORD in .env for anything real.');
  }
}

async function main() {
  await seedReferenceData();
  console.log('Reference data seeded.');
  await seedAdmin();
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
