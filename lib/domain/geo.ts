import { addMinutes } from "./clock";
import { AVERAGE_SPEED_KMH, LOADING_MINUTES, ROAD_FACTOR } from "./config";
import type { Point } from "./types";

const EARTH_RADIUS_KM = 6371;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

/** Distance "as the crow flies" (haversine formula). */
export function straightLineKm(a: Point, b: Point): number {
  const dLat = radians(b.lat - a.lat);
  const dLng = radians(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const roadKm = (a: Point, b: Point) =>
  straightLineKm(a, b) * ROAD_FACTOR;

/** Estimated, not a real road time. */
export const driveMinutes = (a: Point, b: Point) =>
  (roadKm(a, b) / AVERAGE_SPEED_KMH) * 60;

export type Trip = { etaPickup: Date; etaDelivery: Date };

export function estimateTrip(input: {
  /** Leave out to get the earliest possible trip, with a driver already at the pickup. */
  from?: Point;
  pickup: Point;
  shelter: Point;
  readyAt: Date;
  now: Date;
}): Trip {
  const { from, pickup, shelter, readyAt, now } = input;
  const arrival = from ? addMinutes(now, driveMinutes(from, pickup)) : now;
  const etaPickup = arrival > readyAt ? arrival : readyAt;
  const etaDelivery = addMinutes(
    etaPickup,
    LOADING_MINUTES + driveMinutes(pickup, shelter),
  );
  return { etaPickup, etaDelivery };
}
