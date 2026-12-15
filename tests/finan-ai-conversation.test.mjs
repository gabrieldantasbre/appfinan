import assert from "node:assert/strict";
import { test } from "node:test";
import { demoData, decodeData, scheduledTransactions, serializeBackup } from "../src/lib/finance.ts";
import { applyFinanAICommand } from "../src/lib/finan-ai/orchestrator.ts";
import { AI_PERMISSIONS } from "../src/lib/finan-ai/types.ts";

const now = new Date(2026,11,13,12);
const today = "2026-12-13";
function chat(grants = AI_PERMISSIONS.map(p=>p.id)) {
  let data = demoData(now);
  data.transactions.push({...data.transactions.find(t=>t.category==="food"),id:"prior",date:"2026-11-10",amountCents:1324});
  const command = c => {
    data = decodeData(JSON.parse(JSON.stringify(applyFinanAICommand(data,c,now,today))),true);
    assert.ok(data.finanAI);
    return data.finanAI.conversations.find(c=>c.id===data.finanAI.activeId)?.messages.at(-1);
  };
  command({type:"permissions",mode:"assisted",grants});
  return { command, ask:(text,month="2026-12")=>command({type:"send",text,month}),get data(){return data;} };
}

test("uma conversa mantém o filtro, corrige o mês, troca de categoria e explica os lançamentos",()=>{
  const app=chat();
  const first=app.ask("Oi, vc pode me dizer qto eu gastei com transporte esse mês?");
  assert.equal(first.card.summary.cents,18000);
  assert.equal(first.card.title,"Transporte");
  assert.equal(app.ask("E no mês passado?").card.summary.cents,0);
  const previous=app.ask("E com alimentação?");
  assert.equal(previous.context.month,"2026-11");
  assert.equal(previous.card.summary.cents,1324);
  const detail=app.ask("Me explica melhor");
  assert.match(detail.card.rows.at(-1).label,/Supermercado/);
  assert.equal(app.ask("Na verdade em dezembro de 2026").card.summary.cents,45440);
  assert.equal(app.ask("Quanto gastei no mercado?").card.summary.cents,38640);
  const missing=app.ask("Quanto gastei com brinquedos?");
  assert.match(missing.card.text,/Não encontrei/);
  assert.equal(missing.card.summary,undefined);
  assert.equal(app.ask("Supermercado").card.summary.cents,38640);
  assert.equal(app.ask("E transporte?").card.summary.cents,18000);
  assert.equal(app.ask("E as entradas?").context.topic,"analyze_income");
  assert.equal(app.ask("Gastei mais?").context.topic,"compare_periods");
  assert.equal(app.ask("Quanto gastei hoje?").card,undefined);
  assert.equal(app.data.finanAI.proposals.length,0);
});

test("a linguagem informal seleciona a consulta certa e uma pergunta nova substitui o assunto",()=>{
  const {ask}=chat();
  assert.match(ask("Oi, tudo bem?").text,/Oi!/);
  assert.equal(ask("Pra onde tá indo meu dinheiro?").context.topic,"analyze_expenses");
  const cash=ask("Quanto sobrou esse mês?");
  assert.equal(cash.context.topic,"analyze_cash_flow");
  assert.equal(cash.card.summary.cents,cash.card.rows[2].cents);
  assert.equal(ask("E as entradas?").context.topic,"analyze_income");
  assert.equal(ask("Quanto vai sobrar?").context.topic,"forecast_balance");
  assert.equal(ask("Quanto tenho no Nubank?").card.summary.cents,100000);
  assert.equal(ask("E no Inter?").card.rows[0].label,"Minha conta Inter");
  assert.equal(ask("O que falta pagar este mês?").context.topic,"get_upcoming");
  assert.equal(ask("Quanto tenho livre?").context.topic,"free");
  assert.match(ask("Por quê?").card.text,/anterior/);
  assert.match(ask("Valeu!").text,/Por nada/);
  assert.ok(ask("você não me entendeu").choices.length);
  assert.ok(ask("não sei nem como começar").choices.length);
});

