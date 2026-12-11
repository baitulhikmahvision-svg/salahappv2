import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from "adhan";
import { formatMuscatTime } from "@/lib/dates";
import { PRAYER_KEYS, PRAYER_LABELS, type PrayerKey, type PrayerSlot } from "@/lib/types";

const AL_KHUWAIR = new Coordinates(23.585, 58.405);

export function computePrayers(iso: string, offsets: Record<PrayerKey, number>): PrayerSlot[] {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(year, month - 1, day, 12, 0, 0);
  const params = CalculationMethod.MuslimWorldLeague();
  params.madhab = Madhab.Shafi;
  const times = new PrayerTimes(AL_KHUWAIR, date, params);

  return PRAYER_KEYS.map((key) => {
    const offset = offsets[key] ?? 0;
    const at = new Date(times[key].getTime() + offset * 60_000);
    return {
      key,
      label: PRAYER_LABELS[key],
      at: at.toISOString(),
      time: formatMuscatTime(at),
      offset,
    };
  });
}
