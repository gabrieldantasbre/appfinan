import { Buffer } from "node:buffer";
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { MAX_PASSWORD_LENGTH, normalizeEmail, validNewPassword } from "../src/lib/auth-validation.ts";

const deriveKey = promisify(scrypt);
const scryptOptions = { N: 32768, r: 8, p: 3, maxmem: 48 * 1024 * 1024 };
const cookieName = "finan_session";
const hour = 60 * 60 * 1000;
const maxBodyBytes = 4096;
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;
const routes = { register: "POST", login: "POST", session: "GET", logout: "POST", recover: "POST", "delete-account": "POST" };
const digest = (value) => createHash("sha256").update(value).digest("hex");
const newSecret = () => randomBytes(32).toString("base64url");

function error(status, code) {
  return Object.assign(new Error(code), { status, code });
}

function reply(response, status, body) {
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff" });
  response.end(JSON.stringify(body));
}

function readBody(request) {
  if (request.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json") {
    request.resume();
    throw error(415, "JSON_REQUIRED");
  }
  const length = Number(request.headers["content-length"]);
  if (Number.isFinite(length) && length > maxBodyBytes) {
    request.resume();
    throw error(413, "INPUT_TOO_LARGE");
  }
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    request.on("error", reject);
    request.on("close", () => { if (!request.complete) reject(error(400, "BAD_INPUT")); });
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > maxBodyBytes) reject(error(413, "INPUT_TOO_LARGE"));
      else chunks.push(chunk);
    });
    request.on("end", () => {
      if (size > maxBodyBytes) return;
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!body || typeof body !== "object" || Array.isArray(body)) throw Error();
        resolve(body);
      } catch {
        reject(error(400, "BAD_INPUT"));
      }
    });
  });
}

function makeLimiter(now, windowMs, limit, maxBuckets) {
  const buckets = new Map();
  let cleanAfter = 0;
  return (key) => {
    const time = now();
    if (time >= cleanAfter) {
      for (const [entryKey, bucket] of buckets) {
        if (bucket.expires <= time) buckets.delete(entryKey);
      }
      cleanAfter = time + windowMs;
    }
    let bucket = buckets.get(key);
    if (!bucket || bucket.expires <= time) {
      if (buckets.size >= maxBuckets && !bucket) throw error(429, "RATE_LIMITED");
      bucket = { count: 0, expires: time + windowMs };
      buckets.set(key, bucket);
    }
    if (bucket.count >= limit) throw error(429, "RATE_LIMITED");
    bucket.count += 1;
  };
}

function requestToken(request, native) {
  if (native) return /^Bearer ([A-Za-z0-9_-]{43})$/.exec(request.headers.authorization ?? "")?.[1];
  const cookie = request.headers.cookie?.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${cookieName}=`));
  const token = cookie?.slice(cookieName.length + 1);
  return tokenPattern.test(token ?? "") ? token : undefined;
}

function sessionCookie(token, maxAge, secure) {
  return `${cookieName}=${token}; Path=/api/auth; HttpOnly; SameSite=Strict${secure ? "; Secure" : ""}${maxAge === undefined ? "" : `; Max-Age=${maxAge}`}`;
}

function openStore(databasePath) {
  const db = new DatabaseSync(databasePath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      recovery_hash TEXT NOT NULL
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL
    ) STRICT;
    CREATE INDEX IF NOT EXISTS sessions_by_user ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS sessions_by_expiry ON sessions(expires_at);
  `);
  const getUser = db.prepare("SELECT * FROM users WHERE email = ?");
  const register = db.prepare("INSERT OR IGNORE INTO users VALUES (?, ?, ?, ?, ?)");
  const tokenLookup = db.prepare(`
    SELECT users.id, users.email, sessions.expires_at AS expiresAt
    FROM sessions JOIN users ON users.id = sessions.user_id
    WHERE sessions.token_hash = ? AND sessions.expires_at > ?
  `);
  const createSession = db.prepare(`
    INSERT INTO sessions (token_hash, user_id, expires_at)
    SELECT ?, id, ? FROM users WHERE id = ? AND password_hash = ?
  `);
  const revoke = db.prepare("DELETE FROM sessions WHERE token_hash = ?");
  const expired = db.prepare("DELETE FROM sessions WHERE expires_at <= ?");
  const reset = db.prepare("UPDATE users SET salt = ?, password_hash = ?, recovery_hash = ? WHERE id = ? AND recovery_hash = ?");
  const revokeUser = db.prepare("DELETE FROM sessions WHERE user_id = ?");
  const deleteUser = db.prepare(`
    DELETE FROM users WHERE id = ? AND password_hash = ? AND EXISTS (
      SELECT 1 FROM sessions WHERE token_hash = ? AND user_id = users.id AND expires_at > ?
    )
  `);
  return { db, getUser, register, tokenLookup, createSession, revoke, expired, reset, revokeUser, deleteUser };
}

