const MUSCAT_OFFSET_MS = 4 * 60 * 60 * 1000;

export function muscatToday(now = new Date()): string {
  const shifted = new Date(now.getTime() + MUSCAT_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(iso: string, days: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function isLoggableDate(iso: string, today: string): boolean {
  return isIsoDate(iso) && iso >= addDays(today, -14) && iso <= today;
}

export function labelForIso(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  const instant = new Date(Date.UTC(year, month - 1, day, 8, 0, 0));
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Muscat",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(instant);
}

export function formatMuscatTime(instant: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Muscat",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  }).format(instant);
}
