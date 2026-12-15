import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeData, demoData, parseBackup, serializeBackup } from "../src/lib/finance.ts";
import { advancedReport, periodRange, reportHtml } from "../src/lib/advanced-report.ts";
import { syncSignals } from "../src/lib/alerts.ts";
import { upcomingReminders } from "../src/lib/reminders.ts";
import { applyFinanAICommand } from "../src/lib/finan-ai/orchestrator.ts";
import { AI_PERMISSIONS } from "../src/lib/finan-ai/types.ts";
import { parseAiIntent } from "../src/lib/finan-ai/intent.ts";
import { FinanceSession } from "../src/lib/session.ts";
import { saveManualTransaction } from "../src/lib/transactions.ts";
import { available } from "../src/lib/planning.ts";

const now = new Date(2028,1,28,8);
const today = "2028-02-28";
test("saldos compostos dependem de todas as autorizações, inclusive no histórico", () => {
  let d = demoData(now);
  function run(command) { d = decodeData(applyFinanAICommand(d, command, now, today),true); }
  const last = () => d.finanAI.conversations.at(-1).messages.at(-1);
  const ask = {type:"send", text:"Quanto posso gastar hoje?",month:"2028-02"};
  run({type:"permissions", mode:"read", grants:["balance"]});
  run(ask);
  assert.equal(last().card,undefined);
  const grants = AI_PERMISSIONS.map(p=>p.id);
  run({type:"permissions", mode:"read", grants});
  run(ask);
  assert.equal(last().card.rows[0].cents,available(d,today).free);
  run({type:"permissions", mode:"read", grants:grants.filter(g=>g!=="goals")});
  assert.equal(last().card,undefined);
  run({...ask,text:"Quanto gastei com alimentação neste mês?"});
  assert.equal(last().card.rows[0].cents,45440);
  assert.equal(parseAiIntent("Consigo comprar um produto de R$ 800 em quatro vezes?",today).installments,4);
});
test("relatório separa previsão, lançamentos e patrimônio e escapa HTML", () => {
  const d = demoData(now);
  d.accounts[0].name = "<script>alert(1)</script>";
  const range = periodRange("3","2028-02",today);
  assert.deepEqual(range,{ start:"2028-01-01",end:"2028-03-31" });
  const result = advancedReport(d,range.start,range.end,today,12);
  assert.equal(result.rows.filter(r=>r.label.startsWith("Projetado")).length,12);
  assert.ok(reportHtml(result).includes("&lt;script&gt;"));
});
test("alertas conservam identidade e deixam de existir quando a condição cessa", () => {
  const d = demoData(now);
  d.settings.reminders.smart = ["goal","budget","overdue","negative"];
  d.settings.monthlyBudgetCents = 500;
  d.goals[0].savedCents = d.goals[0].targetCents;
  const next = decodeData(syncSignals(d,now));
  const events = upcomingReminders(next,now);
  assert.equal(events.filter(e => e.id.startsWith("goal")).length,1);
  assert.equal(events.filter(e => e.id.startsWith("budget")).length,1);
  assert.deepEqual(syncSignals(next,now),next);
  next.goals = [];
  next.transactions = [];
  assert.deepEqual(upcomingReminders(next,now),[]);
});

test("cadastro, edição, consulta da queda e exclusão atualizam o mesmo saldo após restauração", async () => {
  let d = demoData(now);
  const session = new FinanceSession(d,async state => { d = state; },()=>{},()=>today);
  const amount = () => available(d,today).free;
  const initial = amount();
  const t = { id:"new",type:"expense",category:"food",description:"Mercado",date:today,
    status:"pending",amountCents:1000,accountId:d.accounts[0].id };
  await session.mutate(state => saveManualTransaction(state,t,undefined,false,today).data);
  assert.equal(amount(),initial-1000);
  await session.mutate(state => saveManualTransaction(state,{...t,amountCents:2300},undefined,false,today).data);
  assert.equal(amount(),initial-2300);
  await session.restore(parseBackup(serializeBackup(d)));
  const command = c => session.mutate(state => applyFinanAICommand(state,c,now,today));
  await command({type:"permissions",mode:"read",grants:AI_PERMISSIONS.map(p=>p.id)});
  await command({type:"send",text:"Por que meu saldo livre diminuiu?",month:"2028-02"});
  const card = d.finanAI.conversations[0].messages.at(-1).card;
  assert.equal(card.rows.find(r => r.label === "Variação").cents,-1300);
  assert.equal(card.rows.at(-1).cents,amount());
  await session.mutate(state => ({ ...state,transactions:state.transactions.filter(item => item.id !== t.id) }));
  assert.equal(amount(),initial);
});
