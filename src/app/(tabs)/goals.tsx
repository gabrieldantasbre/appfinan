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
import { useFinance } from "../../state/FinanceProvider";
import { goalProgress } from "../../lib/investments";
import { useTheme } from "../../theme";

export default function GoalsScreen() {
  const { colors, styles: s } = useTheme();
  const { data, money, portfolio } = useFinance();
  const saved = data.goals.reduce((total, goal) => total + goalProgress(data.investments, portfolio.vaultBalances, goal).savedCents, 0);
  const target = data.goals.reduce(
    (total, goal) => total + goal.targetCents,
    0,
  );
  return (
    <Screen>
      <View style={{ gap: 5 }}>
        <Text style={s.title}>Planos que crescem.</Text>
        <Text style={s.subtitle}>Seu próximo passo começa com uma meta.</Text>
      </View>
      <View
        style={[
          s.card,
          {
            backgroundColor: colors.navy,
            borderColor: colors.navy,
            padding: 24,
            gap: 17,
          },
        ]}
      >
        <View style={s.between}>
          <Text style={{ fontSize: 14, color: "#BED8CF" }}>
            Total reservado nas metas
          </Text>
          <Icon name="sparkles-outline" color="#B9EACD" />
        </View>
        <Text
          style={[
            s.number,
            {
              fontSize: 34,
              fontWeight: "700",
              color: "#FFFFFF",
              letterSpacing: -1,
            },
          ]}
        >
          {money(saved)}
        </Text>
        <Progress
          value={target ? saved / target : 0}
          color="#A5E8BE"
          background="#2C574D"
        />
        <Text style={{ fontSize: 14, color: "#BED8CF" }}>
          {target
            ? `de ${money(target)} planejados`
            : "Cada pequeno valor pode ser um começo."}
        </Text>
      </View>
      <Button
        title="Criar uma meta"
        icon="add"
        onPress={() => router.push("/goal")}
      />
      {data.goals.length ? (
        data.goals.map((goal) => <GoalCard key={goal.id} goal={goal} />)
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
