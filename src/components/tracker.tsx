"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import { Reminders } from "@/components/reminders";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/client";
import { addDays } from "@/lib/dates";
import {
  PRAYER_KEYS,
  PRAYER_LABELS,
  STATUS_KEYS,
  STATUS_LABELS,
  type AppState,
  type BoardRow,
  type LogMap,
  type PrayerKey,
  type PrayerSlot,
  type RosterStudent,
  type SalahStatus,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_TONE: Record<SalahStatus, string> = {
  jamaah: "border-[#1f6b3a] bg-[#1f6b3a] text-white",
  individual: "border-[#1d5c72] bg-[#1d5c72] text-white",
  qaza: "border-[#8a6412] bg-[#8a6412] text-white",
  missed: "border-[#8d3b32] bg-[#8d3b32] text-white",
};

type DayView = { date: string; dateLabel: string; prayers: PrayerSlot[]; logs: LogMap };
type BoardView = { date: string; dateLabel: string; prayers: PrayerSlot[]; rows: BoardRow[] };

export function Tracker() {
  const [state, setState] = useState<AppState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    return api<AppState>("/api/state")
      .then((next) => {
        setState(next);
        setError(null);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "The tracker could not open.");
      })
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
        if (!cancel) setError(err instanceof Error ? err.message : "The tracker could not open.");
      })
      .finally(() => {
        if (!cancel) setLoading(false);
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function signOut() {
    await api("/api/logout", {});
    await load();
  }

  let body = <p className="text-muted-foreground">Opening the tracker…</p>;
  if (!loading && error) {
    body = (
      <div className="space-y-3">
        <p>{error}</p>
        <Button type="button" onClick={() => { setLoading(true); void load(); }}>
          Try again
        </Button>
      </div>
    );
  } else if (!loading && state && !state.ready) {
    body = <Setup onDone={load} />;
  } else if (!loading && state && !state.viewer) {
    body = <Gate students={state.students} onDone={load} />;
  } else if (!loading && state?.viewer?.role === "student") {
    body = <StudentDay state={state} />;
  } else if (!loading && state?.viewer?.role === "president") {
    body = <PresidentDesk today={state.today} />;
  }

  return (
    <div className="flex flex-1 flex-col gap-6">
      <header className="flex items-center gap-3">
        <Image
          src="/logo.png"
          alt="Baitul Hikmah, Al Khuwair Branch"
          width={330}
          height={208}
          priority
          className="h-16 w-auto shrink-0"
        />
        <div className="min-w-0 flex-1">
          <p className="font-heading text-2xl leading-none text-balance">Salah Tracker</p>
          <p className="mt-1 text-sm text-muted-foreground">
            {state?.dateLabel ?? "Al Khuwair branch"}
          </p>
        </div>
        {state?.viewer ? (
          <Button variant="ghost" type="button" onClick={() => void signOut()}>
            Sign out
          </Button>
        ) : null}
      </header>
      {body}
    </div>
  );
}

function Setup({ onDone }: { onDone: () => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError("Those passwords do not match.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await api("/api/setup", { password });
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the password.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-3xl border border-border bg-card p-5 shadow-sm">
      <div className="space-y-2">
        <h2 className="font-heading text-3xl leading-tight">Set the president password</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          This is the one password for the Al Khuwair branch. The first person to save it becomes the president. Do this once, on a trusted device. Students sign in later with their own codes.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="setup-password">Password</Label>
        <Input
          id="setup-password"
          className="h-11"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="setup-confirm">Confirm password</Label>
        <Input
          id="setup-confirm"
          className="h-11"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          required
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button className="h-11 w-full text-base" type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save president password"}
      </Button>
    </form>
  );
}

function Gate({
  students,
  onDone,
}: {
  students: { id: string; name: string }[];
  onDone: () => Promise<void>;
}) {
  const [mode, setMode] = useState<"student" | "president">("student");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-muted p-1">
        <button
          type="button"
          className={cn("h-10 rounded-xl text-sm font-medium", mode === "student" ? "bg-card shadow-sm" : "text-muted-foreground")}
          aria-pressed={mode === "student"}
          onClick={() => setMode("student")}
        >
          Student
        </button>
        <button
          type="button"
          className={cn("h-10 rounded-xl text-sm font-medium", mode === "president" ? "bg-card shadow-sm" : "text-muted-foreground")}
          aria-pressed={mode === "president"}
          onClick={() => setMode("president")}
        >
          President
        </button>
      </div>
      {mode === "student" ? <StudentGate students={students} onDone={onDone} /> : <PresidentGate onDone={onDone} />}
    </div>
  );
}

function StudentGate({
  students,
  onDone,
}: {
  students: { id: string; name: string }[];
  onDone: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [studentId, setStudentId] = useState(students[0]?.id ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const visible = students.filter((student) => student.name.toLowerCase().includes(query.trim().toLowerCase()));

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api("/api/login/student", { studentId, code });
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setPending(false);
    }
  }

  if (students.length === 0) {
    return (
      <section className="rounded-3xl border border-dashed border-border bg-card p-5">
        <h2 className="font-heading text-2xl">No students yet</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          The president adds each name and hands out a personal code. Ask them to sign in and open Students.
        </p>
      </section>
    );
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <div className="space-y-2">
        <h2 className="font-heading text-2xl">Pick your name</h2>
        <p className="text-sm text-muted-foreground">Then enter the code the president gave you.</p>
      </div>
      {students.length > 6 ? (
        <Input
          className="h-11"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search names"
          aria-label="Search names"
        />
      ) : null}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {visible.map((student) => (
          <button
            key={student.id}
            type="button"
            aria-pressed={student.id === studentId}
            onClick={() => setStudentId(student.id)}
            className={cn(
              "min-h-11 rounded-2xl border px-3 py-2 text-left text-sm font-medium",
              student.id === studentId ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card",
            )}
          >
            {student.name}
          </button>
        ))}
      </div>
      {visible.length === 0 ? <p className="text-sm text-muted-foreground">No name matches that search.</p> : null}
      <div className="space-y-2">
        <Label htmlFor="student-code">Personal code</Label>
        <Input
          id="student-code"
          className="h-11 tracking-widest uppercase"
          autoCapitalize="characters"
          autoComplete="off"
          value={code}
          onChange={(event) => setCode(event.target.value)}
          placeholder="ABCD-2345"
          required
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button className="h-11 w-full text-base" type="submit" disabled={pending || !studentId}>
        {pending ? "Checking…" : "Open today’s salah"}
      </Button>
    </form>
  );
}

function PresidentGate({ onDone }: { onDone: () => Promise<void> }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      await api("/api/login/president", { password });
      await onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4 rounded-3xl border border-border bg-card p-5">
      <div className="space-y-2">
        <h2 className="font-heading text-2xl">President</h2>
        <p className="text-sm text-muted-foreground">See everyone’s day, add students, and match the Awqaf timetable.</p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="president-password">Password</Label>
        <Input
          id="president-password"
          className="h-11"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <Button className="h-11 w-full" type="submit" disabled={pending}>
        {pending ? "Checking…" : "Sign in"}
      </Button>
    </form>
  );
}

