import { listAssignments } from "@/lib/db/assignments";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";
import { listEvents } from "@/lib/db/events";
import { isDemoMode } from "@/lib/domain/clock";

/** Donation, its trips and its agent steps. Pages poll this every 2 seconds. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const donation = await getDonation(id);
  if (!donation) return Response.json({ error: "Not found" }, { status: 404 });

  const [assignments, events, now] = await Promise.all([
    listAssignments(id),
    listEvents(id),
    getNow(),
  ]);
  return Response.json({
    now: now.toISOString(),
    isDemoTime: isDemoMode(),
    donation,
    // Volunteer links are private. The demo control room needs them, so only
    // demo mode shares them.
    assignments: assignments.map(({ token, ...rest }) =>
      isDemoMode() ? { ...rest, token } : rest,
    ),
    events,
  });
}
