import { Server, IncomingMessage, ServerResponse, createServer } from 'node:http';
import { AppOptions, Handler, HttpContext } from './types';
import { CompiledRoute, compileRoute, createHttpContext } from './utils';

export class HttpServer {
  private server: Server;

  constructor(options: AppOptions) {
    this.server = createServer({
      keepAliveTimeout: options.keepAliveTimeout ?? 65000,
      requestTimeout: options.requestTimeout ?? 300000,
      keepAlive: options.keepAlive ?? false
    });

    this.server.on('error', async (err: any) => {
      if (options.onError) {
        await options.onError(err.error, err.ctx);
      } else {
        err.ctx.res.status(err.error.statusCode ?? 500).json({ error: err.error.message });
      }

      throw err.error;
    });
  }

  public get(path: string, handler: Handler): void {
    this.server.on('request', async (req: IncomingMessage, res: ServerResponse) => {
      if (req.method === 'GET') {
        const ctx: HttpContext = createHttpContext(req, res);
        const compiled: CompiledRoute = compileRoute(path);

        if (req.url === path || req.url?.startsWith(path)) { // Exact match or match with query parameters
          const queryString = req.url?.split('?')[1] ?? '';
          const queryParams = new URLSearchParams(queryString);
          ctx.req.query = Object.fromEntries(queryParams.entries());
          Object.freeze(ctx.req.query); // Make query params read-only
        } else if (compiled.regex.test(req.url ?? '')) { // Match with parameters
          const match = req.url?.match(compiled.regex);
          if (match) {
            ctx.req.params = Object.fromEntries(
              compiled.keys.map((key, index) => [
                key,
                decodeURIComponent(match[index + 1])
              ])
            );
            Object.freeze(ctx.req.params); // Make params read-only
          }
        } else {
          this.server.emit('error', {
            ctx,
            error: new Error(`No route found for ${req.method} ${req.url}`)
          });
        }

        try {
          await handler(ctx);
        } catch (error: Error | unknown) {
          this.server.emit('error', {
            ctx,
            error: error as Error
          });
        }
      }
    });
  }

  public listen(port: number, callback?: () => void): void {
    this.server.listen(port, callback);
  }
}

const httpServer = new HttpServer({
  bodyLimit: 1048576, // 1 MB
});

httpServer.get('/users/:userId/orders/:orderId', async (ctx: HttpContext) => {
  const { userId, orderId } = ctx.req.params;
  ctx.res.json({ message: `User ID: ${userId}, Order ID: ${orderId}` });
});

httpServer.listen(3000, () => {
  console.log('Server is running on http://localhost:3000');
});
