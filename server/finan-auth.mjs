import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createFinanAuthServer } from "./finan-auth-server.mjs";

try {
  const host = process.env.FINAN_AUTH_HOST ?? "127.0.0.1";
  if (host !== "127.0.0.1" && host !== "0.0.0.0") throw new Error("FINAN_AUTH_HOST inválido.");
  const port = Number(process.env.FINAN_AUTH_PORT ?? (host === "0.0.0.0" ? process.env.PORT : undefined) ?? 8790);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("FINAN_AUTH_PORT inválida.");
  const dev = process.env.FINAN_AUTH_INSECURE_LOCAL === "true";
  if (dev && host !== "127.0.0.1") throw new Error("FINAN_AUTH_INSECURE_LOCAL exige loopback.");
  const defaults = "http://localhost:8096,http://127.0.0.1:8096";
  const origins = (process.env.FINAN_AUTH_ORIGINS ?? (dev ? defaults : "")).split(",").map((origin) => origin.trim()).filter(Boolean);
  for (const value of origins) {
    const url = new URL(value);
    const local = dev && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.origin !== value || (url.protocol !== "https:" && !local)) throw new Error("Informe origens web HTTPS exatas em FINAN_AUTH_ORIGINS.");
  }
  const railway = Boolean(process.env.RAILWAY_PROJECT_ID);
  const volumePath = process.env.RAILWAY_VOLUME_MOUNT_PATH;
  if (railway && !volumePath) throw new Error("Monte um volume persistente para a autenticação do Finan.");
  const defaultDatabase = join(volumePath ?? ".finan-auth", "accounts.sqlite");
  const databasePath = resolve(process.env.FINAN_AUTH_DATABASE ?? defaultDatabase);
  if (railway && databasePath !== resolve(defaultDatabase)) throw new Error("Use accounts.sqlite no volume persistente do Railway.");
  mkdirSync(dirname(databasePath), { recursive: true, mode: 0o700 });
  const server = createFinanAuthServer({ databasePath, allowedOrigins: origins, secureCookies: !dev, railwayProxy: railway });
  server.on("error", () => {
    process.stderr.write("Não foi possível iniciar o serviço de autenticação do Finan.\n");
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    process.stdout.write(`Autenticação do Finan disponível em ${host}:${port}.\n`);
  });
} catch (cause) {
  process.stderr.write(`${cause.message}\n`);
  process.exitCode = 1;
}
