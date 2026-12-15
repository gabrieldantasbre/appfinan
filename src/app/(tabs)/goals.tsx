import { router } from "expo-router";
import { Text, View } from "react-native";
import {
  Button,
  EmptyState,
  GoalCard,
  Icon,
  Progress,
  Screen,
} from "../../components/ui";
import { PageHeading } from "../../components/PageHeading";
import { useFinance } from "../../state/FinanceProvider";
import { goalProgress } from "../../lib/investments";
import { layout, useTheme } from "../../theme";
import { useNavigationLayout } from "../../components/navigation-layout";

export default function GoalsScreen() {
  const { colors, styles: s } = useTheme();
  const { data, money, portfolio } = useFinance();
  const wide = useNavigationLayout().contentWidth >= 760;
  const saved = data.goals.reduce((total, goal) => total + goalProgress(data.investments, portfolio.vaultBalances, goal).savedCents, 0);
  const target = data.goals.reduce(
    (total, goal) => total + goal.targetCents,
    0,
  );
  return (
    <Screen maxWidth={1040}>
      <PageHeading title="Metas" subtitle="Acompanhe o valor reservado para cada objetivo."
        actions={<Button title="Criar uma meta" icon="add" onPress={() => router.push("/goal")} />} />
      <View
        style={[
          s.card,
          {
            backgroundColor: colors.softGreen,
            padding: 24,
            gap: 17,
          },
        ]}
      >
        <View style={s.between}>
          <Text style={{ fontSize: 14, color: colors.muted }}>
            Total reservado nas metas
          </Text>
          <Icon name="sparkles-outline" color={colors.green} />
        </View>
        <Text
          style={[
            s.number,
            {
              fontSize: 34,
              fontWeight: "700",
              color: colors.ink,
              letterSpacing: -1,
            },
          ]}
        >
          {money(saved)}
        </Text>
        {!data.settings.hideAmounts && <Progress
          value={target ? saved / target : 0}
          color={colors.green}
          background={colors.line}
        />}
        <Text style={{ fontSize: 14, color: colors.muted }}>
          {target
            ? `de ${money(target)} planejados`
            : "Cada pequeno valor pode ser um começo."}
        </Text>
      </View>
      {data.goals.length ? (
        <View style={{ flexDirection: wide ? "row" : "column", flexWrap: wide ? "wrap" : "nowrap", gap: layout.gap }}>
          {data.goals.map((goal) => (
            <View key={goal.id} style={wide ? { width: "48%", flexGrow: 1, maxWidth: "50%" } : undefined}>
              <GoalCard goal={goal} />
            </View>
          ))}
        </View>
      ) : (
        <EmptyState
          icon="flag-outline"
          title="O que você quer conquistar?"
          description="Sua reserva de emergência, um curso ou aquela viagem. Dê um nome ao seu próximo plano."
        />
      )}
      <View style={[s.row, { alignItems: "flex-start" }]}>
        <Icon
          name="information-circle-outline"
          color={colors.muted}
          size={20}
        />
        <Text style={[s.label, s.grow]}>
          Metas vinculadas acompanham o saldo do cofre. Nas demais, você informa o valor reservado.
        </Text>
      </View>
    </Screen>
  );
}
