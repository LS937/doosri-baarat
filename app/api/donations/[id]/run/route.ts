import { runDispatch } from "@/lib/ai/dispatcher";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";

/** Runs the dispatch agent. Steps appear in the donation's events as it works. */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!(await getDonation(id))) {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const result = await runDispatch(id, await getNow());
  return Response.json(result, { status: result.ok ? 200 : 409 });
}
