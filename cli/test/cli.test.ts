import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { expect } from "chai";

const execFileAsync = promisify(execFile);
const isCoverageRun = resolve(import.meta.dirname).includes("coverage");
const cliPath = resolve(
  import.meta.dirname,
  isCoverageRun ? "../src/cli.js" : "../dist/cli.js",
);

describe("@microflux/cli", () => {
  it("prints help", async () => {
    const { stdout } = await execFileAsync(
      process.execPath,
      [cliPath, "--help"],
    );

    expect(stdout).to.include("microflux create <name>");
  });

  it("prints its version", async () => {
    const { stdout } = await execFileAsync(process.execPath, [cliPath, "--version"]);
    const packageJson = JSON.parse(
      await readFile(
        resolve(
          import.meta.dirname,
          isCoverageRun ? "../../package.json" : "../package.json",
        ),
        "utf8",
      ),
    ) as { version: string };
    expect(stdout.trim()).to.equal(packageJson.version);
  });

  it("creates an HTTP project", async () => {
    const directory = await mkdtemp(join(tmpdir(), "microflux-cli-"));
    try {
      await execFileAsync(
        process.execPath,
        [cliPath, "create", "smoke-service"],
        { cwd: directory },
      );

      const packageJson = JSON.parse(
        await readFile(join(directory, "smoke-service", "package.json"), "utf8"),
      ) as { name: string };
      expect(packageJson.name).to.equal("smoke-service");
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects unknown templates", async () => {
    const directory = await mkdtemp(join(tmpdir(), "microflux-cli-"));
    try {
      let failed = false;
      try {
        await execFileAsync(
          process.execPath,
          [cliPath, "create", "smoke-service", "--template", "unknown"],
          { cwd: directory },
        );
      } catch {
        failed = true;
      }
      expect(failed).to.equal(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects an existing destination", async () => {
    const directory = await mkdtemp(join(tmpdir(), "microflux-cli-"));
    try {
      await execFileAsync(process.execPath, [cliPath, "create", "smoke-service"], {
        cwd: directory,
      });
      let failed = false;
      try {
        await execFileAsync(
          process.execPath,
          [cliPath, "create", "smoke-service"],
          { cwd: directory },
        );
      } catch {
        failed = true;
      }
      expect(failed).to.equal(true);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
