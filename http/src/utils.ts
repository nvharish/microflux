import { IncomingMessage, ServerResponse } from "http";
import { HttpContext } from "./types";

export type CompiledRoute = {
  regex: RegExp;
  keys: string[];
};

export function compileRoute(path: string): CompiledRoute {
  const keys: string[] = [];
  const segments = path.split('/').slice(1);
  const escaped = segments.map((segment) => {
    const parameter = /^:([A-Za-z0-9]+)$/.exec(segment);
    if (parameter) {
      keys.push(parameter[1]);
      return '/([^/]+)';
    }

    return `/${segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`;
  }).join('');

  return {
    regex: new RegExp(`^${escaped}$`),
    keys
  };
}

export function createHttpContext(req: IncomingMessage, res: ServerResponse): HttpContext {
  const response: HttpContext['res'] = {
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
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(data));
    },
    text: (data: string, status?: number) => {
      if (status) {
        res.statusCode = status;
      }
      res.setHeader('Content-Type', 'text/plain');
      res.end(data);
    }
  }

  return {
    req: {
      method: req.method ?? '',
      path: req.url ?? '',
      query: {},
      params: {},
      body: async <T = unknown>(): Promise<T> => undefined as unknown as T,
      headers: req.headers as Record<string, string>,
    },
    res: response
  }
}
