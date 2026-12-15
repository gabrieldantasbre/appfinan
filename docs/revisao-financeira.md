# Revisão do Finan

## Caminho dos valores

O formulário envia centavos inteiros a `saveManualTransaction`. A sessão financeira sincroniza o salário e as recorrências, valida o documento e aguarda a gravação antes de atualizar os consumidores. Uma falha não confirma a operação na tela. A demonstração usa a mesma fila em memória.

| Indicador | Origem e regra | Onde conferir |
| --- | --- | --- |
| Saldo atual | Saldos iniciais mais baixas até hoje, transferências nas duas pontas e movimentação de investimentos. Só soma contas incluídas. | Início e Lançamentos |
| Resultado mensal | Recebido menos pago no mês selecionado. Compras usam a competência da fatura. | Início e Visão geral |
| Saldo previsto | Saldo atual mais efeitos futuros vinculados, inclusive vencidos a pagar. Receitas atrasadas sem baixa são ignoradas. | Início e Relatórios → Evolução |
| Valor livre | Saldo atual menos obrigações até a referência, transferências líquidas de saída, reservas protegidas e margem. Um vencimento já pago antecipadamente sai do caixa na baixa. | Início → Ver cálculo e Finan AI |
| Orçamento | Soma das despesas da categoria no mês da cobrança. Uma parcela pertence a um único mês. O limite geral também inclui as demais categorias. | Planejar e Finan AI |
| Meta | Saldo manual ou saldo do cofre vinculado. O valor restante e o aporte necessário nunca ficam negativos. | Metas e Finan AI |
| Simulação | Cria um cenário em memória usando a mesma divisão de parcelas, calendário, limite e projeção usados para lançamentos. | Posso comprar? |
| Patrimônio | Contas inclusive as excluídas do saldo geral, ações e cofres. Sem duplicar reservas lógicas. É uma medida de ativos registrados, sem deduzir dívidas futuras. | Relatórios → Evolução |

## Casos rastreados

- R$ 2.000 disponíveis, R$ 450 em contas, R$ 350 em crédito, R$ 400 protegidos e R$ 200 de margem resultam em R$ 600 livres. Em 15 dias, o limite diário é R$ 40. Dar baixa antecipada troca a pendência pela redução do saldo sem liberar novamente o valor.
- Uma compra de R$ 100,01 em 2x em 13/12/2026, com fechamento no dia 10 e vencimento no dia 5, gera R$ 50,01 em janeiro e R$ 50,00 em fevereiro de 2027. A baixa antecipada da primeira parcela preserva os meses das faturas. O ajuste de uma série antiga mantém os valores e a data da baixa.
- A compra de R$ 2.000,01 em três parcelas, feita em 31 de dezembro com fechamento no dia 20 e vencimento no dia 5, afeta janeiro, fevereiro e março por padrão. Com **Pelo fechamento**, afeta fevereiro, março e abril. O teste verifica o saldo final e o primeiro déficit.
- Uma meta de R$ 16.000 com R$ 4.000 acumulados e R$ 500 mensais requer 24 aportes. Ao migrar uma meta antiga, apenas diferenças posteriores compõem o histórico.
- Para explicar mudanças, o perfil conserva os componentes anteriores à última alteração do livre. A resposta exige todos os acessos envolvidos. Revogar um deles remove o cartão correspondente do histórico.
- A gravação usa uma cópia transitória por perfil. Um teste interrompe a escrita no meio do JSON, recupera o último registro confirmado e verifica o isolamento entre dois perfis.

## Arquivos desta implementação

| Área | Criados | Modificados |
| --- | --- | --- |
| Rotas em `src/app` | `planning.tsx`, `purchase.tsx` | `_layout.tsx`, `transaction.tsx`, `goal.tsx`, `(tabs)/index.tsx`, `(tabs)/goals.tsx`, `(tabs)/reports.tsx`, `(tabs)/notifications.tsx` |
| Interface em `src/components` | `PlanningCards.tsx`, `AdvancedReport.tsx` | `LaunchSchedule.tsx`, `FinanAIChat.tsx`, `ledger-ui.tsx`, `ui.tsx` |
| Regras em `src/lib` | `planning.ts`, `preferences.ts`, `projection.ts`, `purchase.ts`, `goals.ts`, `recurring.ts`, `alerts.ts`, `checkpoint.ts`, `advanced-report.ts`, `report-pdf.ts`, `report-pdf.web.ts` | `finance.ts`, `transactions.ts`, `accounts.ts`, `session.ts`, `storage.ts`, `reminders.ts` |
| Assistente em `src/lib/finan-ai` | `planner.ts` | `intent.ts`, `orchestrator.ts`, `read.ts`, `storage.ts`, `types.ts` |
| Estado | — | `src/types.ts`, `src/state/FinanceProvider.tsx`, `src/state/RemindersProvider.tsx` |
| Testes em `tests` | `planning.test.mjs`, `projection.test.mjs`, `checkpoint.test.mjs`, `intelligence.test.mjs`, `screens.test.mjs` | — |
| Configuração e documentação | `.github/workflows/validate.yml`, `docs/revisao-financeira.md` | `package.json`, `package-lock.json`, `app.json`, `README.md`, `docs/finan-ai.md` |

Os totais por cartão e os alertas sobre as próximas faturas usam `src/lib/card-overview.ts`. A prévia de parcelas do formulário e do simulador usa `src/components/InstallmentInvoices.tsx`.

## Verificação complementar em dispositivo

1. Usar a demonstração e alternar os temas. Conferir a ordem dos cartões, o teclado, a rolagem e a leitura por tecnologia assistiva.
2. Cadastrar uma série de teste no dia 31 e editar apenas a segunda ocorrência. Conferir faturas na Agenda, pausar, retomar e cancelar as próximas cobranças.
3. Simular parcelamento, voltar para revisar e verificar que o extrato segue intacto. Confirmar uma vez e conferir os centavos na fatura.
4. Conferir o compartilhamento de PDF e CSV no aparelho e a impressão PDF no navegador.
5. Sair da demonstração e usar um perfil de teste para ativar avisos, dar baixa em uma pendência e conferir o cancelamento no sistema operacional.
