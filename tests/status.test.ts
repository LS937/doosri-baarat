import { describe, expect, test } from "vitest";
import { moveAssignment, moveDonation } from "@/lib/domain/status";

describe("assignment", () => {
  test("goes step by step", () => {
    expect(moveAssignment("OFFERED", "ACCEPTED")).toBe("move");
    expect(moveAssignment("ACCEPTED", "PICKED_UP")).toBe("move");
    expect(moveAssignment("PICKED_UP", "DELIVERED")).toBe("move");
    expect(moveAssignment("DELIVERED", "RECEIVED")).toBe("move");
  });

  test("cannot skip a step or go back", () => {
    expect(moveAssignment("OFFERED", "DELIVERED")).toBe("refused");
    expect(moveAssignment("DELIVERED", "PICKED_UP")).toBe("refused");
    expect(moveAssignment("TIMED_OUT", "ACCEPTED")).toBe("refused");
  });

  test("can be declined only before pickup", () => {
    expect(moveAssignment("OFFERED", "DECLINED")).toBe("move");
    expect(moveAssignment("ACCEPTED", "DECLINED")).toBe("move");
    expect(moveAssignment("PICKED_UP", "DECLINED")).toBe("refused");
  });

  test("plan 8: pressing Accept twice changes nothing", () => {
    expect(moveAssignment("ACCEPTED", "ACCEPTED")).toBe("same");
  });
});

describe("donation", () => {
  test("returns to planning when a volunteer drops out", () => {
    expect(moveDonation("DISPATCHED", "PLANNING")).toBe("move");
  });

  test("cannot skip confirmation or restart when finished", () => {
    expect(moveDonation("DRAFT", "PLANNING")).toBe("refused");
    expect(moveDonation("COMPLETED", "PLANNING")).toBe("refused");
    expect(moveDonation("COMPLETED", "NEEDS_HUMAN")).toBe("refused");
  });
});
