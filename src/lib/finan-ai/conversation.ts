import { isISODate, shiftMonth } from "../dates.ts";
import { MAX_OCCURRENCES, monthLabel } from "../finance.ts";
import { monthNames, normalizeAiText, parseAiIntent, resolveMonth, type AiIntent } from "./intent.ts";
import { CHAT_TOPICS, type AiContext, type AiQuickReply } from "./types.ts";

type Read = Extract<AiIntent, { kind: "read" }>;
const names = monthNames.map(normalizeAiText);
const periodPattern = new RegExp(
  "(?:^|\\s)(?:(?:deste|desse|neste|nesse|este|esse) mes|(?:(?:no|do|o) )?(?:mes (?:passado|que vem|atual|anterior|seguinte)|proximo mes|ultimo mes)|" +
  "(?:(?:em|de|no mes de) )?(?:(?:" + names.join("|") + ")(?: (?:de )?\\d{4})?|\\d{4}-\\d{2}))$"
);
export function spokenText(text: string) {
  return normalizeAiText(text).replace(/[.!?]+$/,"").replace(/\s+/g," ")
    .replace(/^(?:oi|ola|ei|bom dia|boa tarde|boa noite)[,! ]+(?=.+)/,"")
    .replace(/^(?:finan(?: ai)?[, ]+|(?:vc|voce) (?:pode|consegue) |(?:pode |consegue )?me (?:diz|dizer|fala|falar|mostra|mostrar) |(?:quero|queria|gostaria de) saber )+/,"")
    .replace(/[, ]+(?:por favor|pfv|por gentileza)$/,"")
    .replace(/\bqto\b/g,"quanto").trim();
}

function splitPeriod(q: string, today: string, previous?: AiContext) {
  const match = periodPattern.exec(q);
  if (!match) return { body:q, month:undefined };
  const body = q.slice(0,match.index).trim();
  const token = match[0].trim();
  const relative = /mes (anterior|seguinte)$/.exec(token);
  if (relative) return { body, month:shiftMonth(previous?.month ?? today.slice(0,7),relative[1] === "anterior" ? -1 : 1) };
  const named = names.findIndex(name => token.split(" ").includes(name));
  if (named >= 0) {
    const reference = previous && /^(?:e|agora|na verdade|quis dizer|eu quis dizer)\b/.test(body) ? previous.month : undefined;
    const base = reference ?? today.slice(0,7);
    const difference = named+1-Number(base.slice(5));
    const rollover = reference ? difference === -11 ? 1 : difference === 11 ? -1 : 0 : 0;
    const year = token.match(/\d{4}$/)?.[0] ?? Number(base.slice(0,4)) + rollover;
    return { body, month:year + "-" + String(named+1).padStart(2,"0") };
  }
  return { body, month:resolveMonth(token.replace("ultimo mes","mes passado"),today) };
}

export function readContext(intent: Read, selected: string, today: string): AiContext | undefined {
  const topic = CHAT_TOPICS.find(t => t === intent.tool);
  if (!topic || topic === "free") return;
  if (intent.tool === "simulate_purchase") {
    return { topic:"simulate_purchase", month:intent.month ?? selected, amountCents:intent.amountCents, installments:intent.installments };
  }
  if (topic === "simulate_purchase") return;
  const month = intent.month ?? (topic === "get_balance" ? today.slice(0,7) : selected);
  return { topic, month, ...(intent.query && { query:intent.query }), ...(intent.details && { details:true }) };
}

export const clarifyChoices: AiQuickReply[] = [
  { label:"Meus gastos", text:"Onde gastei mais este mês?" },
  { label:"O que falta pagar", text:"O que falta pagar este mês?" },
  { label:"Simular uma compra", text:"Como faço para simular uma compra?" },
];

