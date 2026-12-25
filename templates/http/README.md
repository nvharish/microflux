# HTTP service template

This template demonstrates a baseline structure for a Microflux HTTP service:

- `src/index.ts` starts the process and owns listener lifecycle.
- `src/app.ts` composes server options, middleware, routes, and error handling.
- `src/config.ts` provides environment-backed configuration.
- `src/middleware.ts` contains reusable request middleware.
- `src/routes.ts` contains route registration and handlers.
- The HTTP framework discovers service name and version metadata from the application `package.json`.
- The HTTP framework provides `GET /health`, returning `{ "status": "ok" }`.

## Commands

```sh
npm run dev
npm run typecheck
npm run test:types
npm test
npm run coverage
npm run audit
npm run outdated
npm run update
npm run lint
npm run build
npm start
```

## Environment configuration

The checked-in [`.env`](/C:/Users/HarishNV/workspace/microflux/templates/http/.env) file is the development default:

- `NODE_ENV=development`
- `PORT=3000`
- `BODY_LIMIT_BYTES=2097152`

Development scripts load `.env` with Node's native `--env-file` support. The `.env.development.example` file documents the development configuration if developers want to maintain environment-specific files.

For a local production-like run:

```sh
cp .env.production.example .env.production
npm run start:production:env
```

For deployed production, do not copy `.env.production.example` into the image or commit secrets. Inject `NODE_ENV`, `PORT`, `BODY_LIMIT_BYTES`, and service secrets through the runtime or platform environment, then run:

```sh
npm run build
npm run start:production
```

Never commit credentials or other secrets. `.env.production` is ignored by Git.

## Conventions

- Keep process startup separate from application composition.
- Register middleware before routes.
- Validate untrusted input at the handler boundary.
- Keep handlers focused; extract reusable application logic as the service grows.
- Use the custom `onError` handler for consistent error responses and logging.
- Prefer framework-provided request logging and request IDs.
- Configure production secrets and environment-specific values outside source control.

The template listens on `0.0.0.0:3000` by default. Override the port with `PORT`.
