import { describe, expect, test } from "vitest";
import { suggestVenue } from "@/lib/demo/seed-data";
import { mentionsRelativeTime, mentionsSpoilage } from "@/lib/domain/safety";
import { clientIp, readJson } from "@/lib/http";

describe("spoilage words", () => {
  test.each([
    "Dal is a bit sour now",
    "rice smells bad",
    "yesterday's paneer, 40 plates",
    "kal ka khana hai 50 plate",
    "sabzi thodi khatti... nahi, khatta ho gaya",
    "chawal baasi hai",
    "khana kharab ho gaya",
    "दाल बासी है",
  ])("flags: %s", (text) => expect(mentionsSpoilage(text)).toBe(true));

  test.each([
    "200 plates dal and rice, still hot, cooked at 9",
    "150 plate paneer, sector 34, garam hai",
    "Basmati rice and kadhi, 80 plates",
  ])("does not flag: %s", (text) => expect(mentionsSpoilage(text)).toBe(false));
});

const request = (headers: Record<string, string>, body = "") =>
  new Request("http://x/api", { method: "POST", headers, body });

describe("visitor address", () => {
  test("uses the address the CDN added last, not one the visitor sent", () => {
    expect(clientIp(request({ "x-forwarded-for": "1.1.1.1, 203.0.113.9" }))).toBe(
      "203.0.113.9",
    );
  });
  test("skips the hosting's own hops", () => {
    process.env.TRUSTED_PROXY_HOPS = "3";
    try {
      const header = "9.9.9.9, 203.0.113.9, 130.176.0.1, 10.0.0.1, 3.110.0.1";
      expect(clientIp(request({ "x-forwarded-for": header }))).toBe("203.0.113.9");
    } finally {
      delete process.env.TRUSTED_PROXY_HOPS;
    }
  });
  test("counts one IPv6 network as one visitor", () => {
    expect(clientIp(request({ "x-forwarded-for": "2409:40d1:1234:5678:aaaa:bbbb:cccc:dddd" }))).toBe(
      "2409:40d1:1234:5678::/64",
    );
  });
  test("falls back when there is no header", () => {
    expect(clientIp(request({}))).toBe("unknown");
  });
});

describe("request body", () => {
  test("reads small JSON", async () => {
    expect(await readJson(request({}, '{"a":1}'))).toEqual({ a: 1 });
  });
  test("refuses a large body", async () => {
    expect(await readJson(request({}, JSON.stringify({ a: "x".repeat(20_000) })))).toBeNull();
  });
  test("refuses broken JSON", async () => {
    expect(await readJson(request({}, "{not json"))).toBeNull();
  });
});

describe("relative times are never turned into a clock time", () => {
  test.each(["cooked 2 hours ago", "bana 2 ghante pehle", "abhi bana hai", "दो घंटे पहले बना"])(
    "flags: %s",
    (text) => expect(mentionsRelativeTime(text)).toBe(true),
  );
  test("does not flag a clock time", () => {
    expect(mentionsRelativeTime("cooked at 9, ready by 11")).toBe(false);
  });
});

describe("pickup place", () => {
  test.each(["Sector 17 banquet", "sec-17 hall", "सेक्टर 17", "सेक्टर १७"])("matches %s", (text) =>
    expect(suggestVenue(text)?.venueId).toBe("venue-sector-17"),
  );
  test("no match for an unknown sector", () => {
    expect(suggestVenue("sector 99")).toBeNull();
  });
});
