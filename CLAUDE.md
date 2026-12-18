@AGENTS.md

# Doosri Baraat

AI night coordinator that moves leftover wedding food to Chandigarh night shelters inside a food-safety window. Solo entry for Winter Hacks (WeMakeDevs x AWS). Full plan: `PLAN.md`. Read the relevant section before starting a phase.

## Rules

1. The build window is 17 Dec 2026, 8:00 AM IST to 20 Dec, midnight IST. Only new code. Never backdate or rewrite commit history.
2. Build in the order of `PLAN.md` Section 13. Finish and test one phase before the next. Commit after every working step.
3. Every MUST before any SHOULD, every SHOULD before any COULD.
4. Never write AI SDK code from memory. Read `node_modules/ai/docs/` and `node_modules/@ai-sdk/openai/docs/` first. The installed version wins over the plan.
5. Safety rules, time limits, distance and quantity maths live in plain TypeScript, never in the prompt. The model chooses; the code checks.
6. Never commit secrets. `.env.local` stays ignored; keep `.env.example` up to date. No AWS access keys in Amplify environment variables.
7. Label demo data as demo data in the UI and README. Never present made-up numbers as real.
8. Ask before creating any AWS resource that costs money while idle, and before adding a feature that is not in the plan.
9. Use Bun for everything. Never npm or pnpm in the repo.
10. Explain things in simple language. The owner knows Next.js, TypeScript, Python and MongoDB; DynamoDB and the AI SDK are new to them.
11. Server code reads time from `lib/domain/clock.ts`, never directly from `Date.now()`. Routes call `getNow()` from `lib/db/clock.ts`, which handles demo time.
12. No UI work without the owner's design. Tell them before starting any screen, then wait for the design they supply. Do not design or build screens on your own.

## Commands

```bash
bun install
bun run dev
bun run lint
bun run typecheck
bun run test       # Vitest (not `bun test`)
bun run build
bun scripts/seed.ts   # wipes all tables, loads demo data (needs DEMO_MODE=true)
bun scripts/check-race.ts    # two bookings of one volunteer; never two winners (no OpenAI)
bun scripts/check-flood.ts <url>   # spam limits; start the server with AI_CALLS_PER_DAY=11 (about 11 small OpenAI calls)
bun scripts/check-intake.ts  # 22 tricky messages through the real model (uses OpenAI credit)
bun scripts/try-flow.ts <url> # full demo story (uses OpenAI credit; AI_MODE=fallback to avoid it)
```

Deploy (Amplify Gen 3, app `doosri-baraat`, ap-south-1). Read the `aws-amplify` skill first:

```bash
aws amplifygen3 deploy --env preview       # uploads the working folder
aws amplifygen3 deploy --env production    # only after the owner says yes
aws amplifygen3 var set KEY --secret --env preview   # value on stdin; applies on next deploy
aws amplifygen3 logs get --env preview
```

- The app runs in `full` permission mode with the narrow roles from `infra/create-roles.ts`. A new AWS service needs its permission added there.
- `GET /api/internal/health` with header `x-internal-secret` checks DynamoDB and OpenAI.
- GitHub is not connected to Amplify yet, so a push does not deploy.

## Structure

The app lives at the repo root. There is no `src/` folder, so drop the `src/` prefix from paths in `PLAN.md`. Import with `@/`.

Exists now:

- `app/` pages and API routes
- `components/ui/` shadcn components (Base UI)
- `hooks/`, `lib/utils.ts`
- `lib/domain/` safety, geo, matching, status, clock, types, config (all assumptions)
- `lib/demo/` seed data and reset
- `lib/db/` client, clock
- `lib/ai/model.ts`
- `infra/` table and IAM role scripts, `scripts/seed.ts`, `tests/`

Planned:

- `lib/ai/` intake, dispatcher, tools, prompts
- `lib/db/` one file per table
- `lib/notify/` SMS
- `infra/` tick Lambda
