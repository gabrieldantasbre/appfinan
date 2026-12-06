import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { BankBadge, LedgerButton, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { Icon } from "../../components/ui";
import { banks, getBank } from "../../lib/accounts";
import { useFinance } from "../../state/FinanceProvider";

export default function AccountsScreen() {
  const { c, d } = useLedgerTheme();
  const { data, balances, totalBalance, money } = useFinance();
  const count = data.accounts.length;
  const newAccount = () => router.push("/account");

  return (
    <LedgerScreen title="Contas" subtitle="Saldos e contas cadastradas.">
      <View style={[d.panel, { backgroundColor: c.softGreen }]}>
        <View style={d.between}>
          <View style={{ gap: 5, flexShrink: 1 }}>
            <Text style={d.label}>Saldo geral · hoje</Text>
            <Text style={[d.title, d.number]}>{money(totalBalance)}</Text>
          </View>
          <LedgerButton title="Nova conta" icon="add" outline onPress={newAccount} />
        </View>
        <Text style={d.muted}>{count} {count === 1 ? "conta cadastrada" : "contas cadastradas"}</Text>
      </View>
      {count === 0 ? (
        <View style={d.panel}>
          <Text style={d.heading}>Cadastre sua primeira conta</Text>
          <Text style={d.muted}>Escolha seu banco para definir o nome e o saldo inicial da conta.</Text>
          <View style={[d.row, { flexWrap: "wrap" }]}>
            {banks.slice(0, 4).map((bank) => (
              <Pressable
                key={bank.id}
                accessibilityRole="button"
                accessibilityLabel={`Cadastrar conta ${bank.name}`}
                onPress={() => router.push({ pathname: "/account", params: { bank: bank.id } })}
                style={[d.chip, d.row, { paddingHorizontal: 10, gap: 8, backgroundColor: c.inset }]}
              >
                <BankBadge bankId={bank.id} size={25} />
                <Text style={d.body}>{bank.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : (
        <View style={[d.panel, { gap: 4 }]}>
          <Text style={[d.heading, { marginBottom: 8 }]}>Minhas contas</Text>
          {data.accounts.map((account, index) => (
            <View key={account.id}>
              {index !== 0 && <View style={d.divider} />}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Editar conta ${account.name}`}
                onPress={() => router.push({ pathname: "/account", params: { id: account.id } })}
                style={({ pressed }) => [d.row, { paddingVertical: 16, opacity: pressed ? 0.7 : 1 }]}
              >
                <BankBadge bankId={account.bankId} icon={account.icon} />
                <View style={d.grow}>
                  <Text style={[d.body, { fontWeight: "600" }]}>{account.name}</Text>
                  <Text style={d.muted}>{getBank(account.bankId).name}</Text>
                  {!account.includeInTotal && <Text style={d.muted}>Fora do saldo geral</Text>}
                </View>
                <Text style={[d.body, d.number, { maxWidth: "37%" }]}>{money(balances.get(account.id) ?? 0)}</Text>
                <Icon name="chevron-forward" size={16} color={c.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      )}
    </LedgerScreen>
  );
}
