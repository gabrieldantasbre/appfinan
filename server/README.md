# Gateway de educação financeira do Finan AI

O gateway é um processo Node.js opcional que recebe uma pergunta educativa por vez. A aplicação envia a pergunta após uma escolha explícita do usuário. Os lançamentos, saldos, contas, propostas e histórico local ficam no Finan. O servidor conserva apenas contadores de uso em memória e descarta as perguntas e respostas após o processamento.

## Configuração

Use Node.js 24 ou superior. As variáveis abaixo pertencem ao processo do servidor.

| Variável | Configuração |
| --- | --- |
| `FINAN_AI_ENABLED` | Defina `true` para iniciar o gateway. |
| `FINAN_AI_HOST` | Opcional. O padrão é `127.0.0.1`. Aceita apenas endereços de loopback. |
| `FINAN_AI_PORT` | Opcional. Padrão `8787`. |
| `FINAN_AI_USERS_JSON` | Objeto JSON que associa cada identificador a um hash SHA-256 hexadecimal minúsculo de seu token. Até 100 credenciais distintas. |
| `FINAN_AI_ORIGINS` | Origens web exatas, separadas por vírgula. Origens HTTP são aceitas somente em loopback. |
| `FINAN_AI_MODEL` | Nome de um modelo da API OpenAI que aceite Structured Outputs. |
| `OPENAI_API_KEY` | Chave da API OpenAI guardada no servidor. |
| `FINAN_AI_RATE_LIMIT` | Opcional. De 1 a 60 solicitações autenticadas por credencial a cada minuto. Padrão 8. |
| `FINAN_AI_TIMEOUT_MS` | Opcional. De 1000 a 30000 milissegundos. Padrão 15000. |
| `FINAN_AI_MAX_OUTPUT_TOKENS` | Opcional. De 256 a 2048 tokens. Padrão 768. |

Gere um token aleatório por usuário. O comando imprime o token para entrega privada e o hash para armazenar no servidor.

```powershell
node -e "const {randomBytes,createHash}=require('node:crypto'); const token=randomBytes(32).toString('base64url'); console.log(token); console.log(createHash('sha256').update(token).digest('hex'))"
```

Com as variáveis exportadas no ambiente, execute na raiz do projeto.

```powershell
node server/finan-ai.mjs
```

Se usar um arquivo de configuração, mantenha-o fora do repositório e passe seu caminho com `node --env-file=<caminho> server/finan-ai.mjs`. Para revogar uma credencial, remova o hash da configuração e reinicie o processo. Para acesso de outro dispositivo, publique somente a rota atrás de um proxy HTTPS que encaminhe a solicitação ao loopback e evite registrar o conteúdo ou os cabeçalhos de autorização.

## API

`POST /api/ai/chat` recebe `Authorization: Bearer <token>` e um objeto JSON `{"message":"O que é uma reserva de emergência?"}`. O texto aceita até 1200 caracteres. A resposta contém `{"text":"…"}` e erros usam `{"error":"CÓDIGO"}`. O serviço valida credenciais, origem, tamanho, conteúdo e formato, limita chamadas simultâneas e impõe prazo ao provedor.

