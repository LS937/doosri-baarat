import { z } from "zod";
import { volunteerAction } from "@/lib/actions/volunteer";
import { getAssignmentByToken } from "@/lib/db/assignments";
import { getNow } from "@/lib/db/clock";
import { getDonation } from "@/lib/db/donations";
import { allowVisitor } from "@/lib/db/limits";
import { getShelter, getVolunteer } from "@/lib/db/places";
import { clientIp, readJson, tooMany } from "@/lib/http";

type Context = { params: Promise<{ token: string }> };

/** Everything the volunteer's page shows. The token is the only key. */
export async function GET(_request: Request, { params }: Context) {
  const { token } = await params;
  const assignment = await getAssignmentByToken(token);
  if (!assignment) return Response.json({ error: "Job not found" }, { status: 404 });

  const [donation, shelter, volunteer, now] = await Promise.all([
    getDonation(assignment.donationId),
    getShelter(assignment.shelterId),
    getVolunteer(assignment.volunteerId),
    getNow(),
  ]);
  return Response.json({
    now: now.toISOString(),
    job: {
      status: assignment.status,
      servings: assignment.servings,
      reason: assignment.reason,
      etaPickup: assignment.etaPickup,
      etaDelivery: assignment.etaDelivery,
      respondBy: assignment.respondBy,
    },
    volunteer: volunteer && { name: volunteer.name, vehicle: volunteer.vehicle },
    pickup: donation && {
      name: donation.pickupName,
      address: donation.pickupAddress,
      lat: donation.lat,
      lng: donation.lng,
      items: donation.items,
      safeUntil: donation.safeUntil,
    },
    drop: shelter && {
      name: shelter.name,
      address: shelter.address,
      lat: shelter.lat,
      lng: shelter.lng,
      isPinApproximate: shelter.isPinApproximate,
    },
  });
}

const body = z.object({
  action: z.enum(["accept", "decline", "picked_up", "delivered"]),
});

/** accept, decline, picked_up, delivered. Pressing twice does nothing extra. */
export async function POST(request: Request, { params }: Context) {
  const { token } = await params;
  const parsed = body.safeParse(await readJson(request));
  if (!parsed.success) {
    return Response.json({ error: "Unknown action" }, { status: 400 });
  }
  if (!(await allowVisitor("volunteerAction", clientIp(request)))) {
    return tooMany();
  }
  const result = await volunteerAction(token, parsed.data.action, await getNow());
  return result.ok
    ? Response.json(result)
    : Response.json({ error: result.message }, { status: result.status });
}
