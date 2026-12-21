import { manifest } from "./src/format.ts";
import { z } from "zod";
import { eventSchema } from "./src/core.ts";
import { writeFileSync } from "node:fs";
writeFileSync(
  "specifications/event.schema.json",
  JSON.stringify(z.toJSONSchema(eventSchema), null, 2) + "\n",
);

writeFileSync(
  "specifications/manifest.schema.json",
  JSON.stringify(z.toJSONSchema(manifest), null, 2) + "\n",
);
