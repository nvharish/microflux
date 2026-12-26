#!/usr/bin/env node

import { cp, mkdir, readdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

async function readCliVersion(): Promise<string> {
  let packageJsonText: string | undefined;
  for (const candidate of [
    new URL("../package.json", import.meta.url),
    new URL("../../package.json", import.meta.url),
  ]) {
    try {
      packageJsonText = await readFile(candidate, "utf8");
      break;
    } catch {
      // Try the next location used by source and coverage builds.
    }
  }
  if (!packageJsonText) {
    throw new Error("Unable to locate @microflux/cli package.json");
  }
  const packageJson = JSON.parse(packageJsonText) as { version?: string };
  return packageJson.version ?? "0.0.0";
}

function printHelp(): void {
  console.log(`Usage:
  microflux create <name> [--template <template>]
  microflux --help
  microflux --version

Options:
  --template <template>  Template to use (currently: http)
  --help                 Show this help
  --version              Show the CLI version`);
}

async function pathExists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

async function createProject(name: string, template: string): Promise<void> {
  if (template !== "http") {
    throw new Error(`Unknown template "${template}". Available templates: http`);
  }

  if (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i.test(name)) {
    throw new Error(
      "Project name must be a valid npm package name (for example, users-service).",
    );
  }

  const targetDirectory = resolve(process.cwd(), name);
  if (await pathExists(targetDirectory)) {
    throw new Error(`Destination already exists: ${targetDirectory}`);
  }

  const cliDirectory = dirname(fileURLToPath(import.meta.url));
  const templateCandidates = [
    resolve(cliDirectory, "../templates", template),
    resolve(cliDirectory, "../../templates", template),
  ];
  let templateDirectory: string | undefined;
  for (const candidate of templateCandidates) {
    if (await pathExists(candidate)) {
      templateDirectory = candidate;
      break;
    }
  }
  if (!templateDirectory) {
    throw new Error(`Template "${template}" was not found.`);
  }
  await mkdir(dirname(targetDirectory), { recursive: true });
  await mkdir(targetDirectory, { recursive: false });

  try {
    const entries = await readdir(templateDirectory, { withFileTypes: true });
    for (const entry of entries) {
      if (
        entry.name === "node_modules" ||
        entry.name === "dist" ||
        entry.name === ".coverage" ||
        entry.name === "coverage"
      ) {
        continue;
      }
      await cp(
        join(templateDirectory, entry.name),
        join(targetDirectory, entry.name),
        { recursive: entry.isDirectory() },
      );
    }

    if (!(await pathExists(join(targetDirectory, ".env"))) &&
      await pathExists(join(targetDirectory, ".env.development.example"))) {
      await cp(
        join(targetDirectory, ".env.development.example"),
        join(targetDirectory, ".env"),
      );
    }

    if (!(await pathExists(join(targetDirectory, ".gitignore")))) {
      await writeFile(
        join(targetDirectory, ".gitignore"),
        "node_modules/\ndist/\n.env\n.env.production\n",
      );
    }
  } catch (error) {
    await mkdir(targetDirectory, { recursive: true });
    throw error;
  }

  const generatedPackagePath = resolve(targetDirectory, "package.json");
  const generatedPackage = JSON.parse(
    await readFile(generatedPackagePath, "utf8"),
  ) as Record<string, unknown>;
  generatedPackage.name = name;
  generatedPackage.description = `HTTP service created with Microflux`;
  await writeFile(
    generatedPackagePath,
    `${JSON.stringify(generatedPackage, null, 2)}\n`,
  );

  console.log(`Created ${name} from the ${template} template.`);
  console.log("");
  console.log("Next steps:");
  console.log(`  cd ${name}`);
  console.log("  npm install");
  console.log("  npm run dev");
}

async function main(args: string[]): Promise<void> {
  if (args.includes("--help") || args.includes("-h")) {
    printHelp();
    return;
  }

  if (args.includes("--version") || args.includes("-v")) {
    console.log(await readCliVersion());
    return;
  }

  if (args[0] !== "create") {
    printHelp();
    process.exitCode = 1;
    return;
  }

  const name = args[1];
  if (!name || name.startsWith("-")) {
    throw new Error("A project name is required.");
  }

  let template = "http";
  const templateIndex = args.indexOf("--template");
  if (templateIndex !== -1) {
    template = args[templateIndex + 1] ?? "";
  }

  await createProject(name, template);
}

main(process.argv.slice(2)).catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});
