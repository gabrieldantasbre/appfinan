import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import type { FinanceData } from "../types";
import { MAX_BACKUP_SIZE, parseBackup, serializeBackup } from "./finance";

export async function exportBackup(data: FinanceData) {
  if (!(await Sharing.isAvailableAsync()))
    throw new Error(
      "O compartilhamento de arquivos não está disponível neste aparelho.",
    );
  const file = new File(Paths.cache, `finan-backup-${Date.now()}.json`);
  file.create();
  await file.write(serializeBackup(data));
  // O destino pode ler o arquivo depois de fechar o seletor; o SO limpa o cache.
  await Sharing.shareAsync(file.uri, {
    mimeType: "application/json",
    UTI: "public.json",
    dialogTitle: "Salvar backup do Finan",
  });
}

export async function pickBackup(): Promise<FinanceData | null> {
  const result = await DocumentPicker.getDocumentAsync({
    // Provedores de arquivos podem classificar cópias de backups JSON como arquivos genéricos.
    type: "*/*",
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (result.canceled) return null;
  const asset = result.assets[0];
  const file = new File(asset.uri);
  if ((asset.size ?? file.size ?? 0) > MAX_BACKUP_SIZE)
    throw new Error("O arquivo é muito grande para importar.");
  return parseBackup(await file.text());
}
