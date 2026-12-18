import { openai } from "@ai-sdk/openai";

// export const modelId = process.env.OPENAI_MODEL ?? "gpt-4o-mini";
export const modelId = "gpt-4o-mini";

// Reads OPENAI_API_KEY from the environment.
export const model = openai(modelId);
