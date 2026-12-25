# @microflux/core

Core types and logging utilities for Microflux.

## Installation

```sh
npm install @microflux/core
```

## Usage

```ts
import { Logger } from "@microflux/core";

const logger = new Logger({
  env: "production",
  metadata: {
    name: "my-service",
    version: "1.0.0",
  },
});

logger.info({ requestId: "request-id" }, "Request completed");
```

This package requires Node.js 20 or newer.
