import assert from "node:assert/strict";
import { test } from "node:test";
import { demoData, parseBackup, serializeBackup, decodeData } from "../src/lib/finance.ts";
import { defaults } from "../src/lib/preferences.ts";
import { available, budgetSummary, copyBudgets, payday } from "../src/lib/planning.ts";
import { changeSeries, settle, syncFinance } from "../src/lib/recurring.ts";
import { saveManualTransaction } from "../src/lib/transactions.ts";

const today = "2028-02-14";
const accountId = "demo-inter";
function sample() {
  const d = demoData();
  d.accounts[0].openingBalanceCents = 200000;
  d.accounts[1].includeInTotal = false;
  d.settings.planning = { ...defaults, margin: 20000, referenceDay: 31 };
  d.goals = [{ id:"g", name:"Moto", targetCents:1600000, savedCents:40000, protect:true }];
  d.transactions = [];
  d.cards = [{id:"card", icon:"card-outline", name:"Card", limitCents:200000, closingDay:16, dueDay:20, paymentAccountId:accountId}];
  return d;
}
const bill = { id:"a", description:"Conta", type:"expense", status:"pending", category:"food", amountCents:45000, accountId, date:"2028-02-10" };
const credit = { ...bill, id:"c", paymentMethod:"credit", cardId:"card", invoiceDate:"2028-02-20", amountCents:35000 };
test("livre até o salário desconta uma vez e conserva o livre com baixa antecipada", () => {
  const d = sample();
  d.transactions = [bill,credit,{...bill,id:"r", type:"income", category:"salary",date:"2028-02-21"}];
  assert.equal(available(d,today).free,60000);
  assert.equal(available(d,today).daily,4000);
  assert.equal(available(d,today).overdue,45000);
  d.transactions = d.transactions.map(t => settle(t,"paid",today)).slice(0,2);
  assert.equal(available(decodeData(d),today).balance,120000);
  assert.equal(available(d,today).free,60000);
  assert.equal(payday(d,"2028-02-29"),"2028-03-31");
  assert.equal(payday(d,"2028-12-31"),"2029-01-31");
});
test("transferências e reservas fora do saldo não consomem orçamento", () => {
  const d = sample();
  d.goals[0].accountId = d.accounts[1].id;
  d.transactions = [bill, { ...bill, id:"t", type:"transfer", category:"transfer", destinationAccountId:d.accounts[1].id }];
  d.settings.planning.budgets = [{month:"2027-12", category:"food", limit:50000, repeat:true, alerts:[50,80,100,101]}];
  assert.equal(available(d,today).free,90000);
  assert.equal(budgetSummary(d,"2028-02")[0].alert,80);
  assert.equal(budgetSummary(d,"2028-02")[0].used,45000);
  d.accounts[1].includeInTotal = true;
  d.investments.vaults = [{id:"v",name:"Cofre",goalId:"g"}];
  assert.equal(available(d,today).protectedCents,0);
  d.settings.planning = copyBudgets(d.settings.planning,"2028-02","2028-03");
  assert.deepEqual(parseBackup(serializeBackup(d)),d);
  d.settings.planning.budgets.push(d.settings.planning.budgets[0]);
  assert.throws(() => decodeData(d));
});
test("fixas abertas avançam sem duplicar nem recriar exclusões, inclusive após pausas e backup", () => {
  let d = saveManualTransaction(sample(),bill,{kind:"fixed",interval:"quarterly",endDate:""},false,today).data;
  const id = d.rules[0].id;
  assert.equal(d.transactions[1].date,"2028-05-10");
  d.transactions.splice(1,1);
  d = parseBackup(serializeBackup(d));
  assert.equal(syncFinance(d,today),d);
  d = changeSeries(d,id,"pause",today);
  assert.equal(d.transactions.length,1);
  d = changeSeries(parseBackup(serializeBackup(d)),id,"resume",today);
  d = syncFinance(d,"2030-01-01");
  assert.ok(!d.transactions.some(t => t.date === "2028-05-10"));
  assert.equal(new Set(d.transactions.map(t => t.date)).size,d.transactions.length);
  d = saveManualTransaction(d,{ ...d.transactions[1],amountCents:5000 },undefined,true,today).data;
  assert.equal(d.rules[0].template.amountCents,5000);
  assert.equal(d.transactions.find(t=>t.id==="a").amountCents,45000);
  d = changeSeries(d,id,"cancel",today);
  assert.equal(syncFinance(d,"2031-01-01").transactions.length,1);
});
