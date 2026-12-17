// Runs the web typography guard. Pass file paths to check only those files
// while a larger pass is in progress. Run with `bun run check:web-type`.

import { checkWebType } from "./lib/web-type-check";

const args = process.argv.slice(2);
const problems = checkWebType({
  root: process.cwd(),
  files: args.length > 0 ? args : undefined,
});

if (problems.length > 0) {
  for (const problem of problems) {
    console.error(problem);
  }
  const suffix = args.length > 0 ? `in ${args.length} file(s)` : "in src/**/*.module.css";
  console.error(`\n${problems.length} typography violation(s) ${suffix}.`);
  process.exit(1);
}

const count =
  args.length > 0
    ? args.length
    : [...new Bun.Glob("src/**/*.module.css").scanSync(process.cwd())].length;
console.log(`Web typography check passed: ${count} CSS module(s).`);
