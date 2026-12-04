export function localDate(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day, 12);
}

export function todayISO(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function isISODate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return value >= "1900-01-01" && value <= "2100-12-31" && todayISO(localDate(value)) === value;
}

export function shiftDate(iso: string, days: number) {
  const date = localDate(iso);
  date.setDate(date.getDate() + days);
  return todayISO(date);
}

export function shiftMonth(month: string, delta: number) {
  const date = localDate(`${month}-01`);
  date.setMonth(date.getMonth() + delta);
  return todayISO(date).slice(0, 7);
}

export function dateInMonth(month: string, day: number) {
  const [year, number] = month.split("-").map(Number);
  const lastDay = new Date(year, number, 0).getDate();
  return `${month}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
}
