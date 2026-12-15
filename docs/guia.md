# Guia do Finan

[Voltar ao README](../README.md) · [Conferir os cálculos](revisao-financeira.md)

## Primeiros passos

Em **Início**, toque em **Explorar com exemplos** para conhecer as telas. Se já houver lançamentos, acesse **Mais → Configurações → Abrir demonstração**. Os exemplos ficam em memória. Toque em **Sair** no topo do Início ou reinicie o aplicativo para voltar aos seus registros.

## Contas e lançamentos

Em **Contas → Nova conta**, cadastre uma conta com banco, nome, ícone, saldo inicial e participação no saldo geral. O saldo inicial é a base antes dos lançamentos que serão vinculados à conta. Toque no nome de uma conta para editá-la. Todo novo lançamento exige uma conta. Transferências exigem duas contas diferentes. Os registros de versões anteriores ficam preservados como **Sem conta** e podem ser vinculados ao editar. Contas com histórico ou vínculo ao salário não podem ser excluídas.

Há opções para Inter, PicPay, Mercado Pago, Nubank, Itaú, Banco do Brasil, Caixa, Santander, Bradesco, C6 Bank, BTG Pactual e contas personalizadas. A escolha do banco ajuda a identificar a conta. O cadastro é manual.

Em **Início**, escolha **Despesa**, **Receita** ou **Transferir**. Informe a descrição, o valor, a data, a conta e o status. Para receitas e despesas, selecione a categoria. Observações e tags são opcionais. Use **Salvar lançamento** para concluir ou **Salvar e criar outro** para continuar no formulário.

Em **Extrato**, filtre por origem, tipo, categoria ou tag. Use a seleção para atualizar vários registros de uma vez. Em **Configurações → Preferências**, salve a ordem das datas, o período padrão e a exibição do saldo diário na tela de Lançamentos.

## Como interpretar os saldos

Os valores são calculados em **centavos inteiros**. Em **Início**, o resultado do mês selecionado representa seus lançamentos. Saldo atual, saldo previsto no fechamento do mês em curso e valor livre usam a data de hoje. O **Saldo Geral** em **Lançamentos** soma os saldos iniciais das contas incluídas e seus lançamentos pagos até a data atual. Contas excluídas mantêm seus próprios saldos e registros. Transferências descontam da origem e somam ao destino sem entrar nas receitas, despesas ou limite de gastos. Metas manuais protegidas reduzem o valor livre sem alterar o saldo da conta.

## Salário automático

Em **Perfil**, selecione a conta para receber o salário automático. A mudança vale para o mês atual e os próximos, preservando os meses anteriores.

O salário automático começa no mês em que é configurado. Antes do dia escolhido, aparece como receita pendente. A partir dessa data, entra como recebido. Dias 29, 30 ou 31 são ajustados para o último dia em meses mais curtos. Ao abrir ou retomar o app, os meses decorridos são registrados sem duplicação. Alterar o valor ou o dia ajusta o salário do mês atual e dos próximos, preservando os meses anteriores. Deixar o valor vazio ou zerado desativa os próximos lançamentos e remove o salário pendente deste mês. Recebimentos já realizados são mantidos ao desativar. Receitas de salário já registradas manualmente continuam independentes da programação automática.

## Cartões e faturas

Em **Cartões**, confira o limite disponível, o valor comprometido e as faturas, no total e por cartão. A previsão do próximo mês usa os vencimentos registrados e mostra o que ainda falta pagar. As parcelas de compras já feitas comprometem o limite, e marcar um lançamento como pago libera seu valor.

Nas despesas, escolha **Cartão de crédito**, vincule um cartão cadastrado e informe a data da compra. Em compras parceladas mensais, a primeira parcela vence por padrão no mês seguinte. Uma compra em 2x feita em dezembro entra nas faturas de janeiro e fevereiro. Confira as datas antes de salvar. Se a fatura do banco começar em outro mês, escolha **Pelo fechamento**. Essa opção aparece quando as datas diferem e também vale para a simulação em **Posso comprar?**.

