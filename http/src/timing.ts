import type { ServerResponse } from "node:http";

export const requestStartTimes = new WeakMap<ServerResponse, bigint>();

export function elapsedMilliseconds(res: ServerResponse): number | undefined {
  const start = requestStartTimes.get(res);
  if (start === undefined) {
    return undefined;
  }

  return Number(process.hrtime.bigint() - start) / 1_000_000;
}
