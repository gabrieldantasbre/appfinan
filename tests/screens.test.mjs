import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { demoData, scheduledTransactions, transactionsForMonth, currency } from "../src/lib/finance.ts";
import { investmentPortfolio } from "../src/lib/investments.ts";
import { accountBalances, generalBalance } from "../src/lib/accounts.ts";
import { cardOverview } from "../src/lib/card-overview.ts";
import { applyFinanAICommand } from "../src/lib/finan-ai/orchestrator.ts";

const require = createRequire(import.meta.url);
const web = require("react-native-web");
const today = "2028-02-29";
const month = "2028-02";
const data = demoData(new Date(2028,1,29));
const balances = accountBalances(data,today);
const context = { data, today, month, balances, demo:true, cardsOverview:cardOverview(data,today),
  totalBalance:generalBalance(data.accounts,balances), monthlyItems:transactionsForMonth(data,month,today),
  portfolio:investmentPortfolio(data.investments,today), money:cents => data.settings.hideAmounts ? "R$ ••••" : currency(cents) };
let width = 320;
const mocks = {
  "react-native":{ ...web, useWindowDimensions:()=>({width,height:780}) },
  "react-native-safe-area-context":{SafeAreaView:web.View,useSafeAreaInsets:()=>({left:0,right:0,top:0,bottom:0})},
  "@expo/vector-icons/Ionicons":()=>null,
  "BrandMark":{BrandMark:()=>null},
  "expo-router":{router:{},useLocalSearchParams:()=>({})},
  "FinanceProvider":{useFinance:()=>context},
  "report-pdf":{}, "report-export":{},
};

