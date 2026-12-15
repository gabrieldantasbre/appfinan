import { printToFileAsync } from "expo-print";
import { shareAsync } from "expo-sharing";

export async function exportPdf(html:string) {
  const { uri } = await printToFileAsync({ html });
  await shareAsync(uri,{ mimeType:"application/pdf", UTI:".pdf" });
}
