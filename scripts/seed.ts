// Deletes everything in the tables and loads the demo data.
// Needs DEMO_MODE=true. Run: bun scripts/seed.ts
import { resetDemo } from "@/lib/demo/reset";
import { formatIst } from "@/lib/domain/clock";

const result = await resetDemo();
console.log(
  `Loaded ${result.shelters} shelters and ${result.volunteers} volunteers. Demo time is ${formatIst(result.demoTime)} IST.`,
);
