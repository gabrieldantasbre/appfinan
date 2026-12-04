# Finan AI

## Arquitetura

O Finan usa Expo SDK 58, React Native, TypeScript e Expo Router. O cadastro financeiro já reunia contas, cartões, categorias, lançamentos, investimentos, metas e preferências em um documento JSON no AsyncStorage. A linha de base da aplicação tinha 59 testes e operava com um conjunto de dados por instalação. O armazenamento financeiro continua local.

`FinanAIProvider` conecta o chat a `FinanceProvider`. O orquestrador classifica a mensagem em português, verifica a permissão e chama a ferramenta local, solicita um esclarecimento ou prepara uma proposta. Os cálculos reutilizam as funções do Finan para contas, faturas, categorias, metas e investimentos. As propostas passam pela fila de `FinanceSession`, pela validação de `decodeData` e pela mesma persistência dos formulários financeiros. O serviço `saveManualTransaction` é compartilhado com o fluxo de lançamentos.

O gateway opcional executa perguntas de educação financeira com um adaptador de modelo em um processo Node.js. O usuário envia cada pergunta explicitamente pela opção em **Finan AI → Ajustes**. A chamada transmite a pergunta e o token de acesso ao gateway. O adaptador transmite somente a pergunta e as instruções educativas ao provedor. Os dados do cadastro, o histórico local e as propostas permanecem no Finan.

## Interface e permissões

- O atalho flutuante no mobile abre a tela do Finan AI. No desktop, o painel à direita pode ser reduzido, ampliado, minimizado, fechado ou aberto em tela cheia. O histórico da conversa permanece disponível ao navegar.
- O chat aceita perguntas livres em português brasileiro para as intenções implementadas. O intérprete local trata cada pedido por vez e pede detalhes quando faltam dados. Datas seguem o calendário local do aparelho e valores são exibidos em BRL.
- **Conversas** permite abrir uma conversa anterior, criar uma nova ou excluir uma conversa. **Atividade** mostra alterações de acesso e resultados de propostas. **Guias** preserva os conteúdos educativos e a calculadora de reserva.
- O modo inicial **Só orientação** usa educação financeira genérica. **Consulta** libera os escopos de leitura escolhidos. **Assistido** permite também preparar alterações de acordo com os escopos de escrita. Cada consulta e confirmação verifica os escopos aplicáveis. A revogação oculta cartões do escopo revogado e cancela propostas pendentes que dependem dele.

## Ferramentas

| Capacidade | Ferramentas e comportamento |
| --- | --- |
| Saldos e contas | `get_balance` e `get_accounts`. O saldo considera os lançamentos realizados no Finan e as contas incluídas no total. |
| Lançamentos e agenda | `get_transactions`, `search_transactions` e `get_upcoming`. Itens do extrato, busca por descrição e vencimentos registrados. |
| Cartões | `get_credit_cards` e `get_invoices`. Limites cadastrados, fechamento, vencimento e faturas agrupadas pelas compras registradas. |
| Cadastro financeiro | `get_categories`, `get_goals`, `get_budgets` e `get_investments`. Categorias ativas, progresso de metas, limite mensal geral e carteira com cotações cadastradas ou estimativa pelo custo. |
| Análises | `analyze_expenses`, `analyze_income`, `analyze_cash_flow`, `compare_periods` e `forecast_balance`. Resultados realizados e previstos ficam identificados. A comparação mensal considera dias equivalentes quando o mês atual está incompleto. |
| Simulações | `simulate_purchase` exige acesso aos lançamentos e estima o efeito do valor à vista ou da primeira parcela no mês escolhido. `simulate_investment` usa as premissas informadas pelo usuário para calcular juros simples ou compostos, com taxa constante e resultado arredondado para centavos. |
| Relatório mensal | `generate_report`. Produz um resumo estruturado no chat. A exportação CSV de um cartão de relatório exige a permissão própria e fica indisponível enquanto os valores estiverem ocultos. O CSV usa valores em BRL e protege campos de texto contra interpretação como fórmulas. |
| Propostas operacionais | Intenções de criar receita, despesa e transferência interna, corrigir o valor de um lançamento, excluir um lançamento, criar meta e ajustar o limite mensal geral. |

