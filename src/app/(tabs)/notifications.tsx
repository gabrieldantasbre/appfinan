import { useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { LedgerButton, LedgerError, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { PageHeading } from "../../components/PageHeading";
import { Icon, type IconName } from "../../components/ui";
import { reminderPermission, sendTestReminder, supportsReminders } from "../../lib/mobile-notifications";
import { useFinance } from "../../state/FinanceProvider";
import { useReminders } from "../../state/RemindersProvider";
import type { ReminderPreferences } from "../../types";

function Timing<T extends number>({ title, value, options, disabled, onChange }: {
  title: string;
  value: T;
  options: readonly (readonly [T, string])[];
  disabled: boolean;
  onChange: (next: T) => void;
}) {
  const { c, d } = useLedgerTheme();
  return (
    <View style={styles.options}>
      <Text style={d.label}>{title}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.choices}>
        {options.map(([option, label]) => (
          <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: value === option, disabled }}
            disabled={disabled} onPress={() => onChange(option)}
            style={[d.chip, value === option && d.activeChip]}>
            <Text style={[d.body, value === option && { color: c.green }]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

function ReminderCard({ title, detail, icon, value, disabled, onChange, children }: {
  title: string;
  detail: string;
  icon: IconName;
  value: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
  children: React.ReactNode;
}) {
  const { c, d } = useLedgerTheme();
  return (
    <View style={d.panel}>
      <View style={d.row}>
        <Icon name={icon} color={c.green} size={22} />
        <View style={d.grow}>
          <Text accessibilityRole="header" style={d.heading}>{title}</Text>
          <Text style={d.muted}>{detail}</Text>
        </View>
        <Switch accessibilityLabel={title} value={value} disabled={disabled}
          trackColor={{ false: c.inputLine, true: c.green }} onValueChange={onChange} />
      </View>
      {value && children}
    </View>
  );
}

export default function NotificationsScreen() {
  const { c, d } = useLedgerTheme();
  const { data, demo, updateSettings } = useFinance();
  const { permission, error: syncError, refresh } = useReminders();
  const { reminders } = data.settings;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const running = useRef(false);

  async function run(action: () => Promise<void>) {
    if (demo || running.current) return;
    running.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
    } catch {
      setError("Não foi possível concluir. Tente novamente.");
    } finally {
      refresh();
      setBusy(false);
      running.current = false;
    }
  }

  function save(update: Partial<ReminderPreferences>, askPermission = false) {
    void run(async () => {
      await updateSettings({ reminders: { ...reminders, ...update } });
      if (askPermission && permission !== "granted") await reminderPermission(true);
    });
  }

  if (!supportsReminders) return (
    <LedgerScreen maxWidth={740}>
      <PageHeading title="Notificações" />
      <View style={d.panel}>
        <View style={d.row}>
          <Icon name="phone-portrait-outline" size={24} color={c.green} />
          <Text accessibilityRole="header" style={d.heading}>Lembretes no celular</Text>
        </View>
        <Text style={d.body}>Abra o Finan no Android ou iPhone para configurar as notificações da Agenda.</Text>
      </View>
    </LedgerScreen>
  );

  return (
    <LedgerScreen maxWidth={740}>
      <PageHeading title="Notificações" subtitle="Escolha quais lembretes da Agenda receber no celular." />
      {demo && <Text style={d.muted}>Saia da demonstração para alterar as notificações.</Text>}
      <View style={d.panel}>
        <View style={d.row}>
          <Icon name="notifications-outline" size={22} color={c.green} />
          <View style={d.grow}>
            <Text accessibilityRole="header" style={d.heading}>Permissão do aparelho</Text>
            <Text style={d.muted} accessibilityLiveRegion="polite">
              {permission === "granted" ? "Notificações permitidas" :
                permission === "blocked" ? "Notificações bloqueadas nas configurações do sistema" :
                permission === "requestable" ? "Autorize o Finan a enviar notificações" : "Verificando a permissão…"}
            </Text>
          </View>
        </View>
        {permission === "requestable" && (
          <LedgerButton title="Permitir notificações" outline disabled={demo || busy}
            onPress={() => void run(async () => { await reminderPermission(true); })} />
        )}
        {permission === "blocked" && (
          <LedgerButton title="Abrir ajustes do aparelho" outline disabled={demo || busy}
            onPress={() => void run(() => Linking.openSettings())} />
        )}
        {permission === "granted" && (
          <LedgerButton title="Enviar notificação de teste" icon="send-outline" outline disabled={demo || busy}
            onPress={() => void run(async () => { await sendTestReminder(); setMessage("Notificação de teste enviada."); })} />
        )}
        {!!message && <Text accessibilityLiveRegion="polite" style={d.body}>{message}</Text>}
        <LedgerError text={error || syncError} />
        {!!syncError && <LedgerButton title="Tentar novamente" outline onPress={refresh} disabled={demo || busy} />}
      </View>
      <ReminderCard title="Compromissos" detail="Compromissos sem horário geram um lembrete às 9h do dia."
        icon="calendar-outline" value={reminders.appointments} disabled={demo || busy}
        onChange={(value) => save({ appointments: value }, value)}>
        <Timing title="Avisar antes do compromisso" value={reminders.appointmentMinutes}
          options={[[15, "15 min"], [30, "30 min"], [60, "1 hora"]]} disabled={demo || busy}
          onChange={(appointmentMinutes) => save({ appointmentMinutes })} />
      </ReminderCard>
      <ReminderCard title="Contas e faturas" detail="Receba um lembrete às 9h sobre pagamentos em aberto."
        icon="receipt-outline" value={reminders.payments} disabled={demo || busy}
        onChange={(value) => save({ payments: value }, value)}>
        <Timing title="Avisar sobre o vencimento" value={reminders.paymentDays}
          options={[[0, "No dia"], [1, "1 dia antes"], [3, "3 dias antes"]]} disabled={demo || busy}
          onChange={(paymentDays) => save({ paymentDays })} />
      </ReminderCard>
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  options: { gap: 8 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
