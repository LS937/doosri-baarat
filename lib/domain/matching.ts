import { formatIst } from "./clock";
import { MIN_TRIP_SERVINGS, MIN_VEHICLE_SERVINGS } from "./config";
import { estimateTrip, roadKm, type Trip } from "./geo";
import { checkDelivery } from "./safety";
import type { Check, Donation, Shelter, Volunteer } from "./types";

export type Food = Pick<
  Donation,
  | "lat"
  | "lng"
  | "isVeg"
  | "servings"
  | "servingsAssigned"
  | "readyAt"
  | "safeUntil"
>;

const no = (reason: string): Check => ({ ok: false, reason });

export const mealsStillNeeded = (shelter: Shelter) =>
  Math.max(0, shelter.mealsNeeded - shelter.mealsReserved);

export const servingsLeft = (food: Food) =>
  Math.max(0, food.servings - food.servingsAssigned);

const tripFor = (
  food: Food,
  shelter: Shelter,
  now: Date,
  volunteer?: Volunteer,
): Trip =>
  estimateTrip({
    from: volunteer,
    pickup: food,
    shelter,
    readyAt: new Date(food.readyAt),
    now,
  });

function checkArrival(food: Food, shelter: Shelter, arrival: Date): Check {
  const closes = new Date(shelter.acceptsUntil);
  if (arrival > closes) {
    return no(
      `Shelter closes at ${formatIst(closes)}, arrival is ${formatIst(arrival)}`,
    );
  }
  return checkDelivery(arrival, new Date(food.safeUntil));
}

function checkShelter(food: Food, shelter: Shelter, arrival: Date): Check {
  if (mealsStillNeeded(shelter) === 0) {
    return no("Shelter needs no more meals tonight");
  }
  if (shelter.vegOnly && !food.isVeg) {
    return no("Shelter accepts only vegetarian food");
  }
  return checkArrival(food, shelter, arrival);
}

function checkVolunteer(volunteer: Volunteer, refusedIds: string[]): Check {
  if (refusedIds.includes(volunteer.volunteerId)) {
    return no("Volunteer already refused this donation");
  }
  if (!volunteer.available || volunteer.currentAssignmentId) {
    return no("Volunteer is not available");
  }
  if (volunteer.maxServings < MIN_VEHICLE_SERVINGS) {
    return no(`Vehicle holds fewer than ${MIN_VEHICLE_SERVINGS} servings`);
  }
  return { ok: true };
}

export type ShelterOption = {
  shelter: Shelter;
  mealsStillNeeded: number;
  /** If a volunteer were already at the pickup. */
  earliestDelivery: Date;
};

/** Only shelters that pass every rule, earliest arrival first. */
export function allowedShelters(
  food: Food,
  shelters: Shelter[],
  now: Date,
): ShelterOption[] {
  return shelters
    .map((shelter) => ({
      shelter,
      mealsStillNeeded: mealsStillNeeded(shelter),
      earliestDelivery: tripFor(food, shelter, now).etaDelivery,
    }))
    .filter((o) => checkShelter(food, o.shelter, o.earliestDelivery).ok)
    .sort((a, b) => a.earliestDelivery.getTime() - b.earliestDelivery.getTime());
}

export type VolunteerOption = Trip & { volunteer: Volunteer };

/** Only volunteers who can reach this shelter in time, nearest to the pickup first. */
export function allowedVolunteers(
  food: Food,
  shelter: Shelter,
  volunteers: Volunteer[],
  now: Date,
  refusedIds: string[] = [],
): VolunteerOption[] {
  return volunteers
    .filter((volunteer) => checkVolunteer(volunteer, refusedIds).ok)
    .map((volunteer) => ({
      volunteer,
      ...tripFor(food, shelter, now, volunteer),
    }))
    .filter((option) => checkArrival(food, shelter, option.etaDelivery).ok)
    .sort((a, b) => roadKm(a.volunteer, food) - roadKm(b.volunteer, food));
}

/** The final gate. Every assignment must pass this, whoever proposed it. */
export function checkAssignment(input: {
  food: Food;
  shelter: Shelter;
  volunteer: Volunteer;
  servings: number;
  now: Date;
  refusedIds?: string[];
}): { ok: true; trip: Trip } | { ok: false; reason: string } {
  const { food, shelter, volunteer, servings, now, refusedIds = [] } = input;
  const trip = tripFor(food, shelter, now, volunteer);

  const checks = [
    checkServings(food, shelter, volunteer, servings),
    checkVolunteer(volunteer, refusedIds),
    checkShelter(food, shelter, trip.etaDelivery),
  ];
  for (const check of checks) if (!check.ok) return check;
  return { ok: true, trip };
}

function checkServings(
  food: Food,
  shelter: Shelter,
  volunteer: Volunteer,
  servings: number,
): Check {
  if (!Number.isInteger(servings) || servings <= 0) {
    return no("Servings must be a whole number above zero");
  }
  const limits: [number, string][] = [
    [servingsLeft(food), "servings are unassigned"],
    [mealsStillNeeded(shelter), "more meals are needed at this shelter"],
    [volunteer.maxServings, "servings fit in this vehicle"],
  ];
  for (const [limit, words] of limits) {
    if (servings > limit) return no(`Only ${limit} ${words}, not ${servings}`);
  }
  // No tiny trips, unless it is everything left for the donation or the shelter.
  const isRemainder =
    servings === servingsLeft(food) || servings === mealsStillNeeded(shelter);
  if (servings < MIN_TRIP_SERVINGS && !isRemainder) {
    return no(`A trip carries at least ${MIN_TRIP_SERVINGS} servings unless it is the last of them`);
  }
  return { ok: true };
}

export type PlannedTrip = Trip & {
  shelterId: string;
  volunteerId: string;
  servings: number;
};

/**
 * Backup planner for when the AI is unavailable. Nearest shelter first, then
 * the nearest volunteer who can carry the whole share, else the biggest vehicle.
 */
export function planByRules(
  food: Food,
  shelters: Shelter[],
  volunteers: Volunteer[],
  now: Date,
  refusedIds: string[] = [],
): { trips: PlannedTrip[]; unplaced: number } {
  const trips: PlannedTrip[] = [];
  const used = [...refusedIds];
  let left = servingsLeft(food);

  for (const { shelter, mealsStillNeeded: need } of allowedShelters(
    food,
    shelters,
    now,
  )) {
    let needed = need;
    while (left > 0 && needed > 0) {
      const share = Math.min(left, needed);
      const options = allowedVolunteers(food, shelter, volunteers, now, used);
      const choice =
        options.find((o) => o.volunteer.maxServings >= share) ??
        options.sort(
          (a, b) => b.volunteer.maxServings - a.volunteer.maxServings,
        )[0];
      if (!choice) break;

      const servings = Math.min(share, choice.volunteer.maxServings);
      trips.push({
        shelterId: shelter.shelterId,
        volunteerId: choice.volunteer.volunteerId,
        servings,
        etaPickup: choice.etaPickup,
        etaDelivery: choice.etaDelivery,
      });
      used.push(choice.volunteer.volunteerId);
      left -= servings;
      needed -= servings;
    }
  }
  return { trips, unplaced: left };
}
