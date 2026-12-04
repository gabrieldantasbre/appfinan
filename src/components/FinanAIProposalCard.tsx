import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { categoryLabel, isCategoryArchived } from "../lib/categories";
import { canUseDraft } from "../lib/finan-ai/actions";
import type { AiDraftFields, AiProposal } from "../lib/finan-ai/types";
import { displayDate, maskDate, moneyInput, parseDate, parseMoney } from "../lib/finance";
import { useFinanAI } from "../state/FinanAIProvider";
import { useFinance } from "../state/FinanceProvider";
import { LedgerButton, LedgerError, LedgerField, LedgerSelect, useLedgerTheme } from "./ledger-ui";
import { confirmAction, Icon } from "./ui";

const transactionLabels = { expense: "Despesa", income: "Receita", transfer: "Transferência interna" } as const;
const statusLabels = {
  missing: "Aguardando dados",
  pending: "Aguardando confirmação",
  executed: "Concluída",
  cancelled: "Cancelada",
  expired: "Expirada",
  failed: "Falhou",
  reverted: "Revertida",
} satisfies Record<AiProposal["status"], string>;
const paymentOptions = [{ value: "paid", label: "Realizado" }, { value: "pending", label: "Pendente" }];

export function FinanAIProposalCard({ proposal }: { proposal: AiProposal }) {
  const { c, d } = useLedgerTheme();
  const { state: { permissions }, busy, confirm, cancel, undo } = useFinanAI();
  const { draft, status } = proposal;
  const { data, money, today } = useFinance();
  const [editing, setEditing] = useState(false);
  if (!canUseDraft(permissions, draft)) {
    return (
      <View style={[styles.card, { borderColor: c.line, backgroundColor: c.surface }]}>
        <Text accessibilityRole="header" style={[d.body, styles.strong]}>Proposta financeira</Text>
        <Text accessibilityLiveRegion="polite" style={d.muted}>{statusLabels[status]}</Text>
        <Text style={d.muted}>As permissões atuais ocultam os detalhes desta proposta.</Text>
      </View>
    );
  }

  const current = status === "pending" || status === "missing";
  const isDelete = draft.kind === "transaction" && draft.operation === "delete";
  const amount = draft.amountCents;
  const title = draft.kind === "goal" ? "Criar meta" : draft.kind === "budget" ? "Alterar limite mensal" :
    draft.operation === "delete" ? "Excluir lançamento" : draft.operation === "edit" ? "Corrigir lançamento" : "Registrar lançamento";
  const accountName = (id?: string) => data.accounts.find((account) => account.id === id)?.name;
  const category = draft.kind === "transaction" && data.categories.find((item) => item.id === draft.category);
  const summary = [
    ...(draft.kind === "transaction" ? [
      { label: "Tipo", value: transactionLabels[draft.type] },
      { label: "Descrição", value: draft.description },
      { label: "Data", value: draft.date && displayDate(draft.date) },
      { label: draft.type === "transfer" ? "Conta de origem" : "Conta", value: accountName(draft.accountId) },
      draft.type === "transfer"
        ? { label: "Conta de destino", value: accountName(draft.destinationAccountId) }
        : { label: "Categoria", value: category ? categoryLabel(category, data.categories) : undefined },
      { label: "Situação", value: paymentOptions.find((option) => option.value === draft.status)?.label },
    ] : []),
    ...(draft.kind === "goal" ? [{ label: "Nome da meta", value: draft.name }] : []),
    { label: draft.kind === "goal" ? "Valor alvo" : "Valor", value: amount === undefined ? undefined : money(amount) },
  ];

  if (draft.kind === "transaction" && draft.operation === "create" && amount !== undefined &&
    draft.date && draft.accountId && draft.status) {
    const realized = draft.status === "paid" && draft.date <= today;
    const impact = draft.type === "transfer" ? "Entre as contas selecionadas" : money(draft.type === "expense" ? -amount : amount);
    summary.push({ label: realized ? "Impacto no saldo da conta" : "Impacto previsto", value: impact });
  }

  function finish() {
    if (isDelete) {
      confirmAction("Excluir o lançamento?", "Confirme a exclusão do registro mostrado na proposta.", "Excluir lançamento",
        () => void confirm(proposal.id));
      return;
    }
    void confirm(proposal.id);
  }

  return (
    <View style={[styles.card, { borderColor: current ? c.green : c.line, backgroundColor: c.surface }]}>
      <View style={[d.row, styles.cardTitle]}>
        <Icon name={draft.kind === "goal" ? "flag-outline" : "receipt-outline"} size={20} color={c.green} />
        <View style={d.grow}>
          <Text accessibilityRole="header" style={[d.body, styles.strong]}>{title}</Text>
          <Text accessibilityLiveRegion="polite" style={[d.muted, status === "failed" && { color: c.red }]}>
            {statusLabels[status]}
          </Text>
        </View>
      </View>
      {summary.map(({ label, value }) => (
        <View key={label} style={styles.summaryRow}>
          <Text style={[d.muted, styles.summaryLabel]}>{label}</Text>
          <Text style={[d.body, styles.summaryValue]}>{value ?? "A definir"}</Text>
        </View>
      ))}
      {proposal.notice && !(current && proposal.duplicate) && <Text style={d.muted}>{proposal.notice}</Text>}
      {current && proposal.duplicate && (
        <Text style={[d.body, styles.warning, { color: c.warning, backgroundColor: c.warningSurface }]}>
          {proposal.notice ?? "Há um lançamento parecido. Confira se a operação deve ser registrada novamente."}
        </Text>
      )}
      {current && editing && !isDelete && <ProposalEditor proposal={proposal} onDone={() => setEditing(false)} />}
      {current && !editing && (
        <View style={styles.actions}>
          {!isDelete && <LedgerButton title={status === "missing" ? "Preencher dados" : "Editar"} outline disabled={busy}
            onPress={() => setEditing(true)} />}
          <LedgerButton title="Cancelar proposta" outline disabled={busy} onPress={() => void cancel(proposal.id)} />
          {status === "pending" && (
            <LedgerButton title={isDelete ? "Confirmar exclusão" : proposal.duplicate ? "Confirmar mesmo assim" : "Confirmar"}
              disabled={busy} onPress={finish} />
          )}
        </View>
      )}
      {status === "executed" && (
        <LedgerButton title="Desfazer operação" icon="arrow-undo-outline" outline disabled={busy}
          onPress={() => confirmAction("Desfazer operação?", "O Finan verifica se é possível reverter o registro atual.", "Desfazer",
            () => void undo(proposal.id))} />
      )}
    </View>
  );
}

