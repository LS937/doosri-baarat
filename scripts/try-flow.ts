// Runs the main demo story through the API, as the pages will.
// Reset the demo first. Run: bun scripts/try-flow.ts [base-url]
const base = process.argv[2] ?? "http://localhost:3000";

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

async function call(method: string, path: string, body?: unknown): Promise<Json> {
  const response = await fetch(base + path, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = (await response.json()) as Json;
  console.log(`${method} ${path} -> ${response.status}`);
  return { status: response.status, ...json };
}

const ist = (iso: string) =>
  new Date(new Date(iso).getTime() + 330 * 60_000).toISOString().slice(11, 16);

function showSteps(events: Json[], from = 0) {
  for (const e of events.slice(from)) {
    console.log(`   [${e.type}] ${e.title}${e.detail ? ` | ${e.detail}` : ""}`);
  }
  return events.length;
}

const message =
  "200 plates dal and rice left, Sector 17 banquet, cooked at 9, still hot, ready by 11";

console.log(`\n1. Caterer: "${message}"`);
const { draft } = await call("POST", "/api/intake", { message });
console.log("  ", JSON.stringify({ ...draft, cookedAt: draft.cookedAt && ist(draft.cookedAt), readyAt: draft.readyAt && ist(draft.readyAt) }));

console.log("\n2. Caterer confirms (ticks both boxes)");
const created = await call("POST", "/api/donations", {
  rawMessage: message,
  items: draft.items,
  isVeg: draft.isVeg,
  servings: draft.servings,
  venueId: draft.suggestedVenueId,
  cookedAt: draft.cookedAt,
  readyAt: draft.readyAt,
  cookedAtConfirmed: true,
  keptHot: true,
  wasChilled: false,
});
const id = created.donation.donationId;

console.log("\n3. Agent plans");
const started = Date.now();
console.log("  ", JSON.stringify(await call("POST", `/api/donations/${id}/run`)), `${((Date.now() - started) / 1000).toFixed(1)}s`);
let state = await call("GET", `/api/donations/${id}`);
let seen = showSteps(state.events);
const offers = state.assignments.filter((a: Json) => a.status === "OFFERED");
console.log("   Trips:", offers.map((a: Json) => `${a.servings} -> ${a.shelterId} by ${a.volunteerId}`).join("; "));

console.log(`\n4. ${offers[0].volunteerId} can't do it`);
const replanStart = Date.now();
await call("POST", `/api/assignments/${offers[0].token}`, { action: "decline" });
console.log(`   (re-plan took ${((Date.now() - replanStart) / 1000).toFixed(1)}s)`);
state = await call("GET", `/api/donations/${id}`);
seen = showSteps(state.events, seen);
console.log("   Status:", state.donation.status, "| assigned", state.donation.servingsAssigned, "of", state.donation.servings);

console.log("\n5. Others accept (twice, to check nothing doubles), pick up, deliver");
for (const a of state.assignments.filter((a: Json) => a.status === "OFFERED")) {
  const path = `/api/assignments/${a.token}`;
  const first = await call("POST", path, { action: "accept" });
  const again = await call("POST", path, { action: "accept" });
  console.log(`   accept twice: changed=${first.changed}, then changed=${again.changed}`);
  await call("POST", path, { action: "delivered" }).then((r) => console.log("   deliver before pickup:", r.status, r.error));
  await call("POST", path, { action: "picked_up" });
  await call("POST", path, { action: "delivered" });
}
state = await call("GET", `/api/donations/${id}`);
showSteps(state.events, seen);
console.log("\nFinal:", state.donation.status, state.assignments.map((a: Json) => `${a.volunteerId}:${a.status}`).join(", "));

export {};
