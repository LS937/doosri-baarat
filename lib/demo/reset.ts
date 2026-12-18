import {
  BatchWriteCommand,
  paginateScan,
  type BatchWriteCommandInput,
} from "@aws-sdk/lib-dynamodb";
import { nanoid } from "nanoid";
import { saveDemoReset } from "@/lib/db/clock";
import { db, tables } from "@/lib/db/client";
import { demoStart, isDemoMode, realNow } from "@/lib/domain/clock";
import { demoShelters, demoVolunteers } from "./seed-data";

type Row = Record<string, unknown>;
type Write = NonNullable<BatchWriteCommandInput["RequestItems"]>[string][number];

async function readAll(table: string): Promise<Row[]> {
  const rows: Row[] = [];
  const pages = paginateScan({ client: db }, { TableName: table });
  for await (const page of pages) rows.push(...(page.Items ?? []));
  return rows;
}

async function writeAll(table: string, writes: Write[]) {
  // DynamoDB takes at most 25 writes at a time and may hand some back.
  for (let i = 0; i < writes.length; i += 25) {
    let pending: Write[] = writes.slice(i, i + 25);
    for (let attempt = 0; pending.length > 0; attempt++) {
      if (attempt === 6) throw new Error(`Could not finish writing ${table}`);
      if (attempt > 0) {
        await new Promise((done) => setTimeout(done, 100 * 2 ** attempt));
      }
      const result = await db.send(
        new BatchWriteCommand({ RequestItems: { [table]: pending } }),
      );
      pending = result.UnprocessedItems?.[table] ?? [];
    }
  }
}

/** Makes the table hold exactly `next`: old rows go, new rows are saved. */
async function replaceAll(table: string, keys: string[], old: Row[], next: Row[]) {
  const id = (row: Row) => JSON.stringify(keys.map((key) => row[key]));
  const keep = new Set(next.map(id));
  const deletes = old
    .filter((row) => !keep.has(id(row)))
    .map((row) => ({
      DeleteRequest: { Key: Object.fromEntries(keys.map((k) => [k, row[k]])) },
    }));
  const puts = next.map((row) => ({ PutRequest: { Item: row } }));
  await writeAll(table, [...deletes, ...puts]);
}

/** Wipes every table and restores the demo. Refuses to run outside demo mode. */
export async function resetDemo() {
  if (!isDemoMode()) {
    throw new Error("Reset deletes all data, so it needs DEMO_MODE=true");
  }
  const resetAt = realNow();
  const start = demoStart(resetAt);

  const [donations, assignments, events, shelters, volunteers] =
    await Promise.all([
      readAll(tables.donations),
      readAll(tables.assignments),
      readAll(tables.events),
      readAll(tables.shelters),
      readAll(tables.volunteers),
    ]);

  // Private shelter links keep working after a reset.
  const tokens = new Map(shelters.map((s) => [s.shelterId, s.token as string]));
  const nextShelters = demoShelters(
    start,
    (shelterId) => tokens.get(shelterId) ?? nanoid(24),
  );

  await Promise.all([
    replaceAll(tables.donations, ["donationId"], donations, []),
    replaceAll(tables.assignments, ["assignmentId"], assignments, []),
    // Spam counters stay, so a reset cannot be used to clear them.
    replaceAll(
      tables.events,
      ["donationId", "eventKey"],
      events,
      events.filter((e) => String(e.donationId).startsWith("_limit#")),
    ),
    replaceAll(tables.shelters, ["shelterId"], shelters, nextShelters),
    replaceAll(tables.volunteers, ["volunteerId"], volunteers, demoVolunteers),
  ]);
  await saveDemoReset(resetAt);

  return {
    demoTime: start,
    shelters: nextShelters.length,
    volunteers: demoVolunteers.length,
  };
}
