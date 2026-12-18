import { z } from "zod";
import { MAX_MESSAGE_LENGTH, readMessage } from "@/lib/ai/intake";
import { getNow } from "@/lib/db/clock";
import { demoVenues } from "@/lib/demo/seed-data";

const body = z.object({
  message: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
});

/** Caterer's message in, draft record out. Nothing is saved. */
export async function POST(request: Request) {
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: `Send a message of 1 to ${MAX_MESSAGE_LENGTH} characters` },
      { status: 400 },
    );
  }
  try {
    const draft = await readMessage(parsed.data.message, await getNow());
    return Response.json({ draft, venues: demoVenues });
  } catch (error) {
    console.error("Intake failed", error);
    return Response.json(
      { error: "Could not read the message. Please fill in the form.", venues: demoVenues },
      { status: 502 },
    );
  }
}
