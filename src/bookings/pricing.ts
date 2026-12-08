import { Prisma } from '@prisma/client';

/**
 * price = base_fare x (1 - discount_percent / 100), rounded to 2 decimals.
 * Example: 80 with a 20 percent discount is 64.00.
 */
export function computeAmount(baseFare: Prisma.Decimal.Value, discountPercent: Prisma.Decimal.Value): Prisma.Decimal {
  const factor = new Prisma.Decimal(100).minus(discountPercent).div(100);
  return new Prisma.Decimal(baseFare).mul(factor).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}
