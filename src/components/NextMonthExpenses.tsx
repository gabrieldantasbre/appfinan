import { router } from "expo-router";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { creditDebt, monthLabel, nextMonthExpenseForecast } from "../lib/finance";
import { useFinance } from "../state/FinanceProvider";
import { useTheme } from "../theme";
import { Button, Icon, TransactionRow } from "./ui";

export function NextMonthExpenses() {
  const { colors, styles: s } = useTheme();
  const { data, month, setMonth, money } = useFinance();
  const [expandedMonth, setExpandedMonth] = useState<string | null>(null);
  const debt = useMemo(() => creditDebt(data.transactions, month), [data.transactions, month]);
  const { nextMonth, paidCents, pendingCents, totalCents } = useMemo(
    () => nextMonthExpenseForecast(data.transactions, month),
    [data.transactions, month],
  );
  const expanded = expandedMonth === nextMonth;
  const showNextMonth = nextMonth <= "2100-12";
  const hasCreditDebt = debt.currentCents > 0 || debt.overdueCents > 0 || (showNextMonth && debt.nextCents > 0);

  function openExpenses(period: string, transactionType: "expense" | "credit") {
    setMonth(period);
    setExpandedMonth(null);
    router.push({ pathname: "/transactions", params: { transactionType } });
  }

  return (
    <>
      {showNextMonth && (
        <View style={[s.card, { backgroundColor: colors.softGreen }]}>
          <View style={s.row}>
            <Icon name="calendar-outline" color={colors.green} />
            <Text accessibilityRole="header" style={[s.sectionTitle, s.grow]}>Previsão de gastos do próximo mês</Text>
          </View>
          <View style={{ gap: 5 }}>
            <Text style={s.label}>Despesas já registradas para {monthLabel(nextMonth)}</Text>
            <Text adjustsFontSizeToFit numberOfLines={1} style={[s.number, { fontSize: 30, fontWeight: "700", color: colors.ink }]}>
              {money(totalCents)}
            </Text>
          </View>
          {totalCents === 0 ? <Text style={s.label}>Nenhuma despesa registrada para esse mês.</Text> : (
            <>
              <View style={s.divider} />
              <View style={s.between}>
                <Text style={s.label}>Ainda a pagar</Text>
                <Text style={[s.body, s.bold, s.number]}>{money(pendingCents)}</Text>
              </View>
              {debt.nextCents > 0 && (
                <View style={s.between}>
                  <Text style={s.label}>Desse valor, em faturas</Text>
                  <Text style={[s.body, s.number]}>{money(debt.nextCents)}</Text>
                </View>
              )}
              {paidCents > 0 && (
                <View style={s.between}>
                  <Text style={s.label}>Já pago</Text>
                  <Text style={[s.body, s.number]}>{money(paidCents)}</Text>
                </View>
              )}
              <Button title="Ver despesas do próximo mês" secondary onPress={() => openExpenses(nextMonth, "expense")} />
            </>
          )}
        </View>
      )}
      {hasCreditDebt && (
        <View style={[s.card, { backgroundColor: colors.purpleSurface }]}>
          <View style={s.row}>
            <Icon name="card-outline" color={colors.purple} />
            <Text accessibilityRole="header" style={[s.sectionTitle, s.grow]}>Cartão de crédito</Text>
          </View>
          {debt.currentCents > 0 && (
            <>
              <View style={s.between}>
                <Text style={s.label}>A pagar neste mês</Text>
                <Text style={[s.body, s.bold, s.number]}>{money(debt.currentCents)}</Text>
              </View>
              <Button title="Ver fatura deste mês" secondary onPress={() => openExpenses(month, "credit")} />
            </>
          )}
          {debt.overdueCents > 0 && (
            <>
              <View style={s.between}>
                <Text style={s.label}>Meses anteriores em aberto</Text>
                <Text style={[s.body, s.bold, s.number, { color: colors.red }]}>{money(debt.overdueCents)}</Text>
              </View>
              <Button
                title="Ver pendências anteriores"
                secondary
                onPress={() => debt.overdueMonth && openExpenses(debt.overdueMonth, "credit")}
              />
            </>
          )}
          {showNextMonth && debt.nextItems.length > 0 && (
            <>
              <Button
                title={expanded ? "Ocultar compras" : `Ver compras da próxima fatura (${debt.nextItems.length})`}
                secondary
                onPress={() => setExpandedMonth(expanded ? null : nextMonth)}
              />
              {expanded && (
                <View>
                  {debt.nextItems.slice(0, 5).map((item) => <TransactionRow key={item.id} item={item} />)}
                </View>
              )}
              <Button title="Ver fatura do próximo mês" secondary onPress={() => openExpenses(nextMonth, "credit")} />
            </>
          )}
        </View>
      )}
    </>
  );
}
