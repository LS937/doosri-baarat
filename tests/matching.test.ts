import { describe, expect, test } from "vitest";
import {
  allowedShelters,
  allowedVolunteers,
  checkAssignment,
  planByRules,
  type Food,
} from "@/lib/domain/matching";
import type { Shelter, Volunteer } from "@/lib/domain/types";

const ist = (hour: number, minute = 0) =>
  new Date(Date.UTC(2026, 11, 17, hour - 5, minute - 30));
const now = ist(22, 45);

// Made-up coordinates. 0.01 degrees of latitude is about 1.1 km.
const food: Food = {
  lat: 30,
  lng: 76,
  isVeg: true,
  servings: 200,
  servingsAssigned: 0,
  readyAt: ist(23).toISOString(),
  safeUntil: ist(25).toISOString(),
};

const shelter = (id: string, change: Partial<Shelter> = {}): Shelter => ({
  shelterId: id,
  name: id,
  area: "",
  address: "",
  lat: 30.01,
  lng: 76,
  mealsNeeded: 100,
  mealsReserved: 0,
  acceptsUntil: ist(24, 30).toISOString(),
  vegOnly: false,
  token: "",
  isDemoData: true,
  isPinApproximate: false,
  ...change,
});

const volunteer = (id: string, change: Partial<Volunteer> = {}): Volunteer => ({
  volunteerId: id,
  name: id,
  area: "",
  lat: 30.01,
  lng: 76,
  vehicle: "van",
  maxServings: 200,
  available: true,
  isDemoData: true,
  ...change,
});

describe("allowed shelters", () => {
  const ids = (shelters: Shelter[], change: Partial<Food> = {}) =>
    allowedShelters({ ...food, ...change }, shelters, now).map(
      (o) => o.shelter.shelterId,
    );

  test("leaves out full, closed and unreachable shelters, nearest first", () => {
    expect(
      ids([
        shelter("far", { lat: 30.03 }),
        shelter("near"),
        shelter("full", { mealsReserved: 100 }),
        shelter("closed", { acceptsUntil: ist(23, 5).toISOString() }),
        shelter("another-city", { lat: 31 }),
      ]),
    ).toEqual(["near", "far"]);
  });

  test("veg-only shelters get only vegetarian food", () => {
    const shelters = [shelter("veg", { vegOnly: true }), shelter("any")];
    expect(ids(shelters)).toEqual(["veg", "any"]);
    expect(ids(shelters, { isVeg: false })).toEqual(["any"]);
  });
});

test("leaves out busy, refused, tiny and late volunteers", () => {
  const options = allowedVolunteers(
    food,
    shelter("s"),
    [
      volunteer("good"),
      volunteer("off", { available: false }),
      volunteer("busy", { currentAssignmentId: "a1" }),
      volunteer("refused"),
      volunteer("tiny", { maxServings: 19 }),
      volunteer("too-far", { lat: 31 }),
    ],
    now,
    ["refused"],
  );
  expect(options.map((o) => o.volunteer.volunteerId)).toEqual(["good"]);
});

describe("the final gate", () => {
  const check = (change: Partial<Parameters<typeof checkAssignment>[0]>) =>
    checkAssignment({
      food,
      shelter: shelter("s"),
      volunteer: volunteer("v"),
      servings: 100,
      now,
      ...change,
    });

  test("passes a good assignment", () => expect(check({}).ok).toBe(true));

  test.each([
    ["more than the shelter needs", { servings: 101 }],
    ["more than is left", { food: { ...food, servingsAssigned: 150 } }],
    ["more than fits", { volunteer: volunteer("v", { maxServings: 30 }) }],
    ["zero", { servings: 0 }],
    ["half a plate", { servings: 1.5 }],
    ["a refused volunteer", { refusedIds: ["v"] }],
  ])("refuses %s", (_, change) => expect(check(change).ok).toBe(false));

  test("says why a late arrival is refused", () => {
    const closes = ist(23, 10).toISOString();
    expect(check({ shelter: shelter("s", { acceptsUntil: closes }) })).toEqual({
      ok: false,
      reason: "Shelter closes at 23:10, arrival is 23:14",
    });
  });
});

describe("backup planner", () => {
  test("plan 5: 200 plates, shelters need 120 and 90", () => {
    const { trips, unplaced } = planByRules(
      food,
      [
        shelter("a", { mealsNeeded: 120 }),
        shelter("b", { mealsNeeded: 90, lat: 30.02 }),
      ],
      [volunteer("v1"), volunteer("v2")],
      now,
    );
    expect(unplaced).toBe(0);
    expect(trips.map((t) => [t.shelterId, t.servings])).toEqual([
      ["a", 120],
      ["b", 80],
    ]);
    expect(new Set(trips.map((t) => t.volunteerId)).size).toBe(2);
  });

  test("plan 10: reports everything unplaced when no shelter is reachable", () => {
    const far = shelter("another-city", { lat: 31 });
    expect(planByRules(food, [far], [volunteer("v")], now)).toEqual({
      trips: [],
      unplaced: 200,
    });
  });

  test("uses several small vehicles when there is no big one", () => {
    const { trips, unplaced } = planByRules(
      { ...food, servings: 50 },
      [shelter("a")],
      [volunteer("s1", { maxServings: 30 }), volunteer("s2", { maxServings: 30 })],
      now,
    );
    expect(trips.map((t) => t.servings)).toEqual([30, 20]);
    expect(unplaced).toBe(0);
  });
});

describe("minimum trip size", () => {
  const check = (servings: number, change: Partial<Food> = {}, need = 100) =>
    checkAssignment({
      food: { ...food, ...change },
      shelter: shelter("s", { mealsNeeded: need }),
      volunteer: volunteer("v"),
      servings,
      now,
    }).ok;

  test("refuses a tiny trip while more food is left", () => {
    expect(check(5)).toBe(false);
  });
  test("allows a tiny trip when it is the last of the food", () => {
    expect(check(5, { servingsAssigned: 195 })).toBe(true);
  });
  test("allows a tiny trip when it fills the shelter", () => {
    expect(check(10, {}, 10)).toBe(true);
  });
  test("allows a normal trip", () => {
    expect(check(20)).toBe(true);
  });
});
