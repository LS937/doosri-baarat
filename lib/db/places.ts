import { GetCommand, ScanCommand } from "@aws-sdk/lib-dynamodb";
import type { Shelter, Volunteer } from "@/lib/domain/types";
import { db, tables } from "./client";

// Small tables (a few dozen rows), so reading all of them is fine.

export async function listShelters() {
  const { Items = [] } = await db.send(
    new ScanCommand({ TableName: tables.shelters }),
  );
  return Items as Shelter[];
}

export async function getShelter(shelterId: string) {
  const { Item } = await db.send(
    new GetCommand({ TableName: tables.shelters, Key: { shelterId } }),
  );
  return Item as Shelter | undefined;
}

export async function listVolunteers() {
  const { Items = [] } = await db.send(
    new ScanCommand({ TableName: tables.volunteers }),
  );
  return Items as Volunteer[];
}

export async function getVolunteer(volunteerId: string) {
  const { Item } = await db.send(
    new GetCommand({ TableName: tables.volunteers, Key: { volunteerId } }),
  );
  return Item as Volunteer | undefined;
}
