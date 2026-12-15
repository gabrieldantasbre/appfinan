import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { advancedReport, periodRange, reportHtml } from "../lib/advanced-report";
import { displayDate, maskDate, parseDate } from "../lib/finance";
import { exportAiReport } from "../lib/finan-ai/report-export";
import { exportPdf } from "../lib/report-pdf";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";
import { LedgerSelect } from "./ledger-ui";
import { AmountLine } from "./PlanningCards";
import { Button, ErrorMessage, Field } from "./ui";

export function AdvancedReport() {
  const { data, month, today } = useFinance();
  const { styles:s,colors:c } = useTheme();
  const [mode,setMode] = useState("1");
  const [horizon,setHorizon] = useState("3");
  const [from,setFrom] = useState(displayDate(month + "-01"));
  const [to,setTo] = useState(displayDate(today));
  const [error,setError] = useState("");
  const [exporting, setExporting] = useState<"csv" | "pdf" | null>(null);
  const range = periodRange(mode,month,today);
  const start = mode === "custom" ? parseDate(from) : range.start;
  const end = mode === "custom" ? parseDate(to) : range.end;
  const result = useMemo(() => start && end && end >= start ? advancedReport(data,start,end,today,+horizon) : null,
    [data,start,end,today,horizon]);
  async function save(pdf:boolean) {
    if (!result || exporting || data.settings.hideAmounts) return;
    setExporting(pdf ? "pdf" : "csv"); setError("");
    try {
      if (pdf) await exportPdf(reportHtml(result));
      else await exportAiReport(result,new Date().toISOString());
    } catch { setError("Não foi possível exportar o relatório."); }
    finally { setExporting(null); }
  }
  return <>
    <LedgerSelect label="Período" value={mode} onChange={setMode} options={[
      { value:"week",label:"Semana" },{ value:"1",label:"Mês" },{ value:"3",label:"Trimestre" },
      { value:"6",label:"Semestre" },{ value:"12",label:"Ano" },{ value:"custom",label:"Personalizado" }]} />
    {mode === "custom" && <View style={s.row}>
      <View style={s.grow}><Field label="De" keyboardType="number-pad" value={from} onChangeText={v => setFrom(maskDate(v))} /></View>
      <View style={s.grow}><Field label="Até" keyboardType="number-pad" value={to} onChangeText={v => setTo(maskDate(v))} /></View>
    </View>}
    <LedgerSelect label="Projeção a partir de hoje" value={horizon} onChange={setHorizon}
      options={["3","6","12"].map(v => ({ value:v,label:v + " meses" }))} />
    {result ? <>
      <Text style={s.sectionTitle}>{result.title}</Text>
      <Text style={s.label}>{result.text}</Text>
      <View style={s.card}>{result.rows?.filter(r => !r.label.startsWith("Projetado")).map((r,i) =>
        r.cents !== undefined ? <AmountLine key={i} label={r.label} cents={r.cents} /> : <Text key={i} style={s.body}>{r.label} · {r.value}</Text>)}</View>
      <View style={[s.card,{backgroundColor:c.softGreen}]}>
        <Text style={s.sectionTitle}>Saldo projetado</Text>
        {result.rows?.filter(r => r.label.startsWith("Projetado")).map(r => <AmountLine key={r.label} label={r.label} cents={r.cents!} />)}
      </View>
      {data.settings.hideAmounts ? <Text style={s.label}>Mostre os valores para exportar.</Text> : <View style={[s.row, { flexWrap: "wrap" }]}>
        <Button title="Salvar CSV" busy={exporting === "csv"} disabled={!!exporting} secondary onPress={() => void save(false)} />
        <Button title="Salvar PDF" busy={exporting === "pdf"} disabled={!!exporting} onPress={() => void save(true)} />
      </View>}
      <ErrorMessage text={error} />
    </> : <Text style={s.label}>Informe datas válidas em ordem cronológica.</Text>}
  </>;
}
