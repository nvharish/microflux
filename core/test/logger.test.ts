import { expect } from "chai";
import { describe, it } from "mocha";
import { Logger } from "../src/logger.js";

describe("core Logger", () => {
  const validOptions = {
    env: "production",
    metadata: {
      name: "microflux-core-test",
      version: "1.0.0",
    },
  };

  it("creates a logger with valid options", () => {
    expect(() => new Logger(validOptions)).not.to.throw();
  });

  it("requires logger metadata", () => {
    expect(
      () =>
        new Logger({
          env: "production",
          metadata: { name: "", version: "1.0.0" },
        }),
    ).to.throw("Logger metadata name and version must be defined");
  });

  it("requires both logger metadata fields", () => {
    expect(
      () =>
        new Logger({
          env: "production",
          metadata: { name: "microflux-core-test", version: "" },
        }),
    ).to.throw("Logger metadata name and version must be defined");
  });

  it("rejects invalid log levels", () => {
    expect(
      () =>
        new Logger({
          ...validOptions,
          logLevel: "verbose",
        }),
    ).to.throw("Invalid log level: verbose");
  });

  it("exposes standard logging methods", () => {
    const logger = new Logger(validOptions);

    expect(() => logger.trace({ trace: true }, "trace")).not.to.throw();
    expect(() => logger.debug({ debug: true }, "debug")).not.to.throw();
    expect(() => logger.info({ info: true }, "info")).not.to.throw();
    expect(() => logger.warn({ warn: true }, "warn")).not.to.throw();
    expect(() => logger.error({ error: true }, "error")).not.to.throw();
  });

  it("uses development defaults and explicit log levels", () => {
    expect(
      () =>
        new Logger({
          env: "development",
          metadata: validOptions.metadata,
        }),
    ).not.to.throw();
    expect(
      () =>
        new Logger({
          ...validOptions,
          logLevel: "warn",
        }),
    ).not.to.throw();
  });

  it("redacts configured values", () => {
    const logger = new Logger({
      ...validOptions,
      redact: ["password"],
    });

    expect(() =>
      logger.info({ password: "secret" }, "login"),
    ).not.to.throw();
  });
});
