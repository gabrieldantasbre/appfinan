# Finan

App **nativo para Android e iPhone**, feito com React Native, Expo SDK 58 e TypeScript. O WAMP não é necessário para executar o aplicativo.

## Executar no celular

Requisitos: Node.js 24 LTS ou superior e Expo Go instalado no celular.

```powershell
cd C:\wamp64\www\appfinan
npm install
npm start
```

Deixe computador e celular na mesma rede Wi-Fi. Escaneie o QR code do terminal pelo Expo Go no Android ou pela câmera no iPhone. Se a rede bloquear a conexão, use `npm start -- --tunnel` (o Expo pode solicitar a instalação do componente de túnel).

O Expo Go permite revisar a versão em desenvolvimento. O app publicado terá seu próprio ícone e será instalado diretamente pela loja.

## Recursos

- Receitas e despesas, com edição, exclusão, categoria e data.
- Pagos/recebidos e pendentes, com saldo realizado e saldo previsto separados.
- Navegação mensal, busca e filtros.
- Aba **Lançamentos** com cadastro de várias contas, saldos iniciais e opção de excluir uma conta do saldo geral.
- Inter, PicPay, Mercado Pago, Nubank, Itaú, Banco do Brasil, Caixa, Santander, Bradesco, C6 Bank, BTG Pactual e contas personalizadas.
- Receitas, despesas e transferências entre contas, com observações e tags.
- Filtros por origem, tipo, categoria e tag, ordenação e seleção para atualizar vários registros.
- Limite mensal de gastos, incluindo despesas pendentes.
- Metas com valor desejado e valor reservado informado manualmente.
- Ocultar valores, personalizar o nome e explorar uma demonstração isolada.
- Salário mensal com valor e dia de recebimento configuráveis em **Perfil**.
- Compras vinculadas ao cartão, com vencimento da fatura calculado pelo fechamento e dia de pagamento.
- Agenda mensal com vencimentos, receitas previstas e compromissos recorrentes.
- Persistência local e exportação/restauração de backup JSON.
- **Finan AI** com chat em português, consultas autorizadas, propostas revisáveis e atividade local.

Os valores são calculados em **centavos inteiros**. O saldo do mês em **Início** representa os lançamentos daquele mês. O **Saldo Geral** em **Lançamentos** soma os saldos iniciais das contas incluídas e seus lançamentos pagos até a data atual. Contas excluídas mantêm seus próprios saldos e registros. Transferências descontam da origem e somam ao destino sem entrar nas receitas, despesas ou limite de gastos. As metas não são descontadas automaticamente dos saldos.

Ao abrir **Lançamentos** pela primeira vez, cadastre uma conta com banco, nome, ícone, saldo inicial e participação no saldo geral. O saldo inicial é a base antes dos lançamentos que serão vinculados à conta. Use **Nova conta** para cadastrar outras e o botão de carteira para editar as existentes. Todo novo lançamento exige uma conta; transferências exigem duas contas diferentes. Os registros de versões anteriores ficam preservados como **Sem conta** e podem ser vinculados ao editar. Contas com histórico ou vínculo ao salário não podem ser excluídas.

O formulário usa abas de despesa, receita e transferência, status pago/pendente, seletores de conta e categoria e campos opcionais de observação e tags. O botão verde salva; o botão com sinal de mais salva e mantém o formulário aberto para outro lançamento. O cadastro é manual e não realiza operações nos bancos.

O salário automático começa no mês em que é configurado. Antes do dia escolhido, aparece como receita pendente; a partir dessa data, entra como recebido. Dias 29, 30 ou 31 são ajustados para o último dia em meses mais curtos. Ao abrir ou retomar o app, os meses decorridos são registrados sem duplicação. Alterar o valor ou o dia ajusta o salário do mês atual e dos próximos, preservando os meses anteriores. Deixar o valor vazio ou zerado desativa os próximos lançamentos e remove o salário pendente deste mês; recebimentos já realizados são mantidos ao desativar. Receitas de salário já registradas manualmente continuam independentes da programação automática.

