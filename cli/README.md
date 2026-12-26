# @microflux/cli

Command-line tools for creating Microflux TypeScript services.

## Run with npx

```sh
npx @microflux/cli --help
```

## Usage

Create an HTTP service:

```sh
npx @microflux/cli create users-service
cd users-service
npm install
npm run dev
```

The `http` template is the default:

```sh
npx @microflux/cli create users-service --template http
```

Show CLI help or version:

```sh
npx @microflux/cli --help
npx @microflux/cli --version
```

The generated project is an npm package using `@microflux/http` and includes development, test, lint, type-check, build, and production scripts.

## Environment files

An HTTP project created by the CLI includes environment templates and ignores local environment files in Git:

- `.env.development.example`: safe development defaults.
- `.env.production.example`: production-like defaults and deployment reference.
- `.env`: local development file generated from the development example when scaffolding.
- `.env.production`: optional local production-like file; never commit secrets.

Create or update local configuration:

```sh
cp .env.development.example .env
cp .env.production.example .env.production
```

On Windows, use `copy` in Command Prompt or `Copy-Item` in PowerShell.

Development and local start scripts load `.env` with Node.js's `--env-file` option. The production environment script loads `.env.production`. Deployed environments should inject variables through the runtime or platform instead of copying files into the application or image.

Do not commit passwords, API keys, tokens, private keys, or other secrets. Example files should contain non-secret defaults or placeholders only.

## Development

```sh
npm install
npm run build
npm test
npm run coverage
npm run lint
```

Coverage output is written to `coverage/` (text and HTML). Compiled coverage inputs are written to `.coverage/`.

This package requires Node.js 20 or newer.
