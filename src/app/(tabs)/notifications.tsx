import { router } from "expo-router";
import { useRef, useState } from "react";
import { Linking, Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { LedgerButton, LedgerError, LedgerScreen, useLedgerTheme } from "../../components/ledger-ui";
import { PageHeading } from "../../components/PageHeading";
import { Icon, type IconName } from "../../components/ui";
import { alertNames } from "../../lib/preferences";
import { CARD_BILL_CRITICAL_SHARE, CARD_BILL_WARNING_SHARE } from "../../lib/card-overview";
import { monthLabel } from "../../lib/finance";
import { reminderPermission, sendTestReminder, supportsReminders } from "../../lib/mobile-notifications";
import { useFinance } from "../../state/FinanceProvider";
import { useReminders } from "../../state/RemindersProvider";
import type { ReminderPreferences, SmartAlert } from "../../types";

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

const percent = new Intl.NumberFormat("pt-BR", { style: "percent", maximumFractionDigits: 1 });

function CardForecastAlert() {
  const { c, d } = useLedgerTheme();
  const { cardsOverview, data, money } = useFinance();
  const { alert, nextMonth, salaryCents, salaryShare, totals } = cardsOverview;
  const tone = alert === "critical" ? c.red : alert === "high" ? c.warning : c.green;
  const title = alert === "critical" ? "Alerta crítico de faturas" : alert === "high" ? "Faturas próximas comprometem o salário" : "Faturas do próximo mês";
  return (
    <View style={[d.panel, alert && { borderColor: tone, backgroundColor: alert === "critical" ? c.redLight : c.warningSurface }]}>
      <View style={d.row}>
        <Icon name={alert ? "alert-circle-outline" : "card-outline"} color={tone} size={24} />
        <View style={d.grow}>
          <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[d.heading, { color: tone }]}>{title}</Text>
          <Text style={d.muted}>A pagar em {monthLabel(nextMonth)}</Text>
        </View>
      </View>
      <Text adjustsFontSizeToFit numberOfLines={1} style={[d.title, d.number]}>{money(totals.nextDueCents)}</Text>
      {salaryShare === null ? (
        <Text style={d.body}>Cadastre seu salário mensal no Perfil para receber um alerta quando as faturas comprometerem uma parte alta da sua renda.</Text>
      ) : (
        <>
          {!data.settings.hideAmounts && (
            <Text style={d.body}>{percent.format(Math.floor(salaryShare * 1000) / 1000)} do salário mensal de {money(salaryCents)}.</Text>
          )}
          <Text style={d.muted}>O aviso aparece a partir de {percent.format(CARD_BILL_WARNING_SHARE)} do salário mensal e fica crítico a partir de {percent.format(CARD_BILL_CRITICAL_SHARE)}.</Text>
          {!alert && <Text style={d.muted}>Nenhum alerta ativo para esse mês.</Text>}
        </>
      )}
      <View style={d.between}>
        <LedgerButton title="Ver cartões" icon="card-outline" outline onPress={() => router.navigate("/cards")} />
        {salaryShare === null && <LedgerButton title="Configurar salário" outline onPress={() => router.navigate("/profile")} />}
      </View>
    </View>
  );
}

function ReminderSettings() {
  const { c, d } = useLedgerTheme();
  const { data, demo, updateSettings } = useFinance();
  const { permission, error: syncError, refresh } = useReminders();
  const { reminders } = data.settings;
  const enabled: SmartAlert[] = reminders.smart ?? (reminders.payments ? ["invoices"] : []);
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

  return (
    <>
      <Text accessibilityRole="header" style={d.heading}>Lembretes da Agenda no celular</Text>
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
      <View style={d.panel}>
        <Timing title="Horário dos avisos financeiros" value={reminders.hour ?? 9}
          options={[[7,"7h"],[9,"9h"],[12,"12h"],[18,"18h"],[20,"20h"]]} disabled={busy || demo} onChange={hour => save({hour})} />
        <Timing title="Antecedência para contas e faturas" value={reminders.paymentDays}
          options={[[0,"No dia"],[1,"1 dia antes"],[3,"3 dias antes"]]} disabled={busy || demo} onChange={paymentDays => save({paymentDays})} />
      </View>
      <ReminderCard title="Contas" detail="Receba um aviso sobre pagamentos em aberto."
        icon="receipt-outline" value={reminders.payments} disabled={demo || busy}
        onChange={(value) => save({ payments: value, smart:enabled }, value)}>{null}</ReminderCard>
      {(Object.keys(alertNames) as SmartAlert[]).map(k => <View style={[d.panel,d.row]} key={k}>
        <Text style={[d.body,d.grow]}>{alertNames[k]}</Text>
        <Switch accessibilityLabel={alertNames[k]} value={enabled.includes(k)} disabled={demo || busy}
          onValueChange={value => save({smart:value ? [...enabled,k] : enabled.filter(v => v !== k)},value)} />
      </View>)}
    </>
  );
}

export default function NotificationsScreen() {
  const { c, d } = useLedgerTheme();
  return (
    <LedgerScreen maxWidth={740}>
      <PageHeading title="Alertas" />
      <CardForecastAlert />
      {supportsReminders ? <ReminderSettings /> : (
        <View style={d.panel}>
          <View style={d.row}>
            <Icon name="phone-portrait-outline" size={24} color={c.green} />
            <Text accessibilityRole="header" style={[d.heading, d.grow]}>Lembretes da Agenda no celular</Text>
          </View>
          <Text style={d.body}>Abra o Finan no Android ou iPhone para configurar os lembretes da Agenda.</Text>
        </View>
      )}
    </LedgerScreen>
  );
}

const styles = StyleSheet.create({
  options: { gap: 8 },
  choices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
});
