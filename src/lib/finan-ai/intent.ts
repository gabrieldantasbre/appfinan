import type { TransactionStatus, TransactionType } from "../../types";
import { isISODate, shiftDate, shiftMonth } from "../dates.ts";
import { MAX_OCCURRENCES, parseMoney } from "../finance.ts";
import type { ReadTool } from "./read.ts";

export type AiIntent =
  | { kind: "read"; tool: Exclude<ReadTool, "simulate_purchase">; query?: string; month?: string; details?: boolean }
  | { kind: "read"; tool: "simulate_purchase"; amountCents: number; installments: number; month?: string }
  | { kind: "simulation"; tool: "simulate_investment"; principalCents: number; rateBps: number;
    interval: "month" | "year"; periods: number; simple: boolean }
  | {
    kind: "createTransaction";
    type: TransactionType;
    amountCents?: number;
    description?: string;
    date?: string;
    accountQuery?: string;
    destinationQuery?: string;
    categoryQuery?: string;
    status?: TransactionStatus;
  }
  | { kind: "createGoal"; amountCents?: number; name?: string }
  | { kind: "setBudget"; amountCents?: number }
  | { kind: "updateTransaction"; query?: string; amountCents?: number }
  | { kind: "deleteTransaction"; query?: string }
  | { kind: "education"; text: string }
  | { kind: "clarify"; text: string }
  | { kind: "unsupported"; text: string; unmatched?: true };

type ReadIntent = Extract<AiIntent, { kind: "read" }>;
type TransactionIntent = Extract<AiIntent, { kind: "createTransaction" }>;

export const monthNames = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho",
  "agosto", "setembro", "outubro", "novembro", "dezembro"];
const transactionNouns = "(?:despesa|receita|compra|lançamento|transação|gasto)";
const registerVerb = "(?:registr[ae]|anot[ae]|adicion[ae]|cadastr[ae]|cri[ae]|lanç[ae]|lan[cç]ar|registrar|anotar|adicionar|cadastrar|criar)";
const operationPrefix = /^(?:por favor[, ]+|(?:quero|preciso)\s+|(?:pode|você pode|consegue)\s+|(?:me ajude a)\s+)+/i;
const amountPattern = "[+-]?\\s*\\d[\\d.,]*";
const markedAmount = new RegExp(`(?:[+-]\\s*)?R\\$\\s*${amountPattern}(?![\\w.,/+−-])|(?:^|\\s)${amountPattern}\\s+reais?\\b`, "gi");
const amountInBody = new RegExp(`^\\s*(?:de\\s+)?(${amountPattern})(?=$|\\s|[!?])|\\bde\\s+(${amountPattern})(?=$|\\s|[!?])`, "i");

export function normalizeAiText(value: string) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
}

