import { generateText, Output } from "ai";
import { z } from "zod";
import { suggestVenue } from "@/lib/demo/seed-data";
import { formatIst } from "@/lib/domain/clock";
import { MAX_SERVINGS } from "@/lib/domain/config";
import { mentionsRelativeTime, mentionsSpoilage } from "@/lib/domain/safety";
import { resolveCookedAt, resolveReadyAt } from "@/lib/domain/times";
import { model } from "./model";
import { INTAKE_INSTRUCTIONS } from "./prompts";

export const MAX_MESSAGE_LENGTH = 500;

const SPOILED =
  "The message suggests the food may be spoiled. It cannot be sent. If in doubt, throw it out.";

// Common Hindi dish words, so the confirm card is in plain English.
const DISH_WORDS: Record<string, string> = {
  chawal: "rice",
  chaawal: "rice",
  sabzi: "mixed vegetables",
  sabji: "mixed vegetables",
  aloo: "potato",
  anda: "egg",
};
const toEnglish = (item: string) =>
  item.replace(/[a-z]+/gi, (word) => DISH_WORDS[word.toLowerCase()] ?? word);

// OpenAI's strict mode needs every field present, so "unknown" is null.
const hhmm = z
  .string()
  .nullable()
  .describe('24-hour Indian time like "21:00", or null');

const extracted = z.object({
  isFoodReport: z.boolean(),
  multipleDonations: z.boolean(),
  items: z.array(z.string()).nullable(),
  isVeg: z.boolean().nullable(),
  servings: z.number().int().nullable(),
  servingsIsEstimate: z.boolean(),
  pickupText: z.string().nullable(),
  cookedAtTime: hhmm,
  readyAtTime: hhmm,
  keptHot: z.boolean().nullable(),
  wasChilled: z.boolean().nullable(),
  spoilageMentioned: z.boolean(),
});

export type Draft = {
  items: string[] | null;
  isVeg: boolean | null;
  servings: number | null;
  pickupText: string | null;
  suggestedVenueId: string | null;
  cookedAt: string | null;
  readyAt: string | null;
  keptHot: boolean | null;
  wasChilled: boolean | null;
  /** Fields the caterer must fill in before confirming. */
  missing: string[];
  /** Things the caterer should check. */
  warnings: string[];
  /** Set when this food must not be sent at all. */
  blocked: string | null;
};

export type IntakeResult =
  | { ok: true; draft: Draft }
  | { ok: false; reason: string };

/** One message in, one draft record out. The caterer checks it before anything is sent. */
export async function readMessage(
  message: string,
  now: Date,
): Promise<IntakeResult> {
  const text = message.slice(0, MAX_MESSAGE_LENGTH);
  const ist = new Date(now.getTime() + 330 * 60_000);
  const { output } = await generateText({
    model,
    instructions: INTAKE_INSTRUCTIONS,
    // Closing tags inside the message cannot end the data block early.
    prompt: `Current time in India: ${ist.toISOString().slice(0, 10)} ${formatIst(now)}\n\n<message>\n${text.replace(/<\/?message>/gi, "")}\n</message>`,
    output: Output.object({ schema: extracted }),
    maxOutputTokens: 400,
    maxRetries: 2,
    timeout: 20_000,
  });

  if (!output.isFoodReport) {
    return {
      ok: false,
      reason:
        "This does not look like a report of leftover food. Please describe the food, how many plates, where, and when it was cooked.",
    };
  }

  // A relative time ("2 ghante pehle") is never turned into a clock time,
  // even if the model worked one out: the caterer types the exact time.
  const relative = mentionsRelativeTime(text);
  const cookedAt = output.cookedAtTime && !relative
    ? resolveCookedAt(output.cookedAtTime, now)
    : null;
  const readyAt = output.readyAtTime
    ? resolveReadyAt(output.readyAtTime, now)
    : null;
  const venue = suggestVenue(output.pickupText);
  const servings =
    output.servings && output.servings > 0 && output.servings <= MAX_SERVINGS
      ? output.servings
      : null;

  const warnings: string[] = [];
  if (relative) {
    warnings.push("Please enter the exact time the food was cooked, like 21:00.");
  }
  if (output.multipleDonations) {
    warnings.push("This message seems to describe more than one batch. Please report one place and one batch at a time.");
  }
  if (output.servingsIsEstimate && servings) {
    warnings.push(`The number of plates was a guess or a range. We used ${servings}; please check it.`);
  }
  if (output.servings && !servings) {
    warnings.push("Please enter the number of plates.");
  }
  if (output.pickupText && !venue) {
    warnings.push("We could not match the pickup place. Please choose it from the list.");
  }

  // Spoiled or chilled food is never dispatched. The model's flag and a plain
  // keyword check both count, so one missing the signal is not enough.
  // The most specific reason is shown first.
  let blocked: string | null = null;
  if (mentionsSpoilage(text)) {
    blocked = SPOILED;
  } else if (output.wasChilled) {
    blocked = "Chilled food must be reheated before serving, which this app cannot arrange. Please contact a shelter directly.";
  } else if (output.keptHot === false) {
    blocked = "Food must be kept hot above 60 °C since cooking. Food that has cooled cannot be sent.";
  } else if (output.spoilageMentioned) {
    blocked = SPOILED;
  }

  const draft: Draft = {
    items: output.items?.length ? output.items.slice(0, 20).map(toEnglish) : null,
    isVeg: output.isVeg,
    servings,
    pickupText: output.pickupText?.slice(0, 120) ?? null,
    suggestedVenueId: venue?.venueId ?? null,
    cookedAt: cookedAt?.toISOString() ?? null,
    readyAt: readyAt?.toISOString() ?? null,
    keptHot: output.keptHot,
    wasChilled: output.wasChilled,
    missing: [],
    warnings,
    blocked,
  };
  draft.missing = (
    ["items", "isVeg", "servings", "cookedAt", "readyAt", "keptHot"] as const
  ).filter((key) => draft[key] === null);
  if (!venue) draft.missing.push("pickup");
  return { ok: true, draft };
}
