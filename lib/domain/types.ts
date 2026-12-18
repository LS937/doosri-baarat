/** ISO string in UTC. Shown to people in IST. */
export type IsoTime = string;

export type Point = { lat: number; lng: number };

/** A rule either passes, or says why not in words the agent can act on. */
export type Check = { ok: true } | { ok: false; reason: string };

export type DonationStatus =
  | "DRAFT"
  | "CONFIRMED"
  | "PLANNING"
  | "DISPATCHED"
  | "COMPLETED"
  | "NEEDS_HUMAN"
  | "EXPIRED";

export type AssignmentStatus =
  | "OFFERED"
  | "ACCEPTED"
  | "PICKED_UP"
  | "DELIVERED"
  | "RECEIVED"
  | "DECLINED"
  | "TIMED_OUT";

export type Donation = Point & {
  donationId: string;
  rawMessage: string;
  items: string[];
  isVeg: boolean;
  servings: number;
  servingsAssigned: number;
  pickupName: string;
  pickupAddress: string;
  cookedAt: IsoTime;
  readyAt: IsoTime;
  keptHot: boolean;
  safeUntil: IsoTime;
  status: DonationStatus;
  runLockUntil?: IsoTime;
  replanCount: number;
  createdAt: IsoTime;
  updatedAt: IsoTime;
};

export type Shelter = Point & {
  shelterId: string;
  name: string;
  area: string;
  address: string;
  mealsNeeded: number;
  mealsReserved: number;
  acceptsUntil: IsoTime;
  vegOnly: boolean;
  token: string;
  isDemoData: boolean;
  /** True when the pin is only the middle of the sector, not the landmark. */
  isPinApproximate: boolean;
};

export type Vehicle = "scooter" | "car" | "van";

export type Volunteer = Point & {
  volunteerId: string;
  name: string;
  area: string;
  vehicle: Vehicle;
  maxServings: number;
  available: boolean;
  currentAssignmentId?: string;
  isDemoData: boolean;
};

export type Assignment = {
  assignmentId: string;
  donationId: string;
  shelterId: string;
  volunteerId: string;
  servings: number;
  status: AssignmentStatus;
  /** Why this trip, in at most 20 words, for the volunteer. */
  reason: string;
  token: string;
  etaPickup: IsoTime;
  etaDelivery: IsoTime;
  respondBy: IsoTime;
  acceptedAt?: IsoTime;
  pickedUpAt?: IsoTime;
  deliveredAt?: IsoTime;
  receivedAt?: IsoTime;
  servingsReceived?: number;
};