// Isola navegação e módulos nativos. Renderiza o JSX das telas e os componentes compartilhados com RN Web.
const loaded = new Map();
function load(file) {
  const stem = file.split(/[\\/]/).at(-1);
  if (Object.hasOwn(mocks,stem)) return mocks[stem];
  const path = [file,file+".tsx",file+".ts"].find(p=>existsSync(p));
  if (loaded.has(path)) return loaded.get(path);
  const exports = {};
  loaded.set(path,exports);
  const code = ts.transpileModule(readFileSync(path,"utf8"),{fileName:path,compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true,
  }}).outputText;
  const local = ref => ref.startsWith(".") ? load(resolve(dirname(path),ref)) : mocks[ref] ?? require(ref);
  new Function("exports","require",code)(exports,local);
  return exports;
}
const { ThemeProvider } = load(resolve("src/theme"));
test("a navegação compacta preserva o acesso ao assistente e sinaliza a aba atual", () => {
  const { ResponsiveTabBar, destinations } = load(resolve("src/components/ResponsiveTabBar"));
  const routes = Object.keys(destinations).map(name => ({ name, key: name }));
  const render = (desktop, name) => renderToStaticMarkup(createElement(ResponsiveTabBar, {
    desktop, state: { routes, index: routes.findIndex(route => route.name === name) },
    insets: { top: 0, bottom: 20, left: 0, right: 0 },
  }));
  const mobile = render(false, "transactions");
  assert.equal(mobile.match(/role="tab"/g)?.length, 4);
  assert.match(mobile, /aria-label="Extrato"[^>]*aria-selected="true"/);
  assert.match(mobile, /Finan AI/);
  assert.match(mobile, /aria-label="Mais/);
  const desktop = render(true, "overview");
  assert.match(desktop, /aria-label="Visão geral"[^>]*aria-selected="true"/);
});

test("o carregamento mantém o nome acessível e bloqueia o botão em uso", () => {
  const { Button } = load(resolve("src/components/ui"));
  const { LedgerButton } = load(resolve("src/components/ledger-ui"));
  for (const component of [Button, LedgerButton]) {
    const html = renderToStaticMarkup(createElement(component, { title: "Salvar", busy: true, onPress() {} }));
    assert.match(html, /aria-label="Salvar"/);
    assert.match(html, /aria-busy="true"/);
    assert.match(html, /aria-disabled="true"/);
  }
});

test("chat exibe a resposta antes do cartão, protege o valor e mostra sugestões só na última resposta",()=>{
  const now = new Date(2028,1,29);
  let snapshot = applyFinanAICommand(data,{type:"permissions",mode:"read",grants:["transactions","categories"]},now,today);
  for (const text of ["Quanto gastei com alimentação?", "E com transporte?"]) {
    snapshot = applyFinanAICommand(snapshot,{type:"send",month,text},now,today);
  }
  mocks.FinanAIProvider = {useFinanAI:()=>({ready:true,state:snapshot.finanAI})};
  mocks.FinanAIOptions = mocks.FinanAIReportExport = mocks.FinanAIProposalCard = {};
  const {FinanAIChat} = load(resolve("src/components/FinanAIChat"));
  const wasHidden = data.settings.hideAmounts;
  try {
    for (const size of [320,375,1440]) for (const hidden of [false,true]) {
      width=size;
      data.settings.hideAmounts=hidden;
      const html=renderToStaticMarkup(createElement(ThemeProvider,{mode:hidden?"dark":"light"},createElement(FinanAIChat)));
      assert.ok(html.indexOf("esses gastos somam")>=0 && html.indexOf("esses gastos somam")<html.indexOf("Usei a categoria"));
      assert.equal(html.includes("180,00"),!hidden);
      assert.equal(html.includes("454,40"),!hidden);
      assert.equal(html.includes("••••"),hidden);
      assert.equal(html.match(/Opções de resposta/g)?.length,1);
    }
  } finally { data.settings.hideAmounts=wasHidden; }
});
test("a prévia de 2x e a edição da compra antiga mostram as faturas de janeiro e fevereiro", () => {
  const card = { id:"test-card", name:"Teste", closingDay:10, dueDay:5, paymentAccountId:data.accounts[0].id };
  const date = "2026-12-13";
  const render = (Component,props) => renderToStaticMarkup(createElement(ThemeProvider,{mode:"light"},createElement(Component,props)));
  const { InstallmentInvoices } = load(resolve("src/components/InstallmentInvoices"));
  const props = { card, date, count:2, onChange:()=>{} };
  assert.match(render(InstallmentInvoices,{...props,value:"next"}), /2 faturas mensais · 05\/01\/2027 a 05\/02\/2027/);
  assert.match(render(InstallmentInvoices,{...props,value:"closing"}), /2 faturas mensais · 05\/02\/2027 a 05\/03\/2027/);
  const transactions = scheduledTransactions({ id:"roupa", date, description:"Roupa", status:"pending",
    type:"expense", paymentMethod:"credit", cardId:card.id, category:"shopping", amountCents:10001, accountId:card.paymentAccountId },
    {kind:"installment",interval:"monthly",count:2,firstInvoice:"closing"}, "test",card);
  const router = mocks["expo-router"];
  const originalParams = router.useLocalSearchParams;
  try {
    context.data = {...data, cards:[card], transactions};
    router.useLocalSearchParams = () => ({id:transactions[0].id});
    const form = render(load(resolve("src/app/transaction")).default);
    assert.match(form,/Ajustar faturas desta compra para 05\/01\/2027 a 05\/02\/2027/);
    assert.match(form,/Vencimento da fatura · 05\/02\/2027/);
  } finally {
    context.data = data;
    router.useLocalSearchParams = originalParams;
  }
});
for (const size of [320,375,1440]) test("renderização do Finan em " + size + " px, nos dois temas", () => {
  width = size;
  const render = (Component,mode) => renderToStaticMarkup(createElement(ThemeProvider,{mode},createElement(Component)));
  for (const mode of ["light","dark"]) {
    data.settings.hideAmounts = mode === "dark";
    const home = render(load(resolve("src/app/(tabs)/index")).default,mode);
    assert.match(home,/Saldo atual/);
    for (const label of ["Despesa", "Receita", "Transferir", "Nova meta", "Posso comprar?", "Planejar"]) {
      assert.ok(home.includes(`aria-label="${label}"`), label);
    }
    assert.equal(home.includes("Alertas"),size < 1024);
    assert.equal(home.includes("••••"),data.settings.hideAmounts);
    for (const [path,title] of [["app/planning","Planejamento"],["app/transaction","Programação"],
      ["app/goal","Simular prazo"],["app/purchase","Simular compra"],["app/(tabs)/goals","Criar uma meta"]]) {
      assert.ok(render(load(resolve("src",path)).default,mode).includes(title),path);
    }
    const report = render(load(resolve("src/components/AdvancedReport")).AdvancedReport,mode);
    assert.equal(report.includes("Salvar PDF"),!data.settings.hideAmounts);
  }
});
