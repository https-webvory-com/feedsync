/**
 * `npm test`: runs Vitest with one spelling of the project folder.
 *
 * Windows: VS Code opens terminals in "c:\project" (small c) while Node and Vite spell the same folder
 * "C:\project". Started from the small-c path, Vitest's own files and the test files' `import "vitest"`
 * load as two copies, and every test fails with "failed to find the current suite". Starting Vitest
 * from the capital-C path avoids it. On other systems this just runs Vitest.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const root = process.cwd().replace(/^[a-z]:/, (c) => c.toUpperCase());
const cli = join(root, "node_modules", "vitest", "vitest.mjs");
const run = spawnSync(process.execPath, [cli, ...(process.argv.slice(2).length ? process.argv.slice(2) : ["run"])], {
  cwd: root,
  stdio: "inherit",
});
process.exit(run.status ?? 1);
