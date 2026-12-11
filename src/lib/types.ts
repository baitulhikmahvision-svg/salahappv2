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

export const MARK_KEYS = ["present", "late", "absent", "excused"] as const;
export type MarkStatus = (typeof MARK_KEYS)[number];

export const MARK_LABELS: Record<MarkStatus, string> = {
  present: "Present",
  late: "Late",
  absent: "Absent",
  excused: "Excused",
};

export type Role = "super" | "branch_admin" | "student";

export type PrayerSlot = {
  key: PrayerKey;
  label: string;
  at: string;
  time: string;
  offset: number;
};

export type LogMap = Partial<Record<PrayerKey, SalahStatus>>;

export type Viewer = {
  id: string;
  role: Role;
  name: string;
  username: string;
  branchId: string | null;
  branchName: string | null;
};

export type AppState = {
  ready: boolean;
  needsClaim: boolean;
  needsSetupCode: boolean;
  viewer: Viewer | null;
  today: string;
  dateLabel: string;
  prayers: PrayerSlot[];
  logs: LogMap;
};

export type BranchRow = {
  id: string;
  name: string;
  active: boolean;
  students: number;
  admins: number;
};

export type PersonRow = {
  id: string;
  name: string;
  username: string;
  active: boolean;
  branchId: string | null;
  branchName: string | null;
  role: Role;
};

export type BookRow = {
  id: string;
  title: string;
  filename: string;
  byteSize: number;
  createdAt: string;
};

export type MessageRow = {
  id: string;
  body: string;
  createdAt: string;
  mine: boolean;
  senderName: string;
};

export type ThreadRow = {
  studentId: string;
  name: string;
  branchId: string;
  branchName: string;
  lastBody: string;
  lastAt: string;
};

export type AnnouncementRow = {
  id: string;
  body: string;
  createdAt: string;
  branchName: string;
  authorName: string;
};

export type EventRow = {
  id: string;
  branchId: string;
  branchName: string;
  title: string;
  date: string;
  startTime: string;
  endTime: string;
  place: string;
  notes: string;
};

export type MarkRow = {
  studentId: string;
  name: string;
  status: MarkStatus | null;
};

export type SalahReportRow = {
  studentId: string;
  name: string;
  branchName: string;
  jamaah: number;
  individual: number;
  qaza: number;
  missed: number;
  unlogged: number;
};

export type AttendanceReportRow = {
  eventId: string;
  title: string;
  date: string;
  branchName: string;
  studentName: string;
  status: string;
};