Para corrigir uma compra que começa dois meses depois, abra uma das parcelas no Extrato, ative **Ajustar faturas desta compra**, confira as datas e salve. A opção exige a série mensal completa, com cartão e vencimentos consistentes. Nas parcelas pagas, a data da baixa deve estar registrada e ser igual ou anterior ao novo vencimento. O ajuste preserva os valores e as datas de pagamento.

Compras em uma vez seguem o fechamento. Compras feitas até o dia de fechamento entram no ciclo que fecha naquele mês. Se o dia de pagamento for igual ou anterior ao fechamento, o vencimento fica no mês seguinte ao fechamento. Dias que não existem em um mês são ajustados para o último dia. A Agenda agrupa as compras com o mesmo cartão e vencimento. Abra a fatura para conferir as compras e marcar as pendências como pagas. Mudanças nas configurações do cartão valem para os novos lançamentos. Compras sem cartão vinculado continuam no mês seguinte à compra e aparecem na Agenda em **Faturas sem dia de vencimento**.

Em **Alertas**, a previsão do próximo mês gera um aviso a partir de 50% do salário mensal cadastrado no **Perfil** e fica crítica a partir de 100%. O app recalcula o alerta ao registrar lançamentos, dar baixa em pagamentos ou alterar o salário.

## Agenda

Em **Agenda → Novo lançamento**, cadastre boletos, dívidas com pessoas, compras no cartão ou receitas previstas. Esses lançamentos também aparecem no extrato. Toque em uma data para ver os itens do dia e use **Ver mês** para voltar à lista. Você pode criar compromissos avulsos ou recorrentes e concluir cada ocorrência separadamente. O campo de adição rápida aceita frases como “Dentista sexta 14h” e “Reunião amanhã às 9”. Os compromissos são incluídos no backup.

## Planejamento

- Em **Início → Planejar → Valor livre e tela inicial**, escolha a margem, o dia de referência quando não houver salário, a ordem e a visibilidade dos cartões. O mês selecionado controla o resultado, os movimentos e os orçamentos. A previsão de caixa olha para o mês atual.
- **Ver cálculo** mostra as contas incluídas e as saídas até o próximo recebimento, incluindo atrasados e o próprio vencimento na data de referência. No dia do salário, após a atualização, a referência passa para o mês seguinte. O dia 31 se ajusta ao fim do mês. Sem salário, o dia padrão é 1. O limite diário usa dias corridos e arredonda para baixo. Entradas futuras ficam fora do valor livre.
- Cada compra no crédito entra uma vez pelo vencimento. Crédito antigo sem data usa o primeiro dia do mês seguinte para o cálculo de caixa. Vincule registros sem conta para incluí-los. A baixa antecipada de uma pendência passa a afetar a conta imediatamente. Na análise de orçamento, vale o mês da fatura.
- Em **Orçamentos por categoria**, escolha a categoria, o limite e os níveis de aviso. Os limites incluem despesas pagas e pendentes, inclusive parcelas, e excluem transferências. Categorias e subcategorias são independentes. O histórico cobre seis meses. Para interromper um limite recorrente, salve zero com a repetição ativada. A cópia usa o mês selecionado como destino.
- Em **Fixas e assinaturas**, cadastre a primeira cobrança e a frequência. Uma série com fim definido tem até 360 lançamentos. Sem fim definido, o Finan renova as pendências até o fim do 14º mês à frente ao abrir ou atualizar. O custo anual soma cobranças registradas no mês selecionado e nos 11 seguintes. Assinaturas usam a categoria Assinaturas e serviços e podem integrar as fixas. Pausar preserva baixas e atrasados. Ao retomar, as datas passadas durante a pausa são ignoradas.
- Em **Metas**, informe quanto já reservou e uma contribuição mensal. A previsão supõe o primeiro aporte em um mês e rendimento zero. Reservas de contas excluídas ou metas vinculadas a cofres não são subtraídas novamente. Valores anteriores à criação do histórico aparecem como saldo inicial.
- **Posso comprar?** compara o preço à vista com parcelas mensais e juros totais em reais. A estimativa considera a conta, o ciclo do cartão, limites, reservas e meses negativos. Somente **Confirmar lançamento** grava o registro. Não há conexão bancária.
- Em **Relatórios → Evolução**, use a semana, mês, trimestre, semestre, ano ou datas livres. A projeção inclui o mês atual e mostra 3, 6 ou 12 fechamentos consecutivos com base nos registros. A evolução patrimonial soma contas e investimentos, usando o custo quando não há cotação aplicável. As exportações CSV e PDF ficam indisponíveis com valores ocultos. Na web escolha **Salvar como PDF** na impressão. No celular use o compartilhamento do sistema.
- Configure **Alertas** no Android ou iOS. Os avisos locais usam os próximos 30 dias e até 60 horários, com atualização ao retomar o aplicativo. Os resumos usam os registros existentes na última atualização e omitem valores monetários. O navegador exibe indicadores dentro do Finan.

