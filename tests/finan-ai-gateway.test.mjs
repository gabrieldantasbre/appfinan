import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";
import { createFinanAiGateway, readGatewayConfig } from "../server/finan-ai-gateway.mjs";
import { createOpenAIProvider } from "../server/finan-ai-provider.mjs";

const firstToken = "a".repeat(43);
const secondToken = "b".repeat(43);
const digest = (token) => createHash("sha256").update(token).digest("hex");
const users = { alice: digest(firstToken), bruno: digest(secondToken) };
const origin = "https://finan.example";

async function serve(t, overrides = {}) {
  const server = createFinanAiGateway({
    users,
    origins: [origin],
    rateLimit: 8,
    timeoutMs: 300,
    provider: { reply: async () => ({ text: "Resposta educativa de teste." }) },
    ...overrides,
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = `http://127.0.0.1:${server.address().port}/api/ai/chat`;
  const post = (body, token = firstToken, headers = {}) => fetch(address, {
    method: "POST",
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(body),
  });
  return { address, post };
}

test("o gateway fica desativado sem habilitação explícita e valida a configuração do operador", () => {
  assert.equal(readGatewayConfig({}), null);
  const env = {
    FINAN_AI_ENABLED: "true",
    FINAN_AI_USERS_JSON: JSON.stringify(users),
    FINAN_AI_ORIGINS: `${origin},http://localhost:8096`,
    OPENAI_API_KEY: "chave-ficticia",
    FINAN_AI_MODEL: "modelo-ficticio",
  };
  assert.equal(readGatewayConfig(env).host, "127.0.0.1");
  assert.equal(readGatewayConfig(env).port, 8787);
  assert.throws(() => readGatewayConfig({ ...env, FINAN_AI_HOST: "0.0.0.0" }), /loopback/);
  assert.throws(() => readGatewayConfig({ ...env, FINAN_AI_ORIGINS: "*" }), /origens HTTPS/);
  assert.throws(() => readGatewayConfig({ ...env, FINAN_AI_TIMEOUT_MS: "30001" }), /entre 1000 e 30000/);
  assert.throws(() => readGatewayConfig({
    ...env,
    FINAN_AI_USERS_JSON: JSON.stringify({ first: users.alice, second: users.alice }),
  }), /token distinto/);
});

test("o gateway autentica cada pedido e limita o conteúdo entregue ao adaptador", async (t) => {
  const calls = [];
  const { post } = await serve(t, {
    provider: {
      reply: async ({ message, ...rest }) => {
        calls.push(message);
        assert.deepEqual(Object.keys(rest), ["signal"]);
        return { text: "Uma reserva cobre imprevistos." };
      },
    },
  });
  for (const token of [null, "c".repeat(43)]) {
    const denied = await post({ message: "Como funciona uma reserva?" }, token);
    assert.equal(denied.status, 401);
    assert.equal((await denied.json()).error, "AUTH_REQUIRED");
  }
  const withUnknownField = await post({ message: "Como funciona uma reserva?", userId: "outro" });
  assert.equal(withUnknownField.status, 400);
  const wrongMime = await post({ message: "Como funciona uma reserva?" }, firstToken, { "Content-Type": "text/plain" });
  assert.equal(wrongMime.status, 415);
  const tooLong = await post({ message: "a".repeat(1_201) });
  assert.equal(tooLong.status, 400);
  const tooLarge = await post({ message: "a".repeat(8_192) });
  assert.equal(tooLarge.status, 413);
  assert.deepEqual(calls, []);
  const result = await post({ message: " Como funciona uma reserva? " });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await result.json(), { text: "Uma reserva cobre imprevistos." });
  assert.deepEqual(calls, ["Como funciona uma reserva?"]);
});

test("somente origens de navegador configuradas recebem autorização CORS", async (t) => {
  const { address, post } = await serve(t);
  const rejected = await post({ message: "O que é orçamento?" }, firstToken, { Origin: "https://outro.example" });
  assert.equal(rejected.status, 403);
  assert.equal(rejected.headers.get("Access-Control-Allow-Origin"), null);
  const allowed = await fetch(address, {
    method: "OPTIONS",
    headers: {
      Origin: origin,
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "authorization, content-type",
    },
  });
  assert.equal(allowed.status, 204);
  assert.equal(allowed.headers.get("Access-Control-Allow-Origin"), origin);
  const result = await post({ message: "O que é orçamento?" }, firstToken, { Origin: origin });
  assert.equal(result.status, 200);
  assert.equal(result.headers.get("Access-Control-Allow-Origin"), origin);
});

test("limites de uso do gateway são independentes por credencial", async (t) => {
  let now = 0;
  const { post } = await serve(t, { rateLimit: 1, now: () => now });
  const body = { message: "O que é orçamento?" };
  assert.equal((await post(body, firstToken)).status, 200);
  const rejected = await post(body, firstToken);
  assert.equal(rejected.status, 429);
  assert.equal(rejected.headers.get("Retry-After"), "60");
  assert.equal((await post(body, secondToken)).status, 200);
  now = 60_000;
  assert.equal((await post(body, firstToken)).status, 200);
});

test("uma credencial só pode manter uma pergunta em processamento", async (t) => {
  const start = Promise.withResolvers();
  const finish = Promise.withResolvers();
  const { post } = await serve(t, {
    timeoutMs: 2_000,
    provider: { reply: async () => { start.resolve(); return finish.promise; } },
  });
  const active = post({ message: "O que é orçamento?" });
  await start.promise;
  try {
    const rejected = await post({ message: "O que é liquidez?" });
    assert.equal(rejected.status, 429);
    assert.equal(rejected.headers.get("Retry-After"), "1");
  } finally {
    finish.resolve({ text: "Resposta à primeira pergunta." });
    await active;
  }
});

test("o gateway encerra a espera pelo provedor no prazo e sinaliza cancelamento", async (t) => {
  let requestSignal;
  const { post } = await serve(t, {
    timeoutMs: 20,
    provider: { reply: ({ signal }) => {
      requestSignal = signal;
      return new Promise(() => {});
    } },
  });
  const result = await post({ message: "O que é orçamento?" });
  assert.equal(result.status, 504);
  assert.equal((await result.json()).error, "PROVIDER_TIMEOUT");
  assert.equal(requestSignal.aborted, true);
});

test("falhas e respostas inválidas do adaptador são tratadas sem expor o erro interno", async (t) => {
  let fail = true;
  const { post } = await serve(t, {
    provider: { reply: async () => {
      if (fail) throw new Error("detalhe fictício que deve ficar no servidor");
      return { text: "Resposta", action: "não é parte do contrato" };
    } },
  });
  const result = await post({ message: "O que é orçamento?" });
  assert.equal(result.status, 502);
  assert.deepEqual(await result.json(), { error: "PROVIDER_UNAVAILABLE" });
  fail = false;
  const invalid = await post({ message: "O que é orçamento?" });
  assert.equal(invalid.status, 502);
  assert.deepEqual(await invalid.json(), { error: "INVALID_PROVIDER_RESPONSE" });
});

test("o adaptador OpenAI usa saída estruturada, sem ferramentas ou armazenamento de resposta", async () => {
  const input = { message: "O que é orçamento?", signal: new AbortController().signal };
  const provider = createOpenAIProvider({
    apiKey: "chave-ficticia",
    model: "modelo-ficticio",
    maxOutputTokens: 512,
    fetchImpl: async (url, init) => {
      assert.equal(url, "https://api.openai.com/v1/responses");
      assert.equal(init.signal, input.signal);
      assert.equal(init.redirect, "error");
      const body = JSON.parse(init.body);
      assert.equal(body.model, "modelo-ficticio");
      assert.deepEqual(body.input, [{ role: "user", content: input.message }]);
      assert.equal(body.store, false);
      assert.equal(body.tools, undefined);
      assert.equal(body.max_output_tokens, 512);
      assert.equal(body.text.format.strict, true);
      assert.equal(body.text.format.schema.additionalProperties, false);
      return Response.json({
        status: "completed",
        output: [
          { type: "reasoning" },
          { type: "message", role: "assistant", content: [{ type: "output_text", text: '{"text":"Planeje receitas e gastos."}' }] },
        ],
      });
    },
  });
  assert.deepEqual(await provider.reply(input), { text: "Planeje receitas e gastos." });
});
