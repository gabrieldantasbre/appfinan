import { Text, View } from "react-native";
import { displayDate, installmentInvoiceDate, MAX_OCCURRENCES } from "../lib/finance";
import type { CreditCard, FirstInvoice } from "../types";
import { LedgerSelect, useLedgerTheme } from "./ledger-ui";

export function InstallmentInvoices({ date, card, count, value, onChange }: {
  date: string;
  card: CreditCard;
  count: number;
  value: FirstInvoice;
  onChange: (value: FirstInvoice) => void;
}) {
  const { c, d } = useLedgerTheme();
  const next = installmentInvoiceDate(date, card, 1);
  const closing = installmentInvoiceDate(date, card, 1, "closing");
  const first = value === "closing" ? closing : next;
  const last = Number.isInteger(count) && count >= 2 && count <= MAX_OCCURRENCES
    ? installmentInvoiceDate(date, card, count, value) : null;
  return <View style={{ gap: 8 }}>
    {next !== closing && <LedgerSelect label="Primeira fatura" value={value}
      onChange={v => onChange(v === "closing" ? "closing" : "next")}
      options={[
        { value: "next", label: displayDate(next) + " · Próximo mês" },
        { value: "closing", label: displayDate(closing) + " · Pelo fechamento" },
      ]} />}
    <Text accessibilityLiveRegion="polite" style={[d.body, { color: c.green }]}>
      {last && last > "2100-12-31" ? "A última fatura deve ficar até dezembro de 2100."
        : last ? `${count} faturas mensais · ${displayDate(first)} a ${displayDate(last)}`
        : `Primeira fatura · ${displayDate(first)}`}
    </Text>
  </View>;
}