export function nextQuestions(context?: AiContext): AiQuickReply[] | undefined {
  if (!context) return;
  const prior = { label:"Mês anterior", text:"E no mês anterior?" };
  const details = { label:"Ver lançamentos",text:"Me explica melhor" };
  switch (context.topic) {
    case "analyze_expenses":
      return [...(!context.details ? [details] : []), prior,
        {label:"Ver faturas",text:"E as faturas?"}];
    case "get_invoices":
      return [...(!context.details ? [{...details,label:"Quais compras?"}] : []),
        {label:"Mês seguinte",text:"E no mês seguinte?"},prior];
    case "analyze_cash_flow":
    case "forecast_balance":
      return [{label:"Ver gastos",text:"E os gastos?"}, {label:"Ver entradas",text:"E as entradas?"}, prior];
    case "compare_periods": return [{label:"O que mudou?",text:"Por quê?"}, prior];
    case "get_balance":
    case "analyze_income": return [prior];
    case "simulate_purchase":
      return [context.installments === 1 ? {label:"Em 3x",text:"E em 3x?"} : {label:"À vista",text:"E à vista?"},
        {label:"Mês seguinte",text:"E no mês seguinte?"}];
    case "free": return [{label:"O que mudou?",text:"Por que meu saldo livre mudou?"},clarifyChoices[1]];
  }
}

export function smallTalk(q: string) {
  if (/^(?:oi+|ola|opa|e ai|tudo (?:bem|bom|certo)|bom dia|boa tarde|boa noite|tudo bem com (?:voce|vc))$/.test(q))
    return { text:"Oi! O que você quer entender melhor hoje? Posso ajudar a conferir seus gastos ou a planejar uma compra.", choices:clarifyChoices };
  if (/^(?:muito )?(?:obrigad[oa]|valeu|brigad[oa]|vlw|show|perfeito|entendi|era isso)(?: mesmo| pela ajuda)?$/.test(q))
    return { text:"Por nada! Se surgir outra dúvida, é só me chamar." };
  if (/^(?:nao (?:foi |era )?isso|voce nao (?:me )?entendeu|nao entendeu|vc nao (?:me )?entendeu|voce entendeu errado)$/.test(q))
    return { text:"Desculpa, entendi errado. Você queria conferir um gasto específico, ver uma fatura ou saber quanto sobrou?", choices:[
      clarifyChoices[0], { label:"Faturas",text:"Quais são minhas faturas?" }, { label:"Quanto sobrou",text:"Quanto sobrou este mês?" }] };
  if (/^(?:estou|to|ando) (?:no aperto|apertad[oa]|preocupad[oa] com (?:o dinheiro|as contas|minhas financas)|sem grana|no vermelho)$/.test(q))
    return { text:"Sei que isso preocupa. Podemos começar pelo que vence primeiro e depois olhar quanto está livre. Por onde você prefere começar?", choices:[
      { label:"Contas da semana",text:"Quais contas vencem nesta semana?" }, { label:"Valor livre",text:"Quanto posso gastar hoje?" }] };
  if (/^como (?:faco (?:para|pra) )?simular (?:uma )?compra$/.test(q))
    return { text:"Me diga o preço total e em quantas vezes você quer pagar. Por exemplo, “Posso comprar um celular de 900 em 3x?”. Depois, dá para perguntar “E em 6x?”." };
}

