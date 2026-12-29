import type { ChildProcessWithoutNullStreams } from "node:child_process";
import { createInterface } from "node:readline";

export function readyPort(
  child: ChildProcessWithoutNullStreams,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const lines = createInterface({ input: child.stdout });
    const timer = setTimeout(
      () => fail("Test server readiness timeout"),
      12000,
    );
    const onError = () => fail("Test server failed to start");
    const onExit = (code: number | null) =>
      fail("Test server exited before readiness (" + code + ")");
    function cleanup() {
      clearTimeout(timer);
      lines.close();
      child.off("error", onError);
      child.off("exit", onExit);
    }
    function fail(message: string) {
      cleanup();
      child.kill();
      reject(new Error(message));
    }
    child.once("error", onError);
    child.once("exit", onExit);
    lines.on("line", (line) => {
      const match = /^OpenAudit server ready (\d+)$/.exec(line);
      if (!match || Number(match[1]) < 1 || Number(match[1]) > 65535)
        return fail("Unexpected test server readiness message");
      cleanup();
      resolve(Number(match[1]));
    });
  });
}
