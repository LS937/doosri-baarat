import { runDispatch } from "@/lib/ai/dispatcher";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";
import { allowVisitor } from "@/lib/db/limits";
import { clientIp, tooMany } from "@/lib/http";

/** Runs the dispatch agent once for a newly confirmed donation. */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const donation = await getDonation(id);
  if (!donation) return Response.json({ error: "Not found" }, { status: 404 });
  // Re-plans happen only inside the app (after a decline), never on request,
  // so nobody can make the agent run again and again on the same donation.
  if (donation.status !== "CONFIRMED") {
    return Response.json(
      { error: `This donation is already ${donation.status.toLowerCase()}` },
      { status: 409 },
    );
  }
  if (!(await allowVisitor("plan", clientIp(request)))) return tooMany();

  const result = await runDispatch(id, await getNow());
  return Response.json(result, { status: result.ok ? 200 : 409 });
}