// Interpreta apenas continuações de consultas. Comandos de escrita passam pelo intérprete original.
export function chatIntent(text: string, today: string, previous?: AiContext, awaitingName = false): AiIntent {
  const q = spokenText(text);
  if (/^gastei (mais|menos)$/.test(q) && text.trim().endsWith("?"))
    return {kind:"read",tool:"compare_periods",month:previous?.month};
  if (/^(?:da (?:pra|para)|eu consigo|sera que (?:eu )?posso) comprar /.test(q)) {
    return parseAiIntent(q.replace(/^.+? comprar /,"posso comprar "),today);
  }
  if (/^(?:quanto (?:eu )?(?:gastei|recebi|paguei)|meus gastos) (?:hoje|ontem|(?:nessa|esta|essa|nesta) semana|semana passada|(?:este|esse) ano)$/.test(q))
    return {kind:"clarify",text:"Aqui consigo separar os valores por mês. Para conferir um dia ou uma semana, use o filtro de período em Lançamentos."};
  const direct = parseAiIntent(text,today);
  const unknown = direct.kind === "unsupported" && direct.unmatched;
  if (!unknown && direct.kind !== "read" && direct.kind !== "education") return direct;
  const { body, month } = splitPeriod(q,today,previous);
  if (month === null || (month && !isISODate(month + "-01"))) return { kind:"clarify",text:"Qual mês e ano você quer consultar?" };
  const follow = /^(?:e |agora |na verdade |quis dizer )/.test(body);
  const subject = body.replace(/^(?:e |agora |na verdade |quis dizer )/,"");
  const when = month ?? (follow ? previous?.month : undefined);
  if (month && /^(?:e|agora|na verdade|quis dizer|eu quis dizer)?$/.test(body)) {
    if (!previous || previous.topic === "free") return { kind:"clarify", text:"Quer consultar gastos, receitas ou faturas de " + monthLabel(month) + "?" };
    if (previous.topic === "simulate_purchase") return { kind:"read",tool:previous.topic,month,amountCents:previous.amountCents,installments:previous.installments };
    return { kind:"read", tool:previous.topic, month, details:previous.details,
      query:previous.topic === "get_invoices" ? undefined : previous.query };
  }
  if (previous?.topic === "simulate_purchase") {
    const parts = /^(?:(?:se eu )?(?:parcelar|dividir|pagar|fizer) )?(?:em )?(\d+) *(?:x|vezes|parcelas)$/.exec(subject);
    if (parts && (Number(parts[1]) < 1 || Number(parts[1]) > Math.min(MAX_OCCURRENCES,previous.amountCents)))
      return {kind:"clarify",text:"Essa quantidade de parcelas não é válida. Cada parcela precisa ter pelo menos um centavo."};
    if (parts || /^(?:a vista|sem parcelar)$/.test(subject)) return {
      kind:"read",tool:"simulate_purchase",amountCents:previous.amountCents,installments:parts ? Number(parts[1]) : 1,month:month ?? previous.month,
    };
  }
  if (/^(?:por que|pq|como assim|(?:pode )?(?:me )?(?:explica|explicar|detalha|detalhar)(?: melhor| isso)?|quais (?:foram|gastos|compras|lancamentos)|o que entrou nessa conta|mostra os detalhes)$/.test(subject)) {
    if (previous?.topic === "analyze_expenses")
      return { kind:"read",tool:"analyze_expenses",month:previous.month,query:previous.query,details:true };
    if (previous?.topic === "compare_periods") return { kind:"read",tool:"spending_changes",month:previous.month };
    if (previous?.topic === "get_invoices") return { kind:"read",tool:"get_invoices",month:previous.month,query:previous.query,details:true };
    if (previous?.topic === "analyze_cash_flow" || previous?.topic === "forecast_balance")
      return { kind:"read",tool:"analyze_expenses",month:previous.month };
  }
  if (/^(?:(?:as? |minhas? )?faturas?|(?:quanto (?:eu )?(?:gastei|devo|vou pagar) )?(?:no |do )?(?:cartao|credito))$/.test(subject))
    return {kind:"read",tool:"get_invoices",month:when};
  if (previous?.topic === "get_balance" && follow && /^(?:no|na|do|da) /.test(subject) && unknown)
    return {kind:"read",tool:"get_balance",month:when,query:subject.replace(/^(?:no|na|do|da) (?:conta )?/,"")};
  const account = /^(?:quanto (?:eu )?tenho|qual (?:e )?(?:o )?(?:meu )?saldo|saldo) (?:no|na|do|da) (?:minha |meu )?(?:conta )?(.+)$/.exec(subject);
  if (account && !/^(?:mes|conta|banco|total|geral|cartao|credito|investimentos?)$/.test(account[1]))
    return {kind:"read",tool:"get_balance",month:when,query:account[1]};
  if (/^(?:quanto (?:eu )?(?:tenho|tenho de dinheiro|tem na conta)|qual (?:e )?(?:o )?meu saldo|meu saldo|saldo)$/.test(subject))
    return {kind:"read",tool:"get_balance",month:when};
  if (/^(?:quanto (?:me )?(?:sobrou|sobra|restou|entrou e saiu)|como (?:to|estou) (?:de grana|financeiramente)|como (?:ta|esta|foi) (?:o )?meu mes|balanco do mes)$/.test(subject))
    return {kind:"read",tool:"analyze_cash_flow",month:when};
  if (/^(?:quanto (?:vai (?:me )?sobrar|deve sobrar|sobra no (?:fim|final) do mes)|vou fechar (?:o )?mes (?:no vermelho|no positivo))$/.test(subject))
    return {kind:"read",tool:"forecast_balance",month:when};
  if (/^(?:(?:o )?que (?:ainda )?(?:tenho (?:pra|para|que)|falta) pagar|quanto (?:ainda )?falta pagar|quais (?:sao )?(?:as )?contas (?:que )?(?:faltam|tenho (?:pra|para) pagar))$/.test(subject))
    return {kind:"read",tool:"get_upcoming",month:when};
  if (/^(?:(?:quanto (?:eu )?)?(?:recebi|ganhei|entrou)|(?:as )?(?:minhas )?(?:entradas|receitas))$/.test(subject))
    return {kind:"read",tool:"analyze_income",month:when};
  if (/^(?:(?:pra |para )?onde (?:foi|vai|(?:ta|esta) indo) (?:o )?meu dinheiro|(?:com (?:o )?que|onde) (?:eu )?(?:gastei|gasto|(?:to|estou) gastando) mais|quanto (?:eu )?(?:ja )?(?:gastei|gasto|paguei|saiu)(?: (?:ao todo|no total))?|(?:os )?(?:meus )?gastos|quanto deu de despesas)$/.test(subject))
    return {kind:"read",tool:"analyze_expenses",month:when};
  const filter = /^(?:quanto (?:eu )?(?:ja )?(?:gastei|paguei|gasto|estou gastando|to gastando)|(?:meus )?(?:gastos|despesas)) (?:com|em|no|na|de) (.+)$/.exec(subject)
    ?? (follow && previous?.topic === "analyze_expenses" ? /^(?:com |em |no |na |de |so (?:com )?)(.+)$/.exec(subject) : null);
  if (filter && !/^(?:cada |qual |que )?categorias?$/.test(filter[1].trim())) {
    const query = filter[1].trim();
    if (/^(?:hoje|ontem|essa semana|esta semana|semana passada|ano passado|este ano)$/.test(query))
      return {kind:"clarify",text:"Consigo separar esses gastos por mês. Qual mês você quer ver?"};
    return {kind:"read",tool:"analyze_expenses",query,month:when};
  }
  if (previous && /^(?:compare|compara|comparar|comparado com o mes anterior|gastei mais|gastei menos)$/.test(subject))
    return {kind:"read",tool:"compare_periods",month:month ?? previous.month};
  if (unknown && (awaitingName || follow) && /^[a-z][a-z -]{1,60}$/.test(subject) &&
    !/^(?:por que|como|quanto|qual|quando|o que|mas|me|eu|se|quero|tem|preciso|nao)\b/.test(subject)) {
    if (previous?.topic === "analyze_expenses" || (previous?.topic === "get_balance" && awaitingName))
      return {kind:"read",tool:previous.topic,month:month ?? previous.month,query:subject};
  }
  if (direct.kind === "read" && month && !direct.month) return {...direct,month};
  if (unknown && q !== normalizeAiText(text)) {
    const retry = parseAiIntent(q,today);
    if (retry.kind === "read" || retry.kind === "education") return retry;
  }
  return direct;
}
