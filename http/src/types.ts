import { Context } from "@microflux/core";
import { HttpLogger } from "./logger.js";
import { IncomingHttpHeaders } from "node:http";
import type { LoggerOption } from "@microflux/core";

export type HttpLoggerOption = Omit<LoggerOption, "env" | "metadata"> & {
  env?: string;
  metadata?: {
    name: string;
    version: string;
  };
};

export type HandlerResult = unknown | void | Promise<unknown>;

export type Next = () => Promise<void>;

export interface HttpRequest {
  readonly method: string;
  readonly path: string;
  query: Record<string, string>;
  params: Record<string, string>;
  readonly headers: IncomingHttpHeaders;
  body<T = unknown>(): Promise<T>;
  log: HttpLogger;
}

export interface HttpResponse {
  status(code: number): this;
  header(name: string, value: string): this;
  json(data: unknown, status?: number): void;
  text(data: string, status?: number): void;
}

export interface HttpContext extends Context {
  readonly req: HttpRequest;
  readonly res: HttpResponse;
}

export type Handler = (ctx: HttpContext) => HandlerResult;

export type Middleware = (ctx: HttpContext, next: Next) => void | Promise<void>;

export interface ServerOption {
  bodyLimit?: number;
  keepAliveTimeout?: number;
  requestTimeout?: number;
  keepAlive?: boolean;
  onError?: (error: Error, ctx: HttpContext) => void | Promise<void>;
}
