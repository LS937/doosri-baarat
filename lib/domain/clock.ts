import { DEMO_START_HOUR, DEMO_START_MINUTE } from "./config";

// The only file that may read the real time. Rules are given `now` instead.

const MINUTE = 60_000;
const IST_OFFSET = 330 * MINUTE; // IST is UTC+5:30 all year

export const isDemoMode = () => process.env.DEMO_MODE === "true";

export const realNow = () => new Date();

export const addMinutes = (time: Date, minutes: number) =>
  new Date(time.getTime() + minutes * MINUTE);

export const minutesBetween = (from: Date, to: Date) =>
  (to.getTime() - from.getTime()) / MINUTE;

/** 10:45 PM IST on the Indian calendar day of `real`. */
export function demoStart(real: Date): Date {
  const ist = new Date(real.getTime() + IST_OFFSET);
  return new Date(
    Date.UTC(
      ist.getUTCFullYear(),
      ist.getUTCMonth(),
      ist.getUTCDate(),
      DEMO_START_HOUR,
      DEMO_START_MINUTE,
    ) - IST_OFFSET,
  );
}

/** Demo time is 10:45 PM at the last reset, then runs at normal speed. */
export function demoTime(resetAt: Date, real: Date): Date {
  return new Date(
    demoStart(resetAt).getTime() + (real.getTime() - resetAt.getTime()),
  );
}

/** For example "23:30". */
export const formatIst = (time: Date) =>
  new Date(time.getTime() + IST_OFFSET).toISOString().slice(11, 16);
