import { decodeData, emptyData } from "./finance.ts";
import type { FinanceData } from "../types";

interface KeyValueStore {
  getItem(key:string): Promise<string | null>;
  setItem(key:string,value:string): Promise<unknown>;
  removeItem(key:string): Promise<unknown>;
}

// A cópia transitória é do último estado confirmado e pertence ao mesmo perfil.
export async function readCheckpoint(store:KeyValueStore,key:string): Promise<FinanceData> {
  const value = await store.getItem(key);
  if (value !== null) {
    try { return decodeData(JSON.parse(value),true); }
    catch (e) {
      // Nunca substituir uma versão futura ou um registro estruturalmente inválido.
      if (!(e instanceof SyntaxError)) throw e;
      const previous = await store.getItem(key + "/checkpoint");
      if (!previous) throw e;
      return decodeData(JSON.parse(previous),true);
    }
  }
  const previous = await store.getItem(key + "/checkpoint");
  return previous === null ? emptyData() : decodeData(JSON.parse(previous),true);
}

export async function writeCheckpoint(store:KeyValueStore,key:string,data:FinanceData) {
  const json = JSON.stringify(decodeData(data,true));
  const previous = await store.getItem(key);
  const checkpoint = key + "/checkpoint";
  if (previous) {
    try {
      JSON.parse(previous);
      await store.setItem(checkpoint,previous);
    } catch (e) {
      if (!(e instanceof SyntaxError) || !await store.getItem(checkpoint)) throw e;
    }
  }
  await store.setItem(key,json);
  // Depois da confirmação o dado principal sempre prevalece.
  await store.removeItem(checkpoint).catch(() => undefined);
}