function StudentDay({ state }: { state: AppState }) {
  const [date, setDate] = useState(state.today);
  const [view, setView] = useState<DayView | null>(null);
  const [todayLogs, setTodayLogs] = useState<LogMap>(state.logs);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<PrayerKey | null>(null);
  const viewingToday = date === state.today;
  const prayers = viewingToday ? state.prayers : view?.prayers ?? [];
  const logs = viewingToday ? todayLogs : view?.logs ?? {};
  const label = viewingToday ? state.dateLabel : view?.dateLabel ?? date;
  const [now, setNow] = useState<number | null>(null);
  const upcoming =
    now == null ? null : (prayers.find((prayer) => new Date(prayer.at).getTime() > now)?.key ?? null);

  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    const id = window.setInterval(tick, 30_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (date === state.today) return;
    let cancel = false;
    api<DayView>(`/api/day?date=${date}`)
      .then((day) => {
        if (!cancel) setView(day);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Could not open that day.");
      });
    return () => {
      cancel = true;
    };
  }, [date, state.today]);

  async function choose(prayer: PrayerKey, status: SalahStatus) {
    setBusy(prayer);
    setError(null);
    try {
      await api("/api/logs", { prayer, status, date });
      if (viewingToday) setTodayLogs((current) => ({ ...current, [prayer]: status }));
      else setView((current) => (current ? { ...current, logs: { ...current.logs, [prayer]: status } } : current));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that prayer.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm text-muted-foreground">Assalamu alaikum</p>
        <h2 className="font-heading text-3xl">{state.viewer?.role === "student" ? state.viewer.name : "Student"}</h2>
      </div>
      {viewingToday ? <Reminders prayers={state.prayers} logs={todayLogs} /> : null}
      <DayNav date={date} today={state.today} label={label} onChange={setDate} />
      <div className="space-y-3">
        {prayers.map((prayer) => (
          <section key={prayer.key} className="rounded-3xl border border-border bg-card p-4">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <div>
                <h3 className="font-heading text-2xl">
                  {prayer.label}
                  {upcoming === prayer.key ? (
                    <Badge variant="secondary" className="ml-2 align-middle">Next</Badge>
                  ) : null}
                </h3>
                <p className="text-sm text-muted-foreground">
                  {prayer.time}
                  {prayer.offset !== 0 ? ` · ${prayer.offset > 0 ? "+" : ""}${prayer.offset} min` : ""}
                </p>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {STATUS_KEYS.map((status) => {
                const selected = logs[prayer.key] === status;
                return (
                  <button
                    key={status}
                    type="button"
                    aria-pressed={selected}
                    disabled={busy === prayer.key}
                    onClick={() => void choose(prayer.key, status)}
                    className={cn(
                      "min-h-11 rounded-2xl border px-2 text-sm font-medium",
                      selected ? STATUS_TONE[status] : "border-border bg-background",
                    )}
                  >
                    {STATUS_LABELS[status]}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <TimesNote />
    </div>
  );
}

function PresidentDesk({ today }: { today: string }) {
  const [tab, setTab] = useState<"today" | "students" | "settings">("today");
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-2 rounded-2xl bg-muted p-1">
        {(
          [
            ["today", "Today"],
            ["students", "Students"],
            ["settings", "Settings"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={tab === id}
            onClick={() => setTab(id)}
            className={cn("h-10 rounded-xl text-sm font-medium", tab === id ? "bg-card shadow-sm" : "text-muted-foreground")}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "today" ? <TodayBoard today={today} /> : null}
      {tab === "students" ? <StudentsPanel /> : null}
      {tab === "settings" ? <SettingsPanel /> : null}
    </div>
  );
}

function TodayBoard({ today }: { today: string }) {
  const [date, setDate] = useState(today);
  const [board, setBoard] = useState<BoardView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    api<BoardView>(`/api/board?date=${date}`)
      .then((next) => {
        if (!cancel) setBoard(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Could not open the board.");
      });
    return () => {
      cancel = true;
    };
  }, [date]);

  const rows = board?.rows ?? [];
  const active = rows.filter((row) => row.active);

  return (
    <div className="space-y-4">
      <DayNav date={date} today={today} label={board?.dateLabel ?? "Loading the day…"} onChange={setDate} />
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {!board && !error ? <p className="text-sm text-muted-foreground">Loading the branch…</p> : null}
      {board && rows.length === 0 ? (
        <section className="rounded-3xl border border-dashed border-border bg-card p-5">
          <h2 className="font-heading text-2xl">No students yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">Add them under Students, then give each one their code.</p>
        </section>
      ) : null}
      {board && active.length > 0 ? (
        <p className="text-sm text-muted-foreground">
          {PRAYER_KEYS.map((prayer) => {
            const logged = active.filter((row) => row.logs[prayer]).length;
            return `${PRAYER_LABELS[prayer]} ${logged}/${active.length}`;
          }).join(" · ")}
        </p>
      ) : null}
      <div className="space-y-3">
        {rows.map((row) => (
          <article key={row.id} className={cn("rounded-3xl border border-border bg-card p-4", !row.active && "opacity-60")}>
            <div className="mb-3 flex items-center gap-2">
              <h3 className="font-medium">{row.name}</h3>
              {!row.active ? <Badge variant="outline">Inactive</Badge> : null}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              {PRAYER_KEYS.map((prayer) => {
                const status = row.logs[prayer];
                return (
                  <div key={prayer} className="rounded-2xl bg-background px-2 py-2">
                    <p className="text-xs text-muted-foreground">{PRAYER_LABELS[prayer]}</p>
                    <p className={cn("mt-1 text-sm font-medium", status ? "" : "text-muted-foreground")}>
                      {status ? STATUS_LABELS[status] : "Not logged"}
                    </p>
                  </div>
                );
              })}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}

function StudentsPanel() {
  const [students, setStudents] = useState<RosterStudent[] | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [issued, setIssued] = useState<{ name: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const data = await api<{ students: RosterStudent[] }>("/api/students");
    setStudents(data.students);
  }, []);

  useEffect(() => {
    let cancel = false;
    api<{ students: RosterStudent[] }>("/api/students")
      .then((data) => {
        if (!cancel) setStudents(data.students);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(err instanceof Error ? err.message : "Could not load students.");
      });
    return () => {
      cancel = true;
    };
  }, []);

  async function add(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setCopied(false);
    try {
      const created = await api<{ name: string; code: string }>("/api/students", { name });
      setIssued({ name: created.name, code: created.code });
      setName("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add that student.");
    } finally {
      setPending(false);
    }
  }

  async function reset(student: RosterStudent) {
    setError(null);
    setCopied(false);
    try {
      const result = await api<{ code: string }>("/api/students/reset", { id: student.id });
      setIssued({ name: student.name, code: result.code });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset that code.");
    }
  }

  async function toggle(student: RosterStudent) {
    setError(null);
    try {
      await api("/api/students/active", { id: student.id, active: !student.active });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that student.");
    }
  }

  async function copy(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      {issued ? (
        <div className="rounded-3xl border-2 border-primary bg-accent px-4 py-4">
          <p className="text-sm">Write this down for {issued.name}. It is stored only as a hash and will not be shown again.</p>
          <p className="mt-2 font-heading text-4xl tracking-wide">{issued.code}</p>
          <Button className="mt-3" variant="outline" type="button" onClick={() => void copy(issued.code)}>
            {copied ? "Copied" : "Copy code"}
          </Button>
        </div>
      ) : null}
      <form onSubmit={(event) => void add(event)} className="flex flex-col gap-2 sm:flex-row">
        <Label className="sr-only" htmlFor="new-student">Student name</Label>
        <Input
          id="new-student"
          className="h-11"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Student name"
          required
          minLength={2}
          maxLength={60}
        />
        <Button className="h-11" type="submit" disabled={pending}>
          {pending ? "Adding…" : "Add student"}
        </Button>
      </form>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {!students ? <p className="text-sm text-muted-foreground">Loading students…</p> : null}
      {students && students.length === 0 ? (
        <p className="text-sm text-muted-foreground">The list is empty. Add the first student above.</p>
      ) : null}
      <ul className="space-y-2">
        {students?.map((student) => (
          <li key={student.id} className="flex flex-col gap-3 rounded-2xl border border-border bg-card px-4 py-3 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="font-medium">{student.name}</p>
              {!student.active ? <p className="text-xs text-muted-foreground">Inactive</p> : null}
            </div>
            <div className="flex gap-2">
              <Button variant="outline" type="button" onClick={() => void reset(student)}>
                New code
              </Button>
              <Button variant="ghost" type="button" onClick={() => void toggle(student)}>
                {student.active ? "Pause" : "Restore"}
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SettingsPanel() {
  const [offsets, setOffsets] = useState<Record<PrayerKey, number> | null>(null);
  const [prayers, setPrayers] = useState<PrayerSlot[]>([]);
  const [offsetsNotice, setOffsetsNotice] = useState<string | null>(null);
  const [passwordNotice, setPasswordNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    api<{ offsets: Record<PrayerKey, number>; prayers: PrayerSlot[] }>("/api/settings")
      .then((data) => {
        setOffsets(data.offsets);
        setPrayers(data.prayers);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "Could not load settings.");
      });
  }, []);

  function shift(prayer: PrayerKey, delta: number) {
    setOffsets((currentOffsets) => {
      if (!currentOffsets) return currentOffsets;
      const value = Math.max(-60, Math.min(60, currentOffsets[prayer] + delta));
      return { ...currentOffsets, [prayer]: value };
    });
    setOffsetsNotice(null);
  }

  async function saveOffsets(event: React.FormEvent) {
    event.preventDefault();
    if (!offsets) return;
    setPending(true);
    setError(null);
    setOffsetsNotice(null);
    try {
      const saved = await api<{ prayers: PrayerSlot[] }>("/api/settings", { offsets });
      setPrayers(saved.prayers);
      setOffsetsNotice("Timetable saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the timetable.");
    } finally {
      setPending(false);
    }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setPasswordNotice(null);
    try {
      await api("/api/password", { current, next });
      setCurrent("");
      setNext("");
      setPasswordNotice("Password changed.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the password.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={(event) => void saveOffsets(event)} className="space-y-3">
        <div>
          <h2 className="font-heading text-2xl">Awqaf minutes</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
            Times start from Al Khuwair, Fajr 18° and Isha 17°. Add or subtract minutes so they match the official Oman Awqaf timetable.
          </p>
        </div>
        {offsets
          ? PRAYER_KEYS.map((prayer) => (
              <div key={prayer} className="flex items-center justify-between gap-3 rounded-2xl border border-border bg-card px-3 py-2">
                <div>
                  <p className="font-medium">{PRAYER_LABELS[prayer]}</p>
                  <p className="text-sm text-muted-foreground">
                    {prayers.find((slot) => slot.key === prayer)?.time ?? "—"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" type="button" onClick={() => shift(prayer, -1)} aria-label={`Subtract a minute from ${PRAYER_LABELS[prayer]}`}>
                    −
                  </Button>
                  <span className="w-12 text-center text-sm tabular-nums">
                    {offsets[prayer] > 0 ? `+${offsets[prayer]}` : offsets[prayer]}
                  </span>
                  <Button variant="outline" type="button" onClick={() => shift(prayer, 1)} aria-label={`Add a minute to ${PRAYER_LABELS[prayer]}`}>
                    +
                  </Button>
                </div>
              </div>
            ))
          : <p className="text-sm text-muted-foreground">Loading the timetable…</p>}
        <Button className="h-11" type="submit" disabled={pending || !offsets}>
          Save timetable
        </Button>
        {offsetsNotice ? <p className="text-sm text-primary">{offsetsNotice}</p> : null}
      </form>
      <form onSubmit={(event) => void changePassword(event)} className="space-y-3 rounded-3xl border border-border bg-card p-4">
        <h2 className="font-heading text-2xl">Change password</h2>
        <div className="space-y-2">
          <Label htmlFor="current-password">Current password</Label>
          <Input id="current-password" className="h-11" type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} required />
        </div>
        <div className="space-y-2">
          <Label htmlFor="next-password">New password</Label>
          <Input id="next-password" className="h-11" type="password" autoComplete="new-password" minLength={8} maxLength={72} value={next} onChange={(event) => setNext(event.target.value)} required />
        </div>
        <Button variant="secondary" className="h-11" type="submit" disabled={pending}>
          Change password
        </Button>
        {passwordNotice ? <p className="text-sm text-primary">{passwordNotice}</p> : null}
      </form>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <TimesNote />
    </div>
  );
}

function DayNav({
  date,
  today,
  label,
  onChange,
}: {
  date: string;
  today: string;
  label: string;
  onChange: (date: string) => void;
}) {
  const min = addDays(today, -14);
  return (
    <div className="flex items-center justify-between gap-2">
      <Button variant="outline" type="button" disabled={date <= min} onClick={() => onChange(addDays(date, -1))}>
        Previous
      </Button>
      <div className="text-center">
        <p className="font-heading text-lg leading-tight">{label}</p>
        {date !== today ? (
          <button type="button" className="text-sm text-primary underline-offset-2 hover:underline" onClick={() => onChange(today)}>
            Back to today
          </button>
        ) : (
          <p className="text-xs text-muted-foreground">Today in Muscat</p>
        )}
      </div>
      <Button variant="outline" type="button" disabled={date >= today} onClick={() => onChange(addDays(date, 1))}>
        Next
      </Button>
    </div>
  );
}

function TimesNote() {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      Prayer times are calculated for Al Khuwair. Fajr is 18°, Isha is 17°, and Asr follows the Shafi shadow. The president’s minute adjustments are included.
    </p>
  );
}