Nas despesas, escolha **Cartão de crédito**, vincule um cartão cadastrado e informe a data da compra. Compras feitas até o dia de fechamento entram no ciclo que fecha naquele mês. Se o dia de pagamento for igual ou anterior ao fechamento, o vencimento fica no mês seguinte ao fechamento. Dias que não existem em um mês são ajustados para o último dia. A Agenda agrupa as compras com o mesmo cartão e vencimento. Abra a fatura para conferir as compras e marcar as pendências como pagas. Mudanças nas configurações do cartão valem para os novos lançamentos. Compras sem cartão vinculado continuam no mês seguinte à compra e aparecem na Agenda em **Faturas sem dia de vencimento**.

Em **Agenda → Novo lançamento**, cadastre boletos, dívidas com pessoas, compras no cartão ou receitas previstas. Esses lançamentos também aparecem no extrato. Toque em uma data para ver os itens do dia e use **Ver mês** para voltar à lista. Você pode criar compromissos avulsos ou recorrentes e concluir cada ocorrência separadamente. O campo de adição rápida aceita frases como “Dentista sexta 14h” e “Reunião amanhã às 9”. Os compromissos são incluídos no backup.

Em **Perfil**, selecione a conta para receber o salário automático. A mudança vale para o mês atual e os próximos, preservando os meses anteriores.

Em **Cartões**, veja o limite disponível e as compras em aberto por cartão, agrupados pela conta de pagamento. As parcelas de compras já feitas comprometem o limite, e marcar um lançamento como pago libera seu valor. Em **Configurações → Preferências**, salve a ordem das datas, o período padrão e a exibição do saldo diário na tela de Lançamentos.

O app começa vazio. A demonstração é opcional, usa dados fictícios e não é gravada sobre os dados pessoais. Sair da demonstração ou reiniciar o app recupera os registros pessoais.

## Armazenamento e backup

Os registros financeiros são armazenados no aparelho com AsyncStorage. Com o serviço de login configurado, o app carrega os registros locais separadamente por conta. O armazenamento financeiro e os backups usam o formato local existente. Desinstalar o aplicativo pode remover os registros. Exporte um backup em **Configurações → Seus dados** para guardar uma cópia.

A restauração valida formato, versão, datas, categorias, valores, contas e vínculos antes de pedir confirmação para substituir os registros. Backups são compatíveis entre Android e iPhone e preservam contas, transferências, tags, observações, salário e demais preferências. Backups anteriores continuam compatíveis, com as novas preferências inicialmente desativadas e os movimentos sem conta vinculada.

## Login

O Finan oferece cadastro por e-mail e senha, sessão com a opção **Lembrar de mim**, recuperação por código e saída em **Perfil → Conta do Finan**. O cadastro e a redefinição mostram um código de recuperação. Guarde o código mais recente. Ao redefinir a senha, o servidor revoga as sessões anteriores e emite um novo código.

Em um perfil vazio, **Importar dados locais anteriores** copia os registros financeiros da instalação para a conta escolhida. Faça a importação com a conta que deve receber esses registros. O original permanece disponível na instalação, e cada instalação permite a importação direta para uma única conta.

Para testar no navegador, inicie o serviço de autenticação em um terminal.

```powershell
$env:FINAN_AUTH_INSECURE_LOCAL = 'true'
$env:FINAN_AUTH_ORIGINS = 'http://localhost:8112'
npm run auth:start
```

Em outro terminal, inicie o Expo na mesma máquina.

```powershell
$env:EXPO_PUBLIC_FINAN_AUTH_URL = 'http://localhost:8790'
npm run web -- --localhost --port 8112
```

