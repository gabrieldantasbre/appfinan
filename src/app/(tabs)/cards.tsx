import { router } from "expo-router";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { useNavigationLayout } from "../../components/navigation-layout";
import { CardBadge } from "../../components/CardBadge";
import { BankBadge, LedgerButton, LedgerIconButton, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { UsageBar, useMotionAllowed } from "../../components/Motion";
import { PageHeading } from "../../components/PageHeading";
import { Icon } from "../../components/ui";
import { cardUsage } from "../../lib/cards";
import { useFinance } from "../../state/FinanceProvider";

export default function CardsScreen() {
  const { c, d } = useLedgerTheme();
  const { data, money, today } = useFinance();
  const motion = useMotionAllowed();
  const { contentWidth } = useNavigationLayout();
  const grid = contentWidth >= 820;
  const usage = useMemo(() => cardUsage(data.transactions, today), [data.transactions, today]);
  const groups = [...data.accounts, null].map((account) => ({
    account,
    cards: data.cards.filter((card) => card.paymentAccountId === (account?.id ?? null)),
  })).filter((group) => group.cards.length);

  return (
    <LedgerScreen>
      <PageHeading title="Cartões" subtitle="Limites, compras em aberto e vencimentos."
        actions={<LedgerButton title="Novo cartão" icon="add" onPress={() => router.push("/card")} />} />
      {data.cards.length === 0 ? (
        <View style={[d.panel, { alignItems: "center", paddingVertical: 32, gap: 12 }]}>
          <CardBadge size={58} />
          <Text style={[d.heading, { textAlign: "center" }]}>Nenhum cartão cadastrado</Text>
        </View>
      ) : groups.map(({ account, cards }) => (
        <View key={account?.id ?? "unassigned"} style={{ gap: 12 }}>
          <View style={d.row}>
            {account ? <BankBadge bankId={account.bankId} icon={account.icon} size={28} />
              : <Icon name="wallet-outline" size={24} color={c.muted} />}
            <Text accessibilityRole="header" style={[d.body, d.grow, { fontWeight: "600" }]}>{account?.name ?? "Sem conta de pagamento"}</Text>
          </View>
          <View style={{ flexDirection: grid ? "row" : "column", flexWrap: grid ? "wrap" : "nowrap", gap: 12 }}>
          {cards.map((card) => {
            const used = usage.get(card.id) ?? 0;
            const available = Math.max(0, card.limitCents - used);
            const over = used > card.limitCents;
            const fraction = card.limitCents ? Math.min(1, used / card.limitCents) : Number(over);
            return (
            <View key={card.id} style={[d.panel, { gap: 14 }, grid && { width: "48%", flexGrow: 1, maxWidth: "50%" }]}>
              <View style={d.row}>
                <CardBadge icon={card.icon} />
                <Text style={[d.heading, d.grow]}>{card.name}</Text>
                <LedgerIconButton label={`Editar cartão ${card.name}`} icon="create-outline"
                  onPress={() => router.push({ pathname: "/card", params: { id: card.id } })} />
              </View>
              <View style={d.between}>
                <View style={[d.grow, { minWidth: 126 }]}>
                  <Text style={d.muted}>Limite disponível</Text>
                  <Text style={[d.heading, d.number, { color: over ? c.red : c.green }]}>{money(available)}</Text>
                </View>
                <View>
                  <Text style={d.muted}>Limite total</Text>
                  <Text style={[d.body, d.number]}>{money(card.limitCents)}</Text>
                </View>
              </View>
              {!data.settings.hideAmounts && <UsageBar fraction={fraction} color={over ? c.red : c.green} track={c.inset} enabled={motion} />}
              <View style={d.between}>
                <Text style={[d.muted, d.number]}>Em aberto · {money(used)}</Text>
                {over && <Text style={[d.muted, d.number, { color: c.red }]}>Acima do limite · {money(used - card.limitCents)}</Text>}
              </View>
              <View style={d.between}>
                <Text style={d.muted}>Fecha dia {card.closingDay} · Vence dia {card.dueDay}</Text>
                <LedgerButton title="Registrar compra" outline icon="add"
                  onPress={() => router.push({ pathname: "/transaction", params: { cardId: card.id, payment: "credit" } })} />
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
