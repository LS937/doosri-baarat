import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient } from "@aws-sdk/lib-dynamodb";

const prefix = process.env.TABLE_PREFIX ?? "db_";

export const tables = {
  donations: `${prefix}donations`,
  shelters: `${prefix}shelters`,
  volunteers: `${prefix}volunteers`,
  assignments: `${prefix}assignments`,
  events: `${prefix}events`,
} as const;

// Credentials come from the AWS CLI login locally and from the IAM role on Amplify.
export const dynamo = new DynamoDBClient({
  region: process.env.APP_REGION ?? "ap-south-1",
});

export const db = DynamoDBDocumentClient.from(dynamo, {
  marshallOptions: { removeUndefinedValues: true },
});

/** A conditional write was refused because its rule no longer held. */
export const isConditionFailed = (error: unknown) =>
  error instanceof Error && error.name === "ConditionalCheckFailedException";
