// Creates the five DynamoDB tables and turns on auto-expiry (TTL) for the events
// table, which also holds the spam counters. Safe to run again.
// Run: bun infra/create-tables.ts
import {
  CreateTableCommand,
  DescribeTimeToLiveCommand,
  ResourceInUseException,
  UpdateTimeToLiveCommand,
  waitUntilTableExists,
  type CreateTableCommandInput,
} from "@aws-sdk/client-dynamodb";
import { dynamo, tables } from "../lib/db/client";

const key = (name: string, type: "HASH" | "RANGE" = "HASH") => ({
  AttributeName: name,
  KeyType: type,
});
const text = (name: string) => ({
  AttributeName: name,
  AttributeType: "S" as const,
});
const index = (name: string) => ({
  IndexName: `${name}-index`,
  KeySchema: [key(name)],
  Projection: { ProjectionType: "ALL" as const },
});

const definitions: Omit<CreateTableCommandInput, "BillingMode">[] = [
  {
    TableName: tables.donations,
    KeySchema: [key("donationId")],
    AttributeDefinitions: [text("donationId")],
  },
  {
    TableName: tables.shelters,
    KeySchema: [key("shelterId")],
    AttributeDefinitions: [text("shelterId")],
  },
  {
    TableName: tables.volunteers,
    KeySchema: [key("volunteerId")],
    AttributeDefinitions: [text("volunteerId")],
  },
  {
    TableName: tables.assignments,
    KeySchema: [key("assignmentId")],
    AttributeDefinitions: [
      text("assignmentId"),
      text("token"),
      text("donationId"),
    ],
    GlobalSecondaryIndexes: [index("token"), index("donationId")],
  },
  {
    TableName: tables.events,
    KeySchema: [key("donationId"), key("eventKey", "RANGE")],
    AttributeDefinitions: [text("donationId"), text("eventKey")],
  },
];

for (const definition of definitions) {
  try {
    // PAY_PER_REQUEST means no charge for read/write capacity while idle.
    await dynamo.send(
      new CreateTableCommand({ ...definition, BillingMode: "PAY_PER_REQUEST" }),
    );
    console.log(`Creating ${definition.TableName}`);
  } catch (error) {
    if (!(error instanceof ResourceInUseException)) throw error;
    console.log(`Already exists: ${definition.TableName}`);
  }
  await waitUntilTableExists(
    { client: dynamo, maxWaitTime: 120 },
    { TableName: definition.TableName },
  );
}
// Rows with an expiresAt time (in seconds) are deleted by DynamoDB, at no cost.
const ttl = await dynamo.send(
  new DescribeTimeToLiveCommand({ TableName: tables.events }),
);
if (ttl.TimeToLiveDescription?.TimeToLiveStatus === "DISABLED") {
  await dynamo.send(
    new UpdateTimeToLiveCommand({
      TableName: tables.events,
      TimeToLiveSpecification: { AttributeName: "expiresAt", Enabled: true },
    }),
  );
  console.log(`Auto-expiry turned on for ${tables.events}`);
}
console.log("All tables are ready.");

export {};
