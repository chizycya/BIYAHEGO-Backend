/**
 * The seven lookup tables, served by one set of routes: /api/reference/:name
 * "protectedNames" are values the code relies on, so they cannot be edited or deleted.
 */
export type ReferenceDelegate =
  | 'role'
  | 'seatType'
  | 'fareDiscount'
  | 'tripStatus'
  | 'bookingStatus'
  | 'paymentMethod'
  | 'paymentStatus';

export interface ReferenceConfig {
  delegate: ReferenceDelegate;
  idField: string;
  nameField: string;
  percentField?: string;
  adminOnlyRead?: boolean;
  protectedNames: string[];
}

export const REFERENCE_TABLES: Record<string, ReferenceConfig> = {
  roles: {
    delegate: 'role',
    idField: 'role_id',
    nameField: 'role_name',
    adminOnlyRead: true,
    protectedNames: ['customer', 'admin'],
  },
  'seat-types': { delegate: 'seatType', idField: 'seat_type_id', nameField: 'type_name', protectedNames: [] },
  discounts: {
    delegate: 'fareDiscount',
    idField: 'discount_id',
    nameField: 'discount_name',
    percentField: 'discount_percent',
    protectedNames: ['None'],
  },
  'trip-statuses': {
    delegate: 'tripStatus',
    idField: 'trip_status_id',
    nameField: 'status_name',
    protectedNames: ['Departed', 'Cancelled'],
  },
  'booking-statuses': {
    delegate: 'bookingStatus',
    idField: 'booking_status_id',
    nameField: 'status_name',
    protectedNames: ['Pending', 'Confirmed', 'Cancelled'],
  },
  'payment-methods': {
    delegate: 'paymentMethod',
    idField: 'payment_method_id',
    nameField: 'method_name',
    protectedNames: [],
  },
  'payment-statuses': {
    delegate: 'paymentStatus',
    idField: 'payment_status_id',
    nameField: 'status_name',
    protectedNames: ['Unpaid', 'Paid', 'Refunded'],
  },
};
