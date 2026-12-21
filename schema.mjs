import { z } from "zod";
import { eventSchema } from "./src/core.ts";
import { writeFileSync } from "node:fs";
writeFileSync(
  "specifications/event.schema.json",
  JSON.stringify(z.toJSONSchema(eventSchema), null, 2) + "\n",
);
