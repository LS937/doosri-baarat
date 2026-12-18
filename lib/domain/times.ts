import { addMinutes, minutesBetween } from "./clock";

// The model reads "cooked at 9" as "21:00". The code, not the model, decides
// which day that is.

const IST_MINUTES = 330;
const DAY = 24 * 60;

/** "21:00" on the Indian calendar day of `now`, as a real time. */
function sameIstDay(hhmm: string, now: Date): Date | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) return null;
  const ist = addMinutes(now, IST_MINUTES);
  const midnightIst = Date.UTC(
    ist.getUTCFullYear(),
    ist.getUTCMonth(),
    ist.getUTCDate(),
  );
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return addMinutes(new Date(midnightIst), minutes - IST_MINUTES);
}

/** Cooking already happened: the latest such time that is not in the future. */
export function resolveCookedAt(hhmm: string, now: Date): Date | null {
  const time = sameIstDay(hhmm, now);
  if (!time) return null;
  return time > now ? addMinutes(time, -DAY) : time;
}

/** Ready time: the nearest such time to now, so 00:30 at 22:45 means tomorrow. */
export function resolveReadyAt(hhmm: string, now: Date): Date | null {
  const time = sameIstDay(hhmm, now);
  if (!time) return null;
  const options = [addMinutes(time, -DAY), time, addMinutes(time, DAY)];
  return options.reduce((best, t) =>
    Math.abs(minutesBetween(now, t)) < Math.abs(minutesBetween(now, best))
      ? t
      : best,
  );
}
