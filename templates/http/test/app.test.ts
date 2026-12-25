import { expect } from "chai";
import { describe, it } from "mocha";
import type { AddressInfo } from "node:net";
import { HttpServer } from "@microflux/http";
import { createApp } from "../src/app.js";
import { errorHandler } from "../src/error-handler.js";
import { requestContextMiddleware } from "../src/middleware.js";

async function startServer(server: HttpServer): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const address = (server as unknown as {
    server: { address(): AddressInfo | null };
  }).server.address();
  if (!address) throw new Error("Server did not have an address");
  return address.port;
}

async function closeServer(server: HttpServer): Promise<void> {
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}

describe("HTTP template", () => {
  it("creates an HTTP server", () => {
    expect(createApp()).to.exist;
  });

  it("serves health and user routes", async () => {
    const server = createApp();
    const port = await startServer(server);
    try {
      const health = await fetch(`http://127.0.0.1:${port}/health`);
      expect(health.status).to.equal(200);
      expect(await health.json()).to.deep.equal({ status: "ok" });

      const user = await fetch(`http://127.0.0.1:${port}/users/1`);
      expect(user.status).to.equal(200);
      expect(await user.json()).to.deep.equal({ id: "1", name: "Ada" });

      const missing = await fetch(`http://127.0.0.1:${port}/users/999`);
      expect(missing.status).to.equal(404);

      const created = await fetch(`http://127.0.0.1:${port}/users`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "Lin" }),
      });
      expect(created.status).to.equal(201);

      const invalid = await fetch(`http://127.0.0.1:${port}/users`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: "" }),
      });
      expect(invalid.status).to.equal(400);
    } finally {
      await closeServer(server);
    }
  });

  it("runs request context middleware", async () => {
    let continued = false;
    const headers = new Map<string, string>();
    await requestContextMiddleware({
      req: {
        method: "GET",
        path: "/",
        log: { info() {} },
      },
      res: {
        header(name: string, value: string) {
          headers.set(name, value);
        },
      },
    } as never, async () => {
      continued = true;
    });
    expect(headers.get("X-Service")).to.equal("http-template");
    expect(continued).to.equal(true);
  });

  it("handles application errors", () => {
    let status = 0;
    let body: unknown;
    errorHandler(new Error("failed"), {
      req: { log: { error() {} } },
      res: {
        status(code: number) {
          status = code;
          return this;
        },
        json(data: unknown) {
          body = data;
        },
      },
    } as never);
    expect(status).to.equal(500);
    expect(body).to.deep.equal({ error: "Internal Server Error" });
  });
});
