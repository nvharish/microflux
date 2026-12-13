import { Server, IncomingMessage, ServerResponse, createServer } from 'node:http';
import { AppOptions, Handler, HttpContext } from './types';
import { CompiledRoute, compileRoute, createHttpContext } from './utils';

export class HttpServer {
  private server: Server;
  private options: AppOptions;
  private routes: Array<{
    method: string;
    compiled: CompiledRoute;
    handler: Handler;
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

        const rawBody = Buffer.concat(chunks).toString('utf8');
      });

      try {
        await route.handler(ctx);
      } catch (error: Error | unknown) {
        await this.handleError(error as Error, ctx);
      }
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

const httpServer = new HttpServer({
  bodyLimit: 1048576, // 1 MB
});

httpServer.get('/users/:userId/orders/:orderId', async (ctx: HttpContext) => {
  const { userId, orderId } = ctx.req.params;
  //throw new Error('Simulated error for testing error handling'); // Simulate an error
  console.log(ctx.req.query); // Log the query parameters
  ctx.res.json({ message: `User ID: ${userId}, Order ID: ${orderId}` });
});

httpServer.get('/users', async (ctx: HttpContext) => {
  //throw new Error('Simulated error for testing error handling'); // Simulate an error
  console.log(ctx.req.query); // Log the query parameters
  ctx.res.json({ message: 'Fetching users...' });
});

httpServer.listen(3000, () => {
  console.log('Server is running on http://localhost:3000');
});
