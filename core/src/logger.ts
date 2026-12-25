import pino from "pino";
import { LoggerOption } from "./types.js";

const PINO_LEVELS = new Set([
  "trace",
  "debug",
  "info",
  "warn",
  "error",
  "fatal",
  "silent",
]);

export class Logger {
  protected logger: pino.Logger;

  constructor(options: LoggerOption) {
    if (!options?.metadata?.name || !options.metadata.version) {
      throw new Error("Logger metadata name and version must be defined");
    }

    if (
      options.logLevel !== undefined &&
      !PINO_LEVELS.has(options.logLevel)
    ) {
      throw new Error(`Invalid log level: ${options.logLevel}`);
    }

    const level =
      options.logLevel ??
      (options.env === "production" ? "info" : "debug");

    this.logger = pino({
      level,
      base: {},
      redact: {
        paths: [...(options?.redact ?? [])],
        censor: "***",
      },
      mixin() {
        return {
          name: options.metadata.name,
          version: options.metadata.version,
          env: options.env,
        };
      },
      formatters: {
        level: (label: string) => {
          return { level: label.toUpperCase() };
        },
      },
      timestamp: () => `,"timestamp":"${new Date().toISOString()}"`,
      transport:
        options.env === "development"
          ? { target: "pino-pretty" }
          : undefined,
    });
  }

  public info(obj: string | object, msg: string = ""): void {
    this.logger.info(obj, msg);
  }

  public debug(obj: string | object, msg: string = ""): void {
    this.logger.debug(obj, msg);
  }

  public error(obj: string | object, msg: string = ""): void {
    this.logger.error(obj, msg);
  }

  public warn(obj: string | object, msg: string = ""): void {
    this.logger.warn(obj, msg);
  }

  public trace(obj: string | object, msg: string = ""): void {
    this.logger.trace(obj, msg);
  }
}
