// Food-safety rules. Source: FSSAI guidance for surplus food from caterers,
// https://sharefood.fssai.gov.in/guidance-for-row-food.html
// The app cannot inspect food: say "within the safety window", never "safe".
import { addMinutes, formatIst, minutesBetween } from "./clock";
import { SAFE_HOURS, SERVING_BUFFER_MINUTES } from "./config";
import type { Check, IsoTime } from "./types";

export type FoodFacts = {
  cookedAt?: IsoTime | null;
  keptHot?: boolean | null;
  wasChilled?: boolean | null;
  servings?: number | null;
  pickupName?: string | null;
};

export type SafetyResult =
  | { verdict: "OK"; safeUntil: IsoTime; minutesLeft: number }
  | { verdict: "ASK"; missing: string[]; reason: string }
  | { verdict: "REJECT"; reason: string }
  | { verdict: "NEEDS_HUMAN"; reason: string };

export const safeUntilFor = (cookedAt: Date) =>
  addMinutes(cookedAt, SAFE_HOURS *   60);

/** Food must reach the shelter by this time. */
export const deliverBy = (safeUntil: Date) =>
  addMinutes(safeUntil, -SERVING_BUFFER_MINUTES);

export function checkFoodSafety(food: FoodFacts, now: Date): SafetyResult {
  if (food.wasChilled) {
    return {
      verdict: "NEEDS_HUMAN",
      reason: "Chilled food needs reheating, which a person must arrange",
    };
  }
  if (food.keptHot === false) {
    return {
      verdict: "REJECT",
      reason: "Food was not kept hot above 60 °C since cooking",
    };
  }

  const cookedAt = food.cookedAt ? new Date(food.cookedAt) : null;
  const hasCookedAt = cookedAt !== null && !Number.isNaN(cookedAt.getTime());
  if (hasCookedAt) {
    if (cookedAt > now) {
      return { verdict: "REJECT", reason: "Cooking time is in the future" };
    }
    const window = checkWindow(safeUntilFor(cookedAt), now);
    if (!window.ok) return { verdict: "REJECT", reason: window.reason };
  }

  // Never guess a missing fact. Ask the caterer.
  const missing: string[] = [];
  if (!hasCookedAt) missing.push("cookedAt");
  if (food.keptHot !== true) missing.push("keptHot");
  if (!Number.isInteger(food.servings) || food.servings! <= 0) {
    missing.push("servings");
  }
  if (!food.pickupName?.trim()) missing.push("pickupName");
  if (!hasCookedAt || missing.length > 0) {
    return {
      verdict: "ASK",
      missing,
      reason: `Missing: ${missing.join(", ")}`,
    };
  }

  const safeUntil = safeUntilFor(cookedAt);
  return {
    verdict: "OK",
    safeUntil: safeUntil.toISOString(),
    minutesLeft: Math.floor(minutesBetween(now, safeUntil)),
  };
}

// Words that suggest spoiled food, in English, Hindi and Hinglish.
const SPOILAGE_WORDS = [
  /\bspoil/i,
  /\bstale\b/i,
  /\bsour\b/i,
  /\brotten\b/i,
  /\bsmell(s|ing)?\s+(bad|off|weird|strange)/i,
  /\bbad\s+smell/i,
  /\byesterday'?s\b/i,
  /\bkal\s+ka\b/i,
  /\bkhatt?a\b/i,
  /\bbaa?si\b/i,
  /\bkharab\b/i,
  /\bbadboo?\b/i,
  /बासी|खट्टा|ख़राब|खराब|बदबू/,
];

/** "2 hours ago", "abhi bana": a time the caterer must give exactly. */
const RELATIVE_TIME = [
  /\bago\b/i,
  /\bp(e|a)hle\b/i,
  /\bjust now\b/i,
  /\babhi\s+(abhi\s+)?bana/i,
  /\bthodi\s+der\b/i,
  /पहले|अभी बना|थोड़ी देर/,
];

export const mentionsRelativeTime = (text: string) =>
  RELATIVE_TIME.some((word) => word.test(text));

/** A plain check that does not depend on the AI noticing. */
export const mentionsSpoilage = (text: string) =>
  SPOILAGE_WORDS.some((word) => word.test(text));

/** Is `now` still inside the safety window? */
export function checkWindow(safeUntil: Date, now: Date): Check {
  if (now > safeUntil) {
    return {
      ok: false,
      reason: `Safety window ended at ${formatIst(safeUntil)}`,
    };
  }
  return { ok: true };
}

/** Will the food arrive with enough time left to serve it? */
export function checkDelivery(etaDelivery: Date, safeUntil: Date): Check {
  const limit = deliverBy(safeUntil);
  if (etaDelivery > limit) {
    return {
      ok: false,
      reason: `Food must arrive by ${formatIst(limit)}, arrival is ${formatIst(etaDelivery)}`,
    };
  }
  return { ok: true };
}

/** Run again when the volunteer taps "Picked up". */
export function checkPickup(
  safeUntil: Date,
  now: Date,
  minutesToShelter: number,
): Check {
  const window = checkWindow(safeUntil, now);
  if (!window.ok) return window;
  return checkDelivery(addMinutes(now, minutesToShelter), safeUntil);
}
