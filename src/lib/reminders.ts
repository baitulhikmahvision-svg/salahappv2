export type ReminderPrayer = { key: string; label: string; at: string };
export type DueReminder = { id: string; title: string; body: string };

const WINDOW_MS = 2 * 60 * 1000;
const NUDGE_MS = 30 * 60 * 1000;

export function dueReminders(
  now: number,
  prayers: ReminderPrayer[],
  logs: Partial<Record<string, string>>,
  fired: ReadonlySet<string>,
): DueReminder[] {
  const due: DueReminder[] = [];
  for (const prayer of prayers) {
    const at = new Date(prayer.at).getTime();
    if (Number.isNaN(at)) continue;
    const startId = `${prayer.key}:start`;
    if (!fired.has(startId) && now >= at && now < at + WINDOW_MS) {
      due.push({
        id: startId,
        title: `${prayer.label} time`,
        body: `It's time for ${prayer.label}.`,
      });
    }
    const nudgeId = `${prayer.key}:nudge`;
    const nudgeAt = at + NUDGE_MS;
    if (!fired.has(nudgeId) && !logs[prayer.key] && now >= nudgeAt && now < nudgeAt + WINDOW_MS) {
      due.push({
        id: nudgeId,
        title: `${prayer.label} not logged`,
        body: `${prayer.label} was 30 minutes ago and is still not logged.`,
      });
    }
  }
  return due;
}