## Armazenamento e backup

Os registros financeiros são armazenados no aparelho com AsyncStorage. Com o serviço de login configurado, o app carrega os registros locais separadamente por conta. O armazenamento financeiro e os backups usam o formato local existente. Desinstalar o aplicativo pode remover os registros. Exporte um backup em **Configurações → Seus dados** para guardar uma cópia.

A restauração valida formato, versão, datas, categorias, valores, contas e vínculos antes de pedir confirmação para substituir os registros. Backups são compatíveis entre Android e iPhone e preservam contas, transferências, tags, observações, salário e demais preferências. Backups anteriores continuam compatíveis, com as novas preferências inicialmente desativadas e os movimentos sem conta vinculada.

O esquema local e o envelope de backup permanecem na versão 1. A seção opcional de planejamento possui versão própria. A restauração valida vínculos, posições das séries, históricos, limites e tipos de aviso. Durante uma gravação, uma cópia temporária do último estado confirmado permite recuperar falhas de escrita por perfil. Essa proteção não cobre a perda do aparelho. Mantenha um backup externo atualizado.

## Finan AI

Abra **Finan AI** na barra inferior ou **Assistente** no menu lateral. No desktop, o botão flutuante abre o painel de chat sobre o módulo atual. Em **Ajustes** do assistente, escolha **Consulta** ou **Assistido** e habilite os acessos individuais que deseja usar. O padrão, **Só orientação**, disponibiliza educação financeira sem acessar os registros.

As opções abaixo das respostas enviam a pergunta escolhida com um toque. Para analisar os registros, abra **Relatórios → Modo IA** e autorize a leitura local. O seletor de mês vale para os atalhos e para as perguntas sem período explícito. Em **Relatórios → Categorias**, compare receitas e despesas com filtros de categoria, conta, cartão e status de pagamento. Compras no cartão podem ser agrupadas pela data do lançamento ou da fatura.

Experimente “Qual é meu saldo?”, “Compare meus gastos com o mês passado” ou “Gastei R$ 85 no mercado hoje”. Antes de aplicar uma proposta, revise valor, conta, categoria e data no cartão. Em **Atividade**, consulte o histórico de propostas e alterações de acesso. Os registros financeiros usam o mesmo armazenamento do app. Conversas e permissões ficam fora do backup financeiro.

O chat acompanha a última consulta da conversa. Com acesso a lançamentos e categorias, experimente “Quanto gastei com alimentação?”, “E no mês passado?”, “E com transporte?” e “Me explica melhor”. Para experimentar outro parcelamento sem gravar uma compra, pergunte “Consigo comprar um celular de 900 em 3x?” e depois “E em 6x?”. A resposta mostra o mês considerado. Quando quiser um ano específico, inclua o ano na pergunta.

O assistente local funciona com `npm start` e usa interpretação determinística em português. A opção educativa com modelo externo fica disponível somente quando o gateway está configurado e você envia uma pergunta por ele. [Documentação técnica do Finan AI](finan-ai.md) · [Configuração do gateway](../server/README.md)
