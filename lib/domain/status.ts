import type { AssignmentStatus, DonationStatus } from "./types";

const donationMoves: Record<DonationStatus, DonationStatus[]> = {
  DRAFT: ["CONFIRMED", "NEEDS_HUMAN", "EXPIRED"],
  CONFIRMED: ["PLANNING", "NEEDS_HUMAN", "EXPIRED"],
  PLANNING: ["DISPATCHED", "NEEDS_HUMAN", "EXPIRED"],
  // Back to PLANNING when a volunteer drops out.
  DISPATCHED: ["COMPLETED", "PLANNING", "NEEDS_HUMAN", "EXPIRED"],
  COMPLETED: [],
  NEEDS_HUMAN: [],
  EXPIRED: [],
};

const assignmentMoves: Record<AssignmentStatus, AssignmentStatus[]> = {
  OFFERED: ["ACCEPTED", "DECLINED", "TIMED_OUT"],
  ACCEPTED: ["PICKED_UP", "DECLINED"],
  PICKED_UP: ["DELIVERED"],
  DELIVERED: ["RECEIVED"],
  RECEIVED: [],
  DECLINED: [],
  TIMED_OUT: [],
};

/**
 * - "move": allowed, save it
 * - "same": already there (a button pressed twice), do nothing and report success
 * - "refused": not allowed
 */
export type Move = "move" | "same" | "refused";

function decide<S extends string>(moves: Record<S, S[]>, from: S, to: S): Move {
  if (from === to) return "same";
  return moves[from].includes(to) ? "move" : "refused";
}

export const moveDonation = (from: DonationStatus, to: DonationStatus) =>
  decide(donationMoves, from, to);

export const moveAssignment = (from: AssignmentStatus, to: AssignmentStatus) =>
  decide(assignmentMoves, from, to);
