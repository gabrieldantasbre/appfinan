import { router } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Button, confirmAction, ErrorMessage, Field, Icon, Screen } from "../../components/ui";
import { useNavigationLayout } from "../../components/navigation-layout";
import { PageHeading } from "../../components/PageHeading";
import { exportBackup, pickBackup } from "../../lib/backup";
import { useAuth } from "../../state/AuthProvider";
import { useFinance } from "../../state/FinanceProvider";
import { layout, useTheme } from "../../theme";
import type { FinanceData } from "../../types";

type Preferences = Pick<FinanceData["settings"], "launchOrder" | "launchPeriod" | "dailyBalance">;

function PreferenceRow<T extends string | boolean>({ title, detail, options, value, onChange, disabled }: {
  title: string; detail: string; options: readonly (readonly [T, string])[];
  value: T; onChange: (value: T) => void; disabled: boolean;
}) {
  const { colors, styles: s } = useTheme();
  const { contentWidth } = useNavigationLayout();
  const wide = contentWidth >= 700;
  return (
    <View style={{ flexDirection: wide ? "row" : "column", gap: 12, paddingVertical: 16, borderTopWidth: 1, borderColor: colors.line }}>
      <View style={[{ gap: 5 }, wide && { flex: 1 }]}>
        <Text style={[s.body, s.bold]}>{title}</Text><Text style={s.label}>{detail}</Text>
      </View>
      <View accessibilityRole="radiogroup" accessibilityLabel={title}
        style={{ flexDirection: wide ? "column" : "row", flexWrap: "wrap", gap: 8, minWidth: wide ? 160 : 0 }}>
        {options.map(([option, label]) => (
          <Pressable key={String(option)} accessibilityRole="radio" accessibilityLabel={label} aria-checked={value === option}
            accessibilityState={{ checked: value === option, disabled }}
            disabled={disabled} onPress={() => onChange(option)}
            style={({ pressed }) => [s.row, { minHeight: 44, paddingHorizontal: 10, opacity: pressed ? 0.7 : 1 }]}>
            <Icon name={value === option ? "radio-button-on" : "radio-button-off"} size={20}
              color={value === option ? colors.green : colors.muted} />
            <Text style={s.body}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const { colors, styles: s } = useTheme();
  const wide = useNavigationLayout().contentWidth >= 960;
  const { data, updateSettings, restore, recordBackupExport, demo, startDemo, exitDemo, clearMovements, eraseProfileData } = useFinance();
  const { session, deleteLoginAccount } = useAuth();
  const eraseLabel = session ? "Excluir conta por completo" : "Excluir perfil local por completo";
  const [pendingAction, setPendingAction] = useState<"save" | "export" | "import" | "delete" | "demo" | null>(null);
  const busy = pendingAction !== null;
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState<Partial<Preferences>>({});
  const [deleting, setDeleting] = useState(false);
  const [password, setPassword] = useState("");
  const launchOrder = draft.launchOrder ?? data.settings.launchOrder;
  const launchPeriod = draft.launchPeriod ?? data.settings.launchPeriod;
  const dailyBalance = draft.dailyBalance ?? data.settings.dailyBalance;
  const dirty = launchOrder !== data.settings.launchOrder || launchPeriod !== data.settings.launchPeriod ||
    dailyBalance !== data.settings.dailyBalance;
  const [themeBusy, setThemeBusy] = useState(false);

  async function runAction(kind: "save" | "delete" | "demo", action: () => Promise<void>, success: string) {
    setPendingAction(kind);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível concluir. Tente novamente.");
    } finally { setPendingAction(null); }
  }

  async function changeTheme(theme: FinanceData["settings"]["theme"]) {
    if (theme === data.settings.theme || themeBusy) return;
    setThemeBusy(true);
    setError("");
    try {
      await updateSettings({ theme });
    } catch {
      setError("Não foi possível salvar o tema.");
    } finally {
      setThemeBusy(false);
    }
  }

  async function exportData() {
    setPendingAction("export");
    setError("");
    setMessage("");
    let exported = false;
    try {
      await exportBackup(data);
      exported = true;
      await recordBackupExport();
    } catch (cause) {
      setError(
        exported ? "A exportação foi iniciada. Não foi possível salvar a ação em Registros."
          : cause instanceof Error
          ? cause.message
          : "Não foi possível exportar o backup.",
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function restoreData(next: FinanceData) {
    setPendingAction("import");
    setError("");
    setMessage("");
    try {
      await restore(next);
      setDraft({});
      setMessage("Backup restaurado.");
    } catch {
      setError(
        "Não foi possível restaurar. Os dados anteriores foram mantidos.",
      );
    } finally {
      setPendingAction(null);
    }
  }

  async function importData() {
    setPendingAction("import");
    setError("");
    setMessage("");
    try {
      const next = await pickBackup();
      if (next)
        confirmAction(
          "Restaurar este backup?",
          `Seus dados financeiros serão substituídos por ${next.accounts.length} contas, ${next.cards.length} cartões, ${next.transactions.length} lançamentos e ${next.goals.length} metas do backup. O histórico de ações será combinado com o backup. Exporte um backup antes se quiser manter os dados atuais.`,
          "Restaurar",
          () => void restoreData(next),
        );
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Não foi possível abrir o backup.",
      );
    } finally {
      setPendingAction(null);
    }
  }

  return (
    <Screen maxWidth={1120}>
      <PageHeading title="Configurações" subtitle="Preferências, aparência e backups." actions={
        <Button title="Notificações no celular" icon="notifications-outline" secondary
          onPress={() => router.navigate("/notifications")} />
      } />
      <ErrorMessage text={error} />
      {message ? <Text accessibilityRole="alert" style={[s.body, { color: colors.green }]}>{message}</Text> : null}
      <View style={[styles.columns, wide && styles.wide]}>
        <View style={[styles.columns, wide && s.grow]}>
          <View style={[s.card, { gap: 0 }]}>
            <View style={[s.row, { paddingBottom: 16 }]}>
              <Icon name="options-outline" color={colors.green} />
              <Text style={s.sectionTitle}>Preferências</Text>
            </View>
            <PreferenceRow title="Ordenação dos seus lançamentos" detail="Escolha a ordem das datas na tela de Lançamentos."
              options={[["asc", "Crescente"], ["desc", "Decrescente"]]} value={launchOrder}
              onChange={(value) => setDraft({ ...draft, launchOrder: value })} disabled={busy} />
            <PreferenceRow title="Período de navegação padrão" detail="Escolha o período exibido ao abrir Lançamentos."
              options={[["day", "Diário"], ["week", "Semanal"], ["month", "Mensal"]]} value={launchPeriod}
              onChange={(value) => setDraft({ ...draft, launchPeriod: value })} disabled={busy} />
            <PreferenceRow title="Saldo diário" detail="Mostre o saldo ao final dos lançamentos de cada dia."
              options={[[true, "Sim"], [false, "Não"]]} value={dailyBalance}
              onChange={(value) => setDraft({ ...draft, dailyBalance: value })} disabled={busy} />
            <Button title="Salvar alterações" icon="checkmark-outline" busy={pendingAction === "save"} disabled={!dirty || themeBusy || busy}
              onPress={() => void runAction("save", async () => {
                await updateSettings({ launchOrder, launchPeriod, dailyBalance });
                setDraft({});
              }, "Preferências salvas.")} />
          </View>
        </View>
        <View style={[styles.columns, wide && s.grow]}>
          <View style={s.card}>
            <View style={s.row}>
              <Icon name="contrast-outline" color={colors.green} />
              <Text style={s.sectionTitle}>Aparência</Text>
            </View>
            <View style={s.row}>
              {([{ mode: "light", title: "Claro", icon: "sunny-outline" }, { mode: "dark", title: "Escuro", icon: "moon-outline" }] as const).map(({ mode, title, icon }) => {
                const active = data.settings.theme === mode;
                return (
                  <Pressable key={mode} accessibilityRole="button" accessibilityState={{ selected: active }}
                    disabled={themeBusy || busy} onPress={() => void changeTheme(mode)}
                    style={[s.pill, s.row, s.grow, active && s.pillActive]}>
                    <Icon name={icon} size={17} color={active ? colors.onPrimary : colors.muted} />
                    <Text style={[s.body, { color: active ? colors.onPrimary : colors.ink }]}>{title}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
          <View style={s.card}>
            <View style={s.row}>
              <Icon name="folder-open-outline" color={colors.green} />
              <Text style={s.sectionTitle}>Seus dados</Text>
            </View>
            <Text style={s.subtitle}>
              Os registros financeiros são salvos neste aparelho.
              Restaure um backup JSON deste app ou de uma versão anterior do Finan.
            </Text>
            <Text style={s.label}>
              O arquivo de backup contém seus registros e não é criptografado.
              Guarde em um local de sua confiança.
            </Text>
            <Button
              title="Exportar backup"
              busy={pendingAction === "export"}
              icon="download-outline"
              secondary
              disabled={busy || demo}
              onPress={() => void exportData()}
            />
            <Button
              title="Restaurar backup"
              busy={pendingAction === "import"}
              icon="cloud-upload-outline"
              secondary
              disabled={busy || demo}
              onPress={() => void importData()}
            />
            {demo && (
              <Text style={s.label}>
                Saia da demonstração para exportar ou restaurar seus dados.
              </Text>
            )}
          </View>
        </View>
      </View>
      <View style={s.card}>
        <View style={s.row}>
          <Icon name="play-circle-outline" color={colors.green} />
          <Text style={s.sectionTitle}>Conheça o Finan</Text>
        </View>
        <Text style={s.subtitle}>
          Explore receitas, despesas e metas com exemplos. Seus registros
          pessoais ficam preservados.
        </Text>
        <Button
          title={demo ? "Voltar aos meus dados" : "Abrir demonstração"}
          secondary
          busy={pendingAction === "demo"}
          disabled={busy}
          onPress={() => void runAction("demo", async () => {
            await (demo ? exitDemo() : startDemo());
            router.push("/");
          }, "")}
        />
      </View>
      <View style={[s.card, { borderColor: colors.redLight }]}>
        <View style={{ gap: 5 }}>
          <View style={s.row}>
            <Icon name="trash-outline" color={colors.red} />
            <Text style={s.sectionTitle}>Começar do zero</Text>
          </View>
          <Text style={s.label}>Exclua as movimentações financeiras e preserve suas contas bancárias, cartões, categorias e tags.</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Excluir minhas transações" disabled={busy || demo}
          onPress={() => confirmAction("Excluir todas as movimentações?",
            "Os lançamentos e as operações de investimentos serão apagados. O salário automático será desativado. Contas, cartões, categorias, tags e saldos iniciais serão mantidos.",
            "Excluir movimentações", () => void runAction("delete", clearMovements, "Movimentações excluídas."))}
          style={[s.row, { minHeight: 44, opacity: busy || demo ? 0.5 : 1 }]}>
          <Icon name="trash-outline" color={colors.red} size={18} />
          <Text style={[s.body, { color: colors.red }]}>Excluir minhas transações</Text>
        </Pressable>
        <View style={{ borderTopWidth: 1, borderColor: colors.line, paddingTop: 16, gap: 6 }}>
          <Text style={s.sectionTitle}>{session ? "Excluir conta" : "Excluir perfil local"}</Text>
          <Text style={s.label}>{session ? "Exclua sua conta do Finan e os dados dela neste dispositivo."
            : "Apague os dados e as preferências deste perfil no dispositivo."}</Text>
          {!deleting && <Pressable accessibilityRole="button" accessibilityLabel={eraseLabel} disabled={busy || demo}
            onPress={() => {
              if (session) { setDeleting(true); setError(""); return; }
              confirmAction("Excluir perfil local?", "Os registros e as preferências deste perfil serão apagados do dispositivo.",
                "Excluir perfil", () => void runAction("delete", async () => { await eraseProfileData(); setDraft({}); }, "Perfil local excluído."));
            }} style={[s.row, { minHeight: 44, opacity: busy || demo ? 0.5 : 1 }]}>
            <Icon name="person-remove-outline" color={colors.red} size={18} />
            <Text style={[s.body, { color: colors.red }]}>{eraseLabel}</Text>
          </Pressable>}
          {deleting && session && <>
            <Field label="Confirme sua senha" value={password} onChangeText={setPassword} secureTextEntry
              autoComplete="current-password" maxLength={128} editable={!busy} />
            <View style={[s.row, { flexWrap: "wrap" }]}>
              <Button title="Cancelar" secondary disabled={busy} onPress={() => { setDeleting(false); setPassword(""); }} />
              <Pressable accessibilityRole="button" disabled={busy || !password || demo} style={{ padding: 12 }}
                onPress={() => confirmAction("Excluir sua conta do Finan?",
                  "Seu login será removido e as sessões serão encerradas em todos os dispositivos. Os dados locais desta conta serão apagados deste dispositivo.",
                  "Excluir conta", () => void runAction("delete", () => deleteLoginAccount(password, eraseProfileData), "Conta excluída."))}>
                <Text style={[s.body, { color: colors.red, opacity: busy || !password ? 0.5 : 1 }]}>Confirmar exclusão</Text>
              </Pressable>
            </View>
          </>}
        </View>
        {demo && <Text style={s.label}>Saia da demonstração para excluir dados pessoais.</Text>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  columns: { gap: layout.gap, minWidth: 0 },
  wide: { flexDirection: "row", alignItems: "flex-start" },
});
