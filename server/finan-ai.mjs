import { createFinanAiGateway, readGatewayConfig } from "./finan-ai-gateway.mjs";
import { createOpenAIProvider } from "./finan-ai-provider.mjs";

function start() {
  const config = readGatewayConfig(process.env);
  if (!config) {
    process.stdout.write("Gateway Finan AI desativado.\n");
    return;
  }
  const { apiKey, model, maxOutputTokens, host, port, ...gateway } = config;
  const server = createFinanAiGateway({
    ...gateway,
    provider: createOpenAIProvider({ apiKey, model, maxOutputTokens }),
  });
  server.on("error", () => {
    process.stderr.write("Não foi possível iniciar o gateway Finan AI.\n");
    process.exitCode = 1;
  });
  server.listen(port, host, () => {
    process.stdout.write(`Gateway Finan AI ouvindo na porta ${port} do loopback.\n`);
  });
}

try {
  start();
} catch (error) {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
}
