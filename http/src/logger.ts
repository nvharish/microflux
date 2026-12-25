import { Logger, LoggerOption } from "@microflux/core";
import { randomUUID } from "node:crypto";
import { IncomingMessage, ServerResponse } from "node:http";
import * as pinoHttpModule from "pino-http";
import { HttpLogger as PinoHttpLogger } from "pino-http";
import { elapsedMilliseconds } from "./timing.js";

function formatResponseTime(res: ServerResponse): string {
  const elapsed = elapsedMilliseconds(res);
  if (elapsed !== undefined) {
    const formatted = elapsed
      .toFixed(3)
      .replace(/(\.\d*?[1-9])0+$/, "$1")
      .replace(/\.0+$/, "");
    return `${formatted}ms`;
  }
  return "0ms";
}

export class HttpLogger extends Logger {
  private httpLogger: PinoHttpLogger;

  constructor(
    options: LoggerOption,
    req: IncomingMessage,
    res: ServerResponse,
  ) {
    const httpOptions: LoggerOption = {
      ...options,
      redact: [
        ...new Set([
          "authorization",
          "req.headers.authorization",
          "req.headers.cookie",
          "req.headers.set-cookie",
          ...(options.redact ?? []),
        ]),
      ],
    };

    super(httpOptions);

    const createPinoHttp = pinoHttpModule.default as unknown as (
      options: Record<string, unknown>,
    ) => PinoHttpLogger;

    this.httpLogger = createPinoHttp({
      logger: this.logger,
      quietReqLogger: true,
      serializers: {
        req(req: Record<string, unknown>) {
          return {
            id: req.id,
            method: req.method,
            url: req.url,
            remoteAddress: req.remoteAddress,
            remotePort: req.remotePort,
          };
        },
        res(res: Record<string, unknown>) {
          return {
            statusCode: res.statusCode,
          };
        },
      },
      customSuccessObject(
        _req: IncomingMessage,
        res: ServerResponse,
        logObject: Record<string, unknown>,
      ) {
        logObject.responseTime = formatResponseTime(res);
        return logObject;
      },
      customErrorObject(
        _req: IncomingMessage,
        res: ServerResponse,
        _error: Error,
        logObject: Record<string, unknown>,
      ) {
        logObject.responseTime = formatResponseTime(res);
        return logObject;
      },
      genReqId(req: IncomingMessage, res: ServerResponse) {
        const existingID = req.headers["x-request-id"];
        if (existingID)
          return Array.isArray(existingID)
            ? existingID[0]
            : existingID;
        const id = randomUUID();
        res.setHeader("X-Request-Id", id);
        return id;
      },
      customLogLevel(
        _req: IncomingMessage,
        res: ServerResponse,
        err?: Error,
      ) {
        if (res.statusCode >= 400 && res.statusCode < 500)
          return "warn";
        if (res.statusCode >= 500 || err) return "error";
        if (res.statusCode >= 300 && res.statusCode < 400)
          return "silent";
        return "info";
      },
    });

    this.httpLogger(req, res);
    if (req.log) this.logger = req.log;
  }
}
