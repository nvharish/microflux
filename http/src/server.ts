import {
  Server,
  IncomingMessage,
  ServerResponse,
  createServer,
} from "node:http";
import { LoggerOption } from "@microflux/core";
import {
  ServerOption,
  Handler,
  HttpContext,
  Middleware,
  Next,
  HttpLoggerOption,
} from "./types.js";
import {
  CompiledRoute,
  compileRoute,
  createHttpContext,
  readRequestBody,
} from "./utils.js";
import { resolveLoggerOptions } from "./metadata.js";
import { requestStartTimes } from "./timing.js";

export class HttpServer {
  private server: Server;
  private options: ServerOption;
  private routes: Array<{
    method: string;
    path: string;
    compiled: CompiledRoute;
    handler: Handler;
  }> = [];
  private middlewares: Array<{
    path: string;
    compiled: CompiledRoute;
    handler: Middleware;
  }> = [];
  private loggerOptions: LoggerOption;

  constructor(serverOptions?: ServerOption, loggerOptions?: HttpLoggerOption) {
    this.options = serverOptions ?? {};
    this.loggerOptions = resolveLoggerOptions(loggerOptions);
    if (
      this.options.bodyLimit !== undefined &&
      this.options.bodyLimit < 0
    ) {
      throw new Error("bodyLimit cannot be negative");
    }
    this.routes.push({
      method: "GET",
      path: "/health",
      compiled: compileRoute("/health"),
      handler: (ctx) => ctx.res.json({ status: "ok" }),
    });

    this.server = createServer({
      keepAliveTimeout: this.options.keepAliveTimeout ?? 65000,
      requestTimeout: this.options.requestTimeout ?? 300000,
    });
    this.server.on("clientError", (error: Error, socket) => {
      const isTimeout =
        "code" in error && error.code === "ERR_HTTP_REQUEST_TIMEOUT";
      const status = isTimeout
        ? "408 Request Timeout"
        : "400 Bad Request";
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\n\r\n`);
    });

    this.server.on("error", () => { });

    this.server.on("request", (req, res) => {
      requestStartTimes.set(res, process.hrtime.bigint());
      void this.handleRequest(req, res, this.loggerOptions);
    });
  }

  private async handleRequest(
    req: IncomingMessage,
    res: ServerResponse,
    loggerOptions?: LoggerOption,
  ): Promise<void> {
    let ctx: HttpContext | undefined;
    try {
      let url: URL;
      try {
        url = new URL(
          req.url ?? "/",
          `http://${req.headers.host ?? "localhost"}`,
        );
      } catch {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Bad Request" }));
        return;
      }

      const requestContext = createHttpContext(req, res, loggerOptions);
      ctx = requestContext;
      let routeMatch: RegExpExecArray | null = null;
      const route = this.routes.find((candidate) => {
        if (candidate.method !== req.method) return false;
        routeMatch = candidate.compiled.regex.exec(url.pathname);
        return routeMatch !== null;
      });

      if (!route) {
        requestContext.res.status(404).json({
          error: `No route found for ${req.method} ${req.url}`,
        });
        return;
      }

      const match = routeMatch;
      if (!match) return;

      requestContext.req.query = Object.fromEntries(url.searchParams);
      Object.freeze(requestContext.req.query);

      if (route.compiled.keys.length) {
        try {
          requestContext.req.params = Object.fromEntries(
            route.compiled.keys.map((key, index) => [
              key,
              decodeURIComponent(match[index + 1]),
            ]),
          );
        } catch {
          requestContext.res
            .status(400)
            .json({ error: "Malformed route parameter" });
          return;
        }
        Object.freeze(requestContext.req.params);
      }

      const bodyLimit = this.options.bodyLimit ?? 2097152;
      const contentLength = Number(req.headers["content-length"] ?? 0);
      if (Number.isFinite(contentLength) && contentLength > bodyLimit) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Payload Too Large" }));
        return;
      }

      let bodyPromise: Promise<unknown> | undefined;
      requestContext.req.body = async <T = unknown>(): Promise<T> => {
        if (!bodyPromise) {
          bodyPromise = readRequestBody(req, res, bodyLimit);
        }
        return bodyPromise as Promise<T>;
      };

      const matching = this.middlewares.filter(
        ({ path, compiled }) =>
          path === "/" ||
          url.pathname === path ||
          url.pathname.startsWith(`${path}/`) ||
          compiled.regex.test(url.pathname),
      );

      const dispatch = async (index: number): Promise<void> => {
        if (index === matching.length) {
          await route.handler(requestContext);
          return;
        }
        const next: Next = () => dispatch(index + 1);
        await matching[index].handler(requestContext, next);
      };

      await dispatch(0);
    } catch (error) {
      ctx ??= createHttpContext(req, res, loggerOptions);
      await this.handleError(error, ctx, res);
    }
  }

  private async handleError(
    error: unknown,
    ctx: HttpContext,
    res: ServerResponse,
  ): Promise<void> {
    if (res.headersSent || res.writableEnded) return;
    if (this.options.onError) {
      await this.options.onError(
        error instanceof Error ? error : new Error(String(error)),
        ctx,
      );
    } else {
      ctx.res.status(500).json({ error: "Internal Server Error" });
    }
  }

  private registerRoute(
    method: string,
    path: string,
    handler: Handler,
  ): void {
    this.routes.push({
      method,
      path,
      compiled: compileRoute(path),
      handler,
    });
  }

  public use(path: string, handler: Middleware): void;
  public use(handler: Middleware): void;
  public use(
    pathOrHandler: string | Middleware,
    maybeHandler?: Middleware,
  ): void {
    if (typeof pathOrHandler === "string") {
      this.middlewares.push({
        path: pathOrHandler,
        compiled: compileRoute(pathOrHandler),
        handler: maybeHandler!,
      });
    } else {
      this.middlewares.push({
        path: "/",
        compiled: compileRoute("/"),
        handler: pathOrHandler,
      });
    }
  }

  public get(path: string, handler: Handler): void {
    if (path === "/health") {
      this.routes = this.routes.filter(
        (route) => route.method !== "GET" || route.path !== "/health",
      );
    }
    this.registerRoute("GET", path, handler);
  }
  public post(path: string, handler: Handler): void {
    this.registerRoute("POST", path, handler);
  }
  public put(path: string, handler: Handler): void {
    this.registerRoute("PUT", path, handler);
  }
  public patch(path: string, handler: Handler): void {
    this.registerRoute("PATCH", path, handler);
  }
  public delete(path: string, handler: Handler): void {
    this.registerRoute("DELETE", path, handler);
  }

  public listen(callback?: () => void): Server;
  public listen(port: number, callback?: () => void): Server;
  public listen(port: number, host: string, callback?: () => void): Server;
  public listen(
    portOrCallback: number | (() => void) = 3000,
    hostOrCallback: string | (() => void) = "0.0.0.0",
    callback?: () => void,
  ): Server {
    if (typeof portOrCallback === "function") {
      return this.server.listen(3000, "0.0.0.0", portOrCallback);
    }

    if (typeof hostOrCallback === "function") {
      return this.server.listen(portOrCallback, "0.0.0.0", hostOrCallback);
    }

    return this.server.listen(portOrCallback, hostOrCallback, callback);
  }

  public close(callback?: (error?: Error) => void): Server {
    return this.server.close(callback);
  }
}
