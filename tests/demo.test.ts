import { describe, expect, test } from "vitest";
import { demoShelters, demoVenues, demoVolunteers } from "@/lib/demo/seed-data";
import { addMinutes, demoStart, demoTime, formatIst } from "@/lib/domain/clock";
import { checkAssignment, planByRules, type Food } from "@/lib/domain/matching";
import { safeUntilFor } from "@/lib/domain/safety";

// Real noon in India.
const noon = new Date("2026-12-19T06:30:00Z");
const start = demoStart(noon);

describe("demo clock", () => {
  test("starts at 22:45 whatever the real time", () => {
    expect(formatIst(start)).toBe("22:45");
    expect(formatIst(demoTime(noon, noon))).toBe("22:45");
  });

  test("runs at normal speed and passes midnight", () => {
    expect(demoTime(noon, addMinutes(noon, 90))).toEqual(addMinutes(start, 90));
    expect(formatIst(addMinutes(start, 90))).toBe("00:15");
  });

  test("uses the Indian date just after midnight in India", () => {
    const justAfterMidnight = new Date("2026-12-18T18:40:00Z"); // 00:10, 19 Dec
    expect(demoStart(justAfterMidnight).toISOString()).toBe(
      "2026-12-19T17:15:00.000Z",
    );
  });
});

describe("main demo story", () => {
  // "200 plates dal and rice, Sector 17, cooked at 9, ready by 11"
  const cookedAt = addMinutes(start, -105);
  const food: Food = {
    ...demoVenues[0],
    isVeg: true,
    servings: 200,
    servingsAssigned: 0,
    readyAt: addMinutes(start, 15).toISOString(),
    safeUntil: safeUntilFor(cookedAt).toISOString(),
  };
  const shelters = demoShelters(start, (id) => id);
  const plan = planByRules(food, shelters, demoVolunteers, start);

  test("no single shelter can take everything, so it splits in two", () => {
    expect(Math.max(...shelters.map((s) => s.mealsNeeded))).toBeLessThan(200);
    expect(plan.unplaced).toBe(0);
    expect(plan.trips).toHaveLength(2);
  });

  test("every planned trip passes the final gate", () => {
    for (const trip of plan.trips) {
      const result = checkAssignment({
        food,
        shelter: shelters.find((s) => s.shelterId === trip.shelterId)!,
        volunteer: demoVolunteers.find((v) => v.volunteerId === trip.volunteerId)!,
        servings: trip.servings,
        now: start,
      });
      expect(result.ok).toBe(true);
    }
  });

  test("either volunteer can decline 10 minutes later and the food still goes", () => {
    const later = addMinutes(start, 10);
    for (const declined of plan.trips) {
      const kept = plan.trips.filter((trip) => trip !== declined);
      const replan = planByRules(
        { ...food, servingsAssigned: kept.reduce((n, t) => n + t.servings, 0) },
        shelters.map((s) => ({
          ...s,
          mealsReserved:
            s.mealsReserved +
            (kept.find((t) => t.shelterId === s.shelterId)?.servings ?? 0),
        })),
        demoVolunteers.map((v) => ({
          ...v,
          available: !kept.some((t) => t.volunteerId === v.volunteerId),
        })),
        later,
        [declined.volunteerId],
      );
      expect(replan.unplaced).toBe(0);
      expect(replan.trips[0].volunteerId).not.toBe(declined.volunteerId);
    }
  });
});
