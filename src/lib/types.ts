export const PRAYER_KEYS = ["fajr", "dhuhr", "asr", "maghrib", "isha"] as const;
export type PrayerKey = (typeof PRAYER_KEYS)[number];

export const STATUS_KEYS = ["jamaah", "individual", "qaza", "missed"] as const;
export type SalahStatus = (typeof STATUS_KEYS)[number];

export const PRAYER_LABELS: Record<PrayerKey, string> = {
  fajr: "Fajr",
  dhuhr: "Dhuhr",
  asr: "Asr",
  maghrib: "Maghrib",
  isha: "Isha",
};

export const STATUS_LABELS: Record<SalahStatus, string> = {
  jamaah: "Jamaah",
  individual: "Individual",
  qaza: "Qaza",
  missed: "Missed",
};

export type PrayerSlot = {
  key: PrayerKey;
  label: string;
  at: string;
  time: string;
  offset: number;
};

export type LogMap = Partial<Record<PrayerKey, SalahStatus>>;

export type Viewer =
  | { role: "president" }
  | { role: "student"; name: string };

export type AppState = {
  ready: boolean;
  viewer: Viewer | null;
  today: string;
  dateLabel: string;
  students: { id: string; name: string }[];
  prayers: PrayerSlot[];
  logs: LogMap;
};

export type BoardRow = {
  id: string;
  name: string;
  active: boolean;
  logs: LogMap;
};

export type RosterStudent = {
  id: string;
  name: string;
  active: boolean;
};
