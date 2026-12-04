import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { reportCsv, reportFilename } from "./report";
import type { AiCard } from "./types";

export async function exportAiReport(card: AiCard, generatedAt: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error("O compartilhamento está indisponível neste aparelho.");
  const file = new File(Paths.cache, reportFilename(generatedAt));
  file.create({ overwrite: true });
  await file.write(reportCsv(card, generatedAt));
  await Sharing.shareAsync(file.uri, {
    mimeType: "text/csv",
    UTI: "public.comma-separated-values-text",
    dialogTitle: "Salvar relatório do Finan",
  });
}
