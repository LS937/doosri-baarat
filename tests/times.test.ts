import { expect, test } from "vitest";
import { resolveCookedAt, resolveReadyAt } from "@/lib/domain/times";

const ist = (day: number, hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, day, hour - 5, minute - 30));

test("cooked at 21:00, now 22:45: earlier today", () => {
  expect(resolveCookedAt("21:00", ist(17, 22, 45))).toEqual(ist(17, 21));
});

test("cooked at 23:30, now 00:15: yesterday evening", () => {
  expect(resolveCookedAt("23:30", ist(18, 0, 15))).toEqual(ist(17, 23, 30));
});

test("ready by 23:00 at 22:45: tonight", () => {
  expect(resolveReadyAt("23:00", ist(17, 22, 45))).toEqual(ist(17, 23));
});

test("ready by 00:30 at 22:45: after midnight, the next day", () => {
  expect(resolveReadyAt("00:30", ist(17, 22, 45))).toEqual(ist(18, 0, 30));
});

test("nonsense times are refused, not guessed", () => {
  expect(resolveCookedAt("9 pm", ist(17, 22))).toBeNull();
  expect(resolveReadyAt("25:00", ist(17, 22))).toBeNull();
});
