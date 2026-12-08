import { NotFoundException } from '@nestjs/common';

/** Returns the value, or throws 404 when the record does not exist. */
export function assertFound<T>(value: T | null | undefined, label: string, id?: number | string): T {
  if (value === null || value === undefined) {
    throw new NotFoundException(id === undefined ? `${label} not found` : `${label} ${id} not found`);
  }
  return value;
}
