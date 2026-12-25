import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import type { LoggerOption } from "@microflux/core";
import type { HttpLoggerOption } from "./types.js";

const fallbackMetadata = {
  name: "microflux-http",
  version: "0.0.0",
};

function findPackageJson(startDirectory: string): string | undefined {
  let directory = startDirectory;

  while (true) {
    const packageJson = join(directory, "package.json");
    if (existsSync(packageJson)) {
      return packageJson;
    }

    const parent = dirname(directory);
    if (parent === directory) {
      return undefined;
    }
    directory = parent;
  }
}

export function resolveLoggerOptions(
  options?: HttpLoggerOption,
): LoggerOption {
  let metadata = options?.metadata;

  if (!metadata) {
    const entrypointDirectory = process.argv[1]
      ? dirname(resolve(process.argv[1]))
      : process.cwd();
    const packageJson =
      findPackageJson(entrypointDirectory) ?? findPackageJson(process.cwd());
    if (packageJson) {
      try {
        const packageMetadata = JSON.parse(readFileSync(packageJson, "utf8")) as {
          name?: string;
          version?: string;
        };
        if (packageMetadata.name && packageMetadata.version) {
          metadata = {
            name: packageMetadata.name,
            version: packageMetadata.version,
          };
        }
      } catch {
        // Fall through to framework defaults for invalid package metadata.
      }
    }
  }

  return {
    env: options?.env ?? "development",
    metadata: metadata ?? fallbackMetadata,
    redact: options?.redact,
    logLevel: options?.logLevel,
  };
}
