import { parseAiIntent, normalizeAiText, type AiIntent } from "./intent.ts";
import { READ_TOOLS } from "./read.ts";
import { AI_LIMITS, type AiQuickReply } from "./types.ts";

const spend = { label: "Analisar gastos", text: "Analise meus gastos" };
const compare = { label: "Comparar com o mês anterior", text: "Compare meus gastos com o mês anterior" };
const upcoming = { label: "Próximas contas", text: "Quais são minhas próximas contas?" };
const invoices = { label: "Consultar faturas", text: "Quais são minhas faturas?" };
const budget = { label: "Ver limite de gastos", text: "Qual é meu limite de gastos?" };
const reserve = { label: "Montar uma reserva", text: "Como montar uma reserva de emergência?" };
const applications = { label: "Comparar aplicações", text: "Como comparar aplicações?" };

function optionLabel(intent: AiIntent) {
  switch (intent.kind) {
    case "read": return READ_TOOLS[intent.tool].label;
    case "simulation": return "Simular rendimento";
    case "createTransaction": return intent.type === "expense" ? "Preparar despesa" :
      intent.type === "income" ? "Preparar receita" : "Preparar transferência interna";
    case "createGoal": return "Preparar meta";
    case "setBudget": return "Preparar limite mensal";
    case "updateTransaction": return "Revisar um lançamento";
    case "deleteTransaction": return "Revisar exclusão";
    default: return null;
  }
}

export function quickReplies(intent: AiIntent, message: string, today: string): AiQuickReply[] {
  if (intent.kind === "clarify") {
    const parts = message.split(/\s+(?:e (?:me diga|tamb[eé]m|me mostre|depois)|depois disso)\s+|\s+e\s+(?=registre\b|anote\b|adicione\b)/i);
    if (parts.length < 2) return [];
    const choices = parts.flatMap((part) => {
      const text = part.trim().replace(/[,;]+$/, "").trim();
      const label = optionLabel(parseAiIntent(text, today));
      return label && text && text.length <= AI_LIMITS.input ? [{ label, text }] : [];
    }).slice(0, AI_LIMITS.choices);
    if (choices.length < 2) return [];
    return choices.map((choice, index) => choices.filter((item) => item.label === choice.label).length > 1
      ? { ...choice, label: `${choice.label} · pedido ${index + 1}` } : choice);
  }
  if (intent.kind === "read") {
    switch (intent.tool) {
      case "analyze_expenses": return [compare, budget, invoices];
      case "generate_report": return [compare, spend, upcoming];
      case "compare_periods": return [spend, budget];
      case "get_upcoming": return [invoices, budget];
      case "get_credit_cards": return [invoices];
      case "get_invoices": return [upcoming, spend];
      default: return [];
    }
  }
  if (intent.kind === "education") {
    const normalized = normalizeAiText(message);
    if (normalized.includes("reserva")) return [applications, spend];
    if (/aplicac|invest|cdb|poupanca/.test(normalized)) return [reserve, spend];
    return [reserve, applications, spend];
  }
  return [];
}
