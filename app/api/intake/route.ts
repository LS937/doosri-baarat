import { z } from "zod";
import { MAX_MESSAGE_LENGTH, readMessage } from "@/lib/ai/intake";
import { getNow } from "@/lib/db/clock";
import { allowAiCall, allowVisitor } from "@/lib/db/limits";
import { demoVenues } from "@/lib/demo/seed-data";
import { clientIp, readJson, tooMany } from "@/lib/http";

const body = z.object({
  message: z.string().trim().min(3).max(MAX_MESSAGE_LENGTH),
});

const fillInTheForm = (error: string, status: number) =>
  Response.json({ error, venues: demoVenues }, { status });

/** Caterer's message in, draft record out. Nothing is saved. */
export async function POST(request: Request) {
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) {
    return Response.json(
      { error: `Send a message of 3 to ${MAX_MESSAGE_LENGTH} characters` },
      { status: 400 },
    );
  }
  if (!(await allowVisitor("intake", clientIp(request)))) return tooMany();
  if (!(await allowAiCall())) {
    return fillInTheForm(
      "Message reading is paused for today. Please fill in the form instead.",
      503,
    );
  }
  try {
    const result = await readMessage(parsed.data.message, await getNow());
    if (!result.ok) return Response.json({ error: result.reason }, { status: 422 });
    return Response.json({ draft: result.draft, venues: demoVenues });
  } catch (error) {
    console.error("Intake failed", error);
    return fillInTheForm("Could not read the message. Please fill in the form.", 502);
  }
}
