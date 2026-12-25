import type { Middleware } from "@microflux/http";

export const requestContextMiddleware: Middleware = async (ctx, next) => {
  ctx.res.header("X-Service", "http-template");
  ctx.req.log.info(
    {
      method: ctx.req.method,
      path: ctx.req.path,
    },
    "request started",
  );
  await next();
};
