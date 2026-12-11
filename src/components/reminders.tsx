"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { dueReminders } from "@/lib/reminders";
import type { LogMap, PrayerSlot } from "@/lib/types";

export function Reminders({ prayers, logs }: { prayers: PrayerSlot[]; logs: LogMap }) {
  const fired = useRef(new Set<string>());
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const [banner, setBanner] = useState<string | null>(null);

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (typeof Notification === "undefined") setPermission("unsupported");
      else setPermission(Notification.permission);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    const tick = () => {
      const due = dueReminders(Date.now(), prayers, logs, fired.current);
      for (const item of due) {
        fired.current.add(item.id);
        setBanner(item.body);
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(item.title, { body: item.body, icon: "/logo.png" });
        }
      }
    };
    tick();
    const id = window.setInterval(tick, 15_000);
    return () => window.clearInterval(id);
  }, [logs, prayers]);

  async function enable() {
    if (typeof Notification === "undefined") {
      setPermission("unsupported");
      return;
    }
    const result = await Notification.requestPermission();
    setPermission(result);
  }

  return (
    <div className="space-y-2">
      {permission === "default" ? (
        <div className="rounded-2xl border border-border bg-accent/70 px-4 py-3">
          <p className="text-sm leading-relaxed">
            Turn on reminders to be told at each Muscat prayer time, and again 30 minutes later if it is still not logged. They fire while this page is open.
          </p>
          <Button className="mt-3 h-10" type="button" onClick={() => void enable()}>
            Turn on reminders
          </Button>
        </div>
      ) : null}
      {permission === "granted" ? (
        <p className="text-sm text-muted-foreground">Reminders are on for this device while the tracker is open.</p>
      ) : null}
      {permission === "denied" || permission === "unsupported" ? (
        <p className="text-sm text-muted-foreground">
          Browser notifications are off. A note will still appear here when a prayer is due and the page is open.
        </p>
      ) : null}
      {banner ? (
        <div className="flex items-start justify-between gap-3 rounded-2xl bg-primary px-4 py-3 text-sm text-primary-foreground">
          <p>{banner}</p>
          <button type="button" className="shrink-0 underline underline-offset-2" onClick={() => setBanner(null)}>
            Dismiss
          </button>
        </div>
      ) : null}
    </div>
  );
}
