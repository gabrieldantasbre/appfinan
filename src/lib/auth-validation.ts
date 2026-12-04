export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

export function normalizeEmail(value: string) {
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null;
}

export function validNewPassword(value: string) {
  return value.length >= MIN_PASSWORD_LENGTH && value.length <= MAX_PASSWORD_LENGTH && value.trim().length > 0;
}

export function validProfileId(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
}

export function financeStorageKey(profileId: string | undefined) {
  if (profileId === undefined) return "@appfinan/data/v1";
  if (!validProfileId(profileId)) throw new Error("Identificador de conta inválido.");
  return `@appfinan/profile/${profileId}/v1`;
}
