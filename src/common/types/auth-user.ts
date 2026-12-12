export type RoleName = 'customer' | 'admin' | 'driver';

/** The logged-in user, taken from the verified JWT. */
export interface AuthUser {
  user_id: number;
  email: string;
  role: RoleName;
}
