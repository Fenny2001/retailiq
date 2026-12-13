// RetailIQ auth: scrypt password hashing + HMAC-signed tokens (Node crypto only).
// Demo account is seeded for evaluation; it is clearly a demo, not a real user.
import crypto from "node:crypto";
import { findUserByEmail, createUser, findUserById } from "./db.js";

export const DEMO_USER = {
  name: "Demo Store Owner",
  email: "demo@retailiq.app",
  password: "demo1234",
  store_name: "Demo Corner Store",
};

const SECRET = process.env.AUTH_SECRET || "retailiq-dev-secret-change-me";
if (!process.env.AUTH_SECRET) {
  console.warn("AUTH_SECRET not set — using dev fallback secret. Set AUTH_SECRET in production.");
}
const TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || !stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

function b64url(buf) {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function b64urlDecode(str) {
  return Buffer.from(str.replace(/-/g, "+").replace(/_/g, "/"), "base64");
}

export function signToken(user) {
  const payload = { sub: user.id, email: user.email, exp: Date.now() + TOKEN_TTL_MS };
  const body = b64url(JSON.stringify(payload));
  const sig = b64url(crypto.createHmac("sha256", SECRET).update(body).digest());
  return `${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  const expected = b64url(crypto.createHmac("sha256", SECRET).update(body).digest());
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(b64urlDecode(body).toString("utf8"));
    if (!payload.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

export function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, storeName: u.store_name || null };
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function signup({ name, email, password, storeName }) {
  name = typeof name === "string" ? name.trim() : "";
  email = typeof email === "string" ? email.trim().toLowerCase() : "";
  storeName = typeof storeName === "string" ? storeName.trim() : "";
  if (!name) return { status: 400, error: "Name is required." };
  if (!EMAIL_RE.test(email)) return { status: 400, error: "Enter a valid email address." };
  if (typeof password !== "string" || password.length < 8) {
    return { status: 400, error: "Password must be at least 8 characters." };
  }
  const existing = await findUserByEmail(email);
  if (existing) return { status: 409, error: "An account with this email already exists. Try logging in." };
  const user = await createUser({
    name, email, store_name: storeName || null, password_hash: hashPassword(password),
  });
  return { status: 201, user: publicUser(user), token: signToken(user) };
}

export async function login({ email, password }) {
  email = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(email) || typeof password !== "string" || !password) {
    return { status: 400, error: "Enter your email and password." };
  }
  const user = await findUserByEmail(email);
  if (!user || !verifyPassword(password, user.password_hash)) {
    return { status: 401, error: "Incorrect email or password." };
  }
  return { status: 200, user: publicUser(user), token: signToken(user) };
}

export async function me(token) {
  const payload = verifyToken(token);
  if (!payload) return { status: 401, error: "Session expired. Please log in again." };
  const user = await findUserById(payload.sub);
  if (!user) return { status: 401, error: "Session expired. Please log in again." };
  return { status: 200, user: publicUser(user) };
}

/** Seed the clearly-labelled demo account if it does not exist yet. */
export async function ensureDemoUser() {
  const existing = await findUserByEmail(DEMO_USER.email);
  if (existing) return { seeded: false };
  await createUser({
    name: DEMO_USER.name,
    email: DEMO_USER.email,
    store_name: DEMO_USER.store_name,
    password_hash: hashPassword(DEMO_USER.password),
  });
  return { seeded: true };
}