export function createFinanAuthServer({ databasePath, allowedOrigins, secureCookies = true, railwayProxy = false, now = Date.now }) {
  const store = openStore(databasePath);
  const origins = new Set(allowedOrigins);
  const ipLimit = makeLimiter(now, 60_000, 100, 4096);
  const accountLimit = makeLimiter(now, 60_000, 10, 4096);
  const dummySalt = randomBytes(16).toString("hex");
  const dummyHash = randomBytes(64);
  let derivations = 0;

  async function passwordHash(password, salt) {
    if (derivations >= 4) throw error(429, "RATE_LIMITED");
    derivations++;
    try { return await deriveKey(password, salt, 64, scryptOptions); }
    finally { derivations--; }
  }

  const server = createServer({ requestTimeout: 12_000, headersTimeout: 10_000, maxHeaderSize: 8192 }, async (request, response) => {
    try {
      if (request.url === "/health" && request.method === "GET") {
        reply(response, 200, { ok: true });
        return;
      }
      const route = request.url?.match(/^\/api\/auth\/([\w-]+)$/)?.[1];
      if (!route || !Object.hasOwn(routes, route)) throw error(404, "NOT_FOUND");
      const origin = request.headers.origin;
      const native = request.headers["x-finan-client"] === "native";
      if (origin) {
        response.setHeader("Vary", "Origin");
        if (!origins.has(origin) || native) throw error(403, "ORIGIN_DENIED");
        response.setHeader("Access-Control-Allow-Origin", origin);
        response.setHeader("Access-Control-Allow-Credentials", "true");
      }
      if (request.method === "OPTIONS") {
        if (!origin || request.headers["access-control-request-method"] !== routes[route]) throw error(403, "ORIGIN_DENIED");
        const headers = (request.headers["access-control-request-headers"] ?? "").split(",").map((header) => header.trim().toLowerCase());
        if (headers.some((header) => header && header !== "content-type")) throw error(403, "ORIGIN_DENIED");
        response.writeHead(204, { "Access-Control-Allow-Methods": routes[route], "Access-Control-Allow-Headers": "Content-Type" }).end();
        return;
      }
      if (request.method !== routes[route]) throw error(405, "METHOD_NOT_ALLOWED");
      if (!native && !origin && request.method === "POST") throw error(403, "ORIGIN_REQUIRED");
      // Railway's public edge sets X-Real-IP to the client's address.
      const proxyIp = railwayProxy ? request.headers["x-real-ip"] : undefined;
      ipLimit(typeof proxyIp === "string" && isIP(proxyIp) ? proxyIp : request.socket.remoteAddress ?? "unknown");
      const time = now();
      const token = requestToken(request, native);
      if (route === "session") {
        const user = token && store.tokenLookup.get(digest(token), time);
        if (!user) throw error(401, "SESSION_REQUIRED");
        reply(response, 200, { user: { id: user.id, email: user.email }, expiresAt: user.expiresAt });
        return;
      }
      const body = await readBody(request);
      if (route === "logout") {
        if (token) store.revoke.run(digest(token));
        if (!native) response.setHeader("Set-Cookie", sessionCookie("", 0, secureCookies));
        reply(response, 200, { ok: true });
        return;
      }
      if (route === "delete-account") {
        const tokenHash = token && digest(token);
        const session = tokenHash && store.tokenLookup.get(tokenHash, time);
        if (!session) throw error(401, "SESSION_REQUIRED");
        const { password } = body;
        if (typeof password !== "string" || !password.length || password.length > MAX_PASSWORD_LENGTH)
          throw error(400, "BAD_INPUT");
        accountLimit(`delete:${session.id}`);
        const user = store.getUser.get(session.email);
        const hash = await passwordHash(password, user.salt);
        if (!timingSafeEqual(hash, Buffer.from(user.password_hash, "hex"))) throw error(401, "INVALID_DELETE_PASSWORD");
        if (!store.deleteUser.run(user.id, user.password_hash, tokenHash, now()).changes)
          throw error(401, "SESSION_REQUIRED");
        if (!native) response.setHeader("Set-Cookie", sessionCookie("", 0, secureCookies));
        reply(response, 200, { ok: true });
        return;
      }
      const email = typeof body.email === "string" ? normalizeEmail(body.email) : null;
      const { password } = body;
      const accepted = route === "login"
        ? typeof password === "string" && password.length > 0 && password.length <= MAX_PASSWORD_LENGTH
        : typeof password === "string" && validNewPassword(password);
      if (!email || !accepted || (route === "login" && typeof body.remember !== "boolean")) throw error(400, "BAD_INPUT");
      accountLimit(`${route}:${digest(email)}`);

      if (route === "register") {
        const salt = randomBytes(16).toString("hex");
        const hash = await passwordHash(password, salt);
        const recoveryCode = newSecret();
        const result = store.register.run(randomUUID(), email, salt, hash.toString("hex"), digest(recoveryCode));
        if (!result.changes) throw error(409, "REGISTRATION_UNAVAILABLE");
        reply(response, 201, { recoveryCode });
        return;
      }
      const user = store.getUser.get(email);
      if (route === "recover") {
        const code = typeof body.recoveryCode === "string" ? body.recoveryCode.trim() : "";
        const codeHash = tokenPattern.test(code) ? digest(code) : null;
        if (!user || !codeHash || !timingSafeEqual(Buffer.from(codeHash, "hex"), Buffer.from(user.recovery_hash, "hex"))) {
          throw error(401, "INVALID_RECOVERY");
        }
        const salt = randomBytes(16).toString("hex");
        const hash = await passwordHash(password, salt);
        const recoveryCode = newSecret();
        store.db.exec("BEGIN IMMEDIATE");
        try {
          const updated = store.reset.run(salt, hash.toString("hex"), digest(recoveryCode), user.id, codeHash);
          if (!updated.changes) throw error(401, "INVALID_RECOVERY");
          store.revokeUser.run(user.id);
          store.db.exec("COMMIT");
        } catch (cause) {
          store.db.exec("ROLLBACK");
          throw cause;
        }
        reply(response, 200, { recoveryCode });
        return;
      }

      const hash = await passwordHash(password, user?.salt ?? dummySalt);
      const matches = timingSafeEqual(hash, user ? Buffer.from(user.password_hash, "hex") : dummyHash);
      if (!matches || !user) throw error(401, "INVALID_CREDENTIALS");
      const sessionToken = newSecret();
      const maxAge = (body.remember ? 30 * 24 : 12) * hour;
      const expiresAt = now() + maxAge;
      store.expired.run(now());
      const created = store.createSession.run(digest(sessionToken), expiresAt, user.id, user.password_hash);
      if (!created.changes) throw error(401, "INVALID_CREDENTIALS");
      if (token) store.revoke.run(digest(token));
      if (!native) response.setHeader("Set-Cookie", sessionCookie(sessionToken, body.remember ? maxAge / 1000 : undefined, secureCookies));
      reply(response, 200, { user: { id: user.id, email: user.email }, expiresAt, ...(native && { token: sessionToken }) });
    } catch (cause) {
      if (response.destroyed) return;
      request.resume();
      reply(response, cause.status ?? 500, { error: cause.status ? cause.code : "SERVER_UNAVAILABLE" });
    }
  });
  server.on("close", () => store.db.close());
  return server;
}
