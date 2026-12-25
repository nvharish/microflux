import type { HttpContext } from "@microflux/http";

export function errorHandler(error: Error, ctx: HttpContext): void {
  ctx.req.log.error({ err: error }, "Unhandled application error");
  ctx.res.status(500).json({ error: "Internal Server Error" });
}
