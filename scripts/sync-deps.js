// `npm run sync-deps`: make package.json's dependencies and package-lock.json match vendor/pump-research's at its checked-out commit, so the
// modules this page imports get the packages they were written for. Run `npm ci` after it. Plain Node, no packages: bump-upstream.yml runs
// it in a job that installs nothing. Reads only pump-research's two JSON files; runs none of its code.
const { readFileSync, writeFileSync } = require("node:fs");

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const write = (f, x) => writeFileSync(f, JSON.stringify(x, null, 2) + "\n");
const up = read("vendor/pump-research/package.json"), lock = read("vendor/pump-research/package-lock.json"), pkg = read("package.json");

// The fields that decide what npm installs; the rest of package.json (name, scripts, …) stays this repo's own.
for (const k of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies", "overrides", "engines"]) {
  if (up[k] === undefined) delete pkg[k]; else pkg[k] = up[k];
}
// pump-research's lockfile, with this package's own name, version and license in its root entry.
lock.name = pkg.name; lock.version = pkg.version;
const root = lock.packages[""];
root.name = pkg.name; root.version = pkg.version;
if (pkg.license === undefined) delete root.license; else root.license = pkg.license;

write("package.json", pkg);
write("package-lock.json", lock);
console.log(`package.json dependencies and package-lock.json now match pump-research@${
  require("node:child_process").execFileSync("git", ["-C", "vendor/pump-research", "rev-parse", "--short", "HEAD"], { encoding: "utf8" }).trim()}`);
