import type { ReadTool } from "./read.ts";

export const analysisShortcuts = [
  {
    id: "spending_changes", title: "Variação dos gastos", detail: "O que subiu ou caiu por categoria",
    question: "O que mudou nos meus gastos por categoria?", icon: "swap-vertical-outline",
  },
  {
    id: "overdue_expenses", title: "Contas vencidas", detail: "Despesas fora do cartão ainda pendentes",
    question: "Quais contas estão vencidas?", icon: "alert-circle-outline",
  },
  {
    id: "cash_flow_projection", title: "Projeção de 3 meses", detail: "Receitas, despesas e resultado previsto",
    question: "Mostre a projeção de 3 meses", icon: "trending-up-outline",
  },
] as const satisfies readonly { id: ReadTool; title: string; detail: string; question: string; icon: string }[];

export type AnalysisShortcut = (typeof analysisShortcuts)[number]["id"];
