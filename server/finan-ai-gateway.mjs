import { Buffer } from "node:buffer";
import { createHash, timingSafeEqual } from "node:crypto";
import { addAbortListener } from "node:events";
import { createServer } from "node:http";
import { isEducationReply } from "./finan-ai-provider.mjs";

const MAX_BODY_BYTES = 8 * 1024;
const MAX_MESSAGE_LENGTH = 1_200;
const MAX_CONFIGURED_USERS = 100;
const RATE_WINDOW_MS = 60_000;
const MAX_SIMULTANEOUS_REQUESTS = 8;
const CHAT_PATH = "/api/ai/chat";
const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);

export function readGatewayConfig(env) {
  if (env.FINAN_AI_ENABLED !== "true") return null;
  const host = env.FINAN_AI_HOST ?? "127.0.0.1";
  if (!LOOPBACK.has(host)) throw new Error("FINAN_AI_HOST precisa apontar para o loopback.");

  let users;
  try {
    users = JSON.parse(env.FINAN_AI_USERS_JSON);
  } catch {
    throw new Error("FINAN_AI_USERS_JSON deve conter um objeto JSON de usuários e hashes.");
  }
  if (!users || typeof users !== "object" || Array.isArray(users)) {
    throw new Error("FINAN_AI_USERS_JSON deve conter um objeto JSON de usuários e hashes.");
  }
  const entries = Object.entries(users);
  if (entries.length === 0 || entries.length > MAX_CONFIGURED_USERS) {
    throw new Error("FINAN_AI_USERS_JSON precisa conter entre 1 e 100 usuários.");
  }
  const tokenDigests = new Set();
  for (const [id, digest] of entries) {
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(id) || typeof digest !== "string" || !/^[0-9a-f]{64}$/.test(digest)) {
      throw new Error("FINAN_AI_USERS_JSON contém um identificador ou hash SHA-256 inválido.");
    }
    if (tokenDigests.has(digest)) throw new Error("Cada usuário do gateway precisa de um token distinto.");
    tokenDigests.add(digest);
  }
  const origins = (env.FINAN_AI_ORIGINS ?? "").split(",").map((value) => value.trim()).filter(Boolean);
  if (origins.some((origin) => !validOrigin(origin))) {
    throw new Error("FINAN_AI_ORIGINS deve conter origens HTTPS exatas ou origens HTTP locais.");
  }
  const apiKey = env.OPENAI_API_KEY?.trim();
  const model = env.FINAN_AI_MODEL?.trim();
  if (!apiKey || !model) throw new Error("Configure OPENAI_API_KEY e FINAN_AI_MODEL no servidor.");
  return {
    host,
    port: intSetting(env, "FINAN_AI_PORT", 8787, 1, 65535),
    rateLimit: intSetting(env, "FINAN_AI_RATE_LIMIT", 8, 1, 60),
    timeoutMs: intSetting(env, "FINAN_AI_TIMEOUT_MS", 15_000, 1_000, 30_000),
    maxOutputTokens: intSetting(env, "FINAN_AI_MAX_OUTPUT_TOKENS", 768, 256, 2048),
    origins,
    users,
    apiKey,
    model,
  };
}

function validOrigin(origin) {
  try {
    const url = new URL(origin);
    return url.origin === origin && (url.protocol === "https:" ||
      (url.protocol === "http:" && (LOOPBACK.has(url.hostname) || url.hostname === "[::1]")));
  } catch {
    return false;
  }
}

