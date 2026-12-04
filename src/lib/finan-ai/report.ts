import type { AiCard } from "./types.ts";

function cell(value: string) {
  const safe = /^[\s\uFEFF]*[=+@-]|^[\t\r\n]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

function decimalBRL(cents: number) {
  const absolute = Math.abs(cents);
  return `${cents < 0 ? "-" : ""}${Math.trunc(absolute / 100)},${String(absolute % 100).padStart(2, "0")}`;
}

export function reportCsv(card: AiCard, generatedAt: string) {
  const timestamp = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(new Date(generatedAt));
  const lines = [
    [cell("Indicador"), cell("Valor"), cell("Unidade")],
    [cell("Relatório"), cell(card.title)],
    [cell("Gerado em"), cell(timestamp)],
    [cell("Critério"), cell(card.text)],
    ...(card.rows ?? []).map((row) => row.cents === undefined
      ? [cell(row.label), cell(row.value ?? "")]
      : [cell(row.label), `"${decimalBRL(row.cents)}"`, cell("BRL")]),
  ];
  return `\uFEFF${lines.map((line) => line.join(";")).join("\r\n")}\r\n`;
}

export function reportFilename(generatedAt: string) {
  return `finan-relatorio-${new Date(generatedAt).toISOString().slice(0, 19).replace(/:/g, "-")}.csv`;
}
