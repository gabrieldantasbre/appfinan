import assert from "node:assert/strict";
import { test } from "node:test";
import { parseAiIntent } from "../src/lib/finan-ai/intent.ts";

const today = "2026-11-13";
const parse = (message) => parseAiIntent(message, today);

test("a linguagem natural preenche rascunhos sem adivinhar conta, categoria ou data", () => {
  assert.deepEqual(parse("Gastei R$ 85,50 no mercado ontem."), {
    kind: "createTransaction", type: "expense", description: "mercado", amountCents: 8550,
    date: "2026-11-12", status: "paid", accountQuery: undefined, categoryQuery: undefined,
  });
  assert.deepEqual(parse("Pode registrar uma receita de 2.500 reais de projeto na conta Inter e na categoria Renda extra?"), {
    kind: "createTransaction", type: "income", description: "projeto", amountCents: 250000,
    accountQuery: "Inter", categoryQuery: "Renda extra",
  });
  assert.equal(parse("Registrar uma despesa").description, undefined);
  assert.equal(parse("Registrar uma despesa").amountCents, undefined);
  assert.equal(parse("Registre uma despesa de r$ 2,45 amanhã").status, "pending");
  assert.equal(parse("Registrar uma despesa de R$ 40 hoje").description, undefined);
  assert.equal(parse("Criar uma meta financeira").name, undefined);
});

test("transferência exige menção explícita ao controle interno", () => {
  const proposal = parse("Transfira R$ 200 da conta principal para minha reserva no controle do Finan");
  assert.equal(proposal.kind, "createTransaction");
  assert.equal(proposal.type, "transfer");
  assert.equal(proposal.amountCents, 20000);
  assert.equal(proposal.accountQuery, "principal");
  assert.equal(proposal.destinationQuery, "reserva");
  const explicit = parse("Registre uma transferência interna de R$ 20 da conta Nubank para a conta Inter");
  assert.equal(explicit.accountQuery, "Nubank");
  assert.equal(explicit.destinationQuery, "Inter");
  assert.equal(parse("Transfira R$ 200 de Nubank para Inter").kind, "unsupported");
  assert.equal(parse("Pague o boleto de R$ 120").kind, "unsupported");
});

test("ambiguidade, valores inválidos e comandos amplos não viram lançamentos", () => {
  for (const message of [
    "Gastei R$ 1,123 no mercado", "Recebi -R$ 200", "Gastei R$ 0,00", "Gastei R$ 1,23e3",
    "Gastei 100000000000 reais", "Gastei R$ 20 e R$ 25", "Gastei 20 no mercado e 25 na farmácia",
    "Gastei R$ 20 em 31/02/2026", "Gastei R$ 20 ontem hoje", "Sim",
    "Gastei R$ 20 amanhã",
    "Registre uma receita de R$ 500 e me diga quanto posso guardar",
  ]) assert.equal(parse(message).kind, "clarify", message);
  assert.equal(parse("Apague todos os lançamentos").kind, "unsupported");
  assert.equal(parse("Comprei um notebook de R$ 3.000 em 10 vezes").kind, "unsupported");
  assert.equal(parse("Registre uma despesa recorrente de R$ 200").kind, "unsupported");
  assert.equal(parse("Paguei a fatura de R$ 180").kind, "unsupported");
});

test("intenções distinguem consulta, educação, proposta e período", () => {
  assert.deepEqual(parse("Analise meus gastos este mês"), { kind: "read", tool: "analyze_expenses", month: "2026-11" });
  assert.deepEqual(parse("Compare meus gastos com o mês passado"), { kind: "read", tool: "compare_periods", month: "2026-11" });
  assert.deepEqual(parse("Resumo mensal de março de 2025"), { kind: "read", tool: "generate_report", month: "2025-03" });
  assert.deepEqual(parse("Quanto está minha próxima fatura?"), { kind: "read", tool: "get_invoices", query: "next" });
  assert.deepEqual(parse("Quanto está a fatura do próximo mês?"), { kind: "read", tool: "get_invoices", month: "2026-12" });
  assert.deepEqual(parse("Qual é o saldo da minha conta Nubank?"), { kind: "read", tool: "get_balance", query: "Nubank" });
  assert.deepEqual(parse("Qual é meu saldo?"), { kind: "read", tool: "get_balance" });
  assert.deepEqual(parse("Quais são minhas próximas contas?"), { kind: "read", tool: "get_upcoming" });
  assert.deepEqual(parse("Corrija o valor da despesa Mercado para R$ 31,99"), { kind: "updateTransaction", query: "Mercado", amountCents: 3199 });
  assert.deepEqual(parse("Exclua a compra de papel"), { kind: "deleteTransaction", query: "papel" });
  assert.equal(parse("Como comparar aplicações?").kind, "education");
  assert.equal(parse("Como montar uma reserva de emergência?").kind, "education");
  assert.deepEqual(parse("Crie uma meta de R$ 1.600 para viagem"), { kind: "createGoal", name: "viagem", amountCents: 160000 });
  assert.deepEqual(parse("Defina o limite mensal para R$ 850"), { kind: "setBudget", amountCents: 85000 });
  assert.equal(parse("Crie um orçamento mensal de R$ 500 para alimentação").kind, "unsupported");
});

test("simulações pedem valor total ou premissas explícitas e nunca preparam gravação", () => {
  assert.deepEqual(parse("Posso comprar um celular de R$ 2.500?"), {
    kind: "read", tool: "simulate_purchase", amountCents: 250000, installments: 1, month: "2026-11",
  });
  assert.deepEqual(parse("Se eu comprar um celular de R$ 2.000 em 10 vezes no próximo mês?"), {
    kind: "read", tool: "simulate_purchase", amountCents: 200000, installments: 10, month: "2026-12",
  });
  assert.equal(parse("Simule uma compra em 10 parcelas de R$ 200").kind, "clarify");
  assert.equal(parse("Simule uma compra de R$ 300 em 2,5 vezes").kind, "clarify");
  assert.deepEqual(parse("Simule R$ 1.000 a 1,25% ao mês por 12 meses"), {
    kind: "simulation", tool: "simulate_investment", principalCents: 100000, rateBps: 125, interval: "month", periods: 12, simple: false,
  });
  assert.deepEqual(parse("Simule juros simples de R$ 1.000 a 10% ao ano por 2 anos"), {
    kind: "simulation", tool: "simulate_investment", principalCents: 100000, rateBps: 1000, interval: "year", periods: 2, simple: true,
  });
  assert.equal(parse("Simule um investimento de R$ 2.000 em Tesouro Selic").kind, "clarify");
  assert.equal(parse("Simule R$ 1.000 a 10% ao ano por 6 meses").kind, "clarify");
  assert.equal(parse("Simule R$ 1.000 a 0,001% ao mês por 12 meses").kind, "clarify");
  assert.equal(parse("Simule R$ 1.000 a -10% ao mês por 12 meses").kind, "clarify");
});
