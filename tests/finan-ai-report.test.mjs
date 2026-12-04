import assert from "node:assert/strict";
import { test } from "node:test";
import { reportCsv, reportFilename } from "../src/lib/finan-ai/report.ts";

test("relatório CSV brasileiro preserva centavos, aspas e texto iniciado por operador", () => {
  const time = "2026-11-30T15:00:00.000Z";
  const csv = reportCsv({ title: "Relatório mensal", text: 'Critério "realizado"; novembro', rows: [
    { label: "Saldo", cents: -123456 },
    { label: " =Etiqueta", value: "+Texto" },
  ] }, time);
  assert.match(csv, /^\uFEFF"Indicador";"Valor";"Unidade"\r\n/);
  assert.ok(csv.includes('"-1234,56";"BRL"'));
  assert.ok(csv.includes('"Critério ""realizado""; novembro"'));
  assert.ok(csv.includes(`"' =Etiqueta";"'+Texto"`));
  assert.equal(reportFilename(time), "finan-relatorio-2026-11-30T15-00-00.csv");
});
