import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import type { AuthUser, JWTPayload } from "@/types";

const DEV_FALLBACK_JWT_SECRET =
  "development-secret-key-for-jwt-tokens-32chars";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("JWT_SECRET environment variable must be set in production");
    }
    return new TextEncoder().encode(DEV_FALLBACK_JWT_SECRET);
  }
  return new TextEncoder().encode(secret);
}
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || "7d";

// Cookie configuration
const COOKIE_NAME = "auth_token";
const COOKIE_OPTIONS = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 7, // 7 days
};

/**
 * Generate a JWT token for a user
 */
export async function generateToken(user: AuthUser): Promise<string> {
  const token = await new SignJWT({
    userId: user.id,
    email: user.email,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(JWT_EXPIRES_IN)
    .sign(getJwtSecret());

  return token;
}

/**
 * Verify and decode a JWT token
 */
export async function verifyToken(token: string): Promise<JWTPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    return payload as unknown as JWTPayload;
  } catch {
    return null;
  }
}

/**
 * Set the auth token cookie
 */
export async function setAuthCookie(token: string): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, COOKIE_OPTIONS);
}

/**
 * Get the auth token from cookies
 */
export async function getAuthCookie(): Promise<string | null> {
  const cookieStore = await cookies();
  const cookie = cookieStore.get(COOKIE_NAME);
  return cookie?.value || null;
}

/**
 * Remove the auth token cookie
 */
export async function removeAuthCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

/**
 * Extract a Bearer token from an Authorization header value
 */
export function extractBearerToken(authHeader: string | null): string | null {
  if (!authHeader) return null;
  const match = authHeader.trim().match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : null;
}

/**
 * Constant-time check for the configured API Bearer token (e.g. MUSE_API_TOKEN)
 */
export function isValidApiToken(
  received: string | null,
  expected: string | null | undefined = process.env.MUSE_API_TOKEN
): boolean {
  if (!expected || !received) return false;
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(received, "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Get the Bearer token from the Authorization header
 */
export async function getBearerToken(): Promise<string | null> {
  const headerStore = await headers();
  return extractBearerToken(headerStore.get("authorization"));
}

/**
 * Resolve the configured user for Bearer API token authentication
 */
async function resolveApiTokenUser(): Promise<JWTPayload | null> {
  const email = process.env.MUSE_USER_EMAIL?.trim().toLowerCase();
  if (!email) return null;

  const [{ db, users }, { eq }] = await Promise.all([
    import("@/db"),
    import("drizzle-orm"),
  ]);

  const user = await db.query.users.findFirst({
    where: eq(users.email, email),
    columns: {
      id: true,
      email: true,
    },
  });

  if (!user) return null;

  const now = Math.floor(Date.now() / 1000);
  return {
    userId: user.id,
    email: user.email,
    iat: now,
    exp: now + 3600,
  };
}

/**
 * Get the current authenticated user from the auth cookie or Bearer API token
 */
export async function getCurrentUser(): Promise<JWTPayload | null> {
  const token = await getAuthCookie();
  if (token) {
    const cookieUser = await verifyToken(token);
    if (cookieUser) return cookieUser;
  }

  const bearerToken = await getBearerToken();
  if (bearerToken && isValidApiToken(bearerToken)) {
    return resolveApiTokenUser();
  }

  return null;
}

/**
 * Hash a password using bcrypt
 */
export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

/**
 * Verify a password against a hash
 */
export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

/**
 * Check if a user is authenticated (for use in API routes)
 */
export async function requireAuth(): Promise<JWTPayload> {
  const user = await getCurrentUser();
  if (!user) {
    throw new Error("Unauthorized");
  }
  return user;
}

