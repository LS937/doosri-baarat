import { GetCommand, PutCommand } from "@aws-sdk/lib-dynamodb";
import { demoTime, isDemoMode, realNow } from "@/lib/domain/clock";
import { db, tables } from "./client";

// One row in the events table remembers when the demo was last reset, so every
// server agrees on the demo time. No donation can have this id.
const clockKey = { donationId: "_system", eventKey: "demo-clock" };

/** The time all server code must use. */
export async function getNow(): Promise<Date> {
  const real = realNow();
  if (!isDemoMode()) return real;
  const { Item } = await db.send(
    new GetCommand({ TableName: tables.events, Key: clockKey }),
  );
  return Item?.resetAt ? demoTime(new Date(Item.resetAt), real) : real;
}

export async function saveDemoReset(resetAt: Date) {
  await db.send(
    new PutCommand({
      TableName: tables.events,
      Item: { ...clockKey, resetAt: resetAt.toISOString() },
    }),
  );
}