function trimmed(value: string | undefined) {
  return value?.trim().replace(/^["“”'\s]+|["“”'.,!?\s]+$/g, "") || undefined;
}

function extractAmount(text: string): { invalid: true } | { invalid?: false; rest: string; cents?: number } {
  const marked = Array.from(text.matchAll(markedAmount));
  if (marked.length > 1) return { invalid: true };
  const explicit = marked[0];
  const inferred = explicit ? undefined : amountInBody.exec(text);
  const raw = explicit?.[0] ?? inferred?.[1] ?? inferred?.[2];
  if (!raw) return /R\$|\breais\b|^\s*(?:de\s+)?[+-]?\s*\d/i.test(text) ? { invalid: true } : { rest: text };
  const cents = parseMoney(raw.replace(/\s+reais?$/i, "").replace(/r\$/i, "R$"));
  if (cents === null || cents <= 0) return { invalid: true };
  const index = explicit?.index ?? inferred!.index + inferred![0].indexOf(raw);
  return { cents, rest: text.slice(0, index) + " " + text.slice(index + raw.length) };
}

function extractDate(text: string, today: string) {
  const dateTokens = text.match(/\b(?:\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2}|hoje|ontem|anteontem|amanh[ãa])(?=$|[\s,.;!?])/gi);
  if (!dateTokens) return { rest: text };
  if (dateTokens.length > 1) return { invalid: true };
  const [raw] = dateTokens;
  const normalized = normalizeAiText(raw);
  const relative = { hoje: 0, ontem: -1, anteontem: -2, amanha: 1 };
  let date: string;
  if (Object.hasOwn(relative, normalized)) date = shiftDate(today, relative[normalized as keyof typeof relative]);
  else if (raw.includes("/")) {
    const [day, month, year] = raw.split("/");
    if (year && year.length !== 4) return { invalid: true };
    date = `${year ?? today.slice(0, 4)}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  } else date = raw;
  if (!isISODate(date)) return { invalid: true };
  const start = text.indexOf(raw);
  const before = text.slice(0, start).replace(/\b(?:no dia|do dia|em)\s*$/i, "");
  return { date, rest: before + " " + text.slice(start + raw.length) };
}

export function resolveMonth(text: string, today: string) {
  const current = today.slice(0, 7);
  if (/\b(?:neste m[eê]s|este m[eê]s|[nd]?esse m[eê]s|m[eê]s atual|deste m[eê]s)\b/i.test(text)) return current;
  if (/\bm[eê]s passado\b/i.test(text)) return shiftMonth(current, -1);
  if (/\b(?:pr[oó]ximo m[eê]s|m[eê]s que vem)\b/i.test(text)) return shiftMonth(current, 1);
  const explicit = /\b(\d{4}-\d{2})(?![-\d])/.exec(text)?.[1];
  if (explicit) return isISODate(`${explicit}-01`) ? explicit : null;
  const byName = new RegExp(`\\b(?:em|de|m[eê]s de)\\s+(${monthNames.join("|")})(?:[ /]+(?:de )?(\\d{4}))?\\b`, "i").exec(text);
  if (!byName) return undefined;
  const month = monthNames.indexOf(byName[1].toLocaleLowerCase("pt-BR")) + 1;
  const resolved = `${byName[2] ?? today.slice(0, 4)}-${String(month).padStart(2, "0")}`;
  return isISODate(`${resolved}-01`) ? resolved : null;
}

function read(tool: Exclude<ReadTool, "simulate_purchase">, month?: string, query?: string): ReadIntent {
  return { kind: "read", tool, ...(month && { month }), ...(query && { query }) };
}

function parsePurchaseSimulation(text: string, today: string): AiIntent {
  const normalized = normalizeAiText(text);
  if (/\b(?:por parcela|cada parcela|\d+\s*(?:x|vezes|parcelas)\s+de)\b/.test(normalized)
    || /\b(?:com juros|taxa de juros)\b/.test(normalized)) {
    return { kind: "clarify", text: "Qual é o valor total da compra, incluindo juros e taxas, e em quantas parcelas ele será dividido?" };
  }
  const parcel = /(?:^|[\s(])(\d+)\s*(?:x|vez(?:es)?|parcelas?)\b/.exec(normalized);
  const installments = parcel ? Number(parcel[1]) : 1;
  if (!parcel && /\b(?:parcelar|parcelad[oa]|parcelas?|vezes|\d[\d.,]*\s*x)\b/.test(normalized)) {
    return { kind: "clarify", text: "Quantas parcelas você quer simular? Informe o valor total e a quantidade de parcelas." };
  }
  const body = text.replace(/^(?:simul[ea]r?|(?:posso|consigo|se eu)(?:\s+(?:comprar|gastar))?)\s+/i, "");
  const amount = extractAmount(body);
  if (amount.invalid || amount.cents === undefined) {
    return { kind: "clarify", text: "Informe um único valor total positivo, como em “Simule uma compra de R$ 2.000 em 10 vezes”." };
  }
  if (installments < 1 || installments > MAX_OCCURRENCES || installments > amount.cents) {
    return { kind: "clarify", text: "Escolha uma quantidade válida de parcelas. Cada parcela precisa ter pelo menos um centavo." };
  }
  const month = resolveMonth(text, today);
  if (month === null) return { kind: "clarify", text: "Em qual mês a primeira parcela seria paga?" };
  return { kind: "read", tool: "simulate_purchase", amountCents: amount.cents, installments, month: month ?? today.slice(0, 7) };
}

function parseInvestmentSimulation(text: string): AiIntent {
  const normalized = normalizeAiText(text);
  const amount = extractAmount(text.replace(/^simul[ea]r?\s+/i, ""));
  const rates = normalized.match(/\d+\s*(?:[.,]\d+\s*)?%/g);
  const rate = /(?:^|\s)(\d{1,3}(?:[.,]\d{1,2})?)\s*%\s*(?:(?:ao|por)\s+(mes|ano)|(mensal|anual))\b/.exec(normalized);
  const duration = /\b(?:por|durante|em)\s+(\d+)\s+(mes|meses|ano|anos)\b/.exec(normalized);
  if (amount.invalid || amount.cents === undefined || rates?.length !== 1 || !rate || !duration ||
    /\bjuros simples e compostos\b/.test(normalized)) {
    return { kind: "clarify", text: "Informe um valor inicial, uma taxa hipotética com a frequência e o prazo, como em “Simule R$ 1.000 a 1% ao mês por 12 meses”." };
  }
  const rateBps = parseMoney(rate[1]);
  const interval = rate[2] === "ano" || rate[3] === "anual" ? "year" : "month";
  const months = Number(duration[1]) * (duration[2].startsWith("ano") ? 12 : 1);
  const periods = interval === "year" ? months / 12 : months;
  if (rateBps === null || rateBps > 10000 || months < 1 || months > 240 || !Number.isInteger(periods) ||
    /[-−]\s*\d+\s*(?:[.,]\d+\s*)?%/.test(normalized)) {
    return { kind: "clarify", text: "Use uma taxa de 0% a 100% por período e um prazo de até 20 anos. Para uma taxa anual, informe um número inteiro de anos." };
  }
  return { kind: "simulation", tool: "simulate_investment", principalCents: amount.cents, rateBps, interval, periods,
    simple: /\bjuros simples\b/.test(normalized) };
}

function extractQualifiers(body: string) {
  const rest = body
    .replace(/\b(?:marque|marcar|deixe)\s+como\s+(?:pendente|pag[oa]|recebid[oa])\b/i, "")
    .replace(/\s+(?:pendente|pag[oa]|recebid[oa])\s*$/i, "");
  const marker = /\b(?:na categoria|em categoria|categoria\s*:|na conta|pela conta|em conta|conta\s*:)\s*/gi;
  const qualifiers = Array.from(rest.matchAll(marker));
  let accountQuery: string | undefined;
  let categoryQuery: string | undefined;
  for (const [index, match] of qualifiers.entries()) {
    const value = trimmed(rest.slice(match.index + match[0].length, qualifiers[index + 1]?.index).replace(/\s+e\s*$/i, ""));
    if (normalizeAiText(match[0]).includes("categoria")) categoryQuery = value;
    else accountQuery = value;
  }
  return { description: trimmed(rest.slice(0, qualifiers[0]?.index)), accountQuery, categoryQuery };
}

function descriptionFromBody(text: string) {
  return trimmed(text.replace(/^\s*(?:(?:com|no|na|de|do|da|em|por)(?:\s+|$))+/i, "").replace(/\s+de\s*$/i, ""));
}

function parseTransaction(type: TransactionType, input: string, today: string, occurred: boolean): AiIntent {
  const parsedDate = extractDate(input, today);
  if (parsedDate.invalid) return { kind: "clarify", text: "Qual foi a data do lançamento? Informe uma única data no formato DD/MM/AAAA." };
  if (occurred && parsedDate.date && parsedDate.date > today) {
    return { kind: "clarify", text: "A data informada está no futuro. Você quer registrar um lançamento que já aconteceu ou preparar um lançamento pendente?" };
  }
  const body = parsedDate.rest!;
  const qualifierBoundary = /\b(?:na categoria|em categoria|categoria\s*:|na conta|pela conta|em conta|conta\s*:)\s*/i.exec(body)?.index;
  const transferBoundary = type === "transfer" ? /\b(?:da|de)\s+(?:minha\s+)?conta\b/i.exec(body)?.index : undefined;
  const split = qualifierBoundary ?? transferBoundary ?? body.length;
  const amount = extractAmount(body.slice(0, split));
  if (amount.invalid) return { kind: "clarify", text: "Informe um único valor positivo em reais, com até duas casas decimais." };

  const result: TransactionIntent = { kind: "createTransaction", type };
  if (amount.cents !== undefined) result.amountCents = amount.cents;
  if (parsedDate.date) result.date = parsedDate.date;
  const content = amount.rest + body.slice(split);
  const status = /\bpendente\b/i.test(content) || (result.date && result.date > today)
    ? "pending" : occurred || /\b(?:pago|paga|recebida|recebido)\b/i.test(content) ? "paid" : undefined;
  if (status) result.status = status;
  if (type === "transfer") {
    const local = content.trim().replace(/^(?:de\s+)+(?=(?:da|de)\s+)/i, "")
      .replace(/\b(?:no controle do Finan|no Finan|no app)\b/gi, "");
    const namedAccounts = /\b(?:da|de)\s+(?:(?:minha|uma)\s+)?(?:conta\s+)?(.+?)\s+para\s+(?:(?:a|o|uma)\s+)?(?:(?:minha|meu)\s+)?(?:conta\s+)?(.+)$/i.exec(local);
    return { ...result, description: "Transferência interna", accountQuery: trimmed(namedAccounts?.[1]),
      destinationQuery: trimmed(namedAccounts?.[2]) };
  }
  const qualifiers = extractQualifiers(content);
  return { ...result, description: descriptionFromBody(qualifiers.description ?? ""), accountQuery: qualifiers.accountQuery,
    categoryQuery: qualifiers.categoryQuery };
}

export function parseAiIntent(message: string, today: string): AiIntent {
  const text = message.normalize("NFC").trim().replace(/[.!?]+$/, "").replace(operationPrefix, "").trim();
  const normalized = normalizeAiText(text);
  if (/^(?:sim|confirmo|confirmar|pode fazer|autorizar|ok|pode registrar)$/.test(normalizeAiText(message).replace(/[.!?]+$/, ""))) {
    return { kind: "clarify", text: "Para autorizar um registro, use o botão Confirmar no cartão da proposta que você revisou." };
  }
  const transferRecord = new RegExp(`^${registerVerb}\\s+(?:(?:uma|a)\\s+)?transfer[eê]ncia\\s+interna\\b`, "i").exec(text);
  const localTransfer = /^transfira\b/i.test(text) && /\b(?:no controle do Finan|no Finan|no app)\b/i.test(text);
  const external = /\b(?:pix|dados de acesso bancario|senha bancaria|debite)\b/.test(normalized) ||
    /^(?:pague|efetue o pagamento|transfira|envie|contrate|resgate|compre|venda|invista|quite)\b/.test(normalized);
  if (external && !transferRecord && !localTransfer) {
    return { kind: "unsupported", text: "Posso ajudar a registrar movimentações que você fez e a organizar pagamentos. Movimentações em bancos e corretoras são realizadas fora do Finan." };
  }

  if (/\b(?:e (?:me diga|tambem|registre|anote|depois|me mostre|adicione)|depois disso)\b/.test(normalized)) {
    return { kind: "clarify", text: "Qual dessas solicitações você quer fazer primeiro? Envie uma por vez." };
  }
  if (/\b(?:simul[ea]r?|simulacao|se eu (?:investir|aplicar))\b/.test(normalized) &&
    /\b(?:investimento|investir|aplicar|rendimento|juros simples|juros compostos|tesouro|poupanca|cdb|ao mes|ao ano)\b/.test(normalized)) {
    return parseInvestmentSimulation(text);
  }
  if (/^(?:posso comprar|consigo comprar|se eu comprar|simul[ea]r?\b.*\bcompra)\b/.test(normalized)) {
    const counts = ["zero","uma","duas","tres","quatro","cinco","seis","sete","oito","nove","dez","onze","doze"];
    return parsePurchaseSimulation(text.replace(/\b(uma|duas|três|tres|quatro|cinco|seis|sete|oito|nove|dez|onze|doze)(?=\s+(vezes|parcelas))/i,
      word => String(counts.indexOf(normalizeAiText(word)))), today);
  }

  const create = new RegExp(`^${registerVerb}\\s+(?:(?:uma|um|a|o|minha|meu)\\s+)?(despesa|gasto|receita|entrada|sa[ií]da|compra|sal[aá]rio)\\b`, "i").exec(text);
  const past = /^(gastei|paguei|comprei|recebi|ganhei)\b/i.exec(text);
  if (create || past || transferRecord || localTransfer) {
    if (/\be\s+[+-]?\d/.test(normalized)) {
      return { kind: "clarify", text: "Envie um lançamento por vez, com o valor total de cada registro." };
    }
    if (/\b(?:todo dia|toda semana|todo mes|a cada|recorrente|parcelad[oa]|parcelas|\d+\s*(?:vezes|x)\b|estorno|reembolso|fatura|divida (?:essa|esta))\b/.test(normalized)) {
      return { kind: "unsupported", text: "Esse lançamento precisa de detalhes adicionais. Use Lançamentos ou Agenda para registrar parcelas, recorrências, reembolsos ou pagamentos de fatura." };
    }
    if (transferRecord || localTransfer) {
      return parseTransaction("transfer", text.slice(transferRecord?.[0].length ?? "transfira".length), today, false);
    }
    const verb = normalizeAiText((create ?? past)![1]);
    const type = /^(?:receita|entrada|salario|recebi|ganhei)$/.test(verb) ? "income" : "expense";
    let body = text.slice((create ?? past)![0].length);
    if (verb === "salario") body += " Salário";
    return parseTransaction(type, body, today, Boolean(past));
  }

  const removal = new RegExp(`^(?:exclu[aí]|excluir|apagu[eai]|apagar|remov[aei]|remover|delet[ae])\\s+(?:(?:a|o|uma|um)\\s+)?${transactionNouns}\\b`, "i").exec(text);
  if (removal) {
    const query = descriptionFromBody(text.slice(removal[0].length));
    if (query && /\b(?:todas?|todos?|esses|estas|estes|registros?)\b/i.test(query)) {
      return { kind: "unsupported", text: "Envie a descrição de um lançamento específico. O assistente propõe a exclusão de um registro por vez." };
    }
    return { kind: "deleteTransaction", query };
  }
  const update = new RegExp(`^(?:edit[ae]|editar|corrij[ae]|corrigir|alter[ae]|alterar|mude|mudar)\\s+(?:(?:o|a)\\s+)?(?:valor\\s+(?:d[aoe]\\s+))?${transactionNouns}\\b`, "i").exec(text);
  if (update) {
    const valueSplit = /\s+(?:para|por)\s+/i.exec(text.slice(update[0].length));
    const rest = text.slice(update[0].length);
    const value = extractAmount(valueSplit ? rest.slice(valueSplit.index + valueSplit[0].length) : "");
    if (value.invalid) return { kind: "clarify", text: "Informe o novo valor em reais, maior que zero e com até duas casas decimais." };
    return { kind: "updateTransaction", query: descriptionFromBody(rest.slice(0, valueSplit?.index)), amountCents: value.cents };
  }
  const goal = /^(?:(?:crie|criar|cadastre|cadastrar|adicione|adicionar)\s+(?:(?:uma|a)\s+)?meta\b|(?:quero\s+)?(?:juntar|guardar|economizar)\b)/i.exec(text);
  if (goal && !/^como\b/.test(normalized)) {
    const body = text.slice(goal[0].length);
    if (/\b(?:todo m[eê]s|por m[eê]s|mensais)\b/i.test(body)) {
      return { kind: "education", text: "Para planejar um valor mensal, compare os seus recebimentos com as despesas e reserve primeiro os compromissos do mês. Para acompanhar uma meta, informe o valor total e o objetivo." };
    }
    const amount = extractAmount(body);
    if (amount.invalid) return { kind: "clarify", text: "Informe o valor total da meta em reais, maior que zero." };
    const name = trimmed(amount.rest.replace(/\b(?:em|dentro de)\s+(?:\d+|um|uma|dois|duas|tr[eê]s)\s+(?:meses|anos?)\s*$/i, "")
      .replace(/^\s*(?:(?:para|de|chamada|financeira)(?:\s+|$))+/i, "").replace(/\s+de\s*$/i, ""));
    return { kind: "createGoal", amountCents: amount.cents, name };
  }
  const budget = /^(?:defin[ae]|definir|ajust[ae]|ajustar|crie|criar|atualiz[ae]|atualizar)\s+(?:(?:o|um|meu)\s+)?(?:limite(?:\s+(?:mensal|de gastos))?|orçamento(?:\s+mensal)?)\b/i.exec(text);
  if (budget) {
    const amount = extractAmount(text.slice(budget[0].length).replace(/^\s*(?:para|em)\s+/i, ""));
    if (amount.invalid) return { kind: "clarify", text: "Informe o limite mensal em reais, maior que zero." };
    if (trimmed(amount.rest.replace(/^(?:\s*(?:de|mensal|de gastos)\b)+/i, ""))) {
      return { kind: "unsupported", text: "Posso propor um limite mensal geral. Descreva o valor total sem especificar categoria ou período personalizado." };
    }
    return { kind: "setBudget", amountCents: amount.cents };
  }

  if (/^(?:apague|apagar|exclua|excluir|remova|remover|delete|deletar|edit[ae]|editar|corrija|corrigir|mude|mudar|altere|alterar|registre|registrar|adicione|adicionar|crie|criar|cadastre|cadastrar)\b/.test(normalized)) {
    return { kind: "unsupported", text: "Para essa alteração, use o módulo correspondente do Finan. Posso preparar um lançamento individual, uma meta ou um limite mensal geral." };
  }

  const month = resolveMonth(text, today);
  if (month === null) return { kind: "clarify", text: "Qual mês você quer consultar? Informe o mês e o ano." };
  const relativeComparison = /\b(?:com|em relacao a|versus)\s+(?:o\s+)?mes passado\b/.test(normalized);
  if (/\b(?:vencid[ao]s?|atrasad[ao]s?|em atraso)\b/.test(normalized) && /\b(?:contas?|despesas?|boletos?|pagamentos?)\b/.test(normalized) &&
      !/\b(?:cartao|cartoes|faturas?)\b/.test(normalized)) return read("overdue_expenses", month);
  if (/\b(?:projecao|previsao|fluxo de caixa|fluxo dos proximos)\b/.test(normalized) && /\b(?:3|tres)\s+meses\b/.test(normalized)) {
    return read("cash_flow_projection", month);
  }
  if (/\bvariacao (?:dos gastos|das despesas)\b/.test(normalized) ||
      (/\b(?:gastos?|despesas?)\b/.test(normalized) && /\b(?:mudou|mudaram|variacao|subiram|cairam|aumentaram|diminuiram|compare|comparar)\b/.test(normalized) &&
        /\bcategorias?\b/.test(normalized))) return read("spending_changes", relativeComparison ? today.slice(0, 7) : month);
  if (/\b(?:compare|comparar|aumentaram|evolucao|diminuiram|variacao|versus)\b/.test(normalized) &&
    /\b(?:gastos?|despesas?|receitas?|financeira|periodos?|mes|meses|saldo)\b/.test(normalized)) {
    if (/\b(?:semana|trimestre|semestre|ano inteiro)\b/.test(normalized)) {
      return { kind: "unsupported", text: "Posso comparar um mês com o anterior. Qual mês você quer analisar?" };
    }
    return read("compare_periods", relativeComparison ? today.slice(0, 7) : month);
  }
  if (/\b(?:relatorio|resumo mensal)\b/.test(normalized)) return read("generate_report", month);
  if (/\b(?:projecao|projet[ea]r?|previsto|previsao|ficara|quanto vai sobrar)\b/.test(normalized) &&
    /\b(?:saldo|resultado|sobrar|fluxo)\b/.test(normalized)) return read("forecast_balance", month);
  if (/\b(?:proxim[oa]s?\s+faturas?|faturas?|vencimento do cartao)\b/.test(normalized)) {
    return read("get_invoices", month, /\bproxim[oa]s?\s+faturas?\b/.test(normalized) ? "next" : undefined);
  }
  if (/\b(?:proxim[oa]s?\s+(?:contas|boletos|pagamentos)|a pagar|contas pendentes|vencimentos|agenda)\b/.test(normalized)) {
    return read("get_upcoming", month);
  }
  if (/\b(?:cartoes|cartao|limite de credito)\b/.test(normalized)) return read("get_credit_cards", month);
  if (/\b(?:saldo|dinheiro (?:disponivel|tenho)|quanto (?:tenho|ha) (?:em|nas?|disponivel))\b/.test(normalized)) {
    const query = trimmed(/\bsaldo\s+(?:d[aeo]|n[ao]|em)\s+(?:(?:minha|meu)\s+)?(?:conta\s+)?(.+)$/i.exec(text)?.[1]);
    const key = normalizeAiText(query ?? "");
    if (key === "mes") return read("analyze_cash_flow", month);
    const accountQuery = /^(?:todas|todas as minhas contas|todas as contas|minhas contas|geral|total|mes)\b/.test(key) ? undefined : query;
    return read("get_balance", month, accountQuery);
  }
  if (/^(?:procure|procurar|busque|buscar|encontre|encontrar|pesquise|pesquisar)\b/.test(normalized)) {
    const query = trimmed(text.replace(new RegExp(`^\\S+\\s+(?:(?:uma|um|a|o)\\s+)?(?:${transactionNouns}\\s+)?(?:(?:de|por)\\s+)?`, "i"), ""));
    return query ? read("search_transactions", month, query) : { kind: "clarify", text: "Qual descrição você quer buscar nos lançamentos?" };
  }
  if (/\b(?:lancamentos?|transacoes?|extrato)\b/.test(normalized)) return read("get_transactions", month);
  if (/\b(?:minhas contas|contas cadastradas|listar contas|liste contas|quais contas)\b/.test(normalized)) return read("get_accounts", month);
  if (/\b(?:minhas metas|metas cadastradas|progresso da meta|progresso das metas|objetivos cadastrados)\b/.test(normalized)) return read("get_goals", month);
  if (/\b(?:meu orcamento|limite mensal|limite de gastos|quanto ainda posso gastar|quanto posso gastar)\b/.test(normalized)) return read("get_budgets", month);
  if (/\b(?:meus investimentos|minha carteira|meus ativos|meus aportes|meus cofres|minhas acoes)\b/.test(normalized)) return read("get_investments", month);
  if (/\b(?:receitas?|recebi|rendas?|recebimentos)\b/.test(normalized)) return read("analyze_income", month);
  if (/\b(?:fluxo de caixa|resultado do mes|quanto posso guardar|quanto posso economizar)\b/.test(normalized)) return read("analyze_cash_flow", month);
  if (/\b(?:gastos?|despesas?|gastei|gasto por categoria)\b/.test(normalized)) return read("analyze_expenses", month);
  if (/\bcategorias\b/.test(normalized)) return read("get_categories", month);

  if (/\b(?:investir|investimentos?|aplicacoes|cdb|tesouro (?:direto|selic)|poupanca|liquidez)\b/.test(normalized)) {
    return { kind: "education", text: "Comece pelo objetivo e pelo prazo em que vai precisar do dinheiro. Compare a facilidade de resgate, o risco e o rendimento líquido de impostos e taxas. A área Guias do Finan traz exemplos e fontes da CVM." };
  }
  if (/\b(?:reserva de emergencia|imprevistos|montar uma reserva)\b/.test(normalized)) {
    return { kind: "education", text: "Some as despesas essenciais de um mês e escolha quantos meses quer cobrir. Para esse dinheiro, priorize opções de baixo risco com resgate fácil. Você pode fazer a conta no guia de reserva." };
  }
  if (/\b(?:dividas?|juros|cet|renegociar)\b/.test(normalized)) {
    return { kind: "education", text: "Liste valores, vencimentos e o custo efetivo total (CET). Proteja o dinheiro das despesas essenciais e compare o custo completo das propostas antes de renegociar." };
  }
  if (/\b(?:orcamento|financas|economizar|planejamento)\b/.test(normalized)) {
    return { kind: "education", text: "Comece registrando receitas e despesas. Separe os gastos essenciais dos que podem ser ajustados e escolha um primeiro objetivo de economia para acompanhar ao longo do mês." };
  }
  if (/^(?:oi|ola|bom dia|boa tarde|boa noite|ajuda|o que voce faz)$/.test(normalized)) {
    return { kind: "education", text: "Posso explicar conceitos financeiros, analisar lançamentos autorizados e preparar registros para sua revisão. Experimente “Analise meus gastos” ou “Gastei R$ 40 no mercado hoje”." };
  }
  if (!normalized) return { kind: "clarify", text: "Escreva como posso ajudar você com suas finanças." };
  return { kind: "unsupported", unmatched:true, text: "Ainda não entendi o que você quer descobrir. Quer ver para onde foi o dinheiro, conferir o que falta pagar ou simular uma compra?" };
}
