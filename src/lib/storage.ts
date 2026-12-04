import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import type { FinanceData } from "../types";
import { financeStorageKey } from "./auth-validation";
import { decodeData, emptyData } from "./finance";

const legacyClaimKey = "@appfinan/legacy-claim/v1";
const emptyProfile = JSON.stringify(decodeData(emptyData(), true));
let migrationQueue = Promise.resolve();

export function isEmptyProfile(data: FinanceData) {
  if (data.accounts.length || data.transactions.length || data.cards.length || data.activity.length) return false;
  return JSON.stringify(decodeData(data, true)) === emptyProfile;
}

export async function loadData(profileId?: string): Promise<FinanceData> {
  const value = await AsyncStorage.getItem(financeStorageKey(profileId));
  return value === null ? emptyData() : decodeData(JSON.parse(value), true);
}

export async function persistData(data: FinanceData, profileId?: string) {
  await AsyncStorage.setItem(financeStorageKey(profileId), JSON.stringify(decodeData(data, true)));
}

export function eraseData(profileId?: string) {
  return AsyncStorage.removeItem(financeStorageKey(profileId));
}

export async function canImportLegacy(profileId: string) {
  financeStorageKey(profileId);
  const owner = await AsyncStorage.getItem(legacyClaimKey);
  if (owner && owner !== profileId) return false;
  return !isEmptyProfile(await loadData());
}

export function importLegacy(profileId: string, apply: (data: FinanceData) => Promise<void>) {
  financeStorageKey(profileId);
  async function claim() {
    if (!await canImportLegacy(profileId)) throw new Error("Os dados locais anteriores não estão disponíveis para esta conta.");
    const legacy = await loadData();
    await AsyncStorage.setItem(legacyClaimKey, profileId);
    await apply(legacy);
  }
  const result = migrationQueue.then(() => {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.locks)
      return navigator.locks.request(legacyClaimKey, claim);
    return claim();
  });
  migrationQueue = result.catch(() => undefined);
  return result;
}
