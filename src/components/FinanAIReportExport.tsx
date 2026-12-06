import { useState } from "react";
import { exportAiReport } from "../lib/finan-ai/report-export";
import type { AiCard } from "../lib/finan-ai/types";
import { useFinance } from "../state/FinanceProvider";
import { LedgerButton, LedgerError } from "./ledger-ui";

export function FinanAIReportExport({ card, generatedAt }: { card: AiCard; generatedAt?: string }) {
  const { data } = useFinance();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (data.settings.hideAmounts || !card.rows?.length) return null;

  async function download() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await exportAiReport(card, generatedAt ?? new Date().toISOString());
    } catch {
      setError("Não foi possível exportar o relatório. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <LedgerButton title="Exportar relatório CSV" icon="download-outline" outline busy={busy} onPress={() => void download()} />
      <LedgerError text={error} />
    </>
  );
}
