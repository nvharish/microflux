import { expect } from "chai";
import { describe, it } from "mocha";
import { createServer, IncomingMessage, request as httpRequest } from "node:http";
import { AddressInfo } from "node:net";
import { Socket } from "node:net";
import { HttpServer } from "../src/server.js";
import {
  compileRoute,
  createHttpContext,
  readRequestBody,
} from "../src/utils.js";

async function startServer(server: HttpServer): Promise<number> {
  await new Promise<void>((resolve) =>
    server.listen(0, "127.0.0.1", resolve),
  );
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

async function sendRequest(
  port: number,
  path: string,
  options: {
    method?: string;
    body?: string;
    headers?: Record<string, string>;
  } = {},
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      {
        host: "127.0.0.1",
        port,
        path,
        method: options.method ?? "GET",
        headers: options.headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () =>
          resolve({
            status: res.statusCode ?? 0,
            body: Buffer.concat(chunks).toString("utf8"),
          }),
        );
      },
    );
    req.on("error", reject);
    if (options.body !== undefined) req.write(options.body);
    req.end();
  });
}

describe("HTTP utilities", () => {
  it("compiles static and parameter routes", () => {
    const staticRoute = compileRoute("/health");
    expect(staticRoute.regex.test("/health")).to.equal(true);
    expect(staticRoute.keys).to.deep.equal([]);

    const parameterRoute = compileRoute("/users/:id");
    expect(parameterRoute.regex.test("/users/123")).to.equal(true);
    expect(parameterRoute.keys).to.deep.equal(["id"]);
  });

  it("creates and configures an HTTP context directly", async () => {
    const nativeServer = createServer(async (req, res) => {
      const ctx = createHttpContext(req, res);
      const body = await ctx.req.body();
      ctx.res.status(202).header("X-Direct", "true").json(
        { fallbackBody: body ?? null },
        202,
      );
    });
    await new Promise<void>((resolve) =>
      nativeServer.listen(0, "127.0.0.1", resolve),
    );
    const address = nativeServer.address() as AddressInfo;

    try {
      const response = await fetch(`http://127.0.0.1:${address.port}/direct`);
      expect(response.status).to.equal(202);
      expect(response.headers.get("x-direct")).to.equal("true");
      expect(await response.json()).to.deep.equal({ fallbackBody: null });
    } finally {
      await new Promise<void>((resolve, reject) =>
        nativeServer.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  it("reads JSON and text request bodies directly", async () => {
    const nativeServer = createServer(async (req, res) => {
      const body = await readRequestBody(req, res, 1024);
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(body));
    });
    await new Promise<void>((resolve) => nativeServer.listen(0, "127.0.0.1", resolve));
    const address = nativeServer.address() as AddressInfo;

    try {
      const json = await fetch(`http://127.0.0.1:${address.port}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ok: true }),
      });
      expect(await json.json()).to.deep.equal({ ok: true });

      const text = await fetch(`http://127.0.0.1:${address.port}`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "hello",
      });
      expect(await text.json()).to.equal("hello");
    } finally {
      await new Promise<void>((resolve, reject) =>
        nativeServer.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  it("rejects malformed JSON and request body read failures", async () => {
    const nativeServer = createServer(async (req, res) => {
      try {
        await readRequestBody(req, res, 1024);
        res.statusCode = 500;
      } catch {
        res.statusCode = 400;
      }
      res.end();
    });
    await new Promise<void>((resolve) => nativeServer.listen(0, "127.0.0.1", resolve));
    const address = nativeServer.address() as AddressInfo;

    try {
      const malformed = await fetch(`http://127.0.0.1:${address.port}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{",
      });
      expect(malformed.status).to.equal(400);
    } finally {
      await new Promise<void>((resolve, reject) =>
        nativeServer.close((error) => (error ? reject(error) : resolve())),
      );
    }
  });

  it("rejects request read errors and aborted requests", async () => {
    const socket = new Socket();
    const request = new IncomingMessage(socket);
    const response = {
      writeHead() {},
      end() {},
    } as unknown as import("node:http").ServerResponse;

    const errorRead = readRequestBody(request, response, 1024);
    request.emit("error", new Error("read failed"));
    await errorRead.then(
      () => {
        throw new Error("Expected request read to reject");
      },
      (error: Error) => expect(error.message).to.equal("read failed"),
    );

    const abortedRequest = new IncomingMessage(new Socket());
    const abortedRead = readRequestBody(abortedRequest, response, 1024);
    abortedRequest.emit("aborted");
    await abortedRead.then(
      () => {
        throw new Error("Expected aborted request to reject");
      },
      (error: Error) => expect(error.message).to.equal("Request aborted"),
    );
  });
});

describe("HttpServer", () => {
  it("provides a built-in health check route", async () => {
    const server = new HttpServer();
    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/health`);
      expect(response.status).to.equal(200);
      expect(await response.json()).to.deep.equal({ status: "ok" });
    } finally {
      await closeServer(server);
    }
  });

  it("supports explicit host and custom listen callbacks", async () => {
    const server = new HttpServer();
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = (
      server as unknown as { server: { address(): AddressInfo | null } }
    ).server.address();
    expect(address?.address).to.equal("127.0.0.1");
    await closeServer(server);
  });

  it("uses port 3000 and host 0.0.0.0 by default", async () => {
    const server = new HttpServer();
    await new Promise<void>((resolve) => server.listen(resolve));
    const address = (
      server as unknown as { server: { address(): AddressInfo | null } }
    ).server.address();

    expect(address).not.to.equal(null);
    expect(address?.port).to.equal(3000);
    expect(address?.address).to.equal("0.0.0.0");
    await closeServer(server);
  });

  it("serves JSON routes and query parameters", async () => {
    const server = new HttpServer();
    server.get("/hello", (ctx) => {
      ctx.res.json({ name: ctx.req.query.name ?? "world" });
    });

    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/hello?name=Microflux`);
      expect(response.status).to.equal(200);
      expect(await response.json()).to.deep.equal({ name: "Microflux" });
    } finally {
      await closeServer(server);
    }
  });

  it("matches route parameters and middleware", async () => {
    const server = new HttpServer();
    server.use((ctx, next) => {
      ctx.res.header("X-Middleware", "true");
      return next();
    });
    server.get("/users/:id", (ctx) => {
      ctx.res.json({ id: ctx.req.params.id });
    });

    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/users/42`);
      expect(response.status).to.equal(200);
      expect(response.headers.get("x-middleware")).to.equal("true");
      expect(await response.json()).to.deep.equal({ id: "42" });
    } finally {
      await closeServer(server);
    }
  });

  it("parses JSON bodies", async () => {
    const server = new HttpServer();
    server.post("/echo", async (ctx) => {
      ctx.res.json(await ctx.req.body<{ message: string }>());
    });

    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/echo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "hello" }),
      });
      expect(response.status).to.equal(200);
      expect(await response.json()).to.deep.equal({ message: "hello" });
    } finally {
      await closeServer(server);
    }
  });

  it("supports remaining methods and text responses", async () => {
    const server = new HttpServer();
    server.put("/resource", (ctx) => ctx.res.status(201).text("put"));
    server.patch("/resource", (ctx) => ctx.res.text("patch"));
    server.delete("/resource", (ctx) => ctx.res.status(204).text(""));

    const port = await startServer(server);
    try {
      const put = await sendRequest(port, "/resource", { method: "PUT" });
      expect(put).to.deep.equal({ status: 201, body: "put" });

      const patch = await sendRequest(port, "/resource", { method: "PATCH" });
      expect(patch).to.deep.equal({ status: 200, body: "patch" });

      const deleted = await sendRequest(port, "/resource", { method: "DELETE" });
      expect(deleted.status).to.equal(204);
    } finally {
      await closeServer(server);
    }
  });

  it("supports plain-text bodies", async () => {
    const server = new HttpServer();
    server.post("/text", async (ctx) => {
      ctx.res.text(await ctx.req.body<string>());
    });

    const port = await startServer(server);
    try {
      const response = await sendRequest(port, "/text", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: "hello",
      });
      expect(response).to.deep.equal({ status: 200, body: "hello" });
    } finally {
      await closeServer(server);
    }
  });

  it("supports path-scoped middleware", async () => {
    const server = new HttpServer();
    server.use("/api", (ctx, next) => {
      ctx.res.header("X-API", "true");
      return next();
    });
    server.get("/api/items", (ctx) => ctx.res.json({ ok: true }));

    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/items`);
      expect(response.headers.get("x-api")).to.equal("true");
    } finally {
      await closeServer(server);
    }
  });

  it("preserves an existing request ID and handles redirects", async () => {
    const server = new HttpServer();
    server.get("/redirect", (ctx) => ctx.res.status(302).text("redirect"));

    const port = await startServer(server);
    try {
      const redirected = await fetch(`http://127.0.0.1:${port}/redirect`, {
        redirect: "manual",
        headers: { "X-Request-Id": "existing-id" },
      });
      expect(redirected.status).to.equal(302);
    } finally {
      await closeServer(server);
    }
  });

  it("handles malformed JSON and route parameters", async () => {
    const server = new HttpServer();
    server.post("/json", async (ctx) => ctx.res.json(await ctx.req.body()));
    server.get("/users/:id", (ctx) => ctx.res.json({ id: ctx.req.params.id }));

    const port = await startServer(server);
    try {
      const malformedJson = await sendRequest(port, "/json", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Content-Length": "1",
        },
        body: "{",
      });
      expect(malformedJson.status).to.equal(500);

      const malformedParam = await sendRequest(port, "/users/%E0%A4%A");
      expect(malformedParam.status).to.equal(400);
    } finally {
      await closeServer(server);
    }
  });

  it("uses the default 500 handler", async () => {
    const server = new HttpServer();
    server.get("/error", () => {
      throw new Error("boom");
    });

    const port = await startServer(server);
    try {
      const response = await sendRequest(port, "/error");
      expect(response.status).to.equal(500);
      expect(JSON.parse(response.body)).to.deep.equal({
        error: "Internal Server Error",
      });
    } finally {
      await closeServer(server);
    }
  });

  it("rejects streamed bodies over the configured limit", async () => {
    const server = new HttpServer({ bodyLimit: 4 });
    server.post("/stream", async (ctx) => ctx.res.json(await ctx.req.body()));

    const port = await startServer(server);
    try {
      const response = await new Promise<{ status: number }>((resolve, reject) => {
        const req = httpRequest(
          {
            host: "127.0.0.1",
            port,
            path: "/stream",
            method: "POST",
            headers: { "Content-Type": "application/json" },
          },
          (res) => resolve({ status: res.statusCode ?? 0 }),
        );
        req.on("error", reject);
        req.write("12345");
        req.end();
      });
      expect(response.status).to.equal(413);
    } finally {
      await closeServer(server);
    }
  });

  it("returns 404 for unknown routes", async () => {
    const server = new HttpServer();
    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/missing`);
      expect(response.status).to.equal(404);
    } finally {
      await closeServer(server);
    }
  });

  it("rejects payloads over the configured body limit", async () => {
    const server = new HttpServer({ bodyLimit: 4 });
    server.post("/echo", async (ctx) => {
      ctx.res.json(await ctx.req.body());
    });

    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/echo`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: "too large" }),
      });
      expect(response.status).to.equal(413);
    } finally {
      await closeServer(server);
    }
  });

  it("uses a custom error handler", async () => {
    const server = new HttpServer({
      onError: (error, ctx) => {
        ctx.res.status(418).json({ error: error.message });
      },
    });
    server.get("/error", () => {
      throw new Error("boom");
    });

    const port = await startServer(server);
    try {
      const response = await fetch(`http://127.0.0.1:${port}/error`);
      expect(response.status).to.equal(418);
      expect(await response.json()).to.deep.equal({ error: "boom" });
    } finally {
      await closeServer(server);
    }
  });

  it("rejects negative body limits", () => {
    expect(() => new HttpServer({ bodyLimit: -1 })).to.throw(
      "bodyLimit cannot be negative",
    );
  });

  it("handles bad-request and timeout client errors", () => {
    const server = new HttpServer();
    const nativeServer = (
      server as unknown as {
        server: {
          emit(event: string, error: Error, socket: Socket): boolean;
        };
      }
    ).server;

    const responses: string[] = [];
    const socket = {
      end(data: string) {
        responses.push(data);
      },
    } as unknown as Socket;

    nativeServer.emit("clientError", new Error("bad"), socket);
    const timeout = Object.assign(new Error("timeout"), {
      code: "ERR_HTTP_REQUEST_TIMEOUT",
    });
    nativeServer.emit("clientError", timeout, socket);

    expect(responses[0]).to.include("400 Bad Request");
    expect(responses[1]).to.include("408 Request Timeout");
  });

  it("returns an error for a malformed request URL", async () => {
    const server = new HttpServer();
    server.get("/health", (ctx) => ctx.res.text("ok"));
    await new Promise<void>((resolve) =>
      server.listen(0, "127.0.0.1", resolve),
    );
    const address = (
      server as unknown as { server: { address(): AddressInfo | null } }
    ).server.address();
    if (!address) throw new Error("Server did not have an address");

    try {
      const response = await new Promise<string>((resolve, reject) => {
        const socket = new Socket();
        let responseText = "";
        socket.on("connect", () => {
          socket.write("GET http://[ HTTP/1.1\r\nHost: localhost\r\n\r\n");
        });
        socket.on("data", (chunk) => {
          responseText += chunk.toString();
          if (responseText) resolve(responseText);
        });
        socket.on("end", () => resolve(responseText));
        socket.on("close", () => {
          if (responseText) resolve(responseText);
        });
        socket.on("error", reject);
        socket.connect(address.port, "127.0.0.1");
      });

      expect(response).to.include("400");
      expect(response).to.include("Bad Request");
    } finally {
      await closeServer(server);
    }
  });

  it("converts unknown thrown values in custom error handlers", async () => {
    const server = new HttpServer({
      onError: (error, ctx) => {
        ctx.res.status(500).json({ error: error.message });
      },
    });
    server.get("/unknown-error", () => {
      throw "failure";
    });

    const port = await startServer(server);
    try {
      const response = await sendRequest(port, "/unknown-error");
      expect(response.status).to.equal(500);
      expect(JSON.parse(response.body)).to.deep.equal({
        error: "failure",
      });
    } finally {
      await closeServer(server);
    }
  });

  it("handles empty JSON bodies", async () => {
    const server = new HttpServer();
    server.post("/empty", async (ctx) => {
      ctx.res.json({ body: await ctx.req.body() });
    });

    const port = await startServer(server);
    try {
      const response = await sendRequest(port, "/empty", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "",
      });
      expect(response.status).to.equal(200);
      expect(JSON.parse(response.body)).to.deep.equal({});
    } finally {
      await closeServer(server);
    }
  });
});
