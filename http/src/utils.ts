import { IncomingMessage, ServerResponse } from "node:http";
import { HttpContext, HttpLoggerOption } from "./types.js";
import { HttpLogger } from "./logger.js";
import { LoggerOption } from "@microflux/core";
import { resolveLoggerOptions } from "./metadata.js";

export type CompiledRoute = {
  regex: RegExp;
  keys: string[];
};

export function readRequestBody(
  req: IncomingMessage,
  res: ServerResponse,
  bodyLimit: number,
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const chunks: Uint8Array[] = [];
    let receivedBytes = 0;
    let settled = false;

    const cleanup = () => {
      req.off("data", onData);
      req.off("end", onEnd);
      req.off("error", onError);
      req.off("aborted", onAborted);
    };
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(error);
    };
    const onError = (error: Error) => fail(error);
    const onAborted = () => fail(new Error("Request aborted"));
    const onData = (chunk: Uint8Array) => {
      receivedBytes += chunk.length;
      if (receivedBytes <= bodyLimit) {
        chunks.push(chunk);
        return;
      }

      settled = true;
      cleanup();
      res.writeHead(413, {
        "Content-Type": "application/json",
        Connection: "close",
      });
      res.end(JSON.stringify({ error: "Payload Too Large" }));
      req.destroy();
      reject(new Error("Payload Too Large"));
    };
    const onEnd = () => {
      if (settled) return;
      settled = true;
      cleanup();
      const raw = Buffer.concat(chunks).toString("utf8");
      if (!req.headers["content-type"]?.includes("application/json")) {
        resolve(raw);
        return;
      }

      try {
        resolve(raw ? JSON.parse(raw) : undefined);
      } catch (error) {
        reject(error);
      }
    };

    req.on("data", onData);
    req.on("end", onEnd);
    req.on("error", onError);
    req.on("aborted", onAborted);
  });
}

export function compileRoute(path: string): CompiledRoute {
  const keys: string[] = [];
  const segments = path.split("/").slice(1);
  const escaped = segments
    .map((segment) => {
      const parameter = /^:([A-Za-z0-9]+)$/.exec(segment);
      if (parameter) {
        keys.push(parameter[1]);
        return "/([^/]+)";
      }

      return `/${segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`;
    })
    .join("");

  return {
    regex: new RegExp(`^${escaped}$`),
    keys,
  };
}

export function createHttpContext(
  req: IncomingMessage,
  res: ServerResponse,
  loggerOptions?: HttpLoggerOption,
): HttpContext {
  const options: LoggerOption = resolveLoggerOptions(loggerOptions);
  const log = new HttpLogger(options, req, res);

  const response: HttpContext["res"] = {
    status: (code: number) => {
      res.statusCode = code;
      return response;
    },
    header: (name: string, value: string) => {
      res.setHeader(name, value);
      return response;
    },
    json: (data: unknown, status?: number) => {
      if (status) {
        res.statusCode = status;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(data));
    },
    text: (data: string, status?: number) => {
      if (status) {
        res.statusCode = status;
      }
      res.setHeader("Content-Type", "text/plain");
      res.end(data);
    },
  };

  return {
    req: {
      method: req.method ?? "",
      path: req.url ?? "",
      query: {},
      params: {},
      body: async <T = unknown>(): Promise<T> =>
        undefined as unknown as T,
      headers: req.headers,
      log,
    },
    res: response,
  };
}
