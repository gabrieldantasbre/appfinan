import assert from "node:assert/strict";
import { test } from "node:test";
import { demoData, parseBackup, serializeBackup } from "../src/lib/finance.ts";
import { goalForecast, withHistory } from "../src/lib/goals.ts";
import { projection } from "../src/lib/projection.ts";
import { simulate } from "../src/lib/purchase.ts";

const today = "2027-12-31";
test("a meta manual registra deltas sem movimentar contas e prevê 24 contribuições", () => {
  const d = demoData();
  const goal = withHistory(undefined,{ id:"g", name:"Moto", targetCents:1600000, savedCents:400000, monthly:50000, targetDate:"2029-12-31" },today);
  assert.deepEqual(goalForecast(goal,goal.savedCents,today),{ remaining:1200000, months:24, finish:"2029-12-31", required:50000, status:"No prazo" });
  d.goals = [withHistory(goal,{...goal,savedCents:300000},today)];
  assert.equal(d.goals[0].history[1].delta,-100000);
  assert.deepEqual(parseBackup(serializeBackup(d)),d);
});
test("simulação respeita o fechamento, centavos e compromissos futuros sem gravar", () => {
  const d = demoData();
  d.transactions = [];
  const accountId = d.accounts[0].id;
  d.cards = [{id:"card", name:"Card",icon:"card-outline",paymentAccountId:accountId,limitCents:200000,closingDay:20,dueDay:5}];
  const original = JSON.stringify(d);
  const p = { name:"Produto",amount:200000,interest:1,category:"food",date:today,accountId,count:3,cardId:"card" };
  const r = simulate(d,p,today);
  assert.equal(JSON.stringify(d),original);
  assert.deepEqual(r.installments.map(i => i.date),["2028-01-05","2028-02-05","2028-03-05"]);
  assert.equal(r.projected[3].balance,-50001);
  assert.equal(r.deficits[0],"2028-03");
  const closing = simulate(d,{...p,firstInvoice:"closing"},today);
  assert.deepEqual(closing.installments.map(i => i.date),["2028-02-05","2028-03-05","2028-04-05"]);
  assert.equal(closing.projected[4].balance,-50001);
  assert.equal(closing.deficits[0],"2028-04");
  assert.equal(r.rating,"Compromete o planejamento");
  assert.equal(simulate(d,{...p,count:1,interest:0,cardId:undefined},today).balance,-50000);
  d.settings = {...d.settings,monthlySalaryCents:1000,salaryAccountId:accountId,salaryStartMonth:"2028-01"};
  assert.deepEqual(projection(d,today,3).map(m=>m.balance),[150000,151000,152000]);
});

test("saldo anterior de meta antiga não vira contribuição no mês da migração", () => {
  const original = demoData().goals[0];
  const updated = withHistory(original,{ ...original,savedCents:original.savedCents+1 },today);
  assert.equal(updated.openingSaved,original.savedCents);
  assert.deepEqual(updated.history,[{date:today,delta:1}]);
});
