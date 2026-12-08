/** Reads the JWT secret from the environment (.env). The app refuses to start without it. */
export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length < 16) {
    throw new Error('JWT_SECRET is missing or too short. Set a long random value (16+ characters) in your .env file.');
  }
  return secret;
}