O adaptador usa a Responses API com saída estruturada e envia somente o texto aprovado para a solicitação, além das instruções educativas. O pedido usa `store: false`. As condições de retenção do provedor dependem da política aplicável à conta. [Controles de dados da OpenAI](https://developers.openai.com/api/docs/guides/your-data)

O endpoint educativo autentica cada chamada com tokens administrados no servidor. O app mantém as contas, a autorização operacional e a execução de alterações locais. As credenciais precisam de distribuição privada e revogação manual.

## Testes

```powershell
node --test tests/finan-ai-gateway.test.mjs
```

Os testes usam um servidor local temporário e um provedor simulado. A suíte inclui autenticação, escopo da entrada, controles CORS, isolamento de cotas, limites, prazo e validação da saída.

## Autenticação do Finan

O serviço de login usa Node.js 24 e SQLite. A API mantém e-mails como identificadores, hashes de senha derivados com scrypt, hashes de códigos de recuperação e hashes de tokens de sessão. O navegador recebe um cookie HttpOnly e SameSite. O app nativo guarda o token no SecureStore quando o usuário marca **Lembrar de mim**. A validade é de 12 horas ou 30 dias com a opção marcada.

| Variável | Uso |
| --- | --- |
| `FINAN_AUTH_HOST` | Padrão `127.0.0.1`. Use `0.0.0.0` no contêiner atrás do proxy HTTPS. |
| `FINAN_AUTH_PORT` | Porta do serviço. Padrão `8790`. O contêiner usa `PORT` se `FINAN_AUTH_PORT` estiver ausente. |
| `FINAN_AUTH_DATABASE` | Caminho para o SQLite. Padrão `.finan-auth/accounts.sqlite`. Em produção, use um volume persistente e inclua o banco nos backups do servidor. |
| `FINAN_AUTH_ORIGINS` | Origens web exatas, separadas por vírgula. Para o navegador, use o mesmo site do app. |
| `FINAN_AUTH_INSECURE_LOCAL` | Defina `true` apenas no teste HTTP em loopback. Nos demais ambientes, publique por HTTPS e mantenha os cookies seguros. |
| `EXPO_PUBLIC_FINAN_AUTH_URL` | URL pública da origem do serviço no app. Um APK precisa dessa variável durante o build e de um endereço HTTPS acessível pelo celular. |

Em produção, rode `npm run auth:start` atrás de um proxy HTTPS e encaminhe `/api/auth/` para a porta de loopback. O login consulta o serviço ao abrir o app. Os lançamentos e as preferências ficam no armazenamento local separado por conta. A API de autenticação atua somente sobre credenciais e sessões.

### Publicação no Railway

Crie um serviço para a autenticação e anexe um volume em `/data`. O servidor mantém o SQLite em `/data/accounts.sqlite` e exige que o volume esteja montado para iniciar no Railway. Configure o caminho `/health` para a verificação de disponibilidade e gere um domínio HTTPS para o serviço. Para habilitar o login no navegador, configure `FINAN_AUTH_ORIGINS` com as origens HTTPS da versão web, no mesmo site da API. [Volumes no Railway](https://docs.railway.com/volumes) · [Domínios no Railway](https://docs.railway.com/networking/domains/working-with-domains)

Na raiz do projeto, vincule a CLI do Railway ao serviço e publique o pacote gerado pelo script. O pacote contém somente o código necessário ao servidor e o Dockerfile com Node.js 24.

```powershell
$deployRoot = & ./scripts/prepare-auth-deploy.ps1
npx --yes @railway/cli@latest up $deployRoot --path-as-root
```

Com a API acessível por HTTPS, defina `EXPO_PUBLIC_FINAN_AUTH_URL` no ambiente `preview` do Expo e execute `npx eas-cli@latest build --platform android --profile preview` para gerar o APK. [Variáveis de ambiente no Expo](https://docs.expo.dev/eas/environment-variables/manage/)

Rotas disponíveis:

- `GET /health` para verificar que o serviço iniciou.
- `POST /api/auth/register` para cadastrar e emitir o código de recuperação.
- `POST /api/auth/login` e `GET /api/auth/session` para entrar e validar a sessão.
- `POST /api/auth/logout` para revogar a sessão atual.
- `POST /api/auth/recover` para redefinir a senha com o código, rotacionar o código e revogar as sessões da conta.
- `POST /api/auth/delete-account` para excluir a conta da sessão ativa após confirmar a senha. A exclusão revoga todas as sessões da conta.

A recuperação usa o código gerado no cadastro. Verificação de e-mail, envio de mensagens de recuperação, login com Google e sincronização financeira dependem de integrações futuras. [Recomendações de armazenamento de senhas da OWASP](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)
