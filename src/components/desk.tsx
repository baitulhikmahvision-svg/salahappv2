"use client";

import Image from "next/image";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Reminders } from "@/components/reminders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, removeBook, uploadBook } from "@/lib/client";
import { addDays } from "@/lib/dates";
import { formatBookSize, MAX_PDF_BYTES, MAX_PDF_LABEL } from "@/lib/limits";
import {
  MARK_KEYS,
  MARK_LABELS,
  PRAYER_KEYS,
  PRAYER_LABELS,
  STATUS_KEYS,
  STATUS_LABELS,
  type AnnouncementRow,
  type AppState,
  type BookRow,
  type BranchRow,
  type EventRow,
  type LogMap,
  type MarkRow,
  type MarkStatus,
  type MessageRow,
  type PersonRow,
  type PrayerKey,
  type PrayerSlot,
  type Role,
  type SalahReportRow,
  type SalahStatus,
  type AttendanceReportRow,
  type ThreadRow,
  type Viewer,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<SalahStatus, string> = {
  jamaah: "border-[#004838] bg-[#004838] text-white",
  individual: "border-[#1d5c72] bg-[#1d5c72] text-white",
  qaza: "border-[#8a6412] bg-[#8a6412] text-white",
  missed: "border-[#8d3b32] bg-[#8d3b32] text-white",
};

const fieldClass =
  "h-12 w-full rounded-xl border border-input bg-white px-3 text-base text-foreground outline-none focus-visible:border-[#004838]";

type DayView = { date: string; dateLabel: string; prayers: PrayerSlot[]; logs: LogMap };
type BoardView = {
  date: string;
  dateLabel: string;
  prayers: PrayerSlot[];
  rows: { id: string; name: string; active: boolean; logs: LogMap }[];
};
type ShownSecret = { username: string; password: string; name?: string };

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

function formatWhen(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Muscat",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export function Desk() {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    return api<AppState>("/api/state")
      .then((next) => {
        setState(next);
        setError(null);
      })
      .catch((err: unknown) => setError(messageOf(err, "The school desk could not open.")))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    let cancel = false;
    api<AppState>("/api/state")
      .then((next) => {
        if (cancel) return;
        setState(next);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err, "The school desk could not open."));
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  if (loading) {
    return <p className="px-4 py-10 text-center text-muted-foreground">Opening Baitul Hikmah…</p>;
  }
  if (error || !state) {
    return (
      <div className="mx-auto max-w-md px-4 py-10">
        <p className="rounded-2xl bg-white px-4 py-3 text-[#8d3b32]">{error ?? "The school desk could not open."}</p>
        <Button className="mt-4 h-12 w-full" type="button" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }
  if (!state.ready) return <SetupCard needsClaim={state.needsClaim} needsSetupCode={state.needsSetupCode} onDone={() => void load()} />;
  if (!state.viewer) return <LoginCard onDone={() => void load()} />;
  return <SignedIn state={state} viewer={state.viewer} onReload={() => void load()} />;
}

function SetupCard({
  needsClaim,
  needsSetupCode,
  onDone,
}: {
  needsClaim: boolean;
  needsSetupCode: boolean;
  onDone: () => void;
}) {
  const [name, setName] = useState("Super admin");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/setup", { name, username, password, currentPassword, setupCode });
      onDone();
    } catch (err) {
      setError(messageOf(err, "The account could not be created."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell title={needsClaim ? "Move the president account" : "Create the super admin"}>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {needsClaim
          ? "Enter the current president password, then choose a username and password for the super admin."
          : "The first account creates branches, branch admins, and the book shelf."}
      </p>
      <form className="mt-4 space-y-3" onSubmit={(event) => void submit(event)}>
        {needsSetupCode ? (
          <Field label="Setup code" id="setup-code">
            <Input
              id="setup-code"
              className="h-12"
              type="password"
              value={setupCode}
              onChange={(event) => setSetupCode(event.target.value)}
              autoComplete="off"
            />
          </Field>
        ) : null}
        {needsClaim ? (
          <Field label="Current president password" id="current-password">
            <Input
              id="current-password"
              className="h-12"
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
            />
          </Field>
        ) : null}
        <Field label="Name" id="setup-name">
          <Input id="setup-name" className="h-12" value={name} onChange={(event) => setName(event.target.value)} />
        </Field>
        <Field label="Username" id="setup-username">
          <Input
            id="setup-username"
            className="h-12"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
          />
        </Field>
        <Field label="Password" id="setup-password">
          <Input
            id="setup-password"
            className="h-12"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="new-password"
          />
        </Field>
        {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
        <Button className="h-12 w-full bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit" disabled={busy}>
          {busy ? "Saving…" : "Save super admin"}
        </Button>
      </form>
    </AuthShell>
  );
}

function LoginCard({ onDone }: { onDone: () => void }) {
  const [role, setRole] = useState<Role>("student");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/login", { role, username, password });
      onDone();
    } catch (err) {
      setError(messageOf(err, "Sign in failed."));
    } finally {
      setBusy(false);
    }
  }

  const roles: { id: Role; label: string }[] = [
    { id: "student", label: "Student" },
    { id: "branch_admin", label: "Branch admin" },
    { id: "super", label: "Super admin" },
  ];

  return (
    <AuthShell title="Sign in">
      <div className="grid grid-cols-3 gap-2">
        {roles.map((item) => (
          <button
            key={item.id}
            type="button"
            className={cn(
              "min-h-12 rounded-xl border px-2 text-sm font-medium",
              role === item.id ? "border-[#d8a020] bg-[#d8a020] text-[#1c241c]" : "border-border bg-white",
            )}
            onClick={() => setRole(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <form className="mt-4 space-y-3" onSubmit={(event) => void submit(event)}>
        <Field label="Username" id="login-username">
          <Input
            id="login-username"
            className="h-12"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            autoComplete="username"
          />
        </Field>
        <Field label="Password" id="login-password">
          <Input
            id="login-password"
            className="h-12"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
          />
        </Field>
        {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
        <Button className="h-12 w-full bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </AuthShell>
  );
}

function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-md flex-col px-4 py-8">
      <div className="mb-6 flex items-center gap-3">
        <Image src="/logo.png" alt="Baitul Hikmah" width={72} height={46} className="h-12 w-auto" priority />
        <div>
          <p className="font-heading text-2xl text-[#004838]">Baitul Hikmah</p>
          <p className="text-sm text-muted-foreground">{title}</p>
        </div>
      </div>
      <div className="rounded-3xl bg-white p-4 shadow-sm">{children}</div>
    </div>
  );
}

function Field({ label, id, children }: { label: string; id: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
    </div>
  );
}

function SignedIn({ state, viewer, onReload }: { state: AppState; viewer: Viewer; onReload: () => void }) {
  const tabs = useMemo(() => tabsFor(viewer.role), [viewer.role]);
  const [tab, setTab] = useState(tabs[0].id);
  const [more, setMore] = useState<string | null>(null);
  const [branches, setBranches] = useState<BranchRow[]>([]);
  const [branchId, setBranchId] = useState(viewer.branchId ?? "");

  useEffect(() => {
    if (viewer.role !== "super") return;
    let cancel = false;
    api<{ branches: BranchRow[] }>("/api/branches")
      .then((data) => {
        if (cancel) return;
        setBranches(data.branches);
        setBranchId((current) => current || data.branches[0]?.id || "");
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [viewer.role, tab]);

  async function signOut() {
    await api("/api/logout", {});
    onReload();
  }

  const active = more ?? tab;
  const title = tabs.find((item) => item.id === tab)?.label ?? "Baitul Hikmah";

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col">
      <header className="no-print sticky top-0 z-10 bg-[#004838] px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Image src="/logo.png" alt="" width={44} height={28} className="h-8 w-auto rounded bg-white/90 p-0.5" />
            <div>
              <p className="font-heading text-lg leading-tight">Baitul Hikmah</p>
              <p className="text-xs text-white/80">
                {viewer.name}
                {viewer.branchName ? ` · ${viewer.branchName}` : ""}
              </p>
            </div>
          </div>
          <button type="button" className="min-h-11 rounded-xl px-3 text-sm text-[#f4e4b4]" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
        <p className="sr-only">{title}</p>
      </header>

      <div className="flex-1 px-4 pb-28 pt-4">
        {viewer.role === "super" && active !== "branches" && active !== "books" && active !== "calendar" ? (
          <label className="mb-3 block text-sm">
            Branch
            <select
              className={cn(fieldClass, "mt-1")}
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
            >
              {active === "reports" ? <option value="all">Every branch</option> : null}
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                  {branch.active ? "" : " (paused)"}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {active === "salah" ? <SalahScreen state={state} /> : null}
        {active === "today" ? <TodayScreen branchId={viewer.role === "super" ? branchId : viewer.branchId} today={state.today} /> : null}
        {active === "students" ? (
          <PeopleScreen viewer={viewer} branchId={viewer.role === "super" ? branchId : viewer.branchId} branches={branches} />
        ) : null}
        {active === "branches" ? (
          <BranchesScreen
            branches={branches}
            onOpen={(id) => {
              setBranchId(id);
              setTab("more");
              setMore("students");
            }}
            onChanged={() => {
              void api<{ branches: BranchRow[] }>("/api/branches").then((data) => setBranches(data.branches));
            }}
          />
        ) : null}
        {active === "messages" ? (
          <MessagesScreen viewer={viewer} branchId={viewer.role === "super" ? branchId : viewer.branchId} />
        ) : null}
        {active === "books" ? <BooksScreen superAdmin={viewer.role === "super"} /> : null}
        {active === "calendar" ? <CalendarScreen /> : null}
        {active === "attendance" ? (
          <AttendanceScreen viewer={viewer} branchId={viewer.role === "super" ? branchId : viewer.branchId} today={state.today} />
        ) : null}
        {active === "reports" ? (
          <ReportsScreen viewer={viewer} branchId={viewer.role === "super" ? branchId || "all" : viewer.branchId} today={state.today} />
        ) : null}
        {active === "me" ? <MeScreen viewer={viewer} /> : null}
        {active === "settings" ? (
          <SettingsScreen branchId={viewer.role === "super" ? branchId : viewer.branchId} />
        ) : null}
        {active === "more" ? (
          <MoreMenu
            role={viewer.role}
            onPick={(id) => setMore(id)}
          />
        ) : null}
        {more ? (
          <button type="button" className="no-print mt-4 min-h-11 text-sm text-[#004838] underline" onClick={() => setMore(null)}>
            Back to more
          </button>
        ) : null}
      </div>

      <nav className="no-print fixed inset-x-0 bottom-0 z-20 border-t border-[#d8a020]/50 bg-[#004838] pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              className={cn(
                "min-h-14 px-1 text-[11px] font-medium leading-tight sm:text-sm",
                tab === item.id && !more ? "text-[#d8a020]" : more && item.id === "more" ? "text-[#d8a020]" : "text-white/85",
              )}
              onClick={() => {
                setTab(item.id);
                setMore(null);
              }}
            >
              {item.label}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function tabsFor(role: Role) {
  if (role === "student") {
    return [
      { id: "salah", label: "Salah" },
      { id: "messages", label: "Messages" },
      { id: "books", label: "Books" },
      { id: "calendar", label: "Calendar" },
      { id: "me", label: "Me" },
    ];
  }
  if (role === "branch_admin") {
    return [
      { id: "today", label: "Today" },
      { id: "students", label: "Students" },
      { id: "attendance", label: "Attendance" },
      { id: "messages", label: "Messages" },
      { id: "more", label: "More" },
    ];
  }
  return [
    { id: "branches", label: "Branches" },
    { id: "books", label: "Books" },
    { id: "calendar", label: "Calendar" },
    { id: "reports", label: "Reports" },
    { id: "more", label: "More" },
  ];
}

function MoreMenu({ role, onPick }: { role: Role; onPick: (id: string) => void }) {
  const items =
    role === "super"
      ? [
          { id: "students", label: "Students and admins" },
          { id: "today", label: "Today’s salah" },
          { id: "attendance", label: "Attendance" },
          { id: "messages", label: "Messages" },
          { id: "settings", label: "Prayer offsets" },
          { id: "me", label: "Password" },
        ]
      : [
          { id: "books", label: "Books" },
          { id: "calendar", label: "Calendar" },
          { id: "reports", label: "Reports" },
          { id: "settings", label: "Prayer offsets" },
          { id: "me", label: "Password" },
        ];
  return (
    <div className="space-y-2">
      <h2 className="font-heading text-2xl text-[#004838]">More</h2>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          className="flex min-h-12 w-full items-center rounded-2xl bg-white px-4 text-left text-base"
          onClick={() => onPick(item.id)}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function SalahScreen({ state }: { state: AppState }) {
  const [date, setDate] = useState(state.today);
  const [day, setDay] = useState<DayView>({
    date: state.today,
    dateLabel: state.dateLabel,
    prayers: state.prayers,
    logs: state.logs,
  });
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback((nextDate: string) => {
    return api<DayView>(`/api/day?date=${nextDate}`)
      .then((next) => {
        setDay(next);
        setError(null);
      })
      .catch((err: unknown) => setError(messageOf(err, "That day could not be loaded.")));
  }, []);

  useEffect(() => {
    void reload(date);
  }, [date, reload]);

  async function mark(prayer: PrayerKey, status: SalahStatus) {
    try {
      await api("/api/logs", { date, prayer, status });
      await reload(date);
    } catch (err) {
      setError(messageOf(err, "That prayer could not be saved."));
    }
  }

  const earliest = addDays(state.today, -14);

  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button
          className="h-11"
          variant="outline"
          type="button"
          disabled={date <= earliest}
          onClick={() => setDate(addDays(date, -1))}
        >
          Previous
        </Button>
        <div className="text-center">
          <h2 className="font-heading text-xl text-[#004838]">{day.dateLabel}</h2>
          <p className="text-xs text-muted-foreground">Al Khuwair times</p>
        </div>
        <Button className="h-11" variant="outline" type="button" disabled={date >= state.today} onClick={() => setDate(addDays(date, 1))}>
          Next
        </Button>
      </div>
      {date === state.today ? <Reminders prayers={day.prayers} logs={day.logs} /> : null}
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      {day.prayers.map((prayer) => (
        <article key={prayer.key} className="rounded-2xl bg-white p-4 shadow-sm">
          <div className="flex items-baseline justify-between">
            <h3 className="font-heading text-xl text-[#004838]">{prayer.label}</h3>
            <p className="text-sm">{prayer.time}</p>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {STATUS_KEYS.map((status) => (
              <button
                key={status}
                type="button"
                className={cn(
                  "min-h-12 rounded-xl border px-2 text-sm font-medium",
                  day.logs[prayer.key] === status ? STATUS_TONE[status] : "border-border bg-[#f7f4ee]",
                )}
                onClick={() => void mark(prayer.key, status)}
              >
                {STATUS_LABELS[status]}
              </button>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}

function TodayScreen({ branchId, today }: { branchId: string | null; today: string }) {
  const [date, setDate] = useState(today);
  const [board, setBoard] = useState<BoardView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!branchId) return;
    let cancel = false;
    api<BoardView>(`/api/board?date=${date}&branchId=${branchId}`)
      .then((next) => {
        if (!cancel) {
          setBoard(next);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err, "The day could not be loaded."));
      });
    return () => {
      cancel = true;
    };
  }, [branchId, date]);

  if (!branchId) return <p className="text-sm text-muted-foreground">Create a branch first.</p>;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <Button className="h-11" variant="outline" type="button" disabled={date <= addDays(today, -14)} onClick={() => setDate(addDays(date, -1))}>
          Previous
        </Button>
        <h2 className="font-heading text-xl text-[#004838]">{board?.dateLabel ?? "Today"}</h2>
        <Button className="h-11" variant="outline" type="button" disabled={date >= today} onClick={() => setDate(addDays(date, 1))}>
          Next
        </Button>
      </div>
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      {!board && !error ? <p className="text-sm text-muted-foreground">Loading the day…</p> : null}
      {board && board.rows.length === 0 ? <p className="rounded-2xl bg-white px-4 py-3 text-sm">No students in this branch yet.</p> : null}
      {board?.rows.map((row) => (
        <article key={row.id} className="rounded-2xl bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-medium">{row.name}</h3>
            {!row.active ? <span className="text-xs text-muted-foreground">Paused</span> : null}
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1 text-center text-[11px]">
            {PRAYER_KEYS.map((prayer) => (
              <div key={prayer} className="rounded-lg bg-[#f7f4ee] px-1 py-2">
                <p>{PRAYER_LABELS[prayer]}</p>
                <p className="mt-1 font-medium">{row.logs[prayer] ? STATUS_LABELS[row.logs[prayer]!] : "—"}</p>
              </div>
            ))}
          </div>
        </article>
      ))}
    </section>
  );
}

function BranchesScreen({
  branches,
  onOpen,
  onChanged,
}: {
  branches: BranchRow[];
  onOpen: (id: string) => void;
  onChanged: () => void;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/api/branches", { name });
      setName("");
      setError(null);
      onChanged();
    } catch (err) {
      setError(messageOf(err, "The branch could not be added."));
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-heading text-2xl text-[#004838]">Branches</h2>
      <form className="flex gap-2" onSubmit={(event) => void create(event)}>
        <Input className="h-12" value={name} onChange={(event) => setName(event.target.value)} placeholder="Branch name" aria-label="Branch name" />
        <Button className="h-12 bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit">
          Add
        </Button>
      </form>
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      {branches.length === 0 ? <p className="rounded-2xl bg-white px-4 py-3 text-sm">No branches yet. Add the first one.</p> : null}
      {branches.map((branch) => (
        <article key={branch.id} className="rounded-2xl bg-white p-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-medium">{branch.name}</h3>
              <p className="text-sm text-muted-foreground">
                {branch.students} students · {branch.admins} admins · {branch.active ? "Active" : "Paused"}
              </p>
            </div>
            <Button className="h-11" variant="outline" type="button" onClick={() => onOpen(branch.id)}>
              Open
            </Button>
          </div>
          <Button
            className="mt-3 h-11"
            variant="outline"
            type="button"
            onClick={() => void api("/api/branches/active", { id: branch.id, active: !branch.active }).then(onChanged)}
          >
            {branch.active ? "Pause branch" : "Restore branch"}
          </Button>
        </article>
      ))}
    </section>
  );
}

function PeopleScreen({
  viewer,
  branchId,
  branches,
}: {
  viewer: Viewer;
  branchId: string | null;
  branches: BranchRow[];
}) {
  const [people, setPeople] = useState<PersonRow[]>([]);
  const [legacy, setLegacy] = useState<{ id: string; name: string; active: boolean }[]>([]);
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [adminName, setAdminName] = useState("");
  const [adminUsername, setAdminUsername] = useState("");
  const [secret, setSecret] = useState<ShownSecret | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [legacyName, setLegacyName] = useState<Record<string, string>>({});

  const reload = useCallback(() => {
    if (!branchId && viewer.role !== "super") return Promise.resolve();
    const query = branchId ? `?branchId=${branchId}` : "";
    return api<{ people: PersonRow[]; legacy: { id: string; name: string; active: boolean }[] }>(`/api/people${query}`)
      .then((data) => {
        setPeople(data.people);
        setLegacy(data.legacy);
        setError(null);
      })
      .catch((err: unknown) => setError(messageOf(err, "Accounts could not be loaded.")));
  }, [branchId, viewer.role]);

  useEffect(() => {
    void reload();
  }, [reload]);

  async function addStudent(event: React.FormEvent) {
    event.preventDefault();
    try {
      const created = await api<ShownSecret>("/api/people", { kind: "student", name, username, branchId });
      setSecret({ ...created, name });
      setName("");
      setUsername("");
      await reload();
    } catch (err) {
      setError(messageOf(err, "The student could not be added."));
    }
  }

  async function addAdmin(event: React.FormEvent) {
    event.preventDefault();
    try {
      const created = await api<ShownSecret>("/api/people", {
        kind: "branch_admin",
        name: adminName,
        username: adminUsername,
        branchId,
      });
      setSecret({ ...created, name: adminName });
      setAdminName("");
      setAdminUsername("");
      await reload();
    } catch (err) {
      setError(messageOf(err, "The branch admin could not be added."));
    }
  }

  const students = people.filter((person) => person.role === "student");
  const admins = people.filter((person) => person.role === "branch_admin");

  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl text-[#004838]">Accounts</h2>
      {secret ? (
        <div className="rounded-2xl border border-[#d8a020] bg-[#f4e4b4] px-4 py-3 text-sm">
          <p className="font-medium">Password shown once</p>
          <p className="mt-1">
            {secret.name ? `${secret.name} · ` : ""}
            {secret.username} · {secret.password}
          </p>
          <button type="button" className="mt-2 underline" onClick={() => setSecret(null)}>
            Hide
          </button>
        </div>
      ) : null}
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      {!branchId ? <p className="text-sm text-muted-foreground">Choose a branch to manage its accounts.</p> : null}
      {branchId ? (
        <form className="space-y-2 rounded-2xl bg-white p-4" onSubmit={(event) => void addStudent(event)}>
          <h3 className="font-medium">Add a student</h3>
          <Input className="h-12" value={name} onChange={(event) => setName(event.target.value)} placeholder="Student name" aria-label="Student name" />
          <Input className="h-12" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="Username" aria-label="Student username" />
          <Button className="h-12 w-full bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit">
            Add student
          </Button>
        </form>
      ) : null}
      {viewer.role === "super" && branchId ? (
        <form className="space-y-2 rounded-2xl bg-white p-4" onSubmit={(event) => void addAdmin(event)}>
          <h3 className="font-medium">Add a branch admin</h3>
          <Input className="h-12" value={adminName} onChange={(event) => setAdminName(event.target.value)} placeholder="Admin name" aria-label="Admin name" />
          <Input
            className="h-12"
            value={adminUsername}
            onChange={(event) => setAdminUsername(event.target.value)}
            placeholder="Username"
            aria-label="Admin username"
          />
          <Button className="h-12 w-full" type="submit">
            Add branch admin
          </Button>
        </form>
      ) : null}
      {viewer.role === "super"
        ? admins.map((person) => (
            <PersonCard key={person.id} person={person} onSecret={setSecret} onChanged={() => void reload()} />
          ))
        : null}
      {students.length === 0 ? <p className="text-sm text-muted-foreground">No students in this list yet.</p> : null}
      {students.map((person) => (
        <PersonCard
          key={person.id}
          person={person}
          branches={viewer.role === "super" ? branches : undefined}
          onSecret={setSecret}
          onChanged={() => void reload()}
        />
      ))}
      {viewer.role === "super" && legacy.length > 0 ? (
        <div className="space-y-2">
          <h3 className="font-medium">Students waiting for a username</h3>
          {legacy.map((student) => (
            <form
              key={student.id}
              className="space-y-2 rounded-2xl bg-white p-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!branchId) return;
                void api<ShownSecret>("/api/people/legacy", {
                  studentId: student.id,
                  branchId,
                  username: legacyName[student.id] ?? "",
                })
                  .then((created) => {
                    setSecret({ ...created, name: student.name });
                    return reload();
                  })
                  .catch((err: unknown) => setError(messageOf(err, "The username could not be saved.")));
              }}
            >
              <p>{student.name}</p>
              <Input
                className="h-12"
                value={legacyName[student.id] ?? ""}
                onChange={(event) => setLegacyName((current) => ({ ...current, [student.id]: event.target.value }))}
                placeholder="Username"
                aria-label={`Username for ${student.name}`}
              />
              <Button className="h-11" type="submit" disabled={!branchId}>
                Give username
              </Button>
            </form>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function PersonCard({
  person,
  branches,
  onSecret,
  onChanged,
}: {
  person: PersonRow;
  branches?: BranchRow[];
  onSecret: (secret: ShownSecret) => void;
  onChanged: () => void;
}) {
  return (
    <article className="rounded-2xl bg-white p-4">
      <p className="font-medium">{person.name}</p>
      <p className="text-sm text-muted-foreground">
        {person.username} · {person.role === "branch_admin" ? "Branch admin" : "Student"}
        {person.branchName ? ` · ${person.branchName}` : ""} · {person.active ? "Active" : "Paused"}
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          className="h-11"
          variant="outline"
          type="button"
          onClick={() =>
            void api<ShownSecret>("/api/people/reset", { id: person.id }).then((created) => {
              onSecret({ ...created, name: person.name });
              onChanged();
            })
          }
        >
          Reset password
        </Button>
        <Button
          className="h-11"
          variant="outline"
          type="button"
          onClick={() => void api("/api/people/active", { id: person.id, active: !person.active }).then(onChanged)}
        >
          {person.active ? "Pause" : "Restore"}
        </Button>
      </div>
      {branches && person.role === "student" ? (
        <label className="mt-3 block text-sm">
          Move to
          <select
            className={cn(fieldClass, "mt-1")}
            value={person.branchId ?? ""}
            onChange={(event) => void api("/api/people/move", { id: person.id, branchId: event.target.value }).then(onChanged)}
          >
            {branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {branch.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
    </article>
  );
}

function MessagesScreen({ viewer, branchId }: { viewer: Viewer; branchId: string | null }) {
  const [threads, setThreads] = useState<ThreadRow[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementRow[]>([]);
  const [messages, setMessages] = useState<MessageRow[]>([]);
  const [studentId, setStudentId] = useState<string | null>(viewer.role === "student" ? viewer.id : null);
  const [draft, setDraft] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    const params = new URLSearchParams();
    if (viewer.role === "super" && branchId) params.set("branchId", branchId);
    if (studentId && viewer.role !== "student") params.set("studentId", studentId);
    return api<{ threads: ThreadRow[]; announcements: AnnouncementRow[]; messages: MessageRow[] }>(
      `/api/messages?${params.toString()}`,
    )
      .then((data) => {
        setThreads(data.threads);
        setAnnouncements(data.announcements);
        setMessages(data.messages);
        setError(null);
      })
      .catch((err: unknown) => setError(messageOf(err, "Messages could not be loaded.")));
  }, [branchId, studentId, viewer.role]);

  useEffect(() => {
    void reload();
    const tick = () => {
      if (document.visibilityState === "visible") void reload();
    };
    const id = window.setInterval(tick, 8000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [reload]);

  async function send(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/api/messages", { body: draft, studentId: studentId ?? viewer.id });
      setDraft("");
      await reload();
    } catch (err) {
      setError(messageOf(err, "The message could not be sent."));
    }
  }

  async function announce(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/api/announcements", { body: announcement, branchId });
      setAnnouncement("");
      await reload();
    } catch (err) {
      setError(messageOf(err, "The announcement could not be sent."));
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl text-[#004838]">Messages</h2>
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      {viewer.role !== "student" ? (
        <form className="space-y-2 rounded-2xl bg-white p-4" onSubmit={(event) => void announce(event)}>
          <Label htmlFor="announcement">Announcement to this branch</Label>
          <textarea
            id="announcement"
            className="min-h-20 w-full rounded-xl border border-input bg-white px-3 py-2 text-base"
            value={announcement}
            onChange={(event) => setAnnouncement(event.target.value)}
          />
          <Button className="h-11 bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit" disabled={!branchId}>
            Send announcement
          </Button>
        </form>
      ) : null}
      <div className="space-y-2">
        <h3 className="font-medium">Announcements</h3>
        {announcements.length === 0 ? <p className="text-sm text-muted-foreground">No announcements yet.</p> : null}
        {announcements.map((item) => (
          <article key={item.id} className="rounded-2xl bg-white px-4 py-3">
            <p className="text-sm">{item.body}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {item.authorName} · {item.branchName} · {formatWhen(item.createdAt)}
            </p>
          </article>
        ))}
      </div>
      {viewer.role !== "student" && !studentId ? (
        <div className="space-y-2">
          <h3 className="font-medium">Student threads</h3>
          {threads.length === 0 ? <p className="text-sm text-muted-foreground">No students to message yet.</p> : null}
          {threads.map((thread) => (
            <button
              key={thread.studentId}
              type="button"
              className="flex min-h-14 w-full flex-col items-start rounded-2xl bg-white px-4 py-3 text-left"
              onClick={() => setStudentId(thread.studentId)}
            >
              <span className="font-medium">{thread.name}</span>
              <span className="text-sm text-muted-foreground">{thread.lastBody || "No messages yet"}</span>
            </button>
          ))}
        </div>
      ) : null}
      {studentId || viewer.role === "student" ? (
        <div className="space-y-2">
          {viewer.role !== "student" ? (
            <button type="button" className="min-h-11 text-sm underline" onClick={() => setStudentId(null)}>
              All threads
            </button>
          ) : (
            <h3 className="font-medium">Your branch admin</h3>
          )}
          {messages.length === 0 ? <p className="text-sm text-muted-foreground">No messages in this thread yet.</p> : null}
          {messages.map((message) => (
            <article
              key={message.id}
              className={cn("max-w-[90%] rounded-2xl px-4 py-3 text-sm", message.mine ? "ml-auto bg-[#004838] text-white" : "bg-white")}
            >
              <p>{message.body}</p>
              <p className={cn("mt-1 text-xs", message.mine ? "text-white/70" : "text-muted-foreground")}>
                {message.senderName} · {formatWhen(message.createdAt)}
              </p>
            </article>
          ))}
          <form className="space-y-2" onSubmit={(event) => void send(event)}>
            <Label htmlFor="message-draft">Message</Label>
            <textarea
              id="message-draft"
              className="min-h-20 w-full rounded-xl border border-input bg-white px-3 py-2 text-base"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
            />
            <Button className="h-12 w-full bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit">
              Send
            </Button>
          </form>
        </div>
      ) : null}
    </section>
  );
}

function BooksScreen({ superAdmin }: { superAdmin: boolean }) {
  const [books, setBooks] = useState<BookRow[]>([]);
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [fileKey, setFileKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const reload = useCallback(() => {
    return api<{ books: BookRow[] }>("/api/books")
      .then((data) => {
        setBooks(data.books);
      })
      .catch((err: unknown) => setError(messageOf(err, "Books could not be loaded.")));
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  function chooseFile(next: File | null) {
    setNotice(null);
    setFile(next);
    if (!next) {
      setError(null);
      return;
    }
    const namedPdf = next.name.toLowerCase().endsWith(".pdf");
    if (next.type && next.type !== "application/pdf" && !namedPdf) {
      setError("Choose a PDF file.");
      return;
    }
    if (!namedPdf && next.type !== "application/pdf") {
      setError("Choose a PDF file.");
      return;
    }
    if (next.size > MAX_PDF_BYTES) {
      setError(`This file is ${formatBookSize(next.size)}. A PDF must be ${MAX_PDF_LABEL} or smaller.`);
      return;
    }
    if (next.size < 5) {
      setError("That file is empty. Choose a PDF file.");
      return;
    }
    setError(null);
    setNotice(`${next.name} is ${formatBookSize(next.size)} and ready to upload.`);
  }

  async function upload(event: React.FormEvent) {
    event.preventDefault();
    setNotice(null);
    if (!title.trim()) {
      setError("Give the book a title.");
      return;
    }
    if (!file) {
      setError("Choose a PDF file.");
      return;
    }
    const namedPdf = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
    if (!namedPdf) {
      setError("Choose a PDF file.");
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError(`This file is ${formatBookSize(file.size)}. A PDF must be ${MAX_PDF_LABEL} or smaller.`);
      return;
    }
    setError(null);
    setBusy(true);
    setProgress(0);
    const uploadedName = title.trim();
    try {
      await uploadBook(title.trim(), file, setProgress);
      setTitle("");
      setFile(null);
      setFileKey((value) => value + 1);
      await reload();
      setNotice(`${uploadedName} was uploaded.`);
    } catch (err) {
      setError(messageOf(err, "The book could not be uploaded."));
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-heading text-2xl text-[#004838]">Books</h2>
      {superAdmin ? (
        <form className="space-y-2 rounded-2xl bg-white p-4" onSubmit={(event) => void upload(event)}>
          <Input className="h-12" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Book title" aria-label="Book title" />
          <input
            key={fileKey}
            className="block w-full text-sm"
            type="file"
            accept="application/pdf,.pdf"
            aria-label="PDF file"
            disabled={busy}
            onChange={(event) => chooseFile(event.target.files?.[0] ?? null)}
          />
          <p className="text-sm text-muted-foreground">PDF files up to {MAX_PDF_LABEL}.</p>
          {busy ? (
            <div className="space-y-1" role="status" aria-live="polite">
              <p className="text-sm text-[#004838]">
                {progress !== null && progress < 100
                  ? `Uploading… ${progress}%`
                  : "Upload received. Saving the book…"}
              </p>
              <div className="h-2 overflow-hidden rounded-full bg-[#e7efe9]">
                <div className="h-full bg-[#004838] transition-[width]" style={{ width: `${progress ?? 0}%` }} />
              </div>
            </div>
          ) : null}
          <Button className="h-12 w-full bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit" disabled={busy}>
            {busy ? "Uploading…" : "Upload PDF"}
          </Button>
        </form>
      ) : null}
      {notice ? (
        <p className="rounded-2xl bg-white px-4 py-3 text-sm text-[#004838]" role="status" aria-live="polite">
          {notice}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-2xl bg-white px-4 py-3 text-sm text-[#8d3b32]" role="alert">
          {error}
        </p>
      ) : null}
      {books.length === 0 ? <p className="rounded-2xl bg-white px-4 py-3 text-sm">No books on the shelf yet.</p> : null}
      {books.map((book) => (
        <article key={book.id} className="rounded-2xl bg-white p-4">
          <h3 className="font-medium">{book.title}</h3>
          <p className="text-sm text-muted-foreground">
            {book.filename} · {formatBookSize(book.byteSize)}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <a className="inline-flex min-h-11 items-center rounded-lg border border-border px-3 text-sm" href={`/api/books?id=${book.id}`} target="_blank" rel="noreferrer">
              Open
            </a>
            <a
              className="inline-flex min-h-11 items-center rounded-lg bg-[#004838] px-3 text-sm text-white"
              href={`/api/books?id=${book.id}&download=1`}
            >
              Download
            </a>
            {superAdmin ? (
              <Button className="h-11" variant="outline" type="button" onClick={() => void removeBook(book.id).then(reload).catch((err: unknown) => setError(messageOf(err, "The book could not be removed.")))}>
                Remove
              </Button>
            ) : null}
          </div>
        </article>
      ))}
    </section>
  );
}

function CalendarScreen() {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-heading text-2xl text-[#004838]">Calendar 2027</h2>
        <a className="min-h-11 text-sm text-[#004838] underline" href="https://bhcalender.netlify.app/" target="_blank" rel="noreferrer">
          Open in a new tab
        </a>
      </div>
      <iframe
        title="Baitul Hikmah Calendar 2027"
        src="https://bhcalender.netlify.app/"
        className="h-[70dvh] w-full rounded-2xl border border-border bg-white"
      />
    </section>
  );
}

function AttendanceScreen({ viewer, branchId, today }: { viewer: Viewer; branchId: string | null; today: string }) {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [marks, setMarks] = useState<MarkRow[]>([]);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState("16:00");
  const [endTime, setEndTime] = useState("17:00");
  const [place, setPlace] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => {
    const query = viewer.role === "super" && branchId ? `?branchId=${branchId}` : "";
    return api<{ events: EventRow[] }>(`/api/attendance${query}`)
      .then((data) => {
        setEvents(data.events);
        setError(null);
      })
      .catch((err: unknown) => setError(messageOf(err, "Events could not be loaded.")));
  }, [branchId, viewer.role]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(() => {
    if (!selected) return;
    let cancel = false;
    api<{ marks: MarkRow[] }>(`/api/attendance?eventId=${selected}`)
      .then((data) => {
        if (!cancel) setMarks(data.marks);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err, "Attendance could not be loaded."));
      });
    return () => {
      cancel = true;
    };
  }, [selected]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      const created = await api<{ id: string }>("/api/attendance", {
        branchId,
        title,
        date,
        startTime,
        endTime,
        place,
        notes,
      });
      setTitle("");
      setNotes("");
      await reload();
      setSelected(created.id);
    } catch (err) {
      setError(messageOf(err, "The event could not be saved."));
    }
  }

  async function mark(studentId: string, status: MarkStatus) {
    if (!selected) return;
    try {
      await api("/api/attendance", { action: "mark", eventId: selected, studentId, status });
      const data = await api<{ marks: MarkRow[] }>(`/api/attendance?eventId=${selected}`);
      setMarks(data.marks);
    } catch (err) {
      setError(messageOf(err, "Attendance could not be saved."));
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-heading text-2xl text-[#004838]">Attendance</h2>
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      <form className="space-y-2 rounded-2xl bg-white p-4" onSubmit={(event) => void create(event)}>
        <Input className="h-12" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Event title" aria-label="Event title" />
        <Input className="h-12" type="date" value={date} onChange={(event) => setDate(event.target.value)} aria-label="Event date" />
        <div className="grid grid-cols-2 gap-2">
          <Input className="h-12" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} aria-label="Start time" />
          <Input className="h-12" type="time" value={endTime} onChange={(event) => setEndTime(event.target.value)} aria-label="End time" />
        </div>
        <Input className="h-12" value={place} onChange={(event) => setPlace(event.target.value)} placeholder="Place" aria-label="Place" />
        <Input className="h-12" value={notes} onChange={(event) => setNotes(event.target.value)} placeholder="Notes" aria-label="Notes" />
        <Button className="h-12 w-full bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit" disabled={!branchId}>
          Create event
        </Button>
      </form>
      {events.length === 0 ? <p className="text-sm text-muted-foreground">No events yet.</p> : null}
      {events.map((item) => (
        <button
          key={item.id}
          type="button"
          className={cn("flex min-h-14 w-full flex-col items-start rounded-2xl px-4 py-3 text-left", selected === item.id ? "bg-[#004838] text-white" : "bg-white")}
          onClick={() => setSelected(item.id)}
        >
          <span className="font-medium">{item.title}</span>
          <span className="text-sm opacity-80">
            {item.date} · {item.startTime}–{item.endTime}
            {item.place ? ` · ${item.place}` : ""} · {item.branchName}
          </span>
        </button>
      ))}
      {selected
        ? marks.map((row) => (
            <article key={row.studentId} className="rounded-2xl bg-white p-4">
              <p className="font-medium">{row.name}</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                {MARK_KEYS.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={cn(
                      "min-h-11 rounded-xl border text-sm",
                      row.status === status ? "border-[#004838] bg-[#004838] text-white" : "border-border",
                    )}
                    onClick={() => void mark(row.studentId, status)}
                  >
                    {MARK_LABELS[status]}
                  </button>
                ))}
              </div>
            </article>
          ))
        : null}
    </section>
  );
}

function ReportsScreen({ viewer, branchId, today }: { viewer: Viewer; branchId: string | null; today: string }) {
  const [kind, setKind] = useState<"salah" | "attendance">("salah");
  const [from, setFrom] = useState(addDays(today, -6));
  const [to, setTo] = useState(today);
  const [salah, setSalah] = useState<SalahReportRow[]>([]);
  const [attendance, setAttendance] = useState<AttendanceReportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const query = `kind=${kind}&from=${from}&to=${to}&branchId=${branchId ?? "all"}`;

  async function load() {
    try {
      const data = await api<{ rows: SalahReportRow[] | AttendanceReportRow[] }>(`/api/reports?${query}`);
      if (kind === "salah") setSalah(data.rows as SalahReportRow[]);
      else setAttendance(data.rows as AttendanceReportRow[]);
      setError(null);
    } catch (err) {
      setError(messageOf(err, "The report could not be loaded."));
    }
  }

  function summary() {
    if (kind === "salah") {
      return [`Salah report ${from} to ${to}`, ...salah.map((row) => `${row.branchName} · ${row.name}: Jamaah ${row.jamaah}, Individual ${row.individual}, Qaza ${row.qaza}, Missed ${row.missed}, not logged ${row.unlogged}`)].join("\n");
    }
    return [`Attendance report ${from} to ${to}`, ...attendance.map((row) => `${row.date} · ${row.title} · ${row.studentName}: ${row.status}`)].join("\n");
  }

  async function share() {
    const text = summary();
    try {
      if (navigator.share) {
        await navigator.share({ title: "Baitul Hikmah report", text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setNotice("The summary was copied.");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      try {
        await navigator.clipboard.writeText(text);
        setNotice("The summary was copied.");
      } catch {
        setNotice("The summary could not be shared.");
      }
    }
  }

  return (
    <section className="space-y-3">
      <h2 className="font-heading text-2xl text-[#004838]">Reports</h2>
      <div className="no-print grid grid-cols-2 gap-2">
        <button type="button" className={cn("min-h-11 rounded-xl border", kind === "salah" ? "bg-[#d8a020]" : "bg-white")} onClick={() => setKind("salah")}>
          Salah
        </button>
        <button
          type="button"
          className={cn("min-h-11 rounded-xl border", kind === "attendance" ? "bg-[#d8a020]" : "bg-white")}
          onClick={() => setKind("attendance")}
        >
          Attendance
        </button>
      </div>
      <div className="no-print grid grid-cols-2 gap-2">
        <Input className="h-12" type="date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="From date" />
        <Input className="h-12" type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="To date" />
      </div>
      <div className="no-print flex flex-wrap gap-2">
        <Button className="h-11" type="button" onClick={() => void load()}>
          Show report
        </Button>
        <Button className="h-11" variant="outline" type="button" onClick={() => window.print()}>
          Print
        </Button>
        <Button className="h-11" variant="outline" type="button" onClick={() => void share()}>
          Share
        </Button>
        <a className="inline-flex min-h-11 items-center rounded-lg border border-border bg-white px-3 text-sm" href={`/api/reports?${query}&format=csv`}>
          Download CSV
        </a>
      </div>
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      {notice ? <p className="text-sm text-muted-foreground">{notice}</p> : null}
      <p className="text-sm text-muted-foreground">
        {viewer.role === "super" ? "Super admin report" : "Branch report"} · {from} to {to}
      </p>
      {kind === "salah" ? (
        <>
        <div className="space-y-2 md:hidden print:hidden">
          {salah.map((row) => (
            <article key={row.studentId} className="rounded-2xl bg-white px-4 py-3 text-sm">
              <p className="font-medium">{row.name}</p>
              <p className="text-muted-foreground">{row.branchName}</p>
              <p className="mt-1">
                Jamaah {row.jamaah} · Individual {row.individual} · Qaza {row.qaza} · Missed {row.missed} · Not logged {row.unlogged}
              </p>
            </article>
          ))}
          {salah.length === 0 ? <p className="rounded-2xl bg-white px-4 py-3 text-sm text-muted-foreground">Show the report to see salah counts.</p> : null}
        </div>
        <div className="hidden overflow-x-auto rounded-2xl bg-white md:block print:block">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="px-3 py-2">Student</th>
                <th className="px-3 py-2">Branch</th>
                <th className="px-3 py-2">Jamaah</th>
                <th className="px-3 py-2">Individual</th>
                <th className="px-3 py-2">Qaza</th>
                <th className="px-3 py-2">Missed</th>
                <th className="px-3 py-2">Not logged</th>
              </tr>
            </thead>
            <tbody>
              {salah.map((row) => (
                <tr key={row.studentId} className="border-b last:border-0">
                  <td className="px-3 py-2">{row.name}</td>
                  <td className="px-3 py-2">{row.branchName}</td>
                  <td className="px-3 py-2">{row.jamaah}</td>
                  <td className="px-3 py-2">{row.individual}</td>
                  <td className="px-3 py-2">{row.qaza}</td>
                  <td className="px-3 py-2">{row.missed}</td>
                  <td className="px-3 py-2">{row.unlogged}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {salah.length === 0 ? <p className="px-3 py-3 text-sm text-muted-foreground">Show the report to see salah counts.</p> : null}
        </div>
        </>
      ) : (
        <>
        <div className="space-y-2 md:hidden print:hidden">
          {attendance.map((row, index) => (
            <article key={`${row.eventId}-${row.studentName}-${index}`} className="rounded-2xl bg-white px-4 py-3 text-sm">
              <p className="font-medium">{row.studentName}</p>
              <p>
                {row.date} · {row.title} · {row.status}
              </p>
              <p className="text-muted-foreground">{row.branchName}</p>
            </article>
          ))}
          {attendance.length === 0 ? <p className="rounded-2xl bg-white px-4 py-3 text-sm text-muted-foreground">Show the report to see attendance.</p> : null}
        </div>
        <div className="hidden overflow-x-auto rounded-2xl bg-white md:block print:block">
          <table className="w-full min-w-[32rem] text-left text-sm">
            <thead>
              <tr className="border-b">
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">Event</th>
                <th className="px-3 py-2">Student</th>
                <th className="px-3 py-2">Branch</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {attendance.map((row, index) => (
                <tr key={`${row.eventId}-${row.studentName}-${index}`} className="border-b last:border-0">
                  <td className="px-3 py-2">{row.date}</td>
                  <td className="px-3 py-2">{row.title}</td>
                  <td className="px-3 py-2">{row.studentName}</td>
                  <td className="px-3 py-2">{row.branchName}</td>
                  <td className="px-3 py-2">{row.status}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {attendance.length === 0 ? <p className="px-3 py-3 text-sm text-muted-foreground">Show the report to see attendance.</p> : null}
        </div>
        </>
      )}
    </section>
  );
}

function SettingsScreen({ branchId }: { branchId: string | null }) {
  const [offsets, setOffsets] = useState<Record<PrayerKey, number>>({ fajr: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 });
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!branchId) return;
    let cancel = false;
    api<{ offsets: Record<PrayerKey, number> }>(`/api/settings?branchId=${branchId}`)
      .then((data) => {
        if (!cancel) setOffsets(data.offsets);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err, "Offsets could not be loaded."));
      });
    return () => {
      cancel = true;
    };
  }, [branchId]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/api/settings", { branchId, offsets });
      setSaved(true);
      setError(null);
    } catch (err) {
      setError(messageOf(err, "Offsets could not be saved."));
    }
  }

  if (!branchId) return <p className="text-sm text-muted-foreground">Choose a branch to change its prayer minutes.</p>;

  return (
    <form className="space-y-3" onSubmit={(event) => void save(event)}>
      <h2 className="font-heading text-2xl text-[#004838]">Prayer offsets</h2>
      <p className="text-sm text-muted-foreground">Minutes added to the Al Khuwair times for this branch only.</p>
      {PRAYER_KEYS.map((prayer) => (
        <label key={prayer} className="flex items-center justify-between gap-3 rounded-2xl bg-white px-4 py-3">
          <span>{PRAYER_LABELS[prayer]}</span>
          <Input
            className="h-12 w-24"
            type="number"
            min={-60}
            max={60}
            value={offsets[prayer]}
            onChange={(event) => setOffsets((current) => ({ ...current, [prayer]: Number(event.target.value) }))}
            aria-label={`${PRAYER_LABELS[prayer]} offset`}
          />
        </label>
      ))}
      {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
      {saved ? <p className="text-sm text-muted-foreground">Offsets saved for this branch.</p> : null}
      <Button className="h-12 w-full bg-[#d8a020] text-[#1c241c] hover:bg-[#c4921c]" type="submit">
        Save offsets
      </Button>
    </form>
  );
}

function MeScreen({ viewer }: { viewer: Viewer }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [history, setHistory] = useState<{
    logs: { date: string; prayer: string; status: string }[];
    attendance: { title: string; date: string; startTime: string; status: string }[];
  } | null>(null);

  useEffect(() => {
    if (viewer.role !== "student") return;
    let cancel = false;
    api<{
      logs: { date: string; prayer: string; status: string }[];
      attendance: { title: string; date: string; startTime: string; status: string }[];
    }>("/api/history")
      .then((data) => {
        if (!cancel) setHistory(data);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err, "History could not be loaded."));
      });
    return () => {
      cancel = true;
    };
  }, [viewer.role]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    try {
      await api("/api/password", { current, next });
      setSaved(true);
      setError(null);
      setCurrent("");
      setNext("");
    } catch (err) {
      setError(messageOf(err, "The password could not be changed."));
    }
  }

  return (
    <section className="space-y-4">
      <h2 className="font-heading text-2xl text-[#004838]">{viewer.role === "student" ? "Me" : "Password"}</h2>
      <p className="text-sm text-muted-foreground">
        {viewer.name} · {viewer.username}
        {viewer.branchName ? ` · ${viewer.branchName}` : ""}
      </p>
      <form className="space-y-2 rounded-2xl bg-white p-4" onSubmit={(event) => void save(event)}>
        <Field label="Current password" id="current-own">
          <Input id="current-own" className="h-12" type="password" value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" />
        </Field>
        <Field label="New password" id="next-own">
          <Input id="next-own" className="h-12" type="password" value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" />
        </Field>
        {error ? <p className="text-sm text-[#8d3b32]">{error}</p> : null}
        {saved ? <p className="text-sm text-muted-foreground">Password updated.</p> : null}
        <Button className="h-12 w-full" type="submit">
          Change password
        </Button>
      </form>
      {viewer.role === "student" ? (
        <>
          <div className="space-y-2">
            <h3 className="font-medium">Recent salah</h3>
            {!history ? <p className="text-sm text-muted-foreground">Loading history…</p> : null}
            {history && history.logs.length === 0 ? <p className="text-sm text-muted-foreground">No salah logged yet.</p> : null}
            {history?.logs.map((row) => (
              <p key={`${row.date}-${row.prayer}`} className="rounded-xl bg-white px-3 py-2 text-sm">
                {row.date} · {row.prayer} · {row.status}
              </p>
            ))}
          </div>
          <div className="space-y-2">
            <h3 className="font-medium">Attendance</h3>
            {history && history.attendance.length === 0 ? <p className="text-sm text-muted-foreground">No attendance events yet.</p> : null}
            {history?.attendance.map((row) => (
              <p key={`${row.date}-${row.title}-${row.startTime}`} className="rounded-xl bg-white px-3 py-2 text-sm">
                {row.date} · {row.startTime} · {row.title} · {row.status}
              </p>
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