### Confirmação e integridade

1. O chat prepara uma proposta identificada e vinculada à conversa ativa. O cartão mostra os dados interpretados, assinala informações ausentes e sinaliza registros semelhantes.
2. A proposta vale por 15 minutos. Ajustar os dados cria outro identificador e cancela a versão anterior. A autorização vem do botão de confirmação no cartão. A exclusão individual acrescenta uma confirmação específica.
3. Na fila de gravação, o serviço confere escopo, conversa, expiração, campos e versão dos dados. Se detectar mudança, bloqueia a proposta ou apresenta outra para confirmação.
4. O lançamento criado pelo chat usa um identificador derivado da proposta. A fila da sessão confirma cada proposta uma vez e grava a alteração financeira e a atividade juntas no documento local. Em falha de persistência, a interface conserva o estado anterior.
5. O botão **Desfazer operação** revalida o escopo e o estado atual. Uma mudança posterior no registro bloqueia a reversão.

Os valores são armazenados como centavos inteiros. Transferências internas exigem duas contas distintas e ficam fora das receitas e despesas consolidadas. Compras no cartão seguem o cálculo existente da competência e do vencimento. Registros gerados por salário automático ou investimentos devem ser alterados no módulo de origem. Novas metas acompanham o valor objetivo sem debitar o caixa.

### Persistência, backup e demonstração

O estado opcional `FinanceData.finanAI` tem versão própria `1` no documento existente `@appfinan/data/v1`. Instalações e backups anteriores continuam legíveis sem migração SQL. Os limites locais são 12 conversas, 40 mensagens por conversa, 60 propostas e 120 eventos de atividade.

A exportação JSON do Finan exclui conversas, permissões e propostas. Na restauração, as finanças do backup passam pela validação existente. A sessão cancela o acesso do Finan AI, limpa propostas e cartões de consulta antigos, conserva as mensagens locais restantes e registra a alteração na atividade. A demonstração tem estado temporário isolado e usa apenas dados fictícios.

## Instalação e verificação

No diretório do projeto, use Node.js 24 ou superior e inicie o Expo.

```powershell
npm install
npm start
```

`npm run web` abre a prévia responsiva no navegador. No Expo Go, confira a aba **Assistente** ou o atalho flutuante. Para exercitar o fluxo com dados fictícios, abra a demonstração, autorize os escopos desejados em **Finan AI → Ajustes** e tente “Qual é meu saldo?”, “Analise meus gastos este mês” e “Gastei R$ 85 no mercado hoje”. Para registrar um lançamento, selecione uma conta e uma categoria quando necessário e confirme os dados apresentados. Para testar um cenário hipotético, envie “Simule R$ 1.000 a 1% ao mês por 12 meses”.

```powershell
npm run lint
npm run typecheck
npm test
npm run export
```

Os 59 testes existentes passaram na linha de base. As novas suítes cobrem o intérprete, as consultas, a autorização, a confirmação duplicada, a revisão, a expiração, a revogação, os conflitos, a falha de persistência, a reversão e o isolamento da demonstração. O gateway passou em oito testes com provedor simulado, incluindo autenticação, origem, cota, concorrência, timeout e validação do resultado.

A suíte final passou com 88 testes. O lint, a checagem de tipos e a exportação de bundles Android, iOS e web passaram. A prévia no Chromium foi conferida em larguras de 320, 390 e 1280 pixels, com criação e revisão de propostas, exclusão e reversão, histórico, revogação, proteção de valores e download CSV. Uma execução no navegador também verificou o envio explícito e a resposta do gateway com provedor simulado. A validação em aparelhos físicos segue pendente.

## Gateway externo

