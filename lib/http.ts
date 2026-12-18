// Small helpers shared by the API routes.

const MAX_BODY_BYTES = 10_000;

/** The visitor's address, as the hosting's CDN reports it. */
export function clientIp(request: Request): string {
  // The CDN appends the address it saw to x-forwarded-for, so the last entry
  // is the one a visitor cannot fake by sending their own header.
  const forwarded = request.headers.get("x-forwarded-for");
  const last = forwarded?.split(",").at(-1)?.trim();
  return last || request.headers.get("x-real-ip") || "unknown";
}

/** Reads a JSON body, refusing anything large. Returns null if unreadable. */
export async function readJson(request: Request): Promise<unknown> {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return null;
  const text = await request.text().catch(() => "");
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export const tooMany = (message = "Too many requests. Please try again in a while.") =>
  Response.json({ error: message }, { status: 429 });
