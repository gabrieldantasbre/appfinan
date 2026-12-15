import type { FinanceData } from "../../types";
import { displayDate, parseMoney, transactionMonth } from "../finance.ts";
import { launchDateRange } from "../launch-view.ts";
import { available, explainChange, budgetSummary, fixedCosts, upcoming } from "../planning.ts";
import { goalForecast } from "../goals.ts";
import { goalProgress, investmentPortfolio } from "../investments.ts";
import { normalizeAiText } from "./intent.ts";
import { AI_PERMISSIONS, hasAiPermission, type AiCard, type AiPermissions } from "./types.ts";

const percent = (n: number) => (100 * n).toFixed(1).replace(".",",") + "%";

export function plannerAnswer(message: string, data: FinanceData, permissions: AiPermissions, today: string) {
  const q = normalizeAiText(message).replace(/[?.!]+$/, "");
  const month = today.slice(0,7);
  function query(required: string[], run: () => AiCard) {
    const denied = required.find(id => !hasAiPermission(permissions,id));
    if (denied) return { permission: denied, required, notice: "Ative o acesso “" + AI_PERMISSIONS.find(p => p.id === denied)?.label + "” para esta consulta." };
    return { permission:required[0], required, card:run() };
  }
  if (/^(quanto (eu )?posso gastar (hoje|ate)|(?:por que|pq) (meu |o )?saldo livre|quanto (eu )?(tenho|esta|ta) livre|(?:qual (?:e )?)?(?:o )?meu saldo livre|quanto (?:me )?sobra (?:pra|para) gastar)/.test(q)) {
    return query(["balance","accounts","transactions","invoices","goals","investments"], () => {
      const f = available(data,today);
      const explanation = /^(por que|pq) /.test(q);
      if (explanation && data.previousFree) {
        const old = data.previousFree;
        const {changes,total} = explainChange(old,f);
        const dateChange = old.until !== f.until ? " A referência mudou de " + displayDate(old.until) + " para " + displayDate(f.until) + "." : "";
        return { title:total < 0 ? "Queda no valor livre" : "Variação do valor livre",
          text:"Comparação com o saldo anterior à última alteração registrada em " + displayDate(old.date) +
            ". Os valores negativos reduzem o livre." + dateChange,
          rows:[{label:"Antes",cents:f.free-total},...changes,{label:"Variação",cents:total},{label:"Agora",cents:f.free}] };
      }
      return { title:"Livre até " + displayDate(f.until),
        summary:{before:f.free < 0 ? "Faltam " : "Você tem ",cents:Math.abs(f.free),
          after:(f.free < 0 ? " para cobrir os compromissos até " : " livres até ") + displayDate(f.until) + "."},
        text:(explanation ? "Ainda não tenho uma posição anterior para comparar. " : "") +
          "Descontei as pendências vencidas e as que vencem até essa data. Deixei de fora o dinheiro que ainda vai entrar.",
        rows:[{label:f.free < 0 ? "Déficit" : "Livre",cents:f.free},{label:"Por dia · " + f.days + " dias",cents:f.daily},
          {label:"Saldo atual",cents:f.balance},{label:"Contas",cents:-f.bills},{label:"Faturas",cents:-f.invoices},
          {label:"Transferências e aportes",cents:-f.transfers},{label:"Reservas",cents:-f.protectedCents},{label:"Margem",cents:-f.margin},
          ...(f.unassigned ? [{label:"Fora do cálculo · sem conta",cents:f.unassigned}] : [])] };
    });
  }
  if (/^quais contas vencem (n?esta|essa) semana/.test(q)) return query(["transactions","invoices","cards"], () => {
    const end = launchDateRange(today,"week").end;
    const list = upcoming(data,today,end);
    return { title:"Vencimentos até " + displayDate(end), text:list.length + " pendências com data, de hoje até domingo. Faturas agrupadas por cartão.",
      rows:[{label:"Total", cents:list.reduce((s,e)=>s+e.cents,0)},...list.map(e => ({ label:displayDate(e.date) + " · " + e.name, cents:e.cents }))] };
  });
  if (/^quanto (estou gastando com assinaturas|da minha renda .*comprometid)/.test(q)) {
    return query(["transactions"], () => {
      const sub = q.includes("assinaturas");
      const result = fixedCosts(data,month,sub);
      if (!sub) {
        const salary = data.settings.monthlySalaryCents;
        const spending = data.transactions.reduce((sum,t) => sum + (t.type === "expense" && transactionMonth(t) === month ? t.amountCents : 0),0);
        return { title:"Renda comprometida", text:salary ? percent(spending / salary) +
          " do salário em despesas pagas e pendentes por vencimento. As fixas já estão incluídas." : "Configure o salário para calcular o percentual.",
          rows:[{label:"Despesas do mês",cents:spending},{label:"Despesas fixas",cents:result.monthly},...(salary ? [{label:"Salário cadastrado",cents:salary}] : [])] };
      }
      return { title:"Assinaturas e serviços", text:
        "Categoria de assinaturas por vencimento, incluindo pendências. " +
        (result.share === null ? "Configure o salário para comparar a renda." : percent(result.share) + " do salário cadastrado neste mês."),
        rows:[{label:month,cents:result.monthly},{label:"12 meses desde " + month,cents:result.annual}] };
    });
  }
  if (/^como estao meus orcamentos/.test(q)) {
    return query(["transactions","categories","budget"], () => {
      const rows = budgetSummary(data,month);
      return { title:"Limites por categoria",text:rows.length ? "Consumo por vencimento, com pendências." : "Configure limites em Planejar.",
        rows:rows.map(b => ({label:b.name + " · " + percent(b.ratio),cents:b.used})) };
    });
  }
  if (/^(quanto preciso guardar para|se eu economizar .+ (por mes|mensais))/.test(q)) {
    return query(["goals","investments"], () => {
      const title = "Previsão da meta";
      const matches = data.goals.filter(g => normalizeAiText(g.name).split(/\s+/).some(w => w.length >= 4 && !["para","comprar","minha","meta"].includes(w) && q.split(/\s+/).includes(w)));
      const goal = matches.length === 1 ? matches[0] : data.goals.length === 1 && /minha meta/.test(q) ? data.goals[0] : undefined;
      if (!goal) return { title, text:"Cadastre o objetivo ou informe uma única meta pelo nome." };
      const raw = /economizar\s+(?:r\$\s*)?([\d.,]+)/.exec(q);
      const monthly = raw ? parseMoney(raw[1]) : goal.monthly;
      if (monthly === null || (q.startsWith("se eu") && !raw)) return { title, text:"Informe uma contribuição mensal válida." };
      const saved = goalProgress(data.investments,investmentPortfolio(data.investments,today).vaultBalances,goal).savedCents;
      const f = goalForecast(goal,saved,today,monthly);
      return { title:goal.name, text:f.status + ". " + (f.months === null ? "Informe um aporte mensal." :
        "Com aportes mensais sem rendimento, faltam " + f.months + " meses" + (f.finish ? " até " + displayDate(f.finish) : "") + "."),
        rows:[{label:"Faltam",cents:f.remaining},{label:"Aporte considerado",cents:monthly ?? 0},
          ...(f.required !== null ? [{label:"Necessário por mês",cents:f.required}] : [])] };
    });
  }
}
