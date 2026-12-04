import { reportCsv, reportFilename } from "./report";
import type { AiCard } from "./types";

export async function exportAiReport(card: AiCard, generatedAt: string) {
  const url = URL.createObjectURL(new Blob([reportCsv(card, generatedAt)], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = reportFilename(generatedAt);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