Abra `http://localhost:8112`. A presença de `EXPO_PUBLIC_FINAN_AUTH_URL` ativa a tela de login como entrada para as rotas financeiras. Sem essa configuração, o app segue em modo local. [Configuração do servidor de autenticação](server/README.md#autenticação-do-finan)

## Finan AI

Abra **Assistente** na barra inferior ou no menu lateral. No desktop, o botão flutuante abre o painel de chat sobre o módulo atual. Em **Ajustes** do assistente, escolha **Consulta** ou **Assistido** e habilite os acessos individuais que deseja usar. O padrão, **Só orientação**, disponibiliza educação financeira sem acessar os registros.

As opções abaixo das respostas enviam a pergunta escolhida com um toque. Para analisar os registros, abra **Relatórios → Modo IA** e autorize a leitura local. O seletor de mês vale para os atalhos e para as perguntas sem período explícito. Em **Relatórios → Categorias**, compare receitas e despesas com filtros de categoria, conta, cartão e status de pagamento. Compras no cartão podem ser agrupadas pela data do lançamento ou da fatura.

Experimente “Qual é meu saldo?”, “Compare meus gastos com o mês passado” ou “Gastei R$ 85 no mercado hoje”. Antes de aplicar uma proposta, revise valor, conta, categoria e data no cartão. Em **Atividade**, consulte o histórico de propostas e alterações de acesso. Os registros financeiros usam o mesmo armazenamento do app. Conversas e permissões ficam fora do backup financeiro.

O assistente local funciona com `npm start` e usa interpretação determinística em português. A opção educativa com modelo externo fica disponível somente quando o gateway está configurado e você envia uma pergunta por ele. [Documentação técnica do Finan AI](docs/finan-ai.md) · [Configuração do gateway](server/README.md)

## Verificar o projeto

```powershell
npm run typecheck
npm run lint
npm test
npx expo-doctor
npm run export
```

`npm run export` valida a geração dos bundles de Android, iOS e da visualização web; ele não gera APK/IPA e não substitui testes em aparelhos. `npm run web` abre uma visualização auxiliar para revisão da interface.

Validação das contas e lançamentos: 31 testes automatizados, checagem de tipos, lint e exportação dos bundles de Android, iOS e web passaram. O fluxo foi conferido em uma prévia isolada do navegador nas dimensões 390 × 844, 320 × 740 e 1280 × 1000, incluindo cadastro de contas, saldo excluído, receitas, despesas, transferências, filtros, seleção em lote, cartão e persistência após recarregar. Não foram detectados erros de execução nem rolagem horizontal.

A interface, o teclado, os seletores de arquivo e o compartilhamento de backup ainda precisam ser conferidos em aparelhos reais. Nenhum APK/IPA foi gerado ou enviado às lojas.

## Gerar instaladores e publicar

Os perfis de build estão em `eas.json`: `preview` gera um APK de teste para Android; `production` prepara a versão para as lojas.

Antes do primeiro build, escolha os identificadores definitivos de Android e iOS em `app.json` (os atuais, `com.appfinan.pessoal`, são iniciais) e conecte o projeto à sua conta Expo:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android --profile preview
```

Para builds de produção:

```powershell
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
```

A publicação exige as contas de desenvolvedor das respectivas lojas, assinatura, política de privacidade, materiais de apresentação e aprovação da loja. A criação deste projeto não publica o app e não configura credenciais de assinatura. O build de iOS pode ser feito na nuvem pelo Expo a partir do Windows.

Documentação: [iniciar o app](https://docs.expo.dev/get-started/start-developing/), [primeiro build](https://docs.expo.dev/build/setup/), [perfis de build](https://docs.expo.dev/build/eas-json/).

## Organização

- `src/app/`: telas e navegação do Expo Router.
- `src/components/`: componentes de interface.
- `src/state/`: estado do app, fila de gravação e demonstração.
- `src/lib/`: cálculos, validação, persistência e backup.
- `tests/`: regras financeiras e integridade dos backups.

O override de `minimatch` em `@expo/fingerprint` aplica a correção do aviso [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249). Reavalie o override quando atualizar o SDK Expo.

Próximos incrementos possíveis: fechamento e parcelamento de cartões, despesas recorrentes, orçamento por categoria e sincronização autenticada.
