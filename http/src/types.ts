// import { Context } from '@nexa/core';

export type HandlerResult =
  | unknown
  | void
  | Promise<unknown>;

export type Next = () => Promise<void>;

export interface HttpRequest {
  readonly method: string;
  readonly path: string;
  query: Record<string, string>;
  params: Record<string, string>;
  readonly headers: Record<string, string>;

  body?<T = unknown>(): Promise<T>;
}

export interface HttpResponse {
  status(code: number): this;
  header(name: string, value: string): this;
  json(data: unknown, status?: number): void;
  text(data: string, status?: number): void;
}

export interface HttpContext { //extends Context {
  readonly req: HttpRequest;
  readonly res: HttpResponse;
}

export type Handler = (
  ctx: HttpContext
) => HandlerResult;

export type Middleware = (
  ctx: HttpContext,
  next: Next
) => void | Promise<void>;

export interface RouteDefinition {
  method: string;
  path: string;
  handler: Handler;
}

export interface AppOptions {
  bodyLimit?: number;
  keepAliveTimeout?: number;
  requestTimeout?: number;
  keepAlive?: boolean;
  onError?: (
    error: Error,
    ctx: HttpContext
  ) => void | Promise<void>;
}
