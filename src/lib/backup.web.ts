import type { FinanceData } from "../types";
import { MAX_BACKUP_SIZE, parseBackup, serializeBackup } from "./finance";

export async function exportBackup(data: FinanceData) {
  const url = URL.createObjectURL(
    new Blob([serializeBackup(data)], { type: "application/json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `finan-backup-${Date.now()}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function pickBackup(): Promise<FinanceData | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,.txt,application/json,text/plain,application/octet-stream";
    input.oncancel = () => resolve(null);
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      try {
        if (file.size > MAX_BACKUP_SIZE)
          throw new Error("O arquivo é muito grande para importar.");
        resolve(parseBackup(await file.text()));
      } catch (error) {
        reject(error);
      }
    };
    input.click();
  });
}
