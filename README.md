# Finan

O Finan é um aplicativo de finanças pessoais para **Android e iPhone**. Registre o que entra e sai das suas contas, acompanhe as próximas faturas e veja quanto sobra até o próximo salário. Os dados ficam no aparelho e o cadastro de movimentações é manual.

[Ver a navegação em vídeo](docs/navegacao.mp4) · [Executar o projeto](#executar-o-projeto) · [Guia de uso](docs/guia.md)

## Telas do app

| Início | Extrato | Tema escuro |
| :---: | :---: | :---: |
| <a href="docs/screenshots/inicio.png"><img src="docs/screenshots/inicio.png" width="245" alt="Saldo atual, previsão e seis atalhos no tema claro"></a> | <a href="docs/screenshots/extrato.png"><img src="docs/screenshots/extrato.png" width="245" alt="Movimentações do mês com filtros, receitas e despesas"></a> | <a href="docs/screenshots/escuro.png"><img src="docs/screenshots/escuro.png" width="245" alt="Tela inicial com valores e atalhos no tema escuro"></a> |

<details>
<summary>Ver Contas, Finan AI e o menu Mais</summary>

| Contas | Finan AI | Mais |
| :---: | :---: | :---: |
| <a href="docs/screenshots/contas.png"><img src="docs/screenshots/contas.png" width="245" alt="Saldo geral e contas incluídas no cálculo"></a> | <a href="docs/screenshots/assistente.png"><img src="docs/screenshots/assistente.png" width="245" alt="Chat em português com sugestões e ajustes de acesso"></a> | <a href="docs/screenshots/mais.png"><img src="docs/screenshots/mais.png" width="245" alt="Menu com as seções Dia a dia, Patrimônio e Organização"></a> |

</details>

As capturas e o vídeo mostram a prévia web em tamanho de celular, com dados fictícios. Clique em uma imagem para ampliá-la.

## Por onde começar

Abra **Início → Explorar com exemplos** para testar o app sem cadastrar uma conta bancária. A demonstração fica em memória. Ao sair, você volta aos seus próprios registros.

| Quero… | Onde encontrar no celular |
| --- | --- |
| Registrar uma despesa, receita ou transferência | **Início** ou **Extrato → Lançamento** |
| Conferir o saldo de cada conta | **Contas** |
| Definir limites, organizar despesas fixas ou personalizar o painel | **Início → Planejar** |
| Comparar uma compra à vista e parcelada antes de registrá-la | **Início → Posso comprar?** |
| Acompanhar faturas, compromissos e alertas | **Mais → Cartões**, **Agenda** ou **Alertas** |
| Consultar projeções e exportar CSV ou PDF | **Mais → Relatórios → Evolução** |
| Ver um resumo do mês ou acompanhar metas | **Mais → Visão geral** ou **Metas** |

No celular, a barra inferior reúne **Início**, **Extrato**, **Contas**, **Finan AI** e **Mais**. Em telas largas, as seções aparecem na lateral. As transições entre abas e os indicadores de carregamento respeitam a preferência de movimento reduzido do sistema.

## Finan AI

Em **Finan AI → Ajustes**, escolha **Consulta** e autorize o acesso a lançamentos e categorias. Pergunte “Quanto gastei com alimentação?” e depois “E no mês passado?”. O assistente usa o contexto da conversa para manter a categoria.

O modo inicial **Só orientação** funciona sem acessar seus registros. No modo **Assistido**, revise a proposta antes de confirmar uma alteração. O chat local funciona sem uma chave de API. [Permissões e funcionamento do assistente](docs/finan-ai.md)

## Armazenamento e backup

O app usa AsyncStorage. O login opcional separa os perfis no aparelho e não sincroniza os lançamentos entre dispositivos. Antes de desinstalar ou trocar de aparelho, exporte um arquivo JSON em **Mais → Configurações → Seus dados**. Guarde o arquivo em local seguro, pois ele não é criptografado. Conversas e permissões do assistente ficam fora do backup.

## Executar o projeto

O projeto usa React Native, Expo SDK 58, Expo Router e TypeScript. Instale o Git e o **Node.js 24 ou superior**. O modo local funciona sem WAMP e sem o servidor de autenticação.

```sh
git clone https://github.com/gabrieldantasbre/appfinan.git
cd appfinan
npm ci
npm start
```

No celular, use o Expo Go compatível com o SDK do projeto. Deixe computador e celular na mesma rede Wi-Fi. Escaneie o QR code do terminal pelo Expo Go no Android ou pela câmera no iPhone. Se a rede bloquear a conexão, use `npm start -- --tunnel` (o Expo pode solicitar a instalação do componente de túnel).

Para abrir a prévia no navegador, use `npm run web`. Para testar os módulos nativos em um cliente de desenvolvimento próprio, gere um novo build após adicionar dependências nativas como `expo-print`.

<details>
<summary>Configurar o login opcional para desenvolvimento local</summary>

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

</details>

## Verificar o projeto

```powershell
npm run typecheck
npm run lint
npm test
npx expo-doctor
npm run export
```

O [GitHub Actions](.github/workflows/validate.yml) executa essas verificações em pushes e pull requests. Os testes cobrem cálculos em centavos, restauração de backups, permissões do assistente, botões e navegação nos temas claro e escuro. A exportação gera os pacotes JavaScript para Android, iOS e web. Para validar teclado, notificações e compartilhamento, teste em um aparelho físico.

<details>
<summary>Gerar instaladores com o EAS</summary>

O perfil `preview` do [eas.json](eas.json) gera um APK interno para Android. O perfil `production` prepara as versões para as lojas. Antes de criar um build, confira os identificadores em `app.json` e a conta Expo vinculada ao projeto.

```sh
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview
```

Para gerar as versões de produção, execute o comando correspondente a cada plataforma.

```powershell
npx eas-cli@latest build --platform android --profile production
npx eas-cli@latest build --platform ios --profile production
```

A publicação exige as contas de desenvolvedor das respectivas lojas, assinatura, política de privacidade, materiais de apresentação e aprovação da loja. A criação deste projeto não publica o app e não configura credenciais de assinatura. O build de iOS pode ser feito na nuvem pelo Expo a partir do Windows.

[Primeiro build](https://docs.expo.dev/build/setup/) · [Perfis de build](https://docs.expo.dev/build/eas-json/)

</details>

## Documentação

- [Guia de uso](docs/guia.md) — contas, salário, cartão, metas, orçamento e backup.
- [Regras de cálculo](docs/revisao-financeira.md) — origem dos indicadores e cenários de verificação.
- [Finan AI](docs/finan-ai.md) — consultas, propostas e permissões.
- [Serviços opcionais](server/README.md) — autenticação e gateway de educação financeira.

### Organização do código

- `src/app/`: telas e navegação do Expo Router.
- `src/components/`: componentes de interface.
- `src/state/`: estado do app, fila de gravação e demonstração.
- `src/lib/`: cálculos, validação, persistência e backup.
- `tests/`: regras financeiras e integridade dos backups.

O override de `minimatch` em `@expo/fingerprint` aplica a correção do aviso [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249). Reavalie o override quando atualizar o SDK Expo.

[Licença MIT](LICENSE)
