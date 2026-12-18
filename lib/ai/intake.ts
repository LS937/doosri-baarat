import { generateText, Output } from "ai";
import { z } from "zod";
import { suggestVenue } from "@/lib/demo/seed-data";
import { formatIst } from "@/lib/domain/clock";
import { resolveCookedAt, resolveReadyAt } from "@/lib/domain/times";
import { model } from "./model";
import { INTAKE_INSTRUCTIONS } from "./prompts";

export const MAX_MESSAGE_LENGTH = 500;

// OpenAI's strict mode needs every field present, so "unknown" is null.
const hhmm = z
  .string()
  .nullable()
  .describe('24-hour IST time like "21:00", or null if not stated');

const extracted = z.object({
  items: z.array(z.string()).nullable().describe("Dishes, in English"),
  isVeg: z.boolean().nullable(),
  servings: z.number().int().nullable().describe("Plates or servings"),
  pickupText: z.string().nullable().describe("Pickup place as written"),
  cookedAtTime: hhmm,
  readyAtTime: hhmm,
  keptHot: z
    .boolean()
    .nullable()
    .describe("true only if the message says the food is still hot or kept hot"),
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
  /** Fields the caterer must fill in before confirming. */
  missing: string[];
};

/** One message in, one draft record out. The caterer checks it before anything is sent. */
export async function readMessage(message: string, now: Date): Promise<Draft> {
  const ist = new Date(now.getTime() + 330 * 60_000);
  const { output } = await generateText({
    model,
    instructions: INTAKE_INSTRUCTIONS,
    prompt: `Current time in India: ${ist.toISOString().slice(0, 10)} ${formatIst(now)}\n\n<message>\n${message.slice(0, MAX_MESSAGE_LENGTH)}\n</message>`,
    output: Output.object({ schema: extracted }),
    maxRetries: 2,
    timeout: 20_000,
  });

  const cookedAt = output.cookedAtTime
    ? resolveCookedAt(output.cookedAtTime, now)
    : null;
  const readyAt = output.readyAtTime
    ? resolveReadyAt(output.readyAtTime, now)
    : null;
  const venue = suggestVenue(output.pickupText);
  const servings =
    output.servings && output.servings > 0 ? output.servings : null;

  const draft: Draft = {
    items: output.items?.length ? output.items : null,
    isVeg: output.isVeg,
    servings,
    pickupText: output.pickupText,
    suggestedVenueId: venue?.venueId ?? null,
    cookedAt: cookedAt?.toISOString() ?? null,
    readyAt: readyAt?.toISOString() ?? null,
    keptHot: output.keptHot,
    missing: [],
  };
  draft.missing = (
    ["items", "isVeg", "servings", "cookedAt", "readyAt", "keptHot"] as const
  ).filter((key) => draft[key] === null);
  if (!venue) draft.missing.push("pickup");
  return draft;
}