function ProposalEditor({ proposal, onDone }: { proposal: AiProposal; onDone: () => void }) {
  const { d } = useLedgerTheme();
  const { busy, revise } = useFinanAI();
  const { data } = useFinance();
  const { draft } = proposal;
  const isTransaction = draft.kind === "transaction";
  const creating = isTransaction && draft.operation === "create";
  const [amount, setAmount] = useState(draft.amountCents === undefined ? "" : moneyInput(draft.amountCents));
  const [description, setDescription] = useState(isTransaction ? draft.description ?? "" : "");
  const [name, setName] = useState(draft.kind === "goal" ? draft.name ?? "" : "");
  const [date, setDate] = useState(isTransaction && draft.date ? displayDate(draft.date) : "");
  const [account, setAccount] = useState(isTransaction ? draft.accountId ?? "" : "");
  const [destination, setDestination] = useState(isTransaction ? draft.destinationAccountId ?? "" : "");
  const [category, setCategory] = useState(isTransaction ? draft.category ?? "" : "");
  const [status, setStatus] = useState<NonNullable<AiDraftFields["status"]> | "">(isTransaction ? draft.status ?? "" : "");
  const [error, setError] = useState("");
  const accounts = data.accounts.map((item) => ({ value: item.id, label: item.name }));
  const categories = creating && draft.type !== "transfer" ? data.categories
    .filter((item) => item.type === draft.type && !isCategoryArchived(item, data.categories))
    .map((item) => ({ value: item.id, label: categoryLabel(item, data.categories) })) : [];

  async function save() {
    const amountCents = parseMoney(amount);
    if (amountCents === null || amountCents === 0) return setError("Informe um valor maior que zero.");
    const fields: AiDraftFields = { amountCents };
    if (draft.kind === "goal") {
      if (!name.trim()) return setError("Informe o nome da meta.");
      fields.name = name.trim();
    }
    if (creating) {
      const dateIso = parseDate(date);
      if (!description.trim()) return setError("Informe a descrição.");
      if (!dateIso) return setError("Informe uma data válida.");
      if (!accounts.some((item) => item.value === account)) return setError("Selecione a conta.");
      if (!status) return setError("Selecione a situação do lançamento.");
      if (draft.type === "transfer") {
        if (account === destination || !accounts.some((item) => item.value === destination)) {
          return setError("Selecione uma conta de destino diferente da origem.");
        }
        fields.destinationAccountId = destination;
      } else {
        if (!categories.some((item) => item.value === category)) return setError("Selecione a categoria.");
        fields.category = category;
      }
      fields.description = description.trim();
      fields.date = dateIso;
      fields.accountId = account;
      fields.status = status;
    }
    try {
      await revise(proposal.id, fields);
      onDone();
    } catch {
      setError("Não foi possível revisar a proposta. Tente novamente.");
    }
  }

  return (
    <View style={styles.editor}>
      <View style={d.divider} />
      <Text style={d.muted}>Salvar a revisão cria uma proposta para você conferir e confirmar.</Text>
      {draft.kind === "goal" && <LedgerField label="Nome da meta" value={name} maxLength={60} onChangeText={setName} />}
      {creating && <LedgerField label="Descrição" value={description} maxLength={100} onChangeText={setDescription} />}
      <LedgerField label="Valor (R$)" value={amount} inputMode="decimal" maxLength={20} autoComplete="off"
        secureTextEntry={data.settings.hideAmounts} onChangeText={setAmount} />
      {creating && (
        <>
          <LedgerField label="Data" value={date} inputMode="numeric" placeholder="DD/MM/AAAA" maxLength={10}
            onChangeText={(value) => setDate(maskDate(value))} />
          <LedgerSelect label={draft.type === "transfer" ? "Conta de origem" : "Conta"} value={account} options={accounts} onChange={setAccount} />
          {accounts.length === 0 && <Text style={d.muted}>Cadastre uma conta na aba Contas para prosseguir.</Text>}
          {draft.type === "transfer" ? (
            <LedgerSelect label="Conta de destino" value={destination} options={accounts.filter((item) => item.value !== account)}
              onChange={setDestination} />
          ) : <LedgerSelect label="Categoria" value={category} options={categories} onChange={setCategory} />}
          <LedgerSelect label="Situação" value={status} options={paymentOptions}
            onChange={(value) => setStatus(value === "pending" ? "pending" : "paid")} />
        </>
      )}
      <LedgerError text={error} />
      <View style={styles.actions}>
        <LedgerButton title="Voltar à proposta" outline disabled={busy} onPress={onDone} />
        <LedgerButton title="Salvar revisão" disabled={busy} onPress={() => void save()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { padding: 14, borderWidth: 1, borderRadius: 16, gap: 8 },
  cardTitle: { alignItems: "flex-start", marginBottom: 4 },
  strong: { fontWeight: "700" },
  summaryRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", gap: 4 },
  summaryLabel: { minWidth: 74 },
  summaryValue: { flexShrink: 1, fontSize: 14, lineHeight: 20 },
  warning: { padding: 10, borderRadius: 10 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 7, marginTop: 4 },
  editor: { gap: 11, marginTop: 4 },
});
