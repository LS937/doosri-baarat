// Floods a running server to prove the spam limits hold.
// Start the server with AI_CALLS_PER_DAY=11 first. Needs DEMO_MODE=true.
// Run: bun scripts/check-flood.ts [base-url]
import { DeleteCommand, paginateScan } from "@aws-sdk/lib-dynamodb";
import { getNow } from "@/lib/db/clock";
import { db, tables } from "@/lib/db/client";
import { resetDemo } from "@/lib/demo/reset";
import { addMinutes } from "@/lib/domain/clock";

const base = process.argv[2] ?? "http://localhost:3000";
let failures = 0;
const check = (ok: boolean, what: string) => {
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${what}`);
};

async function clearCounters() {
  for await (const page of paginateScan({ client: db }, { TableName: tables.events })) {
    for (const row of page.Items ?? []) {
      if (String(row.donationId).startsWith("_limit#")) {
        await db.send(new DeleteCommand({
          TableName: tables.events,
          Key: { donationId: row.donationId, eventKey: row.eventKey },
        }));
      }
    }
  }
}

async function post(path: string, body: unknown, visitor?: string) {
  const response = await fetch(base + path, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(visitor ? { "x-forwarded-for": visitor } : {}),
    },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
  return { status: response.status, json: (await response.json().catch(() => ({}))) as Record<string, unknown> };
}

const count = (statuses: number[], status: number) => statuses.filter((s) => s === status).length;

await resetDemo();
await clearCounters();

console.log("1. One visitor sends 14 message reads at the same moment");
const burst = await Promise.all(
  Array.from({ length: 14 }, () => post("/api/intake", { message: "hi there" }, "10.0.0.1")),
);
const burstStatuses = burst.map((r) => r.status);
check(count(burstStatuses, 429) === 4, `10 allowed, 4 refused (got ${count(burstStatuses, 429)} refused: ${burstStatuses.join(",")})`);

console.log("2. Oversized body");
check((await post("/api/intake", JSON.stringify({ message: "x".repeat(20_000) }), "10.0.0.9")).status === 400, "20 KB body refused with 400");

console.log("3. 65 button presses on a fake volunteer link");
const presses = await Promise.all(
  Array.from({ length: 65 }, () => post("/api/assignments/not-a-real-token-123456", { action: "accept" }, "10.0.0.3")),
);
const pressStatuses = presses.map((r) => r.status);
check(count(pressStatuses, 429) === 5 && count(pressStatuses, 404) === 60, `60 answered, 5 refused (got ${count(pressStatuses, 404)} / ${count(pressStatuses, 429)})`);

console.log("4. The same donation cannot be planned twice");
const now = await getNow();
const donation = (servings: number) => ({
  rawMessage: "flood test",
  items: ["dal", "rice"],
  isVeg: true,
  servings,
  venueId: "venue-sector-17",
  cookedAt: addMinutes(now, -100).toISOString(),
  readyAt: addMinutes(now, 15).toISOString(),
  cookedAtConfirmed: true,
  keptHot: true,
  wasChilled: false,
});
const first = await post("/api/donations", donation(60));
const id = (first.json.donation as { donationId: string }).donationId;
const runs = await Promise.all([post(`/api/donations/${id}/run`, {}), post(`/api/donations/${id}/run`, {})]);
const again = await post(`/api/donations/${id}/run`, {});
check(
  runs.filter((r) => r.status === 200).length === 1 && again.status === 409,
  `two at once: ${runs.map((r) => r.status).join(" and ")}; later: ${again.status}`,
);
check(runs.some((r) => r.json.planner === "ai"), "that run used the AI (11th AI call of the day)");

console.log("5. Daily AI budget (set to 11) is now used up");
const second = await post("/api/donations", donation(40));
const secondId = (second.json.donation as { donationId: string }).donationId;
const fallback = await post(`/api/donations/${secondId}/run`, {});
check(fallback.json.planner === "backup", `next plan uses the backup planner (planner: ${fallback.json.planner}, status: ${fallback.json.status})`);
const read = await post("/api/intake", { message: "100 plates dal, sector 17, cooked 9, hot" }, "10.0.0.4");
check(read.status === 503, `message reading pauses with 503 and the form (got ${read.status}: ${read.json.error})`);

console.log("6. Spam counters survive a demo reset");
await resetDemo();
const afterReset = await post("/api/intake", { message: "hi there" }, "10.0.0.1");
check(afterReset.status === 429, `visitor 10.0.0.1 still refused after reset (got ${afterReset.status})`);

await clearCounters();
await resetDemo();
console.log(`\n${failures === 0 ? "All checks passed" : `${failures} checks failed`}. Counters cleared, demo reset.`);
process.exit(failures === 0 ? 0 : 1);
