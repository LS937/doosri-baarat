import { nanoid } from "nanoid";
import { z } from "zod";
import { MAX_MESSAGE_LENGTH } from "@/lib/ai/intake";
import { getNow } from "@/lib/db/clock";
import { createDonation } from "@/lib/db/donations";
import { allowVisitor } from "@/lib/db/limits";
import { demoVenues } from "@/lib/demo/seed-data";
import { formatIst } from "@/lib/domain/clock";
import { MAX_SERVINGS } from "@/lib/domain/config";
import {
  checkFoodSafety,
  deliverBy,
  mentionsSpoilage,
} from "@/lib/domain/safety";
import type { Donation } from "@/lib/domain/types";
import { clientIp, readJson, tooMany } from "@/lib/http";

const body = z.object({
  rawMessage: z.string().max(MAX_MESSAGE_LENGTH),
  items: z.array(z.string().trim().min(1).max(60)).min(1).max(20),
  isVeg: z.boolean(),
  servings: z.number().int().min(1).max(MAX_SERVINGS),
  venueId: z.string().max(60),
  cookedAt: z.iso.datetime(),
  readyAt: z.iso.datetime(),
  // The caterer must tick both boxes on the confirm card.
  cookedAtConfirmed: z.literal(true),
  keptHot: z.literal(true),
  // The confirm card asks this too; chilled food goes to a person.
  wasChilled: z.boolean(),
});

const refuse = (error: string) => Response.json({ error }, { status: 422 });

/** Saves the donation the caterer confirmed. The safety check runs again here. */
export async function POST(request: Request) {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) {
    return Response.json(
      { error: "Some details are missing or wrong", issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const input = parsed.data;
  // Coordinates come from our venue list, never from the model or the browser.
  const venue = demoVenues.find((v) => v.venueId === input.venueId);
  if (!venue) {
    return Response.json({ error: "Unknown pickup place" }, { status: 400 });
  }
  if (!(await allowVisitor("donation", clientIp(request)))) return tooMany();

  // Checked in code even if the caterer skipped the warning on the card.
  if (mentionsSpoilage(input.rawMessage)) {
    return refuse("The message suggests the food may be spoiled. It cannot be sent.");
  }

  const now = await getNow();
  const safety = checkFoodSafety(
    {
      cookedAt: input.cookedAt,
      keptHot: input.keptHot,
      wasChilled: input.wasChilled,
      servings: input.servings,
      pickupName: venue.name,
    },
    now,
  );
  if (safety.verdict !== "OK") {
    return Response.json({ error: safety.reason, safety }, { status: 422 });
  }

  const readyAt = new Date(input.readyAt);
  if (readyAt < new Date(input.cookedAt)) {
    return refuse("Ready time cannot be before the cooking time.");
  }
  const limit = deliverBy(new Date(safety.safeUntil));
  if (readyAt >= limit) {
    return refuse(`Food ready at ${formatIst(readyAt)} cannot reach a shelter before ${formatIst(limit)}.`);
  }

  const donation: Donation = {
    donationId: nanoid(),
    rawMessage: input.rawMessage,
    items: input.items,
    isVeg: input.isVeg,
    servings: input.servings,
    servingsAssigned: 0,
    pickupName: venue.name,
    pickupAddress: venue.address,
    lat: venue.lat,
    lng: venue.lng,
    cookedAt: input.cookedAt,
    readyAt: input.readyAt,
    keptHot: true,
    safeUntil: safety.safeUntil,
    status: "CONFIRMED",
    replanCount: 0,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };
  await createDonation(donation);
  return Response.json({ donation }, { status: 201 });
}