O endpoint implementado é `POST /api/ai/chat`. Recebe `Authorization: Bearer <token>` e `{"message":"pergunta educativa"}`. Responde com `{"text":"resposta"}` ou com um código de erro em JSON. O servidor limita origens web, tamanho de entrada, concorrência, frequência de chamadas e prazo do provedor. Tokens são verificados contra hashes provisionados no ambiente.

O app habilita a opção com `EXPO_PUBLIC_FINAN_AI_URL`, que deve conter somente a origem do gateway. Em desenvolvimento web, é possível usar `http://127.0.0.1:8787`; em outros ambientes, configure uma origem HTTPS. A variável é pública e deve conter apenas a URL. A chave OpenAI fica no servidor. Consulte configuração, limites e revogação no [README do gateway](../server/README.md).

O token do gateway fica no formulário enquanto ele estiver aberto. O gateway conserva contadores de uso em memória e descarta perguntas e respostas. A chamada à OpenAI usa saída estruturada e `store: false`. A retenção pelo provedor depende dos controles da conta. [Controles de dados da OpenAI](https://developers.openai.com/api/docs/guides/your-data)

## Limites e próximos incrementos

| Etapa | Entrega e dependências |
| --- | --- |
| Fundação e consulta | Chat, histórico, permissões, ferramentas locais e integração educativa opcional. A interpretação operacional cobre as intenções reconhecidas pelo Finan. |
| Operações assistidas | Confirmação, revisão, expiração, auditoria local e reversão. O escopo de escrita é individual e restrito aos tipos documentados acima. |
| Planejamento e relatórios | Metas, limite geral, projeção mensal, reserva, simulações de compra e investimento e relatório mensal no chat com CSV. Limites por categoria, análise de dívidas, projeções por data e períodos personalizados exigem evolução do modelo financeiro. |
| Identidade e backend financeiro | Segue pendente um backend financeiro autenticado com contas, isolamento entre usuários, persistência autoritativa, reautenticação e trilha protegida. O token do gateway autoriza apenas perguntas educativas. |
| Multimodalidade e automação | Anexos, OCR, importação CSV/OFX, voz, memória de longo prazo, notificações, automações e eventos em segundo plano seguem pendentes. |
| Integrações externas | Open Finance, transações bancárias reais e cotações online dependem de consentimento, serviços autorizados e validação específica. |

O AsyncStorage usa as proteções de armazenamento da plataforma. A instalação pressupõe controle do aparelho e do perfil do navegador. A auditoria fica no documento local e não é resistente a alterações externas nesse armazenamento. A fila coordena comandos em uma sessão do aplicativo; evite editar os mesmos dados em várias guias do mesmo navegador. O filtro de credenciais reconhece padrões comuns e depende de o usuário manter dados bancários e segredos fora do chat. A integração externa ainda precisa de validação ponta a ponta com credencial real e revisão de privacidade para seu ambiente de implantação.

## Arquivos

| Área | Arquivos |
| --- | --- |
| Novos módulos do app | `src/lib/finan-ai/` contém tipos, armazenamento, interpretação, catálogo de consultas, orquestração, ações e exportação de relatórios. `src/lib/transactions.ts` compartilha o fluxo de gravação dos lançamentos manuais. `src/state/FinanAIProvider.tsx` expõe o estado do assistente. |
| Nova interface | `src/components/FinanAI*.tsx` e `src/components/AssistantGuides.tsx`. |
| Arquivos existentes atualizados | `src/app/_layout.tsx`, `src/app/(tabs)/_layout.tsx`, `src/app/(tabs)/assistant.tsx`, `src/components/ResponsiveTabBar.tsx`, `src/components/ledger-ui.tsx`, `src/state/FinanceProvider.tsx`, `src/lib/finance.ts`, `src/lib/session.ts`, `src/lib/storage.ts`, `src/types.ts`, `.gitignore` e `README.md`. |
| Gateway e testes | `server/finan-ai.mjs`, `server/finan-ai-gateway.mjs`, `server/finan-ai-provider.mjs`, `server/README.md` e `tests/finan-ai-*.test.mjs`. |
