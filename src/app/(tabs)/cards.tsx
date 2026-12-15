import { router } from "expo-router";
import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { CardBadge } from "../../components/CardBadge";
import { BankBadge, LedgerButton, LedgerIconButton, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { UsageBar, useMotionAllowed } from "../../components/Motion";
import { useNavigationLayout } from "../../components/navigation-layout";
import { PageHeading } from "../../components/PageHeading";
import { Icon } from "../../components/ui";
import { displayDate, monthLabel } from "../../lib/finance";
import { useFinance } from "../../state/FinanceProvider";

function CardValue({ label, value, color }: { label: string; value: string; color?: string }) {
  const { d } = useLedgerTheme();
  return (
    <View style={styles.metric}>
      <Text style={d.label}>{label}</Text>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[d.heading, d.number, color && { color }]}>{value}</Text>
    </View>
  );
}

export default function CardsScreen() {
  const { c, d } = useLedgerTheme();
  const { data, money, cardsOverview } = useFinance();
  const { nextMonth, totals, byCard, unassigned, alert } = cardsOverview;
  const { accounts, cards } = data;
  const motion = useMotionAllowed();
  const { contentWidth } = useNavigationLayout();
  const grid = contentWidth >= 820;
  const groups = useMemo(() => {
    const byAccount = new Map<string | null, typeof cards>();
    for (const card of cards) {
      const group = byAccount.get(card.paymentAccountId) ?? [];
      group.push(card);
      byAccount.set(card.paymentAccountId, group);
    }
    return [...accounts, null].flatMap((account) => {
      const group = byAccount.get(account?.id ?? null);
      return group ? [{ account, cards: group }] : [];
    });
  }, [accounts, cards]);
  const hasUnassigned = unassigned.currentSpentCents > 0 || unassigned.nextDueCents > 0 || unassigned.nextPaidCents > 0;

  function openBills(cardId?: string) {
    router.navigate({ pathname: "/transactions", params: {
      transactionType: "credit", periodMonth: nextMonth, ...(cardId ? { cardId } : {}),
    } });
  }

  return (
    <LedgerScreen>
      <PageHeading title="Cartões" subtitle="Limites, compras em aberto e vencimentos."
        actions={<LedgerButton title="Novo cartão" icon="add" onPress={() => router.push("/card")} />} />
      {cards.length > 0 && (
        <View style={d.panel}>
          <Text accessibilityRole="header" style={d.heading}>Todos os cartões</Text>
          <View style={styles.metrics}>
            <CardValue label="Limite total" value={money(totals.limitCents)} />
            <CardValue label="Limite comprometido" value={money(totals.usedCents)} />
            <CardValue label="Limite disponível" value={money(totals.availableCents)} color={c.green} />
            <CardValue label="Faturas deste mês" value={money(totals.currentSpentCents)} />
          </View>
          {totals.overLimitCents > 0 && <Text style={[d.body, { color: c.red }]}>Excesso de limite somado · {money(totals.overLimitCents)}</Text>}
        </View>
      )}
      {(cards.length > 0 || hasUnassigned) && (
        <View style={[d.panel, { backgroundColor: c.purpleSurface }]}>
          <View style={d.row}>
            <Icon name="calendar-outline" color={c.purple} size={23} />
            <View style={d.grow}>
              <Text accessibilityRole="header" style={d.heading}>A pagar no próximo mês</Text>
              <Text style={d.muted}>{monthLabel(nextMonth)}</Text>
            </View>
          </View>
          <Text adjustsFontSizeToFit numberOfLines={1} style={[d.title, d.number]}>{money(totals.nextDueCents)}</Text>
          {totals.nextDueCents === 0 && <Text style={d.muted}>Nenhuma fatura em aberto registrada para esse mês.</Text>}
          {totals.nextPaidCents > 0 && <Text style={d.body}>Já pago · {money(totals.nextPaidCents)}</Text>}
          {hasUnassigned && (
            <View style={styles.unassigned}>
              <Text style={d.label}>Compras no crédito sem cartão vinculado</Text>
              {unassigned.currentSpentCents > 0 && <Text style={d.muted}>Faturas deste mês · {money(unassigned.currentSpentCents)}</Text>}
              {unassigned.nextDueCents > 0 && <Text style={d.muted}>A pagar no próximo mês · {money(unassigned.nextDueCents)}</Text>}
              {unassigned.nextPaidCents > 0 && <Text style={d.muted}>Já pago do próximo mês · {money(unassigned.nextPaidCents)}</Text>}
            </View>
          )}
          {(totals.nextDueCents > 0 || totals.nextPaidCents > 0) && (
            <View style={d.between}>
              <LedgerButton title="Ver lançamentos das faturas" outline onPress={() => openBills()} />
              {alert && <LedgerButton title="Ver alerta de faturas" icon="alert-circle-outline" outline
                onPress={() => router.navigate("/notifications")} />}
            </View>
          )}
        </View>
      )}
      {cards.length === 0 ? (
        <View style={[d.panel, styles.empty]}>
          <CardBadge size={58} />
          <Text style={[d.heading, { textAlign: "center" }]}>Nenhum cartão cadastrado</Text>
        </View>
      ) : groups.map(({ account, cards }) => (
        <View key={account?.id ?? "unassigned"} style={styles.group}>
          <View style={d.row}>
            {account ? <BankBadge bankId={account.bankId} icon={account.icon} size={28} />
              : <Icon name="wallet-outline" size={24} color={c.muted} />}
            <Text accessibilityRole="header" style={[d.body, d.grow, styles.bold]}>{account?.name ?? "Sem conta de pagamento"}</Text>
          </View>
          <View style={[styles.group, grid && styles.grid]}>
            {cards.map((card) => {
              const values = byCard.get(card.id);
              if (!values) return null;
              const { limitCents, availableCents, usedCents, overLimitCents, currentSpentCents, nextDueCents, nextPaidCents, dueDates } = values;
              const over = overLimitCents > 0;
              const fraction = limitCents ? Math.min(1, usedCents / limitCents) : Number(over);
              return (
                <View key={card.id} style={[d.panel, grid && styles.gridItem]}>
                  <View style={d.row}>
                    <CardBadge icon={card.icon} />
                    <Text accessibilityRole="header" style={[d.heading, d.grow]}>{card.name}</Text>
                    <LedgerIconButton label={`Editar cartão ${card.name}`} icon="create-outline"
                      onPress={() => router.push({ pathname: "/card", params: { id: card.id } })} />
                  </View>
                  <View style={styles.metrics}>
                    <CardValue label="Limite disponível" value={money(availableCents)} color={over ? c.red : c.green} />
                    <CardValue label="Limite total" value={money(limitCents)} />
                  </View>
                  {!data.settings.hideAmounts && <UsageBar fraction={fraction} color={over ? c.red : c.green} track={c.inset} enabled={motion} />}
                  <View style={d.between}>
                    <Text style={[d.muted, d.number]}>Comprometido · {money(usedCents)}</Text>
                    {over && <Text style={[d.muted, d.number, { color: c.red }]}>Acima do limite · {money(overLimitCents)}</Text>}
                  </View>
                  <View style={d.divider} />
                  <View style={styles.metrics}>
                    <CardValue label="Fatura deste mês" value={money(currentSpentCents)} />
                    <CardValue label="A pagar no próximo mês" value={money(nextDueCents)} color={nextDueCents > 0 ? c.purple : undefined} />
                  </View>
                  {dueDates.length > 0 && <Text style={d.muted}>Vencimentos previstos · {dueDates.map(displayDate).join(", ")}</Text>}
                  {nextPaidCents > 0 && <Text style={d.muted}>Já pago do próximo mês · {money(nextPaidCents)}</Text>}
                  <Text style={d.muted}>Fecha dia {card.closingDay} · Vence dia {card.dueDay}</Text>
                  <View style={d.between}>
                    <LedgerButton title="Registrar compra" outline icon="add"
                      onPress={() => router.push({ pathname: "/transaction", params: { cardId: card.id, payment: "credit" } })} />
                    {(nextDueCents > 0 || nextPaidCents > 0) && <LedgerButton title="Ver próxima fatura" outline onPress={() => openBills(card.id)} />}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  metrics: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  metric: { flexGrow: 1, flexBasis: 125, minWidth: 0, gap: 2 },
  unassigned: { gap: 3 },
  group: { gap: 12 },
  grid: { flexDirection: "row", flexWrap: "wrap" },
  gridItem: { width: "48%", flexGrow: 1, maxWidth: "50%" },
  empty: { alignItems: "center", paddingVertical: 32, gap: 12 },
  bold: { fontWeight: "600" },
});
