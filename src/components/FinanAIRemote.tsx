import { useEffect, useRef, useState } from "react";
import { Platform, Text, View } from "react-native";
import { containsPrivateCredential } from "../lib/finan-ai/storage";
import { useFinance } from "../state/FinanceProvider";
import { LedgerButton, LedgerError, LedgerField, useLedgerTheme } from "./ledger-ui";

function configuredEndpoint() {
  const base = process.env.EXPO_PUBLIC_FINAN_AI_URL;
  if (!base) return null;
  try {
    const url = new URL(base);
    if (url.username || url.password || url.pathname !== "/" || url.search || url.hash) return null;
    const localWeb = __DEV__ && Platform.OS === "web" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if (url.protocol !== "https:" && !(localWeb && url.protocol === "http:")) return null;
    return new URL("/api/ai/chat", url).toString();
  } catch {
    return null;
  }
}

export function FinanAIRemote() {
  const { demo } = useFinance();
  const endpoint = configuredEndpoint();
  return endpoint && !demo ? <RemoteEducation endpoint={endpoint} /> : null;
}

function RemoteEducation({ endpoint }: { endpoint: string }) {
  const { d } = useLedgerTheme();
  const [open, setOpen] = useState(false);
  const [token, setToken] = useState("");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  async function ask() {
    if (request.current) return;
    const message = question.trim();
    const credential = token.trim();
    setError("");
    setAnswer("");
    if (!/^[A-Za-z0-9_-]{32,128}$/.test(credential)) return setError("Informe o token de acesso do gateway.");
    if (!message || message.length > 600 || containsPrivateCredential(message) || message.includes(credential))
      return setError("Digite uma pergunta de até 600 caracteres, sem incluir credenciais ou dados pessoais.");
    const controller = new AbortController();
    request.current = controller;
    setBusy(true);
    const timeout = setTimeout(() => controller.abort(), 32_000);
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { Authorization: `Bearer ${credential}`, "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
        signal: controller.signal,
        redirect: "error",
      });
      if (response.status === 401) return setError("Token inválido ou revogado.");
      if (response.status === 429) return setError("Limite de consultas atingido. Tente mais tarde.");
      if (!response.ok) throw new Error();
      const output: unknown = await response.json();
      if (typeof output !== "object" || output === null || !("text" in output) ||
        typeof output.text !== "string" || !output.text.trim() || output.text.length > 8000) throw new Error();
      setAnswer(output.text);
      setQuestion("");
    } catch {
      setError("O serviço externo está indisponível. Você pode continuar usando o assistente local.");
    } finally {
      clearTimeout(timeout);
      request.current = null;
      setBusy(false);
    }
  }

  function close() {
    setOpen(false);
    setToken("");
    setQuestion("");
    setAnswer("");
    setError("");
  }

  return (
    <View style={{ gap: 10 }}>
      <LedgerButton title={open ? "Fechar educação externa" : "Educação financeira com modelo externo"}
        icon="globe-outline" outline disabled={busy} onPress={() => open ? close() : setOpen(true)} />
      {open && (
        <>
          <Text style={d.muted}>Seu envio compartilha somente a pergunta com o serviço externo e seu provedor de IA. Use perguntas gerais e mantenha dados pessoais e financeiros fora do texto.</Text>
          <LedgerField label="Token de acesso" value={token} onChangeText={setToken} secureTextEntry
            autoCapitalize="none" autoComplete="off" autoCorrect={false} maxLength={128} editable={!busy} />
          <LedgerField label="Pergunta educativa" value={question} onChangeText={setQuestion} multiline
            maxLength={600} editable={!busy} placeholder="O que é liquidez?" />
          <LedgerButton title="Enviar esta pergunta ao provedor" busy={busy} disabled={!question.trim() || !token.trim()}
            onPress={() => void ask()} />
          <LedgerError text={error} />
          {answer && <Text accessibilityLiveRegion="polite" style={d.body}>{answer}</Text>}
        </>
      )}
    </View>
  );
}