function intSetting(env, key, fallback, min, max) {
  const raw = env[key];
  if (raw === undefined) return fallback;
  const value = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${key} precisa ser um inteiro entre ${min} e ${max}.`);
  }
  return value;
}

export function createFinanAiGateway({ users, origins, rateLimit, timeoutMs, provider, now = Date.now }) {
  const identities = Object.values(users).map((hex) => ({
    digest: Buffer.from(hex, "hex"),
    windowEnds: 0,
    count: 0,
    busy: false,
  }));
  const allowedOrigins = new Set(origins);
  let requestsInProgress = 0;

  const server = createServer({
    headersTimeout: 5_000,
    requestTimeout: 10_000,
    connectionsCheckingInterval: 1_000,
    keepAliveTimeout: 2_000,
    maxHeaderSize: 8 * 1024,
  }, async (request, response) => {
    response.setHeader("Cache-Control", "no-store");
    response.setHeader("X-Content-Type-Options", "nosniff");
    response.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'");
    response.setHeader("Vary", "Origin");
    const origin = request.headers.origin;
    if (origin !== undefined) {
      if (!allowedOrigins.has(origin)) return failure(response, 403, "ORIGIN_DENIED");
      response.setHeader("Access-Control-Allow-Origin", origin);
    }
    if (request.url !== CHAT_PATH) return failure(response, 404, "NOT_FOUND");
    if (request.method === "OPTIONS" && origin !== undefined) {
      return preflight(request, response);
    }
    if (request.method !== "POST") {
      response.setHeader("Allow", "POST, OPTIONS");
      return failure(response, 405, "METHOD_NOT_ALLOWED");
    }

    const identity = authenticate(request.headers.authorization, identities);
    if (!identity) {
      response.setHeader("WWW-Authenticate", 'Bearer realm="Finan AI"');
      return failure(response, 401, "AUTH_REQUIRED");
    }
    const timestamp = now();
    if (timestamp >= identity.windowEnds) {
      identity.windowEnds = timestamp + RATE_WINDOW_MS;
      identity.count = 0;
    }
    if (identity.count >= rateLimit || identity.busy) {
      const retryInSeconds = identity.busy ? 1 : Math.ceil((identity.windowEnds - timestamp) / 1_000);
      response.setHeader("Retry-After", retryInSeconds);
      return failure(response, 429, "RATE_LIMITED");
    }
    if (requestsInProgress >= MAX_SIMULTANEOUS_REQUESTS) {
      response.setHeader("Retry-After", "1");
      return failure(response, 503, "GATEWAY_BUSY");
    }

    identity.count++;
    identity.busy = true;
    requestsInProgress++;
    try {
      const message = await readMessage(request);
      const result = await callProvider(provider, message, response, timeoutMs);
      if (!isEducationReply(result)) return failure(response, 502, "INVALID_PROVIDER_RESPONSE");
      sendJson(response, 200, { text: result.text.trim() });
    } catch (error) {
      if (error instanceof GatewayError) return failure(response, error.status, error.code);
      return failure(response, 502, "PROVIDER_UNAVAILABLE");
    } finally {
      identity.busy = false;
      requestsInProgress--;
    }
  });
  server.maxConnections = 128;
  return server;
}

function authenticate(header, identities) {
  const match = typeof header === "string" && /^Bearer ([A-Za-z0-9_-]{32,128})$/i.exec(header);
  if (!match) return null;
  const digest = createHash("sha256").update(match[1], "ascii").digest();
  let authenticated = null;
  for (const identity of identities) {
    if (timingSafeEqual(digest, identity.digest)) authenticated = identity;
  }
  return authenticated;
}

function preflight(request, response) {
  const requestedHeaders = (request.headers["access-control-request-headers"] ?? "")
    .split(",").map((name) => name.trim().toLowerCase()).filter(Boolean);
  if (request.headers["access-control-request-method"] !== "POST" ||
    requestedHeaders.some((name) => name !== "authorization" && name !== "content-type")) {
    return failure(response, 403, "PREFLIGHT_DENIED");
  }
  response.setHeader("Vary", "Origin, Access-Control-Request-Method, Access-Control-Request-Headers");
  response.setHeader("Access-Control-Allow-Methods", "POST");
  response.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  response.writeHead(204).end();
}

class GatewayError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

async function readMessage(request) {
  if (!/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(request.headers["content-type"] ?? "")) {
    throw new GatewayError(415, "JSON_REQUIRED");
  }
  if (Number(request.headers["content-length"]) > MAX_BODY_BYTES) {
    throw new GatewayError(413, "BODY_TOO_LARGE");
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new GatewayError(413, "BODY_TOO_LARGE");
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks, size)));
  } catch {
    throw new GatewayError(400, "INVALID_MESSAGE");
  }
  if (!body || typeof body !== "object" || Object.keys(body).length !== 1 || typeof body.message !== "string") {
    throw new GatewayError(400, "INVALID_MESSAGE");
  }
  const message = body.message.trim();
  if (message.length === 0 || message.length > MAX_MESSAGE_LENGTH) {
    throw new GatewayError(400, "INVALID_MESSAGE");
  }
  return message;
}

async function callProvider(provider, message, response, timeoutMs) {
  const disconnected = new AbortController();
  const abortConnection = () => disconnected.abort();
  if (response.destroyed) abortConnection();
  response.once("close", abortConnection);
  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = AbortSignal.any([disconnected.signal, timeout]);
  let listener;
  try {
    signal.throwIfAborted();
    const cancellation = new Promise((_, reject) => {
      listener = addAbortListener(signal, () => reject(signal.reason));
    });
    return await Promise.race([provider.reply({ message, signal }), cancellation]);
  } catch (error) {
    if (timeout.aborted) throw new GatewayError(504, "PROVIDER_TIMEOUT");
    throw error;
  } finally {
    listener?.[Symbol.dispose]();
    response.off("close", abortConnection);
  }
}

function sendJson(response, status, data) {
  if (response.destroyed || response.writableEnded) return;
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(data));
}

function failure(response, status, error) {
  if (response.destroyed || response.writableEnded) return;
  response.setHeader("Connection", "close");
  sendJson(response, status, { error });
}