test("simulação aceita mudar só as parcelas e a primeira cobrança sem criar propostas",()=>{
  const app=chat();
  const before=app.data.transactions;
  assert.equal(app.ask("Consigo comprar 900 em 3x?").card.summary.cents,30000);
  assert.equal(app.ask("E se eu dividir em 6x?").card.summary.cents,15000);
  assert.equal(app.ask("E no mês seguinte?").context.month,"2027-01");
  assert.equal(app.ask("E à vista?").card.summary.cents,90000);
  assert.equal(app.ask("E em 0x?").card,undefined);
  assert.deepEqual(app.data.transactions,before);
  assert.equal(app.data.finanAI.proposals.length,0);
});

test("os detalhes da fatura respeitam parcelas, competência e permissões separadas",()=>{
  const app=chat(["invoices"]);
  const card={id:"card",name:"Meu cartão",icon:"airplane-outline",closingDay:10,dueDay:5,limitCents:200000,paymentAccountId:"demo-inter"};
  app.data.cards.push(card);
  app.data.transactions.push(...scheduledTransactions({id:"roupa",date:today,type:"expense",category:"shopping",
    amountCents:10001,accountId:"demo-inter",status:"pending",paymentMethod:"credit",cardId:card.id,description:"Roupa"},
    {kind:"installment",interval:"monthly",count:2},"series",card));
  assert.equal(app.ask("Quanto está a fatura de janeiro de 2027?").card.summary.cents,5001);
  const denied=app.ask("Quais compras?");
  assert.equal(denied.card,undefined);
  assert.equal(denied.permission,"transactions");
  app.command({type:"permissions",mode:"read",grants:["invoices","transactions"]});
  assert.equal(app.ask("Quanto está minha próxima fatura?").context.month,"2027-01");
  assert.match(app.ask("Detalha").card.rows[0].label,/Roupa · 1\/2/);
  const feb=app.ask("E em fevereiro?");
  assert.match(feb.card.rows[0].label,/Roupa · 2\/2/);
  assert.equal(feb.card.rows[0].cents,5000);
  app.command({type:"permissions",mode:"read",grants:["invoices"]});
  const last=app.data.finanAI.conversations[0].messages.at(-1);
  assert.equal(last.context,undefined);
  assert.equal(last.card,undefined);
});

test("o contexto é isolado por conversa, recalcula e desaparece com a revogação",()=>{
  const app=chat();
  app.ask("Quanto gastei com alimentação?");
  const id=app.data.finanAI.activeId;
  app.command({type:"new"});
  assert.equal(app.ask("E no mês passado?").card,undefined);
  app.command({type:"select",id});
  app.data.transactions.find(t=>t.id==="prior").amountCents=20000;
  assert.equal(app.ask("E no mês anterior?").card.summary.cents,20000);
  assert.equal(JSON.parse(serializeBackup(app.data)).data.finanAI,undefined);
  app.command({type:"permissions",mode:"read",grants:["transactions"]});
  assert.ok(app.data.finanAI.conversations.find(c=>c.id===id).messages.every(m=>!m.card && !m.context));
  assert.equal(app.ask("Quanto gastei com alimentação?").permission,"categories");
  assert.equal(app.ask("E no mês anterior?").card,undefined);
});

test("uma continuação nunca autoriza ações nem altera rascunhos de outro assunto",()=>{
  const app=chat();
  assert.match(app.ask("Gastei 45 no mercado").text,/Qual conta/);
  const proposal=app.data.finanAI.proposals[0];
  app.ask("Quanto tenho?");
  app.ask("Inter");
  app.ask("Sim");
  assert.deepEqual(app.data.finanAI.proposals,[proposal]);
  assert.equal(app.data.finanAI.proposals[0].status,"missing");
  assert.match(app.ask("Pague o boleto de R$ 45").text,/fora do Finan/);
});
