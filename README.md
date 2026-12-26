# Microflux

Microflux is a small TypeScript framework for building HTTP microservices on Node.js. It uses the native Node HTTP server and provides routing, middleware, request context, JSON/text responses, structured logging, and lifecycle configuration.

> Microflux is in early development (0.0.x). APIs may change.

## Packages

| Package | Description |
| --- | --- |
| [`@microflux/core`](./core) | Shared types and Pino-based logging utilities |
| [`@microflux/http`](./http) | Native HTTP server, routing, middleware, request/response context |
| [`@microflux/cli`](./cli) | CLI for scaffolding Microflux HTTP services |
| [`http-template`](./cli/templates/http) | Starter HTTP service demonstrating application structure |

## Requirements

- Node.js 20 or newer
- TypeScript (recommended)

## Installation

Install the HTTP package from npm:

```sh
npm install @microflux/http
```

`@microflux/core` is installed automatically as a dependency.

## Quick start

Create a new HTTP service with the CLI:

```sh
npx @microflux/cli create users-service
cd users-service
npm install
npm run dev
```

Or use the HTTP package directly:

```ts
import { HttpServer } from "@microflux/http";

const server = new HttpServer();

server.get("/users/:id", (ctx) => {
  ctx.res.json({
    id: ctx.req.params.id,
    name: "Ada",
  });
});

server.listen(3000, "0.0.0.0", () => {
  console.log("Listening on http://localhost:3000");
});
```

Run the TypeScript entry point with your preferred runner, then try:

```sh
curl http://localhost:3000/users/1
curl http://localhost:3000/health
```

`GET /health` is provided by default and returns:

```json
{"status":"ok"}
```

Registering `GET /health` on the server replaces the default health route.

## Routing

Supported methods are `GET`, `POST`, `PUT`, `PATCH`, and `DELETE`.

```ts
server.get("/users", (ctx) => {
  ctx.res.json([{ id: "1", name: "Ada" }]);
});

server.post("/users", async (ctx) => {
  const body = await ctx.req.body<{ name: string }>();
  ctx.res.status(201).json({ name: body.name });
});

server.get("/users/:id", (ctx) => {
  ctx.res.json({
    id: ctx.req.params.id,
  });
});
```

Route parameters are available on `ctx.req.params`. Query-string values are available on `ctx.req.query`.

## Request body

`ctx.req.body()` reads the request body once and caches the returned promise. JSON request bodies are parsed when the `Content-Type` header includes `application/json`; for other content types, the body is returned as text.

```ts
server.post("/users", async (ctx) => {
  const body = await ctx.req.body<{ name?: string }>();

  if (!body?.name) {
    ctx.res.status(400).json({ error: "name is required" });
    return;
  }

  ctx.res.status(201).json({ name: body.name });
});
```

The default body limit is 2 MiB. Configure another limit in bytes with `bodyLimit`.

## Middleware

Middleware can apply to all routes or to a path prefix.

```ts
server.use(async (ctx, next) => {
  ctx.res.header("X-Service", "users");
  await next();
});

server.use("/users", async (ctx, next) => {
  ctx.req.log.info({ path: ctx.req.path }, "request started");
  await next();
});
```

Middleware registered before routes is applied first. Call `next()` to continue to the next middleware or route handler.

## Responses

Use `ctx.res` to set status and headers, and send JSON or text:

```ts
server.get("/message", (ctx) => {
  ctx.res
    .header("Cache-Control", "no-store")
    .status(200)
    .text("Hello");
});

server.get("/data", (ctx) => {
  ctx.res.status(200).json({ ok: true });
});
```

`json()` and `text()` end the response. A status can be set through `status(...)` or passed to `json(data, status)` / `text(data, status)`.

## Server configuration

Pass server options as the first `HttpServer` constructor argument:

```ts
const server = new HttpServer({
  bodyLimit: 2097152,
  keepAliveTimeout: 65000,
  requestTimeout: 300000,
  onError(error, ctx) {
    ctx.req.log.error({ err: error }, "Unhandled application error");
    ctx.res.status(500).json({ error: "Internal Server Error" });
  },
});
```

| Option | Default | Description |
| --- | --- | --- |
| `bodyLimit` | 2 MiB | Maximum request body size in bytes |
| `keepAliveTimeout` | 65000 | Node server keep-alive timeout in milliseconds |
| `requestTimeout` | 300000 | Node server request timeout in milliseconds |
| `onError` | Framework 500 response | Custom unhandled-error handler |

Negative `bodyLimit` values are rejected.

## Logging

Request contexts expose `ctx.req.log`. Microflux uses Pino and discovers service name and version from the nearest `package.json` found from the entrypoint or current directory. You can override metadata and configure logging in the second constructor argument:

```ts
const server = new HttpServer(
  {},
  {
    env: "production",
    metadata: {
      name: "users-service",
      version: "1.0.0",
    },
    logLevel: "info",
    redact: ["req.headers.authorization"],
  },
);
```

Node.js 20 or newer is required.

## HTTP service template

The [`http-template`](./cli/templates/http) demonstrates a structured service:

- process startup in `src/index.ts`
- application composition in `src/app.ts`
- environment-backed configuration
- reusable middleware
- route registration
- custom error handling

To run it locally:

```sh
cd cli/templates/http
npm install
npm run dev
```

See the [template README](./cli/templates/http/README.md) for environment and production-run instructions.

## Repository development

The repository contains independent package directories rather than a root package manifest.

```sh
cd core
npm install
npm run build
npm test
npm run lint

cd ../http
npm install
npm run build
npm test
npm run lint

cd ../cli
npm install
npm run build
npm test
npm run coverage
npm run lint
```

To run template checks:

```sh
cd cli/templates/http
npm install
npm run typecheck
npm test
npm run lint
npm run build
```

Package-specific details are available in the [core README](./core/README.md), [HTTP README](./http/README.md), and [template README](./cli/templates/http/README.md).

## Project roadmap

The current package direction includes:

- core HTTP server, router, context, middleware, responses, and errors
- route groups and typed parameters
- server lifecycle and custom error handling
- request IDs, logging, timeouts, health checks, and graceful shutdown
- plugins, route-level middleware, CORS, authentication, and validation adapters
- expanded tests, benchmarks, documentation, and npm publishing

Treat items beyond the implemented 0.0.x surface as planned work, not as guarantees or current APIs.

## Contributing

Contributions are welcome. Before submitting a change:

1. Keep framework changes focused and compatible with the existing TypeScript style.
2. Add or update focused tests for behavior changes.
3. Run build, test, type-check, lint, and relevant package scripts.
4. Update directly affected package documentation.

## License

[MIT](./LICENSE)
