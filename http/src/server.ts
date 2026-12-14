import { Server, IncomingMessage, ServerResponse, createServer } from 'node:http';
import { AppOptions, Handler, HttpContext, Middleware, Next } from './types';
import { CompiledRoute, compileRoute, createHttpContext } from './utils';

export class HttpServer {
  private server: Server;
  private options: AppOptions;
  private routes: Array<{
    method: string;
    compiled: CompiledRoute;
    handler: Handler;
  }> = [];
  private middlewares: Array<{
    path: string;
    compiled: CompiledRoute;
    handler: Middleware;
  }> = [];

  constructor(options: AppOptions) {
    this.options = options;
    this.server = createServer({
      keepAliveTimeout: options.keepAliveTimeout ?? 65000,
      requestTimeout: options.requestTimeout ?? 300000,
      keepAlive: options.keepAlive ?? false
    });

    this.server.on('clientError', (err: Error, socket) => {
      console.error('Client error:', err);
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    });

    this.server.on('error', (error: Error) => {
      console.error(error);
    });

    this.server.on('request', async (req: IncomingMessage, res: ServerResponse) => {
      const url = new URL(req.url ?? '/', 'http://localhost');

      const route = this.routes.find((candidate) =>
        candidate.method === req.method &&
        candidate.compiled.regex.test(url.pathname)
      );

      if (!route) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: `No route found for ${req.method} ${req.url}` }));
        return;
      }

      const match = url.pathname.match(route.compiled.regex);
      if (!match) return;

      const ctx = createHttpContext(req, res);
      ctx.req.query = Object.fromEntries(url.searchParams);
      Object.freeze(ctx.req.query);

      if (route.compiled.keys.length) {
        ctx.req.params = Object.fromEntries(
          route.compiled.keys.map((key, index) => [
            key,
            decodeURIComponent(match[index + 1])
          ])
        );
        Object.freeze(ctx.req.params);
      }

      const contentLength: Number = parseInt(req.headers['content-length'] || '0', 10);
      const MAX_PAYLOAD_SIZE: Number = this.options.bodyLimit || 2097152

      if (contentLength > MAX_PAYLOAD_SIZE) {
        res.writeHead(413, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Payload Too Large' }));
      }

      let rawBody: string = '';
      ctx.req.body = async <T = unknown>(): Promise<T> => {
        return new Promise((resolve, reject) => {
          if (rawBody) {
            resolve(JSON.parse(rawBody));
            return;
          }

          let receivedBytes: Number = 0;
          const chunks: Uint8Array<ArrayBufferLike>[] = [];
          let exceeded: boolean = false;

          req.on('data', (chunk) => {
            receivedBytes += chunk.length;

            if (receivedBytes > MAX_PAYLOAD_SIZE) {
              exceeded = true;
              res.writeHead(413, {
                'Content-Type': 'application/json',
                'Connection': 'close' // Signal client to stop sending
              });
              res.end(JSON.stringify({ error: 'Payload Too Large' }));

              // Stop reading and destroy the underlying socket to free memory
              req.destroy();
              return;
            }

            chunks.push(chunk);
          });

          req.on('end', () => {
            if (exceeded) return;

            try {
              rawBody = Buffer.concat(chunks).toString('utf8');
              resolve(rawBody as T);
            } catch (error: unknown) {
              reject(error as T);
            }
          });
        });
      }

      const matching = this.middlewares.filter(({
        path,
        compiled
      }) => path === '/' || compiled.regex.test(url.pathname));

      const dispatch = async (index: number): Promise<void> => {
        if (index === matching.length) {
          if (route) {
            try {
              await route.handler(ctx);
            } catch (error: Error | unknown) {
              await this.handleError(error as Error, ctx);
            }
          } else {
            ctx.res.status(404).json({
              error: `No route found for ${req.method} ${req.url}`
            });
          }
          return;
        }

        await matching[index].handler(ctx, () => dispatch(index + 1));
      };

      await dispatch(0);
    });
  }

  private async handleError(error: Error, ctx: HttpContext): Promise<void> {
    console.error(error);
    if (this.options.onError) {
      await this.options.onError(error, ctx);
    } else {
      ctx.res.status(500).json({ error: 'Internal Server Error' });
    }
  }

  private registerRoute(method: string, path: string, handler: Handler): void {
    this.routes.push({
      method,
      compiled: compileRoute(path),
      handler
    });
  }

  public use(path: string, handler: Middleware): void {
    this.middlewares.push({ path, compiled: compileRoute(path), handler });
  }

  public get(path: string, handler: Handler): void {
    this.registerRoute('GET', path, handler);
  }

  public post(path: string, handler: Handler): void {
    this.registerRoute('POST', path, handler);
  }

  public put(path: string, handler: Handler): void {
    this.registerRoute('PUT', path, handler);
  }

  public delete(path: string, handler: Handler): void {
    this.registerRoute('DELETE', path, handler);
  }

  public listen(port: number, callback?: () => void): void {
    this.server.listen(port, callback);
  }
}
