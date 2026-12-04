import { router } from "expo-router";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { BrandMark } from "../../components/BrandMark";
import { NextMonthExpenses } from "../../components/NextMonthExpenses";
import {
  Button,
  EmptyState,
  ErrorMessage,
  GoalCard,
  Icon,
  MonthPicker,
  Progress,
  Screen,
  SectionHeader,
  TransactionRow,
} from "../../components/ui";
import {
  categoryTotals,
  summarize,
} from "../../lib/finance";
import { useFinance } from "../../state/FinanceProvider";
import { useTheme } from "../../theme";

export default function HomeScreen() {
  const { colors, styles: s } = useTheme();
  const { data, monthlyItems: items, money, demo, startDemo, updateSettings } = useFinance();
  const [error, setError] = useState("");
  const totals = summarize(items);
  const expenses = categoryTotals(items, data.categories);
  const totalExpenses = totals.expense + totals.pendingExpense;
  const budget = data.settings.monthlyBudgetCents;
  const ratio = budget ? totalExpenses / budget : 0;
  const hasPending = totals.pendingExpense > 0 || totals.pendingIncome > 0;

  async function togglePrivacy() {
    try {
      await updateSettings({ hideAmounts: !data.settings.hideAmounts });
      setError("");
    } catch {
      setError("Não foi possível salvar a preferência. Tente novamente.");
    }
  }

  return (
    <Screen>
      <View style={s.between}>
        <View style={[s.row, { gap: 9 }]}>
          <BrandMark size={35} />
          <Text
            style={{
              fontSize: 23,
              fontWeight: "800",
              color: colors.ink,
              letterSpacing: -0.8,
            }}
          >
            Finan
          </Text>
        </View>
        <Pressable
          style={s.iconButton}
          accessibilityRole="button"
          accessibilityLabel={
            data.settings.hideAmounts ? "Mostrar valores" : "Ocultar valores"
          }
          onPress={() => void togglePrivacy()}
        >
          <Icon
            name={data.settings.hideAmounts ? "eye-off-outline" : "eye-outline"}
            color={colors.muted}
          />
        </Pressable>
      </View>
      <View style={{ gap: 4 }}>
        <Text style={s.subtitle}>
          {data.settings.name
            ? `Olá, ${data.settings.name.split(" ")[0]}.`
            : "Seu dinheiro, com direção."}
        </Text>
        <Text style={s.title}>Um mês mais leve.</Text>
      </View>
      <MonthPicker />
      <ErrorMessage text={error} />
      <View
        style={{
          backgroundColor: colors.navy,
          borderRadius: 26,
          padding: 23,
          gap: 20,
          overflow: "hidden",
        }}
      >
        <View
          style={{
            position: "absolute",
            width: 200,
            height: 200,
            borderRadius: 100,
            borderWidth: 28,
            borderColor: "#1B4C43",
            right: -100,
            top: -65,
          }}
        />
        <View style={{ gap: 7 }}>
          <Text style={{ color: "#BED8CF", fontSize: 14 }}>
            Saldo do mês · realizado
          </Text>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[
              s.number,
              {
                color: "#FFFFFF",
                fontSize: 39,
                fontWeight: "700",
                letterSpacing: -1.1,
              },
            ]}
          >
            {money(totals.balance)}
          </Text>
        </View>
        <View style={{ height: 1, backgroundColor: "#2A534B" }} />
        <View style={s.row}>
          <View style={[s.grow, { gap: 6 }]}>
            <View style={[s.row, { gap: 6 }]}>
              <Icon name="add-circle-outline" size={17} color="#AAE9C5" />
              <Text style={{ fontSize: 14, color: "#BED8CF" }}>Recebido</Text>
            </View>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[
                s.number,
                { fontSize: 19, fontWeight: "600", color: "#C3F4D8" },
              ]}
            >
              {money(totals.income)}
            </Text>
          </View>
          <View style={[s.grow, { gap: 6 }]}>
            <View style={[s.row, { gap: 6 }]}>
              <Icon name="remove-circle-outline" size={17} color="#FFB9A6" />
              <Text style={{ fontSize: 14, color: "#BED8CF" }}>Pago</Text>
            </View>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[
                s.number,
                { fontSize: 19, fontWeight: "600", color: "#FFFFFF" },
              ]}
            >
              {money(totals.expense)}
            </Text>
          </View>
        </View>
      </View>
      <View style={[s.row, { gap: 10 }]}>
        <View style={s.grow}>
          <Button
            title="Despesa"
            icon="remove"
            onPress={() =>
              router.push({
                pathname: "/transaction",
                params: { type: "expense" },
              })
            }
          />
        </View>
        <View style={s.grow}>
          <Button
            title="Receita"
            icon="add"
            secondary
            onPress={() =>
              router.push({
                pathname: "/transaction",
                params: { type: "income" },
              })
            }
          />
        </View>
      </View>
      {hasPending && (
        <View style={[s.card, { padding: 17, gap: 10 }]}>
          <View style={s.between}>
            <Text style={s.label}>Ainda a pagar</Text>
            <Text style={[s.body, s.bold]}>{money(totals.pendingExpense)}</Text>
          </View>
          <View style={s.between}>
            <Text style={s.label}>Ainda a receber</Text>
            <Text style={[s.body, s.bold]}>{money(totals.pendingIncome)}</Text>
          </View>
          <View style={s.divider} />
          <View style={s.between}>
            <Text style={s.label}>Saldo previsto do mês</Text>
            <Text
              style={[
                s.body,
                s.bold,
                { color: totals.projected < 0 ? colors.red : colors.green },
              ]}
            >
              {money(totals.projected)}
            </Text>
          </View>
        </View>
      )}
      <NextMonthExpenses />
      <View style={s.card}>
        <View style={s.between}>
          <View style={[s.row, { gap: 9 }]}>
            <Icon name="pie-chart-outline" color={colors.green} size={20} />
            <Text style={[s.body, s.bold]}>Limite de gastos</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push("/profile")}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <Text style={s.link}>{budget ? "Ajustar" : "Definir"}</Text>
          </Pressable>
        </View>
        {budget ? (
          <>
            <View style={s.between}>
              <Text style={[s.body, s.bold]}>{money(totalExpenses)}</Text>
              <Text style={s.label}>de {money(budget)}</Text>
            </View>
            <Progress
              value={ratio}
              color={ratio > 1 ? colors.red : colors.green}
            />
            <Text style={s.label}>
              {ratio > 1
                ? `${money(totalExpenses - budget)} acima do limite.`
                : `${money(budget - totalExpenses)} disponíveis no limite.`}{" "}
              Inclui despesas pendentes.
            </Text>
          </>
        ) : (
          <Text style={s.subtitle}>
            Escolha quanto quer gastar por mês e acompanhe seu ritmo por aqui.
          </Text>
        )}
      </View>
      {expenses.length > 0 && (
        <View style={{ gap: 12 }}>
          <SectionHeader title="Para onde foi" />
          <View style={s.card}>
            {expenses.map((category) => (
              <View key={category.id} style={{ gap: 9 }}>
                <View style={s.between}>
                  <View style={[s.row, { gap: 10 }]}>
                    <Icon
                      name={category.icon}
                      size={18}
                      color={category.color}
                    />
                    <Text style={s.body}>{category.label}</Text>
                  </View>
                  <Text style={[s.body, s.bold, s.number]}>
                    {money(category.total)}
                  </Text>
                </View>
                <Progress
                  value={category.total / totalExpenses}
                  color={category.color}
                />
              </View>
            ))}
            <Text style={s.label}>Despesas pagas e previstas neste mês.</Text>
          </View>
        </View>
      )}
      <View style={{ gap: 12 }}>
        <SectionHeader
          title="Últimos movimentos"
          action={items.length ? "Ver todos" : undefined}
          onPress={() => router.push("/transactions")}
        />
        {items.length ? (
          <View style={[s.card, { gap: 0, paddingTop: 4, paddingBottom: 4 }]}>
            {items.slice(0, 4).map((item, index) => (
              <View key={item.id}>
                {index > 0 && <View style={s.divider} />}
                <TransactionRow item={item} />
              </View>
            ))}
          </View>
        ) : (
          <EmptyState
            icon="receipt-outline"
            title="O primeiro passo é registrar"
            description="Adicione uma receita ou despesa. Aos poucos, você vai enxergar melhor seu dinheiro."
          />
        )}
      </View>
      {data.goals.length > 0 ? (
        <View style={{ gap: 12 }}>
          <SectionHeader
            title="Seus próximos planos"
            action="Ver metas"
            onPress={() => router.push("/goals")}
          />
          <GoalCard goal={data.goals[0]} />
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push("/goal")}
          style={[
            s.card,
            { backgroundColor: colors.softGreen },
          ]}
        >
          <View style={s.row}>
            <Icon name="sparkles-outline" color={colors.green} />
            <Text style={[s.sectionTitle, s.grow]}>
              Dê um destino ao que sobra
            </Text>
          </View>
          <Text style={s.subtitle}>
            Uma reserva, uma viagem, um novo começo. Transforme seu plano em uma
            meta.
          </Text>
          <Text style={s.link}>Criar minha primeira meta</Text>
        </Pressable>
      )}
      {!demo && data.transactions.length === 0 && (
        <Button
          title="Explorar com exemplos"
          secondary
          icon="play-circle-outline"
          onPress={() => void startDemo()}
        />
      )}
      <View style={[s.row, { justifyContent: "center", gap: 6 }]}>
        <Icon name="phone-portrait-outline" size={14} color={colors.muted} />
        <Text style={{ fontSize: 12, color: colors.muted }}>
          Seus registros ficam neste aparelho
        </Text>
      </View>
    </Screen>
  );
}
