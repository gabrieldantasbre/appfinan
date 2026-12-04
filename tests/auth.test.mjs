import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { createFinanAuthServer } from "../server/finan-auth-server.mjs";
import { financeStorageKey } from "../src/lib/auth-validation.ts";

const browserOrigin = "https://finan.example";
const password = "senha ficticia de teste";

async function start(t, now = Date.now) {
  const server = createFinanAuthServer({ databasePath: ":memory:", allowedOrigins: [browserOrigin], now });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return (route, options = {}) => {
    const { body, cookie, token, native, origin = native ? undefined : browserOrigin } = options;
    return fetch(`http://127.0.0.1:${server.address().port}/api/auth/${route}`, {
      method: body ? "POST" : "GET",
      headers: {
        ...(native && { "X-Finan-Client": "native" }),
        ...(origin && { Origin: origin }),
        ...(body && { "Content-Type": "application/json" }),
        ...(cookie && { Cookie: cookie }),
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      ...(body && { body: JSON.stringify(body) }),
    });
  };
}

test("cadastro, credenciais incorretas, cookie HttpOnly e logout da sessão web", async (t) => {
  const request = await start(t);
  const signup = await request("register", { body: { email: "  PESSOA@example.test ", password } });
  assert.equal(signup.status, 201);
  assert.match((await signup.json()).recoveryCode, /^[\w-]{43}$/);
  assert.equal((await request("register", { body: { email: "pessoa@example.test", password } })).status, 409);
  assert.equal((await request("login", { body: { email: "pessoa@example.test", password: "senha incorreta", remember: false } })).status, 401);
  const login = await request("login", { body: { email: "pessoa@example.test", password, remember: false } });
  assert.equal(login.status, 200);
  assert.equal(login.headers.get("Access-Control-Allow-Origin"), browserOrigin);
  const account = await login.json();
  assert.equal(account.user.email, "pessoa@example.test");
  assert.equal(account.token, undefined);
  const setCookie = login.headers.get("Set-Cookie");
  assert.match(setCookie, /HttpOnly; SameSite=Strict; Secure/);
  assert.doesNotMatch(setCookie, /Max-Age/);
  const cookie = setCookie.split(";")[0];
  assert.deepEqual(await (await request("session", { cookie })).json(), account);
  const logout = await request("logout", { body: {}, cookie });
  assert.match(logout.headers.get("Set-Cookie"), /Max-Age=0/);
  assert.equal((await request("session", { cookie })).status, 401);
});

test("recuperação troca o código e revoga as sessões anteriores", async (t) => {
  const request = await start(t);
  const email = "recuperar@example.test";
  const { recoveryCode } = await (await request("register", { body: { email, password }, native: true })).json();
  const { token } = await (await request("login", { body: { email, password, remember: true }, native: true })).json();
  const nextPassword = "outra senha ficticia";
  const recovered = await request("recover", { body: { email, recoveryCode, password: nextPassword }, native: true });
  assert.equal(recovered.status, 200);
  assert.notEqual((await recovered.json()).recoveryCode, recoveryCode);
  assert.equal((await request("session", { native: true, token })).status, 401);
  assert.equal((await request("recover", { body: { email, recoveryCode, password }, native: true })).status, 401);
  assert.equal((await request("login", { body: { email, password, remember: false }, native: true })).status, 401);
  assert.equal((await request("login", { body: { email, password: nextPassword, remember: false }, native: true })).status, 200);
});

test("exclusão exige a senha da sessão atual e revoga todas as sessões daquela conta", async (t) => {
  const request = await start(t);
  const email = "apagar@example.test";
  const spareEmail = "manter@example.test";
  for (const address of [email, spareEmail]) {
    assert.equal((await request("register", { body: { email: address, password }, native: true })).status, 201);
  }
  const login = async (email) => (await request("login", { body: { email, password, remember: true }, native: true })).json();
  const { token } = await login(email);
  const otherDevice = await login(email);
  const otherAccount = await login(spareEmail);
  const erase = (body, token) => request("delete-account", { body, native: true, token });
  assert.equal((await erase({ password })).status, 401);
  assert.equal((await erase({ password: "senha incorreta" }, token)).status, 401);
  assert.equal((await request("session", { native: true, token })).status, 200);
  assert.equal((await erase({ password, email: spareEmail }, token)).status, 200);
  assert.equal((await request("session", { native: true, token: otherDevice.token })).status, 401);
  assert.equal((await request("session", { native: true, token: otherAccount.token })).status, 200);
  assert.equal((await request("login", { body: { email, password, remember: false }, native: true })).status, 401);
});

test("contas usam chaves locais distintas e a sessão expira no servidor", async (t) => {
  let time = Date.now();
  const request = await start(t, () => time);
  const sessions = [];
  for (const email of ["a@example.test", "b@example.test"]) {
    assert.equal((await request("register", { body: { email, password }, native: true })).status, 201);
    const response = await request("login", { body: { email, password, remember: false }, native: true });
    sessions.push(await response.json());
  }
  const keys = sessions.map(({ user }) => financeStorageKey(user.id));
  assert.notEqual(keys[0], keys[1]);
  assert.ok(keys.every((key) => key !== financeStorageKey(undefined)));
  const active = await request("session", { native: true, token: sessions[0].token });
  assert.equal((await active.json()).user.id, sessions[0].user.id);
  time = sessions[0].expiresAt;
  assert.equal((await request("session", { native: true, token: sessions[0].token })).status, 401);
});

test("o serviço rejeita origem fora da lista e aplica limite por conta", async (t) => {
  const request = await start(t);
  assert.equal((await request("register", { body: { email: "teste@example.test", password }, origin: "https://outra.example" })).status, 403);
  assert.equal((await request("login", { body: { email: "teste@example.test", password, remember: true }, native: true, origin: browserOrigin })).status, 403);
  const attempts = { email: "teste@example.test", password, remember: false };
  for (let index = 0; index < 10; index++) {
    assert.equal((await request("login", { body: attempts })).status, 401);
  }
  assert.equal((await request("login", { body: attempts })).status, 429);
});
