import { snapshot, verifyCopy } from "./archive";
import type { Event } from "./core";
self.onmessage = async ({
  data,
}: {
  data: { events: Event[]; verified: boolean };
}) => {
  try {
    const result = data.verified
      ? await verifyCopy(data.events)
      : await snapshot(data.events);
    self.postMessage({ result }, { transfer: [result.buffer] });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
