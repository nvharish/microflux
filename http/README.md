# @microflux/http

Native HTTP server utilities for Microflux applications.

## Installation

```sh
npm install @microflux/http
```

## Usage

```ts
import { HttpServer } from "@microflux/http";

const server = new HttpServer();

server.listen();
```

The framework provides `GET /health`, which responds with `{ "status": "ok" }`.

Completed-request logs report `responseTime` with milliseconds, for example `"3ms"`.

The default listener address is `0.0.0.0:3000`.

This package requires Node.js 20 or newer.
