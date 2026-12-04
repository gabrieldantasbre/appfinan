import { useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { AgendaEntry } from "../lib/agenda";
import { displayDate } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import { AgendaSheet } from "./AgendaSheet";
import { LedgerButton, LedgerError, useLedgerTheme } from "./ledger-ui";
import { Icon, openTransactionRecord } from "./ui";

export function AgendaInvoice({ invoice, onClose }: {
  invoice: Extract<AgendaEntry, { kind: "invoice" }>; onClose: () => void;
}) {
  const { c, d } = useLedgerTheme();
  const { money, setTransactionStatuses } = useFinance();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);

  async function pay() {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await setTransactionStatuses(invoice.purchases.filter((item) => item.status === "pending").map((item) => item.id), "paid");
    } catch {
      setError("Não foi possível marcar a fatura como paga.");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return (
    <AgendaSheet title={invoice.title} onClose={() => { if (!saving.current) onClose(); }}
      footer={!invoice.completed && <LedgerButton title="Marcar fatura como paga" busy={busy} onPress={() => void pay()} />}>
      <View style={{ gap: 4 }}>
        <Text style={d.muted}>Vencimento em {displayDate(invoice.date)}</Text>
        <Text style={[d.title, d.number]}>{money(invoice.amountCents)}</Text>
        <Text style={[d.body, { color: invoice.completed ? c.green : c.warning }]}>{invoice.completed ? "Paga" : "Em aberto"}</Text>
      </View>
      <Text style={d.label}>Compras da fatura</Text>
      <View>
        {invoice.purchases.map((item) => (
          <Pressable key={item.id} accessibilityRole="button" accessibilityLabel={`Editar ${item.description}`} disabled={busy}
            onPress={() => { onClose(); openTransactionRecord(item); }}
            style={[d.row, { paddingVertical: 10, minHeight: 54, borderBottomWidth: 1, borderColor: c.line }]}>
            <View style={d.grow}>
              <Text style={d.body}>{item.description}</Text>
              <Text style={d.muted}>{displayDate(item.date)} · {item.status === "paid" ? "Paga" : "Pendente"}</Text>
            </View>
            <Text style={[d.body, d.number]}>{money(item.amountCents)}</Text>
            <Icon name="chevron-forward" color={c.muted} size={16} />
          </Pressable>
        ))}
      </View>
      <LedgerError text={error} />
    </AgendaSheet>
  );
}
